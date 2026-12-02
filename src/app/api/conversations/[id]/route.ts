import { NextRequest, NextResponse } from 'next/server';
import {
  deleteUserConversation,
  getUserConversationMessages,
} from '@/db/repository.ts';
import { authenticateRequest } from '@/lib/auth-server';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const { id } = await context.params;
    const conversationId = Number(id);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return NextResponse.json({ error: 'ID percakapan tidak valid.' }, { status: 400 });
    }

    const data = await getUserConversationMessages(auth.dbUser.id, conversationId);
    if (!data) {
      return NextResponse.json({ error: 'Percakapan tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memuat percakapan.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const { id } = await context.params;
    const conversationId = Number(id);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return NextResponse.json({ error: 'ID percakapan tidak valid.' }, { status: 400 });
    }

    const deleted = await deleteUserConversation(auth.dbUser.id, conversationId);
    if (!deleted) {
      return NextResponse.json({ error: 'Percakapan tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menghapus percakapan.' },
      { status: 500 }
    );
  }
}
