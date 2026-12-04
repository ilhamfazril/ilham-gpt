import { and, desc, eq, sql } from 'drizzle-orm';
import { ensureDatabaseSchema, getDb } from './index.ts';
import {
  adminSettings,
  connectors,
  conversations,
  datasets,
  deviceSessions,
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
  city?: string | null;
  country?: string | null;
  eventType: 'visit' | 'message';
}) {
  await ensureDatabaseSchema();
  const visitInc = params.eventType === 'visit' ? 1 : 0;
  const msgInc = params.eventType === 'message' ? 1 : 0;
  const now = new Date();

  const [saved] = await getDb()
    .insert(deviceSessions)
    .values({
      deviceId: params.deviceId,
      userId: params.userId ?? null,
      deviceType: params.deviceType,
      osName: params.osName,
      browserName: params.browserName,
      deviceLabel: params.deviceLabel,
      userAgent: params.userAgent ? params.userAgent.slice(0, 400) : null,
      city: params.city ?? null,
      country: params.country ?? null,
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
        city: params.city ? params.city : sql`${deviceSessions.city}`,
        country: params.country ? params.country : sql`${deviceSessions.country}`,
        visitCount: sql`${deviceSessions.visitCount} + ${visitInc}`,
        messageCount: sql`${deviceSessions.messageCount} + ${msgInc}`,
        lastSeenAt: now,
      },
    })
    .returning();

  return saved;
}

export interface AdminDeviceRow {
  id: number;
  deviceId: string;
  deviceType: string;
  osName: string;
  browserName: string;
  deviceLabel: string;
  city: string | null;
  country: string | null;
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
  totalVisits: number;
  totalMessages: number;
  lastSeenAt: string | null;
}

export async function getAdminDeviceAnalytics() {
  await ensureDatabaseSchema();
  const db = getDb();

  const rows = await db
    .select({
      id: deviceSessions.id,
      deviceId: deviceSessions.deviceId,
      deviceType: deviceSessions.deviceType,
      osName: deviceSessions.osName,
      browserName: deviceSessions.browserName,
      deviceLabel: deviceSessions.deviceLabel,
      city: deviceSessions.city,
      country: deviceSessions.country,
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
    .orderBy(desc(deviceSessions.lastSeenAt));

  const userRows = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      photoUrl: users.photoUrl,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  const nowMs = Date.now();
  const dayAgoMs = nowMs - 24 * 60 * 60 * 1000;

  let signedInDevices = 0;
  let guestDevices = 0;
  let totalVisits = 0;
  let totalMessages = 0;
  let active24hDevices = 0;

  const accountStats = new Map<
    number,
    { deviceCount: number; totalVisits: number; totalMessages: number; lastSeenAt: Date | null }
  >();

  const devices: AdminDeviceRow[] = rows.map((r) => {
    const isSignedIn = Boolean(r.userId && r.userEmail);
    if (isSignedIn) {
      signedInDevices += 1;
    } else {
      guestDevices += 1;
    }
    totalVisits += r.visitCount;
    totalMessages += r.messageCount;
    if (r.lastSeenAt.getTime() >= dayAgoMs) {
      active24hDevices += 1;
    }

    if (r.userId) {
      const existing = accountStats.get(r.userId) ?? {
        deviceCount: 0,
        totalVisits: 0,
        totalMessages: 0,
        lastSeenAt: null,
      };
      existing.deviceCount += 1;
      existing.totalVisits += r.visitCount;
      existing.totalMessages += r.messageCount;
      if (!existing.lastSeenAt || r.lastSeenAt > existing.lastSeenAt) {
        existing.lastSeenAt = r.lastSeenAt;
      }
      accountStats.set(r.userId, existing);
    }

    return {
      id: r.id,
      deviceId: r.deviceId,
      deviceType: r.deviceType,
      osName: r.osName,
      browserName: r.browserName,
      deviceLabel: r.deviceLabel,
      city: r.city,
      country: r.country,
      visitCount: r.visitCount,
      messageCount: r.messageCount,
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

  const accounts: AdminAccountRow[] = userRows.map((u) => {
    const stat = accountStats.get(u.id);
    return {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      photoUrl: u.photoUrl,
      createdAt: u.createdAt.toISOString(),
      deviceCount: stat?.deviceCount ?? 0,
      totalVisits: stat?.totalVisits ?? 0,
      totalMessages: stat?.totalMessages ?? 0,
      lastSeenAt: stat?.lastSeenAt ? stat.lastSeenAt.toISOString() : null,
    };
  });

  return {
    summary: {
      totalDevices: devices.length,
      signedInDevices,
      guestDevices,
      totalVisits,
      totalMessages,
      registeredAccounts: accounts.length,
      active24hDevices,
    },
    topDevices,
    devices: devices.slice(0, 200),
    accounts,
  };
}

