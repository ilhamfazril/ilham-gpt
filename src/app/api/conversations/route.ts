import { NextRequest, NextResponse } from 'next/server';
import {
  appendConversationMessages,
  createUserConversation,
  listUserConversations,
} from '@/db/repository.ts';
import { authenticateRequest } from '@/lib/auth-server';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const rows = await listUserConversations(auth.dbUser.id);
    return NextResponse.json({ conversations: rows });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memuat percakapan.' },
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
      conversationId?: number;
      title?: string;
      mode?: string;
      messages?: Array<{
        role: 'user' | 'assistant';
        content: string;
        sourcesJson?: string | null;
        canvasJson?: string | null;
        attachmentJson?: string | null;
      }>;
    };

    let convId = body.conversationId;
    if (!convId) {
      const created = await createUserConversation(
        auth.dbUser.id,
        body.title || 'Percakapan Baru',
        body.mode || 'chat'
      );
      convId = created.id;
    }

    if (Array.isArray(body.messages) && body.messages.length > 0) {
      const inserted = await appendConversationMessages(auth.dbUser.id, convId, body.messages);
      if (!inserted) {
        return NextResponse.json(
          { error: 'Percakapan tidak ditemukan.' },
          { status: 404 }
        );
      }
    }

    return NextResponse.json({ conversationId: convId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal menyimpan percakapan.' },
      { status: 500 }
    );
  }
}
