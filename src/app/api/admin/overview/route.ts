import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { getAdminDeviceAnalytics } from '@/db/repository';
import { isAdminIdentity, verifyAdminUnlockToken } from '@/lib/admin-auth';
import { verifyFirebaseIdToken, type DecodedFirebaseIdToken } from '@/lib/firebase-admin';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';

  if (!bearerToken) {
    return NextResponse.json(
      { error: 'Autentikasi Google diperlukan.' },
      { status: 401 }
    );
  }

  let decoded: DecodedFirebaseIdToken;
  try {
    decoded = await verifyFirebaseIdToken(bearerToken);
  } catch {
    return NextResponse.json(
      { error: 'Token sesi Google tidak valid.' },
      { status: 401 }
    );
  }

  if (!isAdminIdentity(decoded)) {
    return NextResponse.json(
      { error: 'Akses ditolak. Akun ini bukan administrator.' },
      { status: 403 }
    );
  }

  const unlockToken = req.headers.get('x-admin-unlock');
  if (!verifyAdminUnlockToken(unlockToken, decoded.uid, decoded.email ?? '')) {
    return NextResponse.json(
      { error: 'Verifikasi PIN Admin diperlukan sebelum membuka data.' },
      { status: 403 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      databaseConfigured: false,
      summary: {
        totalDevices: 0,
        signedInDevices: 0,
        guestDevices: 0,
        totalVisits: 0,
        totalMessages: 0,
        registeredAccounts: 0,
        active24hDevices: 0,
      },
      topDevices: [],
      devices: [],
      accounts: [],
    });
  }

  try {
    const analytics = await getAdminDeviceAnalytics();
    return NextResponse.json({
      databaseConfigured: true,
      ...analytics,
    });
  } catch (error) {
    console.warn('Admin overview DB unavailable fallback:', error);
    return NextResponse.json({
      databaseConfigured: false,
      summary: {
        totalDevices: 0,
        signedInDevices: 0,
        guestDevices: 0,
        totalVisits: 0,
        totalMessages: 0,
        registeredAccounts: 0,
        active24hDevices: 0,
      },
      topDevices: [],
      devices: [],
      accounts: [],
    });
  }
}
