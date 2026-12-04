import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { createKnowledgeEntry, listKnowledgeEntries } from '@/db/repository';
import { verifyAdminUnlockedRequest } from '@/lib/admin-guard';
import {
  getFallbackDefaultKnowledgeEntries,
  validateKnowledgeInput,
} from '@/lib/knowledge-brain';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminUnlockedRequest(req);
  if (!auth.ok) {
    return auth.response;
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      databaseConfigured: false,
      entries: getFallbackDefaultKnowledgeEntries(),
    });
  }

  try {
    const entries = await listKnowledgeEntries();
    return NextResponse.json({
      databaseConfigured: true,
      entries,
    });
  } catch (error) {
    console.warn('Admin knowledge GET DB fallback:', error);
    return NextResponse.json({
      databaseConfigured: false,
      entries: getFallbackDefaultKnowledgeEntries(),
    });
  }
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminUnlockedRequest(req);
  if (!auth.ok) {
    return auth.response;
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          'Database PostgreSQL belum tersambung. Sambungkan DATABASE_URL terlebih dahulu untuk menyimpan perubahan Otak IlhamGPT.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Format data permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const parsed = validateKnowledgeInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const entry = await createKnowledgeEntry(parsed.data);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    console.error('Failed to create knowledge entry:', error);
    return NextResponse.json(
      { error: 'Gagal menyimpan pengetahuan ke database.' },
      { status: 500 }
    );
  }
}
