import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import type { DecodedFirebaseIdToken } from './firebase-admin';

const INITIAL_ADMIN_EMAIL = 'ilhamfazril042@gmail.com';
const PIN_MIN_LENGTH = 6;
const PIN_MAX_LENGTH = 64;
const UNLOCK_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

declare global {
  var _ilhamAdminSessionSecret: string | undefined;
  var _ilhamAdminFallbackPinHash: string | undefined;
  var _ilhamAdminPinAttempts: Map<string, { count: number; resetAt: number }> | undefined;
}

export function deriveSessionSecretFromEnv(
  env: Record<string, string | undefined> = process.env
): string | null {
  const explicitSecret = env.ADMIN_SESSION_SECRET?.trim();
  if (explicitSecret) {
    return explicitSecret;
  }

  const privateMaterials = [
    env.ADMIN_PIN?.trim() || '',
    env.DATABASE_URL?.trim() || '',
    env.GEMINI_API_KEY?.trim() || '',
    env.GEMINI_API_KEYS?.trim() || '',
  ].filter(Boolean);

  if (privateMaterials.length > 0) {
    return createHmac('sha256', 'ilhamgpt-admin-unlock-v1')
      .update(privateMaterials.join('|'), 'utf8')
      .digest('hex');
  }

  return null;
}

function getSessionSecret(): string {
  const derived = deriveSessionSecretFromEnv(process.env);
  if (derived) return derived;
  if (!global._ilhamAdminSessionSecret) {
    global._ilhamAdminSessionSecret = randomBytes(32).toString('hex');
  }
  return global._ilhamAdminSessionSecret;
}

export function getInMemoryFallbackPinHash(): string | null {
  return global._ilhamAdminFallbackPinHash ?? null;
}

export function claimInMemoryFallbackPinHashIfEmpty(hash: string): boolean {
  if (global._ilhamAdminFallbackPinHash) return false;
  global._ilhamAdminFallbackPinHash = hash;
  return true;
}

export function parseAdminEmails(envValue: string | undefined = process.env.ADMIN_EMAILS): Set<string> {
  const raw = (envValue || '').trim();
  const list = raw
    ? raw
        .split(',')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
    : [INITIAL_ADMIN_EMAIL];

  return new Set(list);
}

export function isAdminIdentity(
  decoded: DecodedFirebaseIdToken | null | undefined,
  envEmails: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  if (!decoded) return false;
  const email = decoded.email?.trim().toLowerCase();
  if (!email) return false;
  if (decoded.emailVerified !== true) return false;
  if (decoded.signInProvider && decoded.signInProvider !== 'google.com') return false;
  if (!decoded.signInProvider) return false;

  const allowed = parseAdminEmails(envEmails);
  return allowed.has(email);
}

export function getConfiguredEnvPin(envValue: string | undefined = process.env.ADMIN_PIN): string | null {
  const trimmed = (envValue || '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validatePinFormat(pinRaw: unknown): { ok: true; pin: string } | { ok: false; error: string } {
  if (typeof pinRaw !== 'string') {
    return { ok: false, error: 'PIN wajib berupa teks atau angka.' };
  }
  const trimmed = pinRaw.trim();
  if (trimmed.length < PIN_MIN_LENGTH) {
    return {
      ok: false,
      error: `PIN minimal terdiri dari ${PIN_MIN_LENGTH} karakter demi keamanan.`,
    };
  }
  if (trimmed.length > PIN_MAX_LENGTH) {
    return {
      ok: false,
      error: `PIN maksimal terdiri dari ${PIN_MAX_LENGTH} karakter.`,
    };
  }
  if (/^(.)\1+$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Jangan gunakan karakter yang sama berulang kali sebagai PIN.',
    };
  }
  return { ok: true, pin: trimmed };
}

export function hashAdminPin(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(pin, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyAdminPinHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;

  try {
    const expectedBuf = Buffer.from(hexDigest, 'hex');
    const actualBuf = scryptSync(pin, salt, 64);
    if (expectedBuf.length !== actualBuf.length) return false;
    return timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}

export function verifyConfiguredEnvPin(
  candidatePin: string,
  envPinValue: string | undefined = process.env.ADMIN_PIN
): boolean {
  const configured = getConfiguredEnvPin(envPinValue);
  if (!configured) return false;

  const a = createHash('sha256').update(candidatePin.trim(), 'utf8').digest();
  const b = createHash('sha256').update(configured, 'utf8').digest();
  return timingSafeEqual(a, b);
}

export function issueAdminUnlockToken(
  uid: string,
  email: string,
  options?: { nowMs?: number; secret?: string }
): string {
  const nowMs = options?.nowMs ?? Date.now();
  const secret = options?.secret ?? getSessionSecret();
  const payloadObj = {
    uid,
    email: email.toLowerCase(),
    exp: nowMs + UNLOCK_TTL_MS,
    nonce: randomBytes(12).toString('hex'),
  };
  const payloadSeg = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payloadSeg).digest('base64url');
  return `${payloadSeg}.${sig}`;
}

export function verifyAdminUnlockToken(
  token: string | null | undefined,
  expectedUid: string,
  expectedEmail: string,
  options?: { nowMs?: number; secret?: string }
): boolean {
  if (!token || typeof token !== 'string') return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;

  const payloadSeg = token.slice(0, dotIdx);
  const sigSeg = token.slice(dotIdx + 1);
  if (!payloadSeg || !sigSeg) return false;

  const secret = options?.secret ?? getSessionSecret();
  const expectedSig = createHmac('sha256', secret).update(payloadSeg).digest('base64url');

  const sigBuf = Buffer.from(sigSeg, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadSeg, 'base64url').toString('utf8')) as {
      uid?: string;
      email?: string;
      exp?: number;
    };
    const nowMs = options?.nowMs ?? Date.now();
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowMs) return false;
    if (parsed.uid !== expectedUid) return false;
    if ((parsed.email || '').toLowerCase() !== expectedEmail.toLowerCase()) return false;
    return true;
  } catch {
    return false;
  }
}

function getAttemptStore(): Map<string, { count: number; resetAt: number }> {
  if (!global._ilhamAdminPinAttempts) {
    global._ilhamAdminPinAttempts = new Map();
  }
  return global._ilhamAdminPinAttempts;
}

export function checkPinRateLimit(
  key: string,
  nowMs = Date.now()
): { allowed: true } | { allowed: false; retryAfterMinutes: number } {
  const store = getAttemptStore();
  const record = store.get(key);
  if (!record || record.resetAt <= nowMs) {
    return { allowed: true };
  }
  if (record.count >= PIN_MAX_ATTEMPTS) {
    const retryAfterMinutes = Math.max(1, Math.ceil((record.resetAt - nowMs) / 60_000));
    return { allowed: false, retryAfterMinutes };
  }
  return { allowed: true };
}

export function recordFailedPinAttempt(key: string, nowMs = Date.now()): number {
  const store = getAttemptStore();
  const existing = store.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    store.set(key, { count: 1, resetAt: nowMs + PIN_LOCK_WINDOW_MS });
    return PIN_MAX_ATTEMPTS - 1;
  }
  existing.count += 1;
  store.set(key, existing);
  return Math.max(0, PIN_MAX_ATTEMPTS - existing.count);
}

export function clearFailedPinAttempts(key: string): void {
  getAttemptStore().delete(key);
}
