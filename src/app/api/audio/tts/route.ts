import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { prepareTextForTts } from '@/lib/audio-utils';
import { parseGeminiApiKeys } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 30;

const ttsClientCache = new Map<string, GoogleGenAI>();

function getTtsClient(apiKey: string): GoogleGenAI {
  const cached = ttsClientCache.get(apiKey);
  if (cached) return cached;
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  ttsClientCache.set(apiKey, client);
  return client;
}

export async function POST(req: NextRequest) {
  try {
    const apiKeys = parseGeminiApiKeys();
    if (apiKeys.length === 0) {
      return NextResponse.json({ error: 'API key tidak tersedia.' }, { status: 400 });
    }

    const body = (await req.json()) as { text?: string };
    const cleanText = prepareTextForTts(typeof body.text === 'string' ? body.text : '');
    if (!cleanText) {
      return NextResponse.json({ error: 'Teks untuk dibacakan kosong.' }, { status: 400 });
    }

    for (const apiKey of apiKeys) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      try {
        const ttsAi = getTtsClient(apiKey);
        const response = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style:
                      'Jelas, hangat, artikulasi Bahasa Indonesia yang natural dan mudah dipahami',
                  },
                },
              ],
            },
          ],
          config: {
            abortSignal: controller.signal,
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        });
        clearTimeout(timer);

        const audioBase64 =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (audioBase64) {
          return NextResponse.json({
            audioBase64,
            mimeType: 'audio/wav',
          });
        }
      } catch {
        clearTimeout(timer);
      }
    }

    return NextResponse.json(
      { error: 'Audio TTS server tidak tersedia saat ini.' },
      { status: 503 }
    );
  } catch (error) {
    console.error('Error in POST /api/audio/tts:', error);
    return NextResponse.json({ error: 'Gagal membuat audio suara.' }, { status: 500 });
  }
}
