import { NextRequest, NextResponse } from 'next/server';
import { parseCsvText, parseJsonText } from '@/lib/data-analyzer';
import { validateExternalUrl } from '@/lib/url-validator';

export const runtime = 'nodejs';

const MAX_BYTES = 2 * 1024 * 1024; // 2MB safety cap

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url?: string;
      name?: string;
      bearerToken?: string;
    };

    const validation = validateExternalUrl(body.url ?? '');
    if (!validation.valid || !validation.normalizedUrl) {
      return NextResponse.json(
        { error: validation.error || 'URL endpoint tidak valid.' },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json, text/csv, text/plain;q=0.9',
        'User-Agent': 'IlhamGPT-DataConnector/1.0',
      };
      if (body.bearerToken?.trim()) {
        headers['Authorization'] = `Bearer ${body.bearerToken.trim()}`;
      }

      const upstream = await fetch(validation.normalizedUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
        redirect: 'manual',
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        return NextResponse.json(
          { error: 'Endpoint melakukan redirect. Gunakan URL tujuan langsung.' },
          { status: 400 }
        );
      }

      if (!upstream.ok) {
        return NextResponse.json(
          { error: `Endpoint merespons dengan status ${upstream.status}.` },
          { status: 422 }
        );
      }

      const rawText = await upstream.text();
      if (Buffer.byteLength(rawText, 'utf8') > MAX_BYTES) {
        return NextResponse.json(
          { error: 'Ukuran data eksternal melebihi batas 2 MB.' },
          { status: 413 }
        );
      }

      const contentType = upstream.headers.get('content-type') ?? '';
      const label =
        body.name?.trim() ||
        new URL(validation.normalizedUrl).hostname + ' (API)';

      if (
        contentType.includes('application/json') ||
        rawText.trim().startsWith('[') ||
        rawText.trim().startsWith('{')
      ) {
        const dataset = parseJsonText(label, rawText, validation.normalizedUrl);
        return NextResponse.json({ kind: 'dataset', dataset });
      }

      if (
        contentType.includes('text/csv') ||
        validation.normalizedUrl.toLowerCase().endsWith('.csv')
      ) {
        const dataset = parseCsvText(label, rawText, validation.normalizedUrl);
        return NextResponse.json({ kind: 'dataset', dataset });
      }

      return NextResponse.json({
        kind: 'text',
        name: label,
        textPreview: rawText.slice(0, 12000),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const msg =
      error instanceof Error && error.name === 'AbortError'
        ? 'Permintaan ke endpoint eksternal melewati batas waktu 10 detik.'
        : 'Gagal mengambil data dari URL eksternal.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
