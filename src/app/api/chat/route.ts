import { NextRequest, NextResponse } from 'next/server';
import { parseCanvasFromMarkdown } from '@/lib/canvas-parser';
import {
  buildIlhamSystemInstruction,
  classifyGeminiError,
  detectPromptCapabilities,
  getGeminiClient,
  parseGeminiApiKeys,
  resolveThinkingLevelForModel,
  selectModelChain,
} from '@/lib/gemini';
import type { ChatMode, ChatSource, ReasoningDepth } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AttachmentPayload {
  name: string;
  mimeType: string;
  base64Data: string;
}

const rateLimitBuckets = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
let keyRotationCounter = 0;

function checkFairUseRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const timestamps = (rateLimitBuckets.get(clientKey) ?? []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(clientKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitBuckets.set(clientKey, timestamps);

  if (rateLimitBuckets.size > 2000) {
    const oldestKey = rateLimitBuckets.keys().next().value;
    if (oldestKey) rateLimitBuckets.delete(oldestKey);
  }
  return true;
}

export async function GET() {
  const keys = parseGeminiApiKeys();
  return NextResponse.json(
    {
      ready: true,
      keysConfigured: keys.length > 0,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function POST(req: NextRequest) {
  try {
    const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const clientIp = forwardedFor || req.headers.get('x-real-ip') || 'anonymous';
    if (!checkFairUseRateLimit(clientIp)) {
      return NextResponse.json(
        {
          error:
            'Terlalu banyak permintaan dalam waktu singkat. Mohon tunggu beberapa detik.',
          retryAfterMs: 5000,
        },
        { status: 429 }
      );
    }

    const apiKeys = parseGeminiApiKeys();
    if (apiKeys.length === 0) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.', retryAfterMs: 0 },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      messages?: IncomingMessage[];
      mode?: ChatMode;
      depth?: ReasoningDepth;
      webSearch?: boolean;
      datasetContext?: string;
      attachment?: AttachmentPayload | null;
    };

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    if (rawMessages.length === 0) {
      return NextResponse.json({ error: 'Pesan tidak boleh kosong.' }, { status: 400 });
    }

    const mode: ChatMode =
      body.mode === 'analyst' || body.mode === 'research' || body.mode === 'coder'
        ? body.mode
        : 'chat';
    const depth: ReasoningDepth = body.depth === 'deep' ? 'deep' : 'fast';
    const datasetContext =
      typeof body.datasetContext === 'string' ? body.datasetContext.trim() : '';

    const lastUserPrompt =
      [...rawMessages].reverse().find((m) => m.role === 'user')?.content ?? '';

    const { useWebSearch, useUrlContext } = detectPromptCapabilities(
      mode,
      lastUserPrompt,
      Boolean(body.webSearch)
    );

    const contents = rawMessages.slice(-16).map((msg, idx, arr) => {
      const isLastUser = idx === arr.length - 1 && msg.role === 'user';
      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      const safeText =
        !isLastUser && msg.content.length > 3200
          ? `${msg.content.slice(0, 3200)}\n...[ringkas]`
          : msg.content;

      if (isLastUser && datasetContext) {
        parts.push({ text: `${datasetContext}\n\nPertanyaan pengguna:\n${safeText}` });
      } else {
        parts.push({ text: safeText });
      }

      if (isLastUser && body.attachment?.base64Data && body.attachment?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: body.attachment.mimeType,
            data: body.attachment.base64Data,
          },
        });
      }

      return {
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const systemInstruction = buildIlhamSystemInstruction(
      mode,
      Boolean(datasetContext),
      lastUserPrompt
    );

    const tools: Array<Record<string, Record<string, never>>> = [];
    if (useWebSearch) tools.push({ googleSearch: {} });
    if (useUrlContext) tools.push({ urlContext: {} });

    const [primaryModel, secondaryModel] = selectModelChain(mode, depth);
    // Generous first-byte budget so healthy cold-starts never abort and trigger needless retries
    const firstByteTimeoutMs = depth === 'deep' || useWebSearch ? 35000 : 25000;

    const startKeyIdx = keyRotationCounter % apiKeys.length;
    keyRotationCounter = (keyRotationCounter + 1) % 100000;
    const primaryKey = apiKeys[startKeyIdx];
    const secondaryKey =
      apiKeys.length > 1 ? apiKeys[(startKeyIdx + 1) % apiKeys.length] : null;

    interface AttemptSpec {
      apiKey: string;
      model: string;
      withTools: boolean;
    }

    const openStream = async (spec: AttemptSpec, signal: AbortSignal) => {
      const ai = getGeminiClient(spec.apiKey);
      const thinkingLevel = resolveThinkingLevelForModel(spec.model, depth);
      return ai.models.generateContentStream({
        model: spec.model,
        contents,
        config: {
          abortSignal: signal,
          systemInstruction,
          thinkingConfig: { thinkingLevel },
          ...(spec.withTools && tools.length > 0 ? { tools } : {}),
        },
      });
    };

    const timings: string[] = [];
    const runSingleAttempt = async (spec: AttemptSpec, label: string) => {
      const start = Date.now();
      const abortCtrl = new AbortController();
      const stallTimer = setTimeout(() => abortCtrl.abort(), firstByteTimeoutMs);
      try {
        const stream = await openStream(spec, abortCtrl.signal);
        timings.push(`${label};dur=${Date.now() - start};desc="${spec.model}:open"`);
        return { stream, stallTimer, spec };
      } catch (err) {
        clearTimeout(stallTimer);
        const info = classifyGeminiError(err);
        timings.push(`${label};dur=${Date.now() - start};desc="${spec.model}:${info.tag}"`);
        throw err;
      }
    };

    // Smart Anti-429-Flood Execution:
    // 1) Send clean primary request (single upstream hit on normal operation).
    // 2) If 429 hits and an alternate API key exists, switch key once. If single key hits 429, stop immediately with retryAfterMs (no self-inflicted RPM storm!).
    // 3) If 503/404/timeout hits, switch once to secondaryModel.
    let active: {
      stream: Awaited<ReturnType<typeof openStream>>;
      stallTimer: ReturnType<typeof setTimeout>;
      spec: AttemptSpec;
    } | null = null;
    let lastError: unknown = null;

    const primarySpec: AttemptSpec = {
      apiKey: primaryKey,
      model: primaryModel,
      withTools: tools.length > 0,
    };

    try {
      active = await runSingleAttempt(primarySpec, 'a0');
    } catch (err) {
      lastError = err;
      const info = classifyGeminiError(err);

      if (info.tag === '429' && secondaryKey && info.allowAlternateKeyFallback) {
        try {
          active = await runSingleAttempt(
            { apiKey: secondaryKey, model: primaryModel, withTools: tools.length > 0 },
            'a1'
          );
        } catch (err2) {
          lastError = err2;
        }
      } else if (info.allowSameKeyModelFallback) {
        try {
          active = await runSingleAttempt(
            {
              apiKey: secondaryKey ?? primaryKey,
              model: secondaryModel,
              withTools: tools.length > 0,
            },
            'a1'
          );
        } catch (err2) {
          lastError = err2;
        }
      }
    }

    if (!active) {
      const info = classifyGeminiError(lastError);
      return NextResponse.json(
        { error: info.message, retryAfterMs: info.retryAfterMs },
        {
          status: info.statusCode,
          headers: {
            'Server-Timing': timings.join(', '),
            ...(info.retryAfterMs > 0
              ? { 'Retry-After': String(Math.ceil(info.retryAfterMs / 1000)) }
              : {}),
          },
        }
      );
    }

    const winningSpec = active.spec;
    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        let fullText = '';
        const sourceMap = new Map<string, ChatSource>();
        let timerCleared = false;

        try {
          for await (const chunk of active.stream) {
            if (!timerCleared) {
              clearTimeout(active.stallTimer);
              timerCleared = true;
            }
            const textDelta = chunk.text ?? '';
            if (textDelta) {
              fullText += textDelta;
              controller.enqueue(
                encoder.encode(JSON.stringify({ type: 'chunk', text: textDelta }) + '\n')
              );
            }

            const groundingChunks =
              chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            for (const g of groundingChunks) {
              const web = (g as { web?: { uri?: string; title?: string } }).web;
              if (web?.uri && /^https?:\/\//i.test(web.uri)) {
                sourceMap.set(web.uri, {
                  uri: web.uri,
                  title: web.title || web.uri,
                });
              }
            }
          }

          const parsed = parseCanvasFromMarkdown(fullText);
          const webSearchDegraded = Boolean(useWebSearch && !winningSpec.withTools);

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                type: 'done',
                displayMarkdown: parsed.displayMarkdown,
                canvas: parsed.canvas ?? null,
                sources: Array.from(sourceMap.values()).slice(0, 8),
                webSearchDegraded,
              }) + '\n'
            )
          );
        } catch (err) {
          const info = classifyGeminiError(err);
          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                type: 'error',
                error: info.message,
                retryAfterMs: info.retryAfterMs,
              }) + '\n'
            )
          );
        } finally {
          if (!timerCleared) {
            clearTimeout(active.stallTimer);
          }
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        'Server-Timing': timings.join(', '),
      },
    });
  } catch (error) {
    console.error('Error in POST /api/chat:', error);
    const info = classifyGeminiError(error);
    return NextResponse.json(
      { error: info.message, retryAfterMs: info.retryAfterMs },
      { status: info.statusCode }
    );
  }
}
