import { NextRequest, NextResponse } from 'next/server';
import {
  createUserConnector,
  deleteUserConnector,
  listUserConnectors,
} from '@/db/repository.ts';
import { authenticateRequest } from '@/lib/auth-server';
import { validateExternalUrl } from '@/lib/url-validator';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const rows = await listUserConnectors(auth.dbUser.id);
    return NextResponse.json({ connectors: rows });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memuat konektor.' },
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
      name?: string;
      type?: 'rest_api' | 'webhook';
      endpointUrl?: string;
      lastStatus?: string;
    };

    if (!body.name?.trim() || !body.endpointUrl?.trim()) {
      return NextResponse.json(
        { error: 'Nama dan URL endpoint konektor wajib diisi.' },
        { status: 400 }
      );
    }

    const check = validateExternalUrl(body.endpointUrl);
    if (!check.valid || !check.normalizedUrl) {
      return NextResponse.json({ error: check.error || 'URL tidak valid.' }, { status: 400 });
    }

    const connectorType = body.type === 'webhook' ? 'webhook' : 'rest_api';
    const created = await createUserConnector({
      userId: auth.dbUser.id,
      name: body.name.trim().slice(0, 100),
      type: connectorType,
      endpointUrl: check.normalizedUrl,
      lastStatus: body.lastStatus ?? 'Terhubung',
    });

    return NextResponse.json({ connector: created });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menyimpan konektor.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const idParam = req.nextUrl.searchParams.get('id');
    const connectorId = Number(idParam);
    if (!Number.isInteger(connectorId) || connectorId <= 0) {
      return NextResponse.json({ error: 'ID konektor tidak valid.' }, { status: 400 });
    }

    const deleted = await deleteUserConnector(auth.dbUser.id, connectorId);
    if (!deleted) {
      return NextResponse.json({ error: 'Konektor tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menghapus konektor.' },
      { status: 500 }
    );
  }
}
