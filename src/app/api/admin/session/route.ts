import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { claimAdminPinHashIfEmpty, getAdminPinHash } from '@/db/repository';
import {
  checkPinRateLimit,
  claimInMemoryFallbackPinHashIfEmpty,
  clearFailedPinAttempts,
  getConfiguredEnvPin,
  getInMemoryFallbackPinHash,
  hashAdminPin,
  isAdminIdentity,
  issueAdminUnlockToken,
  recordFailedPinAttempt,
  validatePinFormat,
  verifyAdminPinHash,
  verifyAdminUnlockToken,
  verifyConfiguredEnvPin,
} from '@/lib/admin-auth';
import { verifyFirebaseIdToken, type DecodedFirebaseIdToken } from '@/lib/firebase-admin';

function extractBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

async function resolveAdminFromRequest(
  req: NextRequest
): Promise<
  | { ok: true; decoded: DecodedFirebaseIdToken }
  | { ok: false; status: number; error: string }
> {
  const token = extractBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Silakan masuk dengan akun Google terlebih dahulu.' };
  }

  let decoded: DecodedFirebaseIdToken;
  try {
    decoded = await verifyFirebaseIdToken(token);
  } catch {
    return { ok: false, status: 401, error: 'Sesi Google tidak valid atau telah berakhir.' };
  }

  if (!isAdminIdentity(decoded)) {
    return {
      ok: false,
      status: 403,
      error: 'Akun Google ini tidak terdaftar sebagai administrator IlhamGPT.',
    };
  }

  return { ok: true, decoded };
}

async function resolvePinConfiguration(): Promise<{
  mode: 'env' | 'db' | 'memory' | 'needs_setup';
  hash?: string;
  dbWritable: boolean;
}> {
  if (getConfiguredEnvPin()) {
    return { mode: 'env', dbWritable: isDatabaseConfigured() };
  }

  if (isDatabaseConfigured()) {
    try {
      const dbHash = await getAdminPinHash();
      if (dbHash) {
        return { mode: 'db', hash: dbHash, dbWritable: true };
      }
      return { mode: 'needs_setup', dbWritable: true };
    } catch {
      const memoryHash = getInMemoryFallbackPinHash();
      if (memoryHash) {
        return { mode: 'memory', hash: memoryHash, dbWritable: false };
      }
      return { mode: 'needs_setup', dbWritable: false };
    }
  }

  const memoryHash = getInMemoryFallbackPinHash();
  if (memoryHash) {
    return { mode: 'memory', hash: memoryHash, dbWritable: false };
  }
  return { mode: 'needs_setup', dbWritable: false };
}

export async function GET(req: NextRequest) {
  const authResult = await resolveAdminFromRequest(req);
  if (!authResult.ok) {
    return NextResponse.json(
      { isAdmin: false, error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const pinConfig = await resolvePinConfiguration();
    const unlockHeader = req.headers.get('x-admin-unlock');
    const unlocked = verifyAdminUnlockToken(
      unlockHeader,
      authResult.decoded.uid,
      authResult.decoded.email ?? ''
    );

    return NextResponse.json({
      isAdmin: true,
      pinMode: pinConfig.mode === 'needs_setup' ? 'needs_setup' : pinConfig.mode === 'env' ? 'env' : 'db',
      unlocked,
      databaseConfigured: pinConfig.dbWritable,
      account: {
        email: authResult.decoded.email ?? null,
        name: authResult.decoded.name ?? null,
      },
    });
  } catch (error) {
    console.error('Admin session GET error:', error);
    return NextResponse.json(
      { isAdmin: false, error: 'Gagal memeriksa status sesi admin.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authResult = await resolveAdminFromRequest(req);
  if (!authResult.ok) {
    return NextResponse.json(
      { unlocked: false, error: authResult.error },
      { status: authResult.status }
    );
  }

  const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rateKey = `${authResult.decoded.uid}:${clientIp}`;
  const rateState = checkPinRateLimit(rateKey);
  if (!rateState.allowed) {
    return NextResponse.json(
      {
        unlocked: false,
        error: `Terlalu banyak percobaan PIN salah. Silakan coba lagi dalam ${rateState.retryAfterMinutes} menit.`,
      },
      { status: 429 }
    );
  }

  let body: { action?: unknown; pin?: unknown };
  try {
    body = (await req.json()) as { action?: unknown; pin?: unknown };
  } catch {
    return NextResponse.json(
      { unlocked: false, error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const action = body.action === 'setup' ? 'setup' : 'verify';

  try {
    const pinConfig = await resolvePinConfiguration();

    if (action === 'setup') {
      if (pinConfig.mode !== 'needs_setup') {
        return NextResponse.json(
          {
            unlocked: false,
            error: 'PIN Admin sudah dikonfigurasi. Silakan masukkan PIN Admin Anda untuk membuka panel.',
          },
          { status: 409 }
        );
      }

      const validation = validatePinFormat(body.pin);
      if (!validation.ok) {
        return NextResponse.json(
          { unlocked: false, error: validation.error },
          { status: 400 }
        );
      }

      const hashed = hashAdminPin(validation.pin);
      let claimed = false;
      if (pinConfig.dbWritable) {
        try {
          claimed = await claimAdminPinHashIfEmpty(hashed);
        } catch {
          claimed = claimInMemoryFallbackPinHashIfEmpty(hashed);
        }
      } else {
        claimed = claimInMemoryFallbackPinHashIfEmpty(hashed);
      }

      if (!claimed) {
        return NextResponse.json(
          {
            unlocked: false,
            error: 'PIN Admin baru saja diklaim. Silakan masukkan PIN Admin untuk masuk.',
          },
          { status: 409 }
        );
      }

      clearFailedPinAttempts(rateKey);
      const unlockToken = issueAdminUnlockToken(
        authResult.decoded.uid,
        authResult.decoded.email ?? ''
      );

      return NextResponse.json({
        unlocked: true,
        unlockToken,
        pinMode: pinConfig.dbWritable ? 'db' : 'memory',
      });
    }

    // Verify existing PIN
    if (pinConfig.mode === 'needs_setup') {
      return NextResponse.json(
        {
          unlocked: false,
          error: 'PIN Admin belum dibuat. Silakan buat PIN Admin pertama kali terlebih dahulu.',
        },
        { status: 400 }
      );
    }

    if (typeof body.pin !== 'string' || !body.pin.trim()) {
      return NextResponse.json(
        { unlocked: false, error: 'Masukkan PIN Admin terlebih dahulu.' },
        { status: 400 }
      );
    }

    const candidatePin = body.pin.trim();
    const matches =
      pinConfig.mode === 'env'
        ? verifyConfiguredEnvPin(candidatePin)
        : Boolean(pinConfig.hash && verifyAdminPinHash(candidatePin, pinConfig.hash));

    if (!matches) {
      const remaining = recordFailedPinAttempt(rateKey);
      if (remaining === 0) {
        return NextResponse.json(
          {
            unlocked: false,
            error: 'PIN salah 5 kali. Akses PIN dikunci sementara selama 15 menit.',
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          unlocked: false,
          error: `PIN Admin tidak sesuai. Sisa percobaan: ${remaining} kali.`,
        },
        { status: 401 }
      );
    }

    clearFailedPinAttempts(rateKey);
    const unlockToken = issueAdminUnlockToken(
      authResult.decoded.uid,
      authResult.decoded.email ?? ''
    );

    return NextResponse.json({
      unlocked: true,
      unlockToken,
      pinMode: pinConfig.mode === 'env' ? 'env' : 'db',
    });
  } catch (error) {
    console.error('Admin session POST error:', error);
    return NextResponse.json(
      { unlocked: false, error: 'Gagal memverifikasi PIN Admin pada server.' },
      { status: 500 }
    );
  }
}
