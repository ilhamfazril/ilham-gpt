import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { getAdminDeviceAnalytics } from '@/db/repository';
import {
  buildAdminChartsData,
  clampTzOffsetMinutes,
  normalizeAdminTimeRange,
  type AdminTimeRange,
} from '@/lib/admin-analytics';
import { isAdminIdentity, verifyAdminUnlockToken } from '@/lib/admin-auth';
import { verifyFirebaseIdToken, type DecodedFirebaseIdToken } from '@/lib/firebase-admin';

function buildEmptyOverview(range: AdminTimeRange, tzOffsetMinutes: number) {
  return {
    databaseConfigured: false,
    summary: {
      totalVisitors: 0,
      totalVisits: 0,
      signedInAccountsCount: 0,
      signedInDevices: 0,
      guestDevices: 0,
      totalMessages: 0,
      totalDevices: 0,
    },
    charts: buildAdminChartsData({
      events: [],
      deviceCategoryById: new Map(),
      range,
      tzOffsetMinutes,
    }),
    topDevices: [],
    devices: [],
    accounts: [],
  };
}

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

  const range = normalizeAdminTimeRange(req.nextUrl.searchParams.get('range'));
  const tzOffsetParam = req.nextUrl.searchParams.get('tzOffset');
  const tzOffsetMinutes = clampTzOffsetMinutes(
    tzOffsetParam !== null ? Number(tzOffsetParam) : undefined
  );

  if (!isDatabaseConfigured()) {
    return NextResponse.json(buildEmptyOverview(range, tzOffsetMinutes));
  }

  try {
    const analytics = await getAdminDeviceAnalytics({ range, tzOffsetMinutes });
    return NextResponse.json({
      databaseConfigured: true,
      ...analytics,
    });
  } catch (error) {
    console.warn('Admin overview DB unavailable fallback:', error);
    return NextResponse.json(buildEmptyOverview(range, tzOffsetMinutes));
  }
}
