import { NextRequest, NextResponse } from 'next/server';
import { validateExternalUrl } from '@/lib/url-validator';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      webhookUrl?: string;
      title?: string;
      summary?: string;
    };

    const validation = validateExternalUrl(body.webhookUrl ?? '');
    if (!validation.valid || !validation.normalizedUrl) {
      return NextResponse.json(
        { error: validation.error || 'URL webhook tidak valid.' },
        { status: 400 }
      );
    }

    const title = (body.title ?? 'Ringkasan Analisis IlhamGPT').trim();
    const summary = (body.summary ?? '').trim();
    if (!summary) {
      return NextResponse.json(
        { error: 'Isi ringkasan untuk dikirim ke webhook tidak boleh kosong.' },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const payload = {
        text: `*${title}*\n\n${summary}`,
        content: `**${title}**\n\n${summary}`,
        source: 'IlhamGPT',
        title,
        summary,
        sentAt: new Date().toISOString(),
      };

      const res = await fetch(validation.normalizedUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
        redirect: 'manual',
      });

      if (!res.ok) {
        return NextResponse.json(
          { error: `Webhook menolak permintaan (HTTP ${res.status}).` },
          { status: 422 }
        );
      }

      return NextResponse.json({ ok: true, status: res.status });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return NextResponse.json(
      { error: 'Gagal mengirim payload ke webhook tujuan.' },
      { status: 502 }
    );
  }
}
