import { and, asc, desc, eq, sql } from 'drizzle-orm';
import {
  buildAdminChartsData,
  computeCombinedVisitorCount,
  type ActivityEventPoint,
  type AdminTimeRange,
} from '../lib/admin-analytics.ts';
import {
  buildCountryTimezoneLocation,
  isBotUserAgent,
} from '../lib/device-parser.ts';
import {
  getDefaultKnowledgeSeeds,
  normalizeKnowledgeCategory,
  type KnowledgeEntryRecord,
  type KnowledgeInputPayload,
} from '../lib/knowledge-brain.ts';
import { ensureDatabaseSchema, getDb } from './index.ts';
import {
  activityEvents,
  adminSettings,
  connectors,
  conversations,
  datasets,
  deviceSessions,
  knowledgeEntries,
  messages,
  users,
} from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
) {
  try {
    await ensureDatabaseSchema();
    const result = await getDb().insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          photoUrl: photoUrl ?? null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database error in getOrCreateUser:', error);
    throw new Error('Gagal menyinkronkan akun pengguna.', { cause: error });
  }
}

export async function listUserConversations(userId: number) {
  try {
    return await getDb().select()
      .from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.updatedAt));
  } catch (error) {
    console.error('Database error in listUserConversations:', error);
    throw new Error('Gagal memuat daftar percakapan.', { cause: error });
  }
}

export async function createUserConversation(userId: number, title: string, mode: string) {
  try {
    const [created] = await getDb().insert(conversations)
      .values({
        userId,
        title: title.slice(0, 120) || 'Percakapan Baru',
        mode,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in createUserConversation:', error);
    throw new Error('Gagal membuat percakapan baru.', { cause: error });
  }
}

export async function getUserConversationMessages(userId: number, conversationId: number) {
  try {
    const [conv] = await getDb().select()
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));

    if (!conv) return null;

    const msgs = await getDb().select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt, messages.id);

    const linkedDatasets = await getDb().select()
      .from(datasets)
      .where(and(eq(datasets.conversationId, conversationId), eq(datasets.userId, userId)))
      .orderBy(desc(datasets.createdAt));

    return { conversation: conv, messages: msgs, dataset: linkedDatasets[0] ?? null };
  } catch (error) {
    console.error('Database error in getUserConversationMessages:', error);
    throw new Error('Gagal memuat riwayat pesan.', { cause: error });
  }
}

export async function appendConversationMessages(
  userId: number,
  conversationId: number,
  entries: Array<{
    role: 'user' | 'assistant';
    content: string;
    sourcesJson?: string | null;
    canvasJson?: string | null;
    attachmentJson?: string | null;
  }>
) {
  try {
    const [conv] = await getDb().select()
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));

    if (!conv) {
      return null;
    }

    const inserted = await getDb().insert(messages)
      .values(
        entries.map((e) => ({
          conversationId,
          role: e.role,
          content: e.content,
          sourcesJson: e.sourcesJson ?? null,
          canvasJson: e.canvasJson ?? null,
          attachmentJson: e.attachmentJson ?? null,
        }))
      )
      .returning();

    await getDb().update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, conversationId));

    return inserted;
  } catch (error) {
    console.error('Database error in appendConversationMessages:', error);
    throw new Error('Gagal menyimpan pesan percakapan.', { cause: error });
  }
}

export async function deleteUserConversation(userId: number, conversationId: number) {
  try {
    const deleted = await getDb().delete(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database error in deleteUserConversation:', error);
    throw new Error('Gagal menghapus percakapan.', { cause: error });
  }
}

export async function listUserDatasets(userId: number) {
  try {
    return await getDb().select()
      .from(datasets)
      .where(eq(datasets.userId, userId))
      .orderBy(desc(datasets.createdAt));
  } catch (error) {
    console.error('Database error in listUserDatasets:', error);
    throw new Error('Gagal memuat daftar dataset.', { cause: error });
  }
}

export async function saveUserDataset(params: {
  userId: number;
  conversationId?: number | null;
  name: string;
  rowCount: number;
  columnsJson: string;
  summaryJson: string;
  sampleRowsJson: string;
}) {
  try {
    const [created] = await getDb().insert(datasets)
      .values({
        userId: params.userId,
        conversationId: params.conversationId ?? null,
        name: params.name,
        rowCount: params.rowCount,
        columnsJson: params.columnsJson,
        summaryJson: params.summaryJson,
        sampleRowsJson: params.sampleRowsJson,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in saveUserDataset:', error);
    throw new Error('Gagal menyimpan dataset ke database.', { cause: error });
  }
}

export async function listUserConnectors(userId: number) {
  try {
    return await getDb().select()
      .from(connectors)
      .where(eq(connectors.userId, userId))
      .orderBy(desc(connectors.createdAt));
  } catch (error) {
    console.error('Database error in listUserConnectors:', error);
    throw new Error('Gagal memuat daftar konektor.', { cause: error });
  }
}

export async function createUserConnector(params: {
  userId: number;
  name: string;
  type: 'rest_api' | 'webhook';
  endpointUrl: string;
  lastStatus?: string | null;
}) {
  try {
    const [created] = await getDb().insert(connectors)
      .values({
        userId: params.userId,
        name: params.name,
        type: params.type,
        endpointUrl: params.endpointUrl,
        lastStatus: params.lastStatus ?? null,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in createUserConnector:', error);
    throw new Error('Gagal menyimpan konektor baru.', { cause: error });
  }
}

export async function deleteUserConnector(userId: number, connectorId: number) {
  try {
    const deleted = await getDb().delete(connectors)
      .where(and(eq(connectors.id, connectorId), eq(connectors.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database error in deleteUserConnector:', error);
    throw new Error('Gagal menghapus konektor.', { cause: error });
  }
}

const ADMIN_PIN_SETTING_KEY = 'admin_pin_hash';

export async function getAdminPinHash(): Promise<string | null> {
  await ensureDatabaseSchema();
  const rows = await getDb()
    .select({ value: adminSettings.value })
    .from(adminSettings)
    .where(eq(adminSettings.key, ADMIN_PIN_SETTING_KEY))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function claimAdminPinHashIfEmpty(hash: string): Promise<boolean> {
  await ensureDatabaseSchema();
  const inserted = await getDb()
    .insert(adminSettings)
    .values({
      key: ADMIN_PIN_SETTING_KEY,
      value: hash,
      updatedAt: new Date(),
    })
    .onConflictDoNothing({ target: adminSettings.key })
    .returning({ id: adminSettings.id });
  return inserted.length > 0;
}

export async function upsertDeviceActivity(params: {
  deviceId: string;
  userId?: number | null;
  deviceType: string;
  osName: string;
  browserName: string;
  deviceLabel: string;
  userAgent?: string | null;
  country?: string | null;
  timezone?: string | null;
  eventType: 'visit' | 'message';
}) {
  await ensureDatabaseSchema();
  const visitInc = params.eventType === 'visit' ? 1 : 0;
  const msgInc = params.eventType === 'message' ? 1 : 0;
  const now = new Date();
  const db = getDb();

  const [saved] = await db
    .insert(deviceSessions)
    .values({
      deviceId: params.deviceId,
      userId: params.userId ?? null,
      deviceType: params.deviceType,
      osName: params.osName,
      browserName: params.browserName,
      deviceLabel: params.deviceLabel,
      userAgent: params.userAgent ? params.userAgent.slice(0, 400) : null,
      city: null,
      country: params.country ?? null,
      timezone: params.timezone ?? null,
      visitCount: visitInc > 0 ? 1 : 1,
      messageCount: msgInc,
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: deviceSessions.deviceId,
      set: {
        userId:
          params.userId != null
            ? params.userId
            : sql`${deviceSessions.userId}`,
        deviceType: params.deviceType,
        osName: params.osName,
        browserName: params.browserName,
        deviceLabel: params.deviceLabel,
        userAgent: params.userAgent
          ? params.userAgent.slice(0, 400)
          : sql`${deviceSessions.userAgent}`,
        country: params.country ? params.country : sql`${deviceSessions.country}`,
        timezone: params.timezone ? params.timezone : sql`${deviceSessions.timezone}`,
        visitCount: sql`${deviceSessions.visitCount} + ${visitInc}`,
        messageCount: sql`${deviceSessions.messageCount} + ${msgInc}`,
        lastSeenAt: now,
      },
    })
    .returning();

  await db.insert(activityEvents).values({
    deviceId: params.deviceId,
    userId: params.userId ?? saved.userId ?? null,
    eventType: params.eventType === 'message' ? 'chat' : 'visit',
    deviceType: params.deviceType,
    createdAt: now,
  });

  return saved;
}

export interface AdminDeviceRow {
  id: number;
  deviceId: string;
  deviceType: string;
  osName: string;
  browserName: string;
  deviceLabel: string;
  locationLabel: string;
  country: string | null;
  timezone: string | null;
  visitCount: number;
  messageCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  isSignedIn: boolean;
  user: {
    id: number;
    email: string;
    displayName: string | null;
    photoUrl: string | null;
  } | null;
}

export interface AdminAccountRow {
  id: number;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  createdAt: string;
  deviceCount: number;
  hasInferredHistoricalDevice: boolean;
  totalVisits: number;
  totalMessages: number;
  lastSeenAt: string | null;
}

export async function getAdminDeviceAnalytics(options?: {
  range?: AdminTimeRange;
  tzOffsetMinutes?: number;
}) {
  await ensureDatabaseSchema();
  const db = getDb();
  const range: AdminTimeRange = options?.range ?? '7d';

  const [sessionRows, userRows, dbUserMsgRows, eventRows] = await Promise.all([
    db
      .select({
        id: deviceSessions.id,
        deviceId: deviceSessions.deviceId,
        deviceType: deviceSessions.deviceType,
        osName: deviceSessions.osName,
        browserName: deviceSessions.browserName,
        deviceLabel: deviceSessions.deviceLabel,
        userAgent: deviceSessions.userAgent,
        country: deviceSessions.country,
        timezone: deviceSessions.timezone,
        visitCount: deviceSessions.visitCount,
        messageCount: deviceSessions.messageCount,
        firstSeenAt: deviceSessions.firstSeenAt,
        lastSeenAt: deviceSessions.lastSeenAt,
        userId: users.id,
        userEmail: users.email,
        userDisplayName: users.displayName,
        userPhotoUrl: users.photoUrl,
      })
      .from(deviceSessions)
      .leftJoin(users, eq(deviceSessions.userId, users.id))
      .orderBy(desc(deviceSessions.lastSeenAt)),
    db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        photoUrl: users.photoUrl,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt)),
    db
      .select({
        userId: conversations.userId,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(eq(messages.role, 'user'))
      .orderBy(asc(messages.createdAt)),
    db
      .select({
        deviceId: activityEvents.deviceId,
        userId: activityEvents.userId,
        eventType: activityEvents.eventType,
        deviceType: activityEvents.deviceType,
        createdAt: activityEvents.createdAt,
      })
      .from(activityEvents)
      .orderBy(asc(activityEvents.createdAt)),
  ]);

  // Separate human browsers from automated crawlers/headless runners
  const botDeviceIds = new Set<string>();
  const humanSessionRows = sessionRows.filter((r) => {
    if (isBotUserAgent(r.userAgent)) {
      botDeviceIds.add(r.deviceId);
      return false;
    }
    return true;
  });

  // Track earliest timestamp of new activity_events ('chat') so historical messages are merged cleanly without double-counting
  let earliestLoggedChatMs: number | null = null;
  for (const ev of eventRows) {
    if (ev.deviceId && botDeviceIds.has(ev.deviceId)) continue;
    if (ev.eventType === 'chat') {
      const ms = ev.createdAt.getTime();
      if (earliestLoggedChatMs === null || ms < earliestLoggedChatMs) {
        earliestLoggedChatMs = ms;
      }
    }
  }

  // Real persisted user chats per Google account (no message content read)
  const dbMessageCountByUser = new Map<number, number>();
  const historicalMessageCountByUser = new Map<number, number>();
  const latestDbMessageAtByUser = new Map<number, Date>();
  const historicalChatEvents: ActivityEventPoint[] = [];

  for (const m of dbUserMsgRows) {
    dbMessageCountByUser.set(m.userId, (dbMessageCountByUser.get(m.userId) ?? 0) + 1);
    const existingLatest = latestDbMessageAtByUser.get(m.userId);
    if (!existingLatest || m.createdAt > existingLatest) {
      latestDbMessageAtByUser.set(m.userId, m.createdAt);
    }

    const msgMs = m.createdAt.getTime();
    if (earliestLoggedChatMs === null || msgMs < earliestLoggedChatMs) {
      historicalMessageCountByUser.set(
        m.userId,
        (historicalMessageCountByUser.get(m.userId) ?? 0) + 1
      );
      historicalChatEvents.push({
        eventType: 'chat',
        createdAt: m.createdAt,
        userId: m.userId,
        deviceId: null,
        deviceType: null,
      });
    }
  }

  // Logged telemetry events (excluding bots)
  const loggedChatCountByUser = new Map<number, number>();
  const loggedVisitCountTotal = { value: 0 };
  const timelineEvents: ActivityEventPoint[] = [...historicalChatEvents];

  for (const ev of eventRows) {
    if (ev.deviceId && botDeviceIds.has(ev.deviceId)) continue;
    const normalizedType: 'visit' | 'chat' = ev.eventType === 'chat' ? 'chat' : 'visit';
    if (normalizedType === 'visit') {
      loggedVisitCountTotal.value += 1;
    } else if (ev.userId != null) {
      loggedChatCountByUser.set(ev.userId, (loggedChatCountByUser.get(ev.userId) ?? 0) + 1);
    }
    timelineEvents.push({
      eventType: normalizedType,
      createdAt: ev.createdAt,
      userId: ev.userId ?? null,
      deviceId: ev.deviceId ?? null,
      deviceType: ev.deviceType ?? null,
    });
  }

  // Per-device aggregations across human sessions
  let signedInDevices = 0;
  let guestDevices = 0;
  let sessionVisitSum = 0;
  let guestMessageSum = 0;

  const deviceCategoryById = new Map<string, string>();
  const accountSessionStats = new Map<
    number,
    { deviceCount: number; totalVisits: number; totalLoggedChats: number; lastSeenAt: Date | null }
  >();

  for (const r of humanSessionRows) {
    deviceCategoryById.set(r.deviceId, r.deviceType);
    sessionVisitSum += r.visitCount;

    if (r.userId && r.userEmail) {
      signedInDevices += 1;
      const existing = accountSessionStats.get(r.userId) ?? {
        deviceCount: 0,
        totalVisits: 0,
        totalLoggedChats: 0,
        lastSeenAt: null,
      };
      existing.deviceCount += 1;
      existing.totalVisits += r.visitCount;
      existing.totalLoggedChats += r.messageCount;
      if (!existing.lastSeenAt || r.lastSeenAt > existing.lastSeenAt) {
        existing.lastSeenAt = r.lastSeenAt;
      }
      accountSessionStats.set(r.userId, existing);
    } else {
      guestDevices += 1;
      guestMessageSum += r.messageCount;
    }
  }

  const effectiveMessagesByUser = new Map<number, number>();
  let totalSignedInMessages = 0;

  const accounts: AdminAccountRow[] = userRows.map((u) => {
    const stat = accountSessionStats.get(u.id);
    const dbCount = dbMessageCountByUser.get(u.id) ?? 0;
    const histCount = historicalMessageCountByUser.get(u.id) ?? 0;
    const loggedCount = Math.max(
      loggedChatCountByUser.get(u.id) ?? 0,
      stat?.totalLoggedChats ?? 0
    );
    const totalMessages = Math.max(dbCount, histCount + loggedCount);
    effectiveMessagesByUser.set(u.id, totalMessages);
    totalSignedInMessages += totalMessages;

    const latestMsgAt = latestDbMessageAtByUser.get(u.id) ?? null;
    let lastSeen: Date | null = stat?.lastSeenAt ?? null;
    if (latestMsgAt && (!lastSeen || latestMsgAt > lastSeen)) {
      lastSeen = latestMsgAt;
    }

    const rawDeviceCount = stat?.deviceCount ?? 0;
    const hasInferredHistoricalDevice = rawDeviceCount === 0 && (totalMessages > 0 || latestMsgAt != null);
    const effectiveDeviceCount = hasInferredHistoricalDevice ? 1 : rawDeviceCount;

    return {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      photoUrl: u.photoUrl,
      createdAt: u.createdAt.toISOString(),
      deviceCount: effectiveDeviceCount,
      hasInferredHistoricalDevice,
      totalVisits: stat?.totalVisits ?? (hasInferredHistoricalDevice ? 1 : 0),
      totalMessages,
      lastSeenAt: lastSeen ? lastSeen.toISOString() : null,
    };
  });

  const devices: AdminDeviceRow[] = humanSessionRows.map((r) => {
    const isSignedIn = Boolean(r.userId && r.userEmail);
    const userDevicesCount = r.userId ? (accountSessionStats.get(r.userId)?.deviceCount ?? 0) : 0;
    const realSingleDeviceMsgCount =
      r.userId && userDevicesCount === 1
        ? Math.max(r.messageCount, effectiveMessagesByUser.get(r.userId) ?? 0)
        : r.messageCount;

    return {
      id: r.id,
      deviceId: r.deviceId,
      deviceType: r.deviceType,
      osName: r.osName,
      browserName: r.browserName,
      deviceLabel: r.deviceLabel,
      locationLabel: buildCountryTimezoneLocation(r.country, r.timezone),
      country: r.country,
      timezone: r.timezone,
      visitCount: r.visitCount,
      messageCount: realSingleDeviceMsgCount,
      firstSeenAt: r.firstSeenAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      isSignedIn,
      user:
        r.userId && r.userEmail
          ? {
              id: r.userId,
              email: r.userEmail,
              displayName: r.userDisplayName,
              photoUrl: r.userPhotoUrl,
            }
          : null,
    };
  });

  const topDevices = [...devices]
    .sort((a, b) => {
      if (b.messageCount !== a.messageCount) return b.messageCount - a.messageCount;
      if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
      return new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime();
    })
    .slice(0, 8);

  // Add 1 inferred visit for historical registered accounts created before device_sessions existed
  const historicalAccountsWithoutSession = accounts.filter((a) => a.hasInferredHistoricalDevice).length;
  const totalVisits = Math.max(sessionVisitSum, loggedVisitCountTotal.value) + historicalAccountsWithoutSession;
  const totalMessages = totalSignedInMessages + guestMessageSum;
  const totalVisitors = computeCombinedVisitorCount({
    signedInAccountsCount: accounts.length,
    guestDevicesCount: guestDevices,
  });

  const charts = buildAdminChartsData({
    events: timelineEvents,
    deviceCategoryById,
    range,
    tzOffsetMinutes: options?.tzOffsetMinutes,
  });

  return {
    summary: {
      totalVisitors,
      totalVisits,
      signedInAccountsCount: accounts.length,
      signedInDevices,
      guestDevices,
      totalMessages,
      totalDevices: devices.length,
    },
    charts,
    topDevices,
    devices: devices.slice(0, 200),
    accounts,
  };
}

function serializeKnowledgeRow(
  row: typeof knowledgeEntries.$inferSelect
): KnowledgeEntryRecord {
  return {
    id: row.id,
    title: row.title,
    keywords: row.keywords,
    content: row.content,
    category: normalizeKnowledgeCategory(row.category),
    isActive: row.isActive,
    isCore: row.isCore,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function ensureDefaultKnowledgeSeeded(): Promise<void> {
  const db = getDb();
  const [seededFlag] = await db
    .select()
    .from(adminSettings)
    .where(eq(adminSettings.key, 'knowledge_seeded_v1'));

  if (seededFlag) {
    return;
  }

  const [{ value: existingCount }] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(knowledgeEntries);

  if (existingCount === 0) {
    const seeds = getDefaultKnowledgeSeeds();
    if (seeds.length > 0) {
      await db.insert(knowledgeEntries).values(
        seeds.map((s) => ({
          title: s.title,
          keywords: s.keywords,
          content: s.content,
          category: s.category,
          isActive: s.isActive,
          isCore: s.isCore,
        }))
      );
    }
  }

  await db
    .insert(adminSettings)
    .values({
      key: 'knowledge_seeded_v1',
      value: '1',
    })
    .onConflictDoUpdate({
      target: adminSettings.key,
      set: {
        value: '1',
        updatedAt: new Date(),
      },
    });
}

export async function listKnowledgeEntries(options?: {
  activeOnly?: boolean;
}): Promise<KnowledgeEntryRecord[]> {
  await ensureDatabaseSchema();
  await ensureDefaultKnowledgeSeeded();

  const db = getDb();
  const rows = options?.activeOnly
    ? await db
        .select()
        .from(knowledgeEntries)
        .where(eq(knowledgeEntries.isActive, true))
        .orderBy(desc(knowledgeEntries.isCore), desc(knowledgeEntries.updatedAt), desc(knowledgeEntries.id))
    : await db
        .select()
        .from(knowledgeEntries)
        .orderBy(desc(knowledgeEntries.isCore), desc(knowledgeEntries.updatedAt), desc(knowledgeEntries.id));

  return rows.map(serializeKnowledgeRow);
}

export async function createKnowledgeEntry(
  input: KnowledgeInputPayload
): Promise<KnowledgeEntryRecord> {
  await ensureDatabaseSchema();
  await ensureDefaultKnowledgeSeeded();

  const [created] = await getDb()
    .insert(knowledgeEntries)
    .values({
      title: input.title,
      keywords: input.keywords,
      content: input.content,
      category: input.category,
      isActive: input.isActive,
      isCore: input.isCore,
    })
    .returning();

  return serializeKnowledgeRow(created);
}

export async function updateKnowledgeEntry(
  id: number,
  input: Partial<KnowledgeInputPayload>
): Promise<KnowledgeEntryRecord | null> {
  await ensureDatabaseSchema();

  const updateSet: Partial<typeof knowledgeEntries.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (typeof input.title === 'string') updateSet.title = input.title;
  if (typeof input.keywords === 'string') updateSet.keywords = input.keywords;
  if (typeof input.content === 'string') updateSet.content = input.content;
  if (typeof input.category === 'string') {
    updateSet.category = normalizeKnowledgeCategory(input.category);
  }
  if (typeof input.isActive === 'boolean') updateSet.isActive = input.isActive;
  if (typeof input.isCore === 'boolean') updateSet.isCore = input.isCore;

  const [updated] = await getDb()
    .update(knowledgeEntries)
    .set(updateSet)
    .where(eq(knowledgeEntries.id, id))
    .returning();

  return updated ? serializeKnowledgeRow(updated) : null;
}

export async function deleteKnowledgeEntry(id: number): Promise<boolean> {
  await ensureDatabaseSchema();
  const deleted = await getDb()
    .delete(knowledgeEntries)
    .where(eq(knowledgeEntries.id, id))
    .returning();
  return deleted.length > 0;
}



