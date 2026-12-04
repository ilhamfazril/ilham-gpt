import { NextRequest, NextResponse } from 'next/server';
import { isAdminIdentity, verifyAdminUnlockToken } from './admin-auth';
import { verifyFirebaseIdToken, type DecodedFirebaseIdToken } from './firebase-admin';

export async function verifyAdminUnlockedRequest(
  req: NextRequest
): Promise<
  | { ok: true; decoded: DecodedFirebaseIdToken }
  | { ok: false; response: NextResponse }
> {
  const authHeader = req.headers.get('authorization');
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';

  if (!bearerToken) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Autentikasi Google diperlukan.' },
        { status: 401 }
      ),
    };
  }

  let decoded: DecodedFirebaseIdToken;
  try {
    decoded = await verifyFirebaseIdToken(bearerToken);
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Token sesi Google tidak valid.' },
        { status: 401 }
      ),
    };
  }

  if (!isAdminIdentity(decoded)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Akses ditolak. Akun ini bukan administrator.' },
        { status: 403 }
      ),
    };
  }

  const unlockToken = req.headers.get('x-admin-unlock');
  if (!verifyAdminUnlockToken(unlockToken, decoded.uid, decoded.email ?? '')) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Verifikasi PIN Admin diperlukan sebelum mengakses data.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, decoded };
}
