'use client';

import {
  ArrowRight,
  BarChart3,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Loader2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Table2,
  Volume2,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { prepareTextForTts } from '@/lib/audio-utils';
import type { CanvasArtifact, ChatMessage, ChatMode } from '@/lib/types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatMessageListProps {
  messages: ChatMessage[];
  modeLabels: Record<ChatMode, string>;
  isStreaming: boolean;
  hasDataset?: boolean;
  onRetryMessage: (assistantMsgId: string) => void;
  onRegenerateMessage: (assistantMsgId: string) => void;
  onEditUserMessage: (userMsgId: string, newContent: string) => void;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
  onOpenDatasetCanvas?: () => void;
}

function getCanvasButtonCopy(artifact: CanvasArtifact): {
  title: string;
  description: string;
  cta: string;
} {
  if (artifact.kind === 'chart') {
    return {
      title: `Lihat Grafik di Canvas: ${artifact.title}`,
      description:
        'Buka visualisasi grafik interaktif, ganti tipe grafik (Batang/Garis/Area/Donat), atau unduh PNG & SVG.',
      cta: 'Buka Grafik',
    };
  }
  if (artifact.kind === 'table' || artifact.kind === 'table_transform') {
    return {
      title: `Lihat Tabel Lengkap di Canvas: ${artifact.title}`,
      description:
        'Periksa seluruh baris data, cari & sortir kolom, atau ekspor ke Excel (.xlsx), PDF, dan CSV.',
      cta: 'Buka Tabel',
    };
  }
  if (artifact.kind === 'code') {
    return {
      title: `Lihat Kode di Panel Canvas: ${artifact.title}`,
      description:
        'Baca kode dalam tampilan penuh, salin instan, atau unduh langsung sebagai berkas skrip.',
      cta: 'Buka Kode',
    };
  }
  return {
    title: `Buka Dokumen di Canvas: ${artifact.title}`,
    description:
      'Tinjau pratinjau dokumen terstruktur dan unduh hasilnya ke format PDF, Word (.docx), atau Markdown.',
    cta: 'Buka Dokumen',
  };
}

export function ChatMessageList({
  messages,
  modeLabels,
  isStreaming,
  hasDataset = false,
  onRetryMessage,
  onRegenerateMessage,
  onEditUserMessage,
  onOpenCanvas,
  onOpenDatasetCanvas,
}: ChatMessageListProps) {
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingTtsMsgId, setLoadingTtsMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioCacheRef = useRef<Map<string, string>>(new Map());

  const stopAllAudio = () => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.onended = null;
      audioPlayerRef.current.onerror = null;
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setLoadingTtsMsgId(null);
    setSpeakingMsgId(null);
  };

  useEffect(() => {
    const cache = ttsAudioCacheRef.current;
    return () => {
      ttsAbortRef.current?.abort();
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      for (const url of cache.values()) {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      }
      cache.clear();
    };
  }, []);

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((prev) => (prev === msgId ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure in restricted iframe
    }
  };

  const speakWithBrowserFallback = (msgId: string, cleanText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeakingMsgId(null);
      return;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const voices = synth.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) utterance.voice = idVoice;
      utterance.lang = 'id-ID';
      utterance.rate = 0.98;
      utterance.onend = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      utterance.onerror = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      setSpeakingMsgId(msgId);
      synth.speak(utterance);
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const playAudioUrl = async (
    msgId: string,
    objectUrl: string,
    fallbackText: string,
    prewarmedAudio?: HTMLAudioElement
  ) => {
    const audio = prewarmedAudio ?? new Audio();
    audioPlayerRef.current = audio;
    audio.src = objectUrl;
    audio.onended = () => {
      if (audioPlayerRef.current === audio) {
        audioPlayerRef.current = null;
      }
      setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
    };
    audio.onerror = () => {
      if (audioPlayerRef.current === audio) {
        audioPlayerRef.current = null;
      }
      speakWithBrowserFallback(msgId, fallbackText);
    };
    setSpeakingMsgId(msgId);
    try {
      await audio.play();
    } catch {
      if (audioPlayerRef.current === audio) {
        audioPlayerRef.current = null;
      }
      speakWithBrowserFallback(msgId, fallbackText);
    }
  };

  const handleSpeakMessage = async (msgId: string, markdown: string) => {
    if (speakingMsgId === msgId || loadingTtsMsgId === msgId) {
      stopAllAudio();
      return;
    }

    stopAllAudio();
    const cleanText = prepareTextForTts(markdown);
    if (!cleanText) return;

    const prewarmedAudio = new Audio();
    prewarmedAudio.preload = 'auto';

    const cacheKey = `${msgId}:${cleanText.slice(0, 64)}:${cleanText.length}`;
    const cachedUrl = ttsAudioCacheRef.current.get(cacheKey);
    if (cachedUrl) {
      await playAudioUrl(msgId, cachedUrl, cleanText, prewarmedAudio);
      return;
    }

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setLoadingTtsMsgId(msgId);

    try {
      const res = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText }),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (!res.ok) {
        setLoadingTtsMsgId(null);
        speakWithBrowserFallback(msgId, cleanText);
        return;
      }

      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64 || controller.signal.aborted) {
        setLoadingTtsMsgId(null);
        if (!controller.signal.aborted) {
          speakWithBrowserFallback(msgId, cleanText);
        }
        return;
      }

      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const objectUrl = URL.createObjectURL(blob);
      ttsAudioCacheRef.current.set(cacheKey, objectUrl);

      setLoadingTtsMsgId(null);
      await playAudioUrl(msgId, objectUrl, cleanText, prewarmedAudio);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      setLoadingTtsMsgId(null);
      speakWithBrowserFallback(msgId, cleanText);
    }
  };

  const handleDownloadMessageMd = (msg: ChatMessage) => {
    const blob = new Blob([msg.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ilhamgpt-jawaban-${msg.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latestAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-5 sm:py-7">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
        >
          {msg.role === 'user' ? (
            <div className="group flex max-w-[88%] flex-col items-end gap-1">
              {editingMsgId === msg.id ? (
                <div className="w-full min-w-[260px] sm:min-w-[380px] rounded-2xl border border-[#1a73e8] bg-white p-3 dark:border-[#8ab4f8] dark:bg-[#1e1f20]">
                  <textarea
                    rows={3}
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    aria-label="Edit pesan Anda"
                    className="w-full resize-none bg-transparent text-sm text-[#1f1f1f] focus:outline-none dark:text-[#e3e3e3]"
                  />
                  <div className="mt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMsgId(null)}
                      className="rounded-lg px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={!editDraft.trim()}
                      onClick={() => {
                        const trimmed = editDraft.trim();
                        if (!trimmed) return;
                        setEditingMsgId(null);
                        onEditUserMessage(msg.id, trimmed);
                      }}
                      className="rounded-lg bg-[#1a73e8] px-3 py-1 text-xs font-medium text-white hover:bg-[#1557b0] disabled:opacity-50 dark:bg-[#8ab4f8] dark:text-[#131314]"
                    >
                      Simpan & Kirim
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-3xl bg-[#f0f4f9] px-4 py-2.5 text-[15px] leading-relaxed text-[#1f1f1f] dark:bg-[#282a2c] dark:text-[#e3e3e3]">
                    {msg.attachmentPreview && msg.attachmentPreview.mimeType.startsWith('image/') && (
                      <div className="mb-2 w-fit max-w-full overflow-hidden rounded-xl border border-slate-200 dark:border-[#3c4043]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={msg.attachmentPreview.dataUrl}
                          alt={msg.attachmentPreview.name}
                          className="max-h-52 w-auto max-w-full object-contain"
                        />
                      </div>
                    )}
                    {msg.datasetName && !msg.attachmentPreview?.mimeType.startsWith('image/') && (
                      <p className="mb-1.5 text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
                        Lampiran: {msg.datasetName}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>

                  {!isStreaming && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsgId(msg.id);
                        setEditDraft(msg.content);
                      }}
                      aria-label="Edit pesan"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-400 opacity-75 hover:bg-slate-100 hover:text-slate-700 hover:opacity-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="w-full space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                <Sparkles
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]"
                />
                <span className="font-display text-[#1f1f1f] dark:text-[#e3e3e3]">
                  IlhamGPT
                </span>
                {msg.mode && msg.mode !== 'chat' && (
                  <span className="rounded-full bg-[#f0f4f9] px-2 py-0.5 text-[11px] text-slate-600 dark:bg-[#282a2c] dark:text-[#c4c7c5]">
                    {modeLabels[msg.mode]}
                  </span>
                )}
              </div>

              {msg.error ? (
                <div className="space-y-2">
                  <div className="ilham-prose text-[15px] leading-relaxed text-[#1f1f1f] dark:text-[#e3e3e3]">
                    <p>{msg.error}</p>
                  </div>
                  {!isStreaming && (
                    <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
                      <button
                        type="button"
                        onClick={() => onRetryMessage(msg.id)}
                        aria-label="Buat ulang jawaban"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-[#1f1f1f] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Buat Ulang</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : msg.isStreaming && !msg.content ? (
                <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-[#9aa0a6]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full bg-[#1a73e8] animate-pulse dark:bg-[#8ab4f8]"
                  />
                  <span>{msg.statusNote || 'Menyusun jawaban...'}</span>
                </div>
              ) : (
                <MarkdownRenderer
                  content={msg.content}
                  onOpenCodeInCanvas={onOpenCanvas}
                />
              )}

              {msg.webSearchDegraded && !msg.error && (
                <p className="rounded-lg border border-slate-200 bg-[#f8fafc] px-3 py-2 text-xs text-slate-600 dark:border-[#2e3033] dark:bg-[#1e1f20] dark:text-[#9aa0a6]">
                  Catatan: Pencarian indeks web luar tidak menemukan sumber langsung untuk kueri ini,
                  sehingga jawaban disusun dari informasi yang tersedia.
                </p>
              )}

              {msg.canvas && !msg.isStreaming && (() => {
                const copy = getCanvasButtonCopy(msg.canvas);
                const KindIcon =
                  msg.canvas.kind === 'table' || msg.canvas.kind === 'table_transform'
                    ? Table2
                    : msg.canvas.kind === 'code'
                      ? Code2
                      : msg.canvas.kind === 'report'
                        ? FileText
                        : BarChart3;
                return (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenCanvas(msg.canvas!)}
                      className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-left hover:border-[#1a73e8]/60 hover:bg-[#f0f4f9] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:hover:border-[#8ab4f8]/60 dark:hover:bg-[#282a2c] transition-colors"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8]/10 text-[#1a73e8] dark:bg-[#8ab4f8]/15 dark:text-[#8ab4f8]">
                          <KindIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                            {copy.title}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
                            {copy.description}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#1a73e8] px-3 py-1.5 text-xs font-medium text-white group-hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:group-hover:bg-[#aecbfa] transition-colors whitespace-nowrap">
                        <span>{copy.cta}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  </div>
                );
              })()}

              {!msg.canvas &&
                hasDataset &&
                onOpenDatasetCanvas &&
                msg.id === latestAssistantId &&
                !msg.isStreaming &&
                !msg.error && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onOpenDatasetCanvas}
                      className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-left hover:border-[#1a73e8]/60 hover:bg-[#f0f4f9] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:hover:border-[#8ab4f8]/60 dark:hover:bg-[#282a2c] transition-colors"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8]/10 text-[#1a73e8] dark:bg-[#8ab4f8]/15 dark:text-[#8ab4f8]">
                          <BarChart3 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                            Buka Grafik &amp; Tabel Data di Panel Canvas
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
                            Ketuk untuk melihat visualisasi grafik otomatis, sortir seluruh baris tabel, atau unduh PNG/Excel.
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#1a73e8] px-3 py-1.5 text-xs font-medium text-white group-hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:group-hover:bg-[#aecbfa] transition-colors whitespace-nowrap">
                        <span>Buka Canvas</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  </div>
                )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="pt-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
                  <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                    Sumber:{' '}
                  </span>
                  {msg.sources.map((src, idx) => {
                    const isInternalOfficial = src.uri.startsWith('/');
                    return (
                      <span key={src.uri}>
                        {idx > 0 && <span aria-hidden="true"> · </span>}
                        {isInternalOfficial ? (
                          <Link
                            href={src.uri}
                            className="inline-flex items-center gap-1 font-medium text-[#1a73e8] underline underline-offset-2 hover:text-[#1557b0] dark:text-[#8ab4f8] dark:hover:text-[#aecbfa]"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>{src.title}</span>
                          </Link>
                        ) : (
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline underline-offset-2 hover:text-[#1a73e8] dark:hover:text-[#8ab4f8]"
                          >
                            {src.title}
                          </a>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* World-class AI message action bar */}
              {!msg.isStreaming && !msg.error && msg.content && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5 text-xs text-slate-500 dark:text-[#9aa0a6]">
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(msg.id, msg.content)}
                    aria-label="Salin jawaban"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-[#1f1f1f] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
                  >
                    {copiedMsgId === msg.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#0f9d58]" />
                        <span className="text-[#0f9d58]">Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>

                  {!isStreaming && (
                    <button
                      type="button"
                      onClick={() => onRegenerateMessage(msg.id)}
                      aria-label="Buat ulang jawaban"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-[#1f1f1f] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Buat Ulang</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSpeakMessage(msg.id, msg.content)}
                    aria-label={
                      loadingTtsMsgId === msg.id
                        ? 'Batalkan memuat suara'
                        : speakingMsgId === msg.id
                          ? 'Hentikan suara'
                          : 'Bacakan jawaban'
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-[#1f1f1f] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
                  >
                    {loadingTtsMsgId === msg.id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1a73e8] dark:text-[#8ab4f8]" />
                        <span>Memuat suara...</span>
                      </>
                    ) : speakingMsgId === msg.id ? (
                      <>
                        <Square className="h-3 w-3 fill-current text-[#1a73e8] dark:text-[#8ab4f8]" />
                        <span>Hentikan</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Bacakan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadMessageMd(msg)}
                    aria-label="Unduh jawaban sebagai Markdown"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-[#1f1f1f] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>.md</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
