import { createPublicKey, type JsonWebKey, verify } from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json';

const GOOGLE_SECURETOKEN_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface DecodedFirebaseIdToken {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  signInProvider?: string;
  name?: string;
  picture?: string;
  iss: string;
  aud: string;
  sub: string;
  iat: number;
  exp: number;
  auth_time?: number;
}

interface JwkEntry extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

interface CachedJwks {
  keysByKid: Map<string, JwkEntry>;
  expiresAtMs: number;
}

let cachedJwks: CachedJwks | null = null;

function parseCacheControlMaxAgeMs(headerValue: string | null): number {
  if (!headerValue) return 3600_000;
  const match = headerValue.match(/max-age=(\d+)/i);
  if (!match) return 3600_000;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return 3600_000;
  return Math.min(seconds, 86400) * 1000;
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padding = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padding), 'base64');
}

function decodeBase64UrlJson<T>(segment: string): T {
  const text = decodeBase64UrlToBuffer(segment).toString('utf8');
  return JSON.parse(text) as T;
}

async function fetchGoogleSecureTokenKeys(forceRefresh = false): Promise<Map<string, JwkEntry>> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAtMs) {
    return cachedJwks.keysByKid;
  }

  const res = await fetch(GOOGLE_SECURETOKEN_JWK_URL, {
    cache: 'no-store',
  });
  if (!res.ok) {
    if (cachedJwks) return cachedJwks.keysByKid;
    throw new Error(`Gagal mengambil kunci publik Firebase (${res.status}).`);
  }

  const data = (await res.json()) as { keys?: JwkEntry[] };
  const map = new Map<string, JwkEntry>();
  for (const key of data.keys ?? []) {
    if (key.kid) {
      map.set(key.kid, key);
    }
  }

  cachedJwks = {
    keysByKid: map,
    expiresAtMs: now + parseCacheControlMaxAgeMs(res.headers.get('cache-control')),
  };

  return map;
}

export async function verifyJwtWithJwks(
  token: string,
  options: {
    projectId: string;
    nowSeconds?: number;
    getKeyByKid: (kid: string) => Promise<JwkEntry | undefined>;
  }
): Promise<DecodedFirebaseIdToken> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error('Format token Firebase tidak valid.');
  }

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Header JWT Firebase tidak valid.');
  }

  const jwk = await options.getKeyByKid(header.kid);
  if (!jwk) {
    throw new Error('Kunci verifikasi token Firebase tidak ditemukan.');
  }

  const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${headerSeg}.${payloadSeg}`, 'utf8');
  const signature = decodeBase64UrlToBuffer(signatureSeg);

  const validSignature = verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!validSignature) {
    throw new Error('Tanda tangan token Firebase tidak sah.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadSeg);
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const clockSkewSec = 300;

  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 60) {
    throw new Error('Token Firebase telah kedaluwarsa.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + clockSkewSec) {
    throw new Error('Waktu penerbitan token Firebase tidak valid.');
  }
  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + clockSkewSec)
  ) {
    throw new Error('Waktu autentikasi token Firebase tidak valid.');
  }

  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;
  if (payload.aud !== options.projectId) {
    throw new Error('Audience token Firebase tidak cocok.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Issuer token Firebase tidak cocok.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Subject UID token Firebase tidak valid.');
  }

  const firebaseClaim =
    payload.firebase && typeof payload.firebase === 'object'
      ? (payload.firebase as { sign_in_provider?: unknown })
      : undefined;

  return {
    uid: payload.sub,
    sub: payload.sub,
    aud: payload.aud,
    iss: payload.iss,
    iat: payload.iat,
    exp: payload.exp,
    auth_time: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
    signInProvider:
      typeof firebaseClaim?.sign_in_provider === 'string'
        ? firebaseClaim.sign_in_provider
        : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<DecodedFirebaseIdToken> {
  return verifyJwtWithJwks(token, {
    projectId: firebaseConfig.projectId,
    getKeyByKid: async (kid) => {
      const keys = await fetchGoogleSecureTokenKeys(false);
      const found = keys.get(kid);
      if (found) return found;
      const refreshed = await fetchGoogleSecureTokenKeys(true);
      return refreshed.get(kid);
    },
  });
}
