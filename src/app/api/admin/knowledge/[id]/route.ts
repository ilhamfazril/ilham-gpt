import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { deleteKnowledgeEntry, updateKnowledgeEntry } from '@/db/repository';
import { verifyAdminUnlockedRequest } from '@/lib/admin-guard';
import {
  normalizeKnowledgeCategory,
  type KnowledgeInputPayload,
} from '@/lib/knowledge-brain';

function parseEntryId(rawId: string): number | null {
  const parsed = Number(rawId);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminUnlockedRequest(req);
  if (!auth.ok) {
    return auth.response;
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database PostgreSQL belum tersambung di lingkungan ini.' },
      { status: 503 }
    );
  }

  const { id: rawId } = await context.params;
  const entryId = parseEntryId(rawId);
  if (!entryId) {
    return NextResponse.json({ error: 'ID entri tidak valid.' }, { status: 400 });
  }

  let rawBody: Record<string, unknown>;
  try {
    rawBody = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Format JSON tidak valid.' }, { status: 400 });
  }

  const patch: Partial<KnowledgeInputPayload> = {};
  if ('title' in rawBody) {
    const title = typeof rawBody.title === 'string' ? rawBody.title.trim() : '';
    if (title.length < 2 || title.length > 160) {
      return NextResponse.json(
        { error: 'Judul topik harus antara 2 sampai 160 karakter.' },
        { status: 400 }
      );
    }
    patch.title = title;
  }
  if ('keywords' in rawBody) {
    const keywords = typeof rawBody.keywords === 'string' ? rawBody.keywords.trim() : '';
    if (keywords.length > 400) {
      return NextResponse.json(
        { error: 'Kata kunci maksimal 400 karakter.' },
        { status: 400 }
      );
    }
    patch.keywords = keywords;
  }
  if ('content' in rawBody) {
    const content = typeof rawBody.content === 'string' ? rawBody.content.trim() : '';
    if (content.length < 5 || content.length > 6000) {
      return NextResponse.json(
        { error: 'Isi fakta / jawaban harus antara 5 sampai 6000 karakter.' },
        { status: 400 }
      );
    }
    patch.content = content;
  }
  if ('category' in rawBody) {
    patch.category = normalizeKnowledgeCategory(rawBody.category);
  }
  if ('isActive' in rawBody && typeof rawBody.isActive === 'boolean') {
    patch.isActive = rawBody.isActive;
  }
  if ('isCore' in rawBody && typeof rawBody.isCore === 'boolean') {
    patch.isCore = rawBody.isCore;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: 'Tidak ada perubahan yang dikirim.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateKnowledgeEntry(entryId, patch);
    if (!updated) {
      return NextResponse.json(
        { error: 'Entri pengetahuan tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ entry: updated });
  } catch (error) {
    console.error('Failed to update knowledge entry:', error);
    return NextResponse.json(
      { error: 'Gagal memperbarui entri pengetahuan.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminUnlockedRequest(req);
  if (!auth.ok) {
    return auth.response;
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database PostgreSQL belum tersambung di lingkungan ini.' },
      { status: 503 }
    );
  }

  const { id: rawId } = await context.params;
  const entryId = parseEntryId(rawId);
  if (!entryId) {
    return NextResponse.json({ error: 'ID entri tidak valid.' }, { status: 400 });
  }

  try {
    const deleted = await deleteKnowledgeEntry(entryId);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Entri pengetahuan tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete knowledge entry:', error);
    return NextResponse.json(
      { error: 'Gagal menghapus entri pengetahuan.' },
      { status: 500 }
    );
  }
}
