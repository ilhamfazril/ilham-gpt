import { NextRequest, NextResponse } from 'next/server';
import { normalizeTranscriptOutput } from '@/lib/audio-utils';
import { classifyGeminiError, getGeminiClient, parseGeminiApiKeys } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 45;

const TRANSCRIBE_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash'] as const;

export async function POST(req: NextRequest) {
  try {
    const apiKeys = parseGeminiApiKeys();
    if (apiKeys.length === 0) {
      return NextResponse.json(
        { error: 'Kunci API Gemini belum dikonfigurasi pada server.' },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      audioBase64?: string;
      mimeType?: string;
    };

    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
    const mimeType = rawMime.split(';')[0] || 'audio/webm';

    if (!audioBase64) {
      return NextResponse.json({ error: 'Rekaman suara kosong.' }, { status: 400 });
    }
    if (audioBase64.length > 5_200_000) {
      return NextResponse.json(
        { error: 'Durasi rekaman terlalu panjang. Mohon rekam maksimal sekitar 2 menit.' },
        { status: 413 }
      );
    }

    const instruction =
      'Dengarkan rekaman suara ini dengan sangat teliti. Transkripsikan ucapan pembicara kata demi kata secara akurat sesuai bahasa aslinya (Bahasa Indonesia, bahasa daerah Nusantara, atau Bahasa Inggris/asing) dengan tanda baca yang rapi dan jelas. Jangan menambahkan komentar, penjelasan, atau terjemahan—keluarkan HANYA teks hasil transkrip. Jika tidak ada ucapan manusia sama sekali (hanya hening atau derau kosong), balas persis: [TIDAK_TERDENGAR].';

    let lastError: unknown = null;

    outer: for (const model of TRANSCRIBE_MODELS) {
      for (const apiKey of apiKeys) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 18000);
        try {
          const ai = getGeminiClient(apiKey);
          const response = await ai.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: audioBase64,
                  },
                },
                { text: instruction },
              ],
            },
            config: {
              abortSignal: controller.signal,
            },
          });
          clearTimeout(timer);

          const normalized = normalizeTranscriptOutput(response.text ?? '');
          return NextResponse.json({
            transcript: normalized.text,
            audible: normalized.audible,
          });
        } catch (err) {
          clearTimeout(timer);
          lastError = err;
          const info = classifyGeminiError(err);
          if (info.tag === 'auth') {
            break outer;
          }
        }
      }
    }

    const info = classifyGeminiError(lastError);
    return NextResponse.json({ error: info.message }, { status: info.statusCode });
  } catch (error) {
    console.error('Error in POST /api/audio/transcribe:', error);
    return NextResponse.json(
      { error: 'Gagal memproses rekaman suara. Silakan coba rekam ulang.' },
      { status: 500 }
    );
  }
}
