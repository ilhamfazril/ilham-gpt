export type AdminTimeRange = 'today' | '7d' | '30d' | 'all';

export interface ActivityEventPoint {
  eventType: 'visit' | 'chat';
  createdAt: Date;
  userId: number | null;
  deviceId: string | null;
  deviceType: string | null;
}

export interface ActivityBucketPoint {
  key: string;
  label: string;
  visits: number;
  chats: number;
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface AdminChartsData {
  range: AdminTimeRange;
  rangeLabel: string;
  totalVisitsInRange: number;
  totalChatsInRange: number;
  uniqueVisitorsInRange: number;
  series: ActivityBucketPoint[];
  authBreakdown: DonutSlice[];
  deviceBreakdown: DonutSlice[];
}

export function normalizeAdminTimeRange(raw: string | null | undefined): AdminTimeRange {
  if (raw === 'today' || raw === '7d' || raw === '30d' || raw === 'all') {
    return raw;
  }
  return '7d';
}

export function clampTzOffsetMinutes(raw: number | null | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return -420; // Default WIB (UTC+7 => JS getTimezoneOffset = -420)
  }
  const rounded = Math.round(raw);
  if (rounded < -840 || rounded > 840) return -420;
  return rounded;
}

function toShiftedDate(utcDate: Date, tzOffsetMinutes: number): Date {
  // JS getTimezoneOffset() = UTC - local, so localMs = utcMs - tzOffsetMinutes * 60_000
  return new Date(utcDate.getTime() - tzOffsetMinutes * 60_000);
}

function formatYmdFromShifted(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayMonthShort(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

function formatMonthYearShort(ym: string): string {
  const [y, m] = ym.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idx = Math.max(0, Math.min(11, Number(m) - 1));
  return `${months[idx]} ${y.slice(-2)}`;
}

export function computeCombinedVisitorCount(params: {
  signedInAccountsCount: number;
  guestDevicesCount: number;
}): number {
  return Math.max(0, params.signedInAccountsCount) + Math.max(0, params.guestDevicesCount);
}

export function buildAdminChartsData(params: {
  events: ActivityEventPoint[];
  deviceCategoryById: Map<string, string>;
  range: AdminTimeRange;
  now?: Date;
  tzOffsetMinutes?: number;
}): AdminChartsData {
  const now = params.now ?? new Date();
  const tzOffset = clampTzOffsetMinutes(params.tzOffsetMinutes);
  const shiftedNow = toShiftedDate(now, tzOffset);
  const todayYmd = formatYmdFromShifted(shiftedNow);

  const rangeLabels: Record<AdminTimeRange, string> = {
    today: 'Hari Ini',
    '7d': '7 Hari Terakhir',
    '30d': '30 Hari Terakhir',
    all: 'Keseluruhan Waktu',
  };

  let minMs = 0;
  if (params.range === 'today') {
    const startOfTodayShifted = Date.UTC(
      shiftedNow.getUTCFullYear(),
      shiftedNow.getUTCMonth(),
      shiftedNow.getUTCDate(),
      0,
      0,
      0,
      0
    );
    minMs = startOfTodayShifted + tzOffset * 60_000;
  } else if (params.range === '7d') {
    const startShifted = Date.UTC(
      shiftedNow.getUTCFullYear(),
      shiftedNow.getUTCMonth(),
      shiftedNow.getUTCDate() - 6,
      0,
      0,
      0,
      0
    );
    minMs = startShifted + tzOffset * 60_000;
  } else if (params.range === '30d') {
    const startShifted = Date.UTC(
      shiftedNow.getUTCFullYear(),
      shiftedNow.getUTCMonth(),
      shiftedNow.getUTCDate() - 29,
      0,
      0,
      0,
      0
    );
    minMs = startShifted + tzOffset * 60_000;
  }

  const inRange = params.events.filter((ev) => {
    const ms = ev.createdAt.getTime();
    return Number.isFinite(ms) && ms >= minMs && ms <= now.getTime() + 60_000;
  });

  // Build time series buckets
  const bucketMap = new Map<string, ActivityBucketPoint>();

  if (params.range === 'today') {
    // 12 two-hour slots across the day (00:00..22:00) for clean readability on desktop & mobile
    for (let h = 0; h < 24; h += 2) {
      const key = String(h).padStart(2, '0');
      bucketMap.set(key, {
        key,
        label: `${key}:00`,
        visits: 0,
        chats: 0,
      });
    }
    for (const ev of inRange) {
      const shifted = toShiftedDate(ev.createdAt, tzOffset);
      if (formatYmdFromShifted(shifted) !== todayYmd) continue;
      const slotHour = Math.floor(shifted.getUTCHours() / 2) * 2;
      const key = String(slotHour).padStart(2, '0');
      const bucket = bucketMap.get(key);
      if (bucket) {
        if (ev.eventType === 'visit') bucket.visits += 1;
        else bucket.chats += 1;
      }
    }
  } else if (params.range === '7d' || params.range === '30d') {
    const totalDays = params.range === '7d' ? 7 : 30;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(
        Date.UTC(
          shiftedNow.getUTCFullYear(),
          shiftedNow.getUTCMonth(),
          shiftedNow.getUTCDate() - i
        )
      );
      const key = formatYmdFromShifted(d);
      bucketMap.set(key, {
        key,
        label: formatDayMonthShort(d),
        visits: 0,
        chats: 0,
      });
    }
    for (const ev of inRange) {
      const shifted = toShiftedDate(ev.createdAt, tzOffset);
      const key = formatYmdFromShifted(shifted);
      const bucket = bucketMap.get(key);
      if (bucket) {
        if (ev.eventType === 'visit') bucket.visits += 1;
        else bucket.chats += 1;
      }
    }
  } else {
    // 'all': group by day if span <= 45 days, else by month
    let earliestMs = now.getTime();
    for (const ev of inRange) {
      if (ev.createdAt.getTime() < earliestMs) earliestMs = ev.createdAt.getTime();
    }
    const spanDays = Math.max(1, Math.ceil((now.getTime() - earliestMs) / 86_400_000));

    if (spanDays <= 45) {
      const daysCount = Math.min(45, Math.max(7, spanDays + 1));
      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date(
          Date.UTC(
            shiftedNow.getUTCFullYear(),
            shiftedNow.getUTCMonth(),
            shiftedNow.getUTCDate() - i
          )
        );
        const key = formatYmdFromShifted(d);
        bucketMap.set(key, {
          key,
          label: formatDayMonthShort(d),
          visits: 0,
          chats: 0,
        });
      }
      for (const ev of inRange) {
        const shifted = toShiftedDate(ev.createdAt, tzOffset);
        const key = formatYmdFromShifted(shifted);
        const bucket = bucketMap.get(key);
        if (bucket) {
          if (ev.eventType === 'visit') bucket.visits += 1;
          else bucket.chats += 1;
        }
      }
    } else {
      const sorted = [...inRange].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      for (const ev of sorted) {
        const shifted = toShiftedDate(ev.createdAt, tzOffset);
        const ym = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
        let bucket = bucketMap.get(ym);
        if (!bucket) {
          bucket = {
            key: ym,
            label: formatMonthYearShort(ym),
            visits: 0,
            chats: 0,
          };
          bucketMap.set(ym, bucket);
        }
        if (ev.eventType === 'visit') bucket.visits += 1;
        else bucket.chats += 1;
      }
    }
  }

  // Unique visitors in range (per signed-in account + per guest device)
  const signedInAccounts = new Set<number>();
  const guestDevices = new Set<string>();
  const deviceCategories = new Map<string, string>();

  let totalVisitsInRange = 0;
  let totalChatsInRange = 0;

  for (const ev of inRange) {
    if (ev.eventType === 'visit') totalVisitsInRange += 1;
    else totalChatsInRange += 1;

    if (ev.userId != null) {
      signedInAccounts.add(ev.userId);
    } else if (ev.deviceId) {
      guestDevices.add(ev.deviceId);
    }

    const actorKey =
      ev.userId != null
        ? `u_${ev.userId}`
        : ev.deviceId
          ? `d_${ev.deviceId}`
          : null;

    if (actorKey) {
      const resolvedCategory =
        ev.deviceType ||
        (ev.deviceId ? params.deviceCategoryById.get(ev.deviceId) : undefined) ||
        'Desktop';
      if (!deviceCategories.has(actorKey) || resolvedCategory !== 'Desktop') {
        deviceCategories.set(actorKey, resolvedCategory);
      }
    }
  }

  let mobileCount = 0;
  let desktopCount = 0;
  let tabletCount = 0;
  for (const cat of deviceCategories.values()) {
    if (cat === 'Mobile') mobileCount += 1;
    else if (cat === 'Tablet') tabletCount += 1;
    else desktopCount += 1;
  }

  return {
    range: params.range,
    rangeLabel: rangeLabels[params.range],
    totalVisitsInRange,
    totalChatsInRange,
    uniqueVisitorsInRange: signedInAccounts.size + guestDevices.size,
    series: Array.from(bucketMap.values()),
    authBreakdown: [
      {
        id: 'signed_in',
        label: 'Akun Google Masuk',
        value: signedInAccounts.size,
        color: '#1a73e8',
      },
      {
        id: 'guest',
        label: 'Pengunjung Belum Masuk',
        value: guestDevices.size,
        color: '#f59e0b',
      },
    ],
    deviceBreakdown: [
      {
        id: 'Mobile',
        label: 'HP / Mobile',
        value: mobileCount,
        color: '#10b981',
      },
      {
        id: 'Desktop',
        label: 'Komputer / Desktop',
        value: desktopCount,
        color: '#1a73e8',
      },
      {
        id: 'Tablet',
        label: 'Tablet',
        value: tabletCount,
        color: '#6366f1',
      },
    ],
  };
}
