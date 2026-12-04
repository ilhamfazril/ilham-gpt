import { and, desc, eq } from 'drizzle-orm';
import { ensureDatabaseSchema, getDb } from './index.ts';
import { connectors, conversations, datasets, messages, users } from './schema.ts';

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
