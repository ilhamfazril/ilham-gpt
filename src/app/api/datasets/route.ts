import { NextRequest, NextResponse } from 'next/server';
import { listUserDatasets, saveUserDataset } from '@/db/repository.ts';
import { authenticateRequest } from '@/lib/auth-server';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const rows = await listUserDatasets(auth.dbUser.id);
    return NextResponse.json({ datasets: rows });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memuat dataset.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const body = (await req.json()) as {
      conversationId?: number | null;
      name?: string;
      rowCount?: number;
      columns?: unknown;
      summary?: unknown;
      sampleRows?: unknown;
    };

    if (!body.name || typeof body.rowCount !== 'number') {
      return NextResponse.json({ error: 'Metadata dataset tidak lengkap.' }, { status: 400 });
    }

    const saved = await saveUserDataset({
      userId: auth.dbUser.id,
      conversationId: body.conversationId ?? null,
      name: body.name.slice(0, 140),
      rowCount: body.rowCount,
      columnsJson: JSON.stringify(body.columns ?? []),
      summaryJson: JSON.stringify(body.summary ?? {}),
      sampleRowsJson: JSON.stringify(body.sampleRows ?? []),
    });

    return NextResponse.json({ dataset: saved });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menyimpan dataset.' },
      { status: 500 }
    );
  }
}
