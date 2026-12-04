import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminChartsData,
  computeCombinedVisitorCount,
  normalizeAdminTimeRange,
} from './admin-analytics';

test('computeCombinedVisitorCount combines signed-in accounts (per account) and guest devices (per device)', () => {
  assert.equal(
    computeCombinedVisitorCount({ signedInAccountsCount: 2, guestDevicesCount: 1 }),
    3
  );
  assert.equal(
    computeCombinedVisitorCount({ signedInAccountsCount: 0, guestDevicesCount: 0 }),
    0
  );
});

test('buildAdminChartsData aggregates visits, chats, and unique visitors accurately for 7d and today ranges', () => {
  const now = new Date('2026-12-04T12:00:00.000Z');
  const deviceCat = new Map<string, string>([
    ['dev_1', 'Mobile'],
    ['dev_2', 'Desktop'],
  ]);

  const events = [
    // Account 1 visits & chats on 2 different devices -> counts as 1 signed-in visitor!
    {
      eventType: 'visit' as const,
      createdAt: new Date('2026-12-04T03:00:00.000Z'),
      userId: 10,
      deviceId: 'dev_1',
      deviceType: 'Mobile',
    },
    {
      eventType: 'chat' as const,
      createdAt: new Date('2026-12-04T03:15:00.000Z'),
      userId: 10,
      deviceId: 'dev_2',
      deviceType: 'Desktop',
    },
    // Guest visits & chats -> counts as 1 guest visitor
    {
      eventType: 'visit' as const,
      createdAt: new Date('2026-12-03T06:00:00.000Z'),
      userId: null,
      deviceId: 'dev_guest_a',
      deviceType: 'Mobile',
    },
    // Old event outside 7d
    {
      eventType: 'chat' as const,
      createdAt: new Date('2026-11-01T06:00:00.000Z'),
      userId: 11,
      deviceId: null,
      deviceType: null,
    },
  ];

  const chart7d = buildAdminChartsData({
    events,
    deviceCategoryById: deviceCat,
    range: '7d',
    now,
    tzOffsetMinutes: -420,
  });

  assert.equal(chart7d.series.length, 7);
  assert.equal(chart7d.totalVisitsInRange, 2);
  assert.equal(chart7d.totalChatsInRange, 1);
  assert.equal(chart7d.uniqueVisitorsInRange, 2); // 1 signed-in account + 1 guest device
  assert.equal(chart7d.authBreakdown[0].value, 1);
  assert.equal(chart7d.authBreakdown[1].value, 1);

  const chartAll = buildAdminChartsData({
    events,
    deviceCategoryById: deviceCat,
    range: 'all',
    now,
    tzOffsetMinutes: -420,
  });

  assert.equal(chartAll.totalVisitsInRange, 2);
  assert.equal(chartAll.totalChatsInRange, 2);
  assert.equal(chartAll.uniqueVisitorsInRange, 3); // 2 signed-in accounts + 1 guest device
  assert.equal(normalizeAdminTimeRange('invalid'), '7d');
});
