import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { upsertDeviceActivity } from '@/db/repository';
import { authenticateRequest } from '@/lib/auth-server';
import {
  isBotUserAgent,
  isValidDeviceId,
  parseUserAgentSummary,
  sanitizeGeoLabel,
  sanitizeTimezoneName,
} from '@/lib/device-parser';

declare global {
  var _ilhamTelemetryRate: Map<string, { count: number; resetAt: number }> | undefined;
}

function isRateLimited(key: string): boolean {
  if (!global._ilhamTelemetryRate) {
    global._ilhamTelemetryRate = new Map();
  }
  const now = Date.now();
  const existing = global._ilhamTelemetryRate.get(key);
  if (!existing || existing.resetAt <= now) {
    global._ilhamTelemetryRate.set(key, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  existing.count += 1;
  global._ilhamTelemetryRate.set(key, existing);
  return existing.count > 60;
}

export async function POST(req: NextRequest) {
  let body: {
    deviceId?: unknown;
    eventType?: unknown;
    screenWidth?: unknown;
    timezone?: unknown;
    isAutomated?: unknown;
  };

  try {
    body = (await req.json()) as {
      deviceId?: unknown;
      eventType?: unknown;
      screenWidth?: unknown;
      timezone?: unknown;
      isAutomated?: unknown;
    };
  } catch {
    return NextResponse.json({ error: 'Format payload tidak valid.' }, { status: 400 });
  }

  if (!isValidDeviceId(body.deviceId)) {
    return NextResponse.json({ error: 'Device ID tidak valid.' }, { status: 400 });
  }

  const userAgent = req.headers.get('user-agent');
  if (isBotUserAgent(userAgent, body.isAutomated === true)) {
    return NextResponse.json({ tracked: false, reason: 'bot_filtered' });
  }

  const eventType: 'visit' | 'message' = body.eventType === 'message' ? 'message' : 'visit';
  const screenWidth =
    typeof body.screenWidth === 'number' && Number.isFinite(body.screenWidth)
      ? Math.round(body.screenWidth)
      : null;

  const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (isRateLimited(`${clientIp}:${body.deviceId}`)) {
    return NextResponse.json({ tracked: false, rateLimited: true }, { status: 429 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ tracked: false, reason: 'database_unconfigured' });
  }

  try {
    const auth = await authenticateRequest(req).catch(() => null);
    const summary = parseUserAgentSummary(userAgent, screenWidth);
    const country = sanitizeGeoLabel(req.headers.get('x-vercel-ip-country'), 16);
    const timezone = sanitizeTimezoneName(body.timezone);

    await upsertDeviceActivity({
      deviceId: body.deviceId.trim(),
      userId: auth?.dbUser.id ?? null,
      deviceType: summary.deviceType,
      osName: summary.osName,
      browserName: summary.browserName,
      deviceLabel: summary.deviceLabel,
      userAgent,
      country,
      timezone,
      eventType,
    });

    return NextResponse.json({
      tracked: true,
      signedIn: Boolean(auth?.dbUser),
    });
  } catch (error) {
    console.warn('Device telemetry skipped (database unavailable):', error);
    return NextResponse.json({ tracked: false, reason: 'database_unavailable' });
  }
}
