import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { listKnowledgeEntries } from '@/db/repository';
import { parseCanvasFromMarkdown } from '@/lib/canvas-parser';
import {
  buildIlhamSystemInstruction,
  classifyGeminiError,
  detectPromptCapabilities,
  getGeminiClient,
  isCasualInterjectionOrFollowUpConfirmation,
  parseGeminiApiKeys,
  resolveEffectiveWebQuery,
  resolveThinkingLevelForModel,
  selectModelChain,
} from '@/lib/gemini';
import {
  formatKnowledgeContextForPrompt,
  getFallbackDefaultKnowledgeEntries,
  isPlatformOrCreatorQuery,
  matchKnowledgeEntries,
} from '@/lib/knowledge-brain';
import {
  isExplicitDirectoryMention,
  lookupIlhamDirectory,
} from '@/lib/ilham-directory';
import type { ChatMode, ChatSource, ReasoningDepth } from '@/lib/types';
import { runServerWebResearch, type WebSearchHit } from '@/lib/web-search';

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
const blockedSearchToolUntilByKey = new Map<string, number>();
const SEARCH_TOOL_COOLDOWN_MS = 10 * 60_000;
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
      body.mode === 'analyst' ||
      body.mode === 'research' ||
      body.mode === 'writer' ||
      body.mode === 'coder'
        ? body.mode
        : 'chat';
    const depth: ReasoningDepth = body.depth === 'deep' ? 'deep' : 'fast';
    const datasetContext =
      typeof body.datasetContext === 'string' ? body.datasetContext.trim() : '';

    const lastUserPrompt =
      [...rawMessages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const isCasualInterjection =
      !Boolean(body.webSearch) &&
      mode !== 'research' &&
      isCasualInterjectionOrFollowUpConfirmation(lastUserPrompt);
    const effectiveWebQuery = isCasualInterjection
      ? lastUserPrompt
      : resolveEffectiveWebQuery(rawMessages) || lastUserPrompt;

    const { useWebSearch: detectedWebSearch, useUrlContext } = detectPromptCapabilities(
      mode,
      effectiveWebQuery,
      Boolean(body.webSearch)
    );

    const explicitDirectoryMention = isExplicitDirectoryMention(effectiveWebQuery);
    const shouldSkipDirectoryForCorePlatform =
      isPlatformOrCreatorQuery(effectiveWebQuery) && !explicitDirectoryMention;

    const [activeKnowledge, directoryLookup] = await Promise.all([
      isDatabaseConfigured()
        ? listKnowledgeEntries({ activeOnly: true }).catch(() =>
            getFallbackDefaultKnowledgeEntries()
          )
        : Promise.resolve(getFallbackDefaultKnowledgeEntries()),
      isCasualInterjection || shouldSkipDirectoryForCorePlatform
        ? Promise.resolve({
            consulted: false,
            explicitDirectoryQuery: explicitDirectoryMention,
            isListingQuery: false,
            matchedProfiles: [],
            totalDirectoryProfiles: 0,
            shouldSkipWebSearch: false,
            sources: [],
            contextText: '',
            failed: false,
          })
        : lookupIlhamDirectory({
            promptText: effectiveWebQuery,
            mode,
            explicitWebSearch: Boolean(body.webSearch),
          }),
    ]);

    const knowledgeMatch = isCasualInterjection
      ? { matchedEntries: [], shouldSkipWebSearch: true, officialSource: null }
      : matchKnowledgeEntries(effectiveWebQuery, activeKnowledge, {
          mode,
          explicitWebSearch: Boolean(body.webSearch),
        });
    const knowledgeContext = formatKnowledgeContextForPrompt(knowledgeMatch.matchedEntries);
    const directoryContext =
      knowledgeMatch.matchedEntries.length > 0 &&
      directoryLookup.matchedProfiles.length === 0 &&
      !explicitDirectoryMention
        ? ''
        : directoryLookup.contextText;
    const useWebSearch =
      knowledgeMatch.shouldSkipWebSearch || directoryLookup.shouldSkipWebSearch
        ? false
        : detectedWebSearch;

    const buildContents = (extraContext = '') =>
      rawMessages.slice(-16).map((msg, idx, arr) => {
        const isLastUser = idx === arr.length - 1 && msg.role === 'user';
        const parts: Array<
          { text: string } | { inlineData: { mimeType: string; data: string } }
        > = [];

        const safeText =
          !isLastUser && msg.content.length > 3200
            ? `${msg.content.slice(0, 3200)}\n...[ringkas]`
            : msg.content;

        if (isLastUser) {
          const prefixes = [
            knowledgeContext,
            directoryContext,
            datasetContext,
            extraContext,
          ].filter(Boolean);
          parts.push({
            text:
              prefixes.length > 0
                ? `${prefixes.join('\n\n')}\n\nPertanyaan pengguna:\n${safeText}`
                : safeText,
          });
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
      effectiveWebQuery,
      undefined,
      Boolean(body.attachment?.base64Data && body.attachment?.mimeType)
    );

    const hasAttachment = Boolean(body.attachment?.base64Data && body.attachment?.mimeType);
    const tools: Array<Record<string, Record<string, never>>> = [];
    if (useWebSearch) tools.push({ googleSearch: {} });
    if (useUrlContext) tools.push({ urlContext: {} });

    const modelChain = selectModelChain(mode, depth, hasAttachment);
    const firstByteTimeoutMs =
      depth === 'deep' || useWebSearch || hasAttachment || mode === 'coder' || mode === 'writer'
        ? 26000
        : 20000;

    const startKeyIdx = keyRotationCounter % apiKeys.length;
    keyRotationCounter = (keyRotationCounter + 1) % 100000;
    const rotatedKeys = apiKeys.map((_, idx) => apiKeys[(startKeyIdx + idx) % apiKeys.length]);
    const primaryKey = rotatedKeys[0];

    interface AttemptSpec {
      apiKey: string;
      model: string;
      withTools: boolean;
      extraContext?: string;
    }

    const openStream = async (spec: AttemptSpec, signal: AbortSignal) => {
      const ai = getGeminiClient(spec.apiKey);
      const thinkingLevel = resolveThinkingLevelForModel(spec.model, depth);
      return ai.models.generateContentStream({
        model: spec.model,
        contents: buildContents(spec.extraContext),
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
        const iterator = stream[Symbol.asyncIterator]();
        const firstStep = await iterator.next();
        if (firstStep.done) {
          throw new Error('503 UNAVAILABLE: empty response stream');
        }
        clearTimeout(stallTimer);
        timings.push(`${label};dur=${Date.now() - start};desc="${spec.model}:open"`);
        return { firstChunk: firstStep.value, iterator, stallTimer, spec };
      } catch (err) {
        clearTimeout(stallTimer);
        const info = classifyGeminiError(err);
        timings.push(`${label};dur=${Date.now() - start};desc="${spec.model}:${info.tag}"`);
        throw err;
      }
    };

    type StreamItem = Awaited<ReturnType<typeof openStream>> extends AsyncIterable<infer T> ? T : never;
    let active: {
      firstChunk: StreamItem;
      iterator: AsyncIterator<StreamItem>;
      stallTimer: ReturnType<typeof setTimeout>;
      spec: AttemptSpec;
    } | null = null;
    let lastError: unknown = null;
    let fallbackSources: ChatSource[] = [];
    let fallbackHits: WebSearchHit[] = [];
    let ranServerWebFallback = false;

    const searchToolBlockedForKey =
      tools.length > 0 && (blockedSearchToolUntilByKey.get(primaryKey) ?? 0) > Date.now();

    if (tools.length > 0 && !searchToolBlockedForKey) {
      try {
        active = await runSingleAttempt(
          {
            apiKey: primaryKey,
            model: modelChain[0],
            withTools: true,
          },
          'a0'
        );
      } catch (err) {
        lastError = err;
        const info = classifyGeminiError(err);
        if (info.tag === '429' || info.tag === 'auth') {
          // Gemini Free Tier restricts native googleSearch grounding -> cache cooldown & fall back immediately
          blockedSearchToolUntilByKey.set(primaryKey, Date.now() + SEARCH_TOOL_COOLDOWN_MS);
        }
      }
    } else if (tools.length === 0) {
      outerLoop: for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
        const model = modelChain[mIdx];
        for (let kIdx = 0; kIdx < rotatedKeys.length; kIdx++) {
          try {
            active = await runSingleAttempt(
              {
                apiKey: rotatedKeys[kIdx],
                model,
                withTools: false,
              },
              `a${mIdx}_${kIdx}`
            );
            break outerLoop;
          } catch (err) {
            lastError = err;
            const info = classifyGeminiError(err);
            if (info.tag === 'auth') {
              break outerLoop;
            }
          }
        }
      }
    }

    // Free, resilient Server Web Research fallback whenever tools are needed & native Gemini search was blocked/unavailable
    if (!active && tools.length > 0) {
      ranServerWebFallback = true;
      const webStart = Date.now();
      const research = await runServerWebResearch(effectiveWebQuery);
      timings.push(`web;dur=${Date.now() - webStart};desc="hits=${research.hits.length}"`);
      fallbackHits = research.hits;
      fallbackSources = research.sources;

      const extraContext =
        research.contextText ||
        '[CATATAN PENCARIAN WEB]\nPenelusuran web langsung tidak menemukan hasil publik yang terverifikasi untuk kueri ini. DILARANG KERAS mengarang, menebak, atau mengisi data profil, riwayat pendidikan, pekerjaan, atau tautan dari asumsi. Nyatakan secara jujur dan minta maaf bahwa informasi tersebut tidak tercantum / tidak ditemukan pada sumber web.';

      webLoop: for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
        const model = modelChain[mIdx];
        for (let kIdx = 0; kIdx < rotatedKeys.length; kIdx++) {
          try {
            active = await runSingleAttempt(
              {
                apiKey: rotatedKeys[kIdx],
                model,
                withTools: false,
                extraContext,
              },
              `wf${mIdx}_${kIdx}`
            );
            break webLoop;
          } catch (err) {
            lastError = err;
            const info = classifyGeminiError(err);
            if (info.tag === 'auth') {
              break webLoop;
            }
          }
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
        if (knowledgeMatch.officialSource) {
          sourceMap.set(knowledgeMatch.officialSource.uri, knowledgeMatch.officialSource);
        }
        for (const dirSrc of directoryLookup.sources) {
          sourceMap.set(dirSrc.uri, dirSrc);
        }
        for (const src of fallbackSources) {
          sourceMap.set(src.uri, src);
        }
        let timerCleared = true;

        const handleChunk = (chunk: StreamItem) => {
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
        };

        try {
          handleChunk(active.firstChunk);
          while (true) {
            const step = await active.iterator.next();
            if (step.done) break;
            handleChunk(step.value);
          }

          const parsed = parseCanvasFromMarkdown(fullText);
          const webSearchDegraded = Boolean(
            useWebSearch && !winningSpec.withTools && ranServerWebFallback && fallbackHits.length === 0
          );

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
