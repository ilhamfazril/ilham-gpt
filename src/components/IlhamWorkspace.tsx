'use client';

import type { User } from 'firebase/auth';
import {
  ArrowUp,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  Code2,
  Download,
  FileText,
  FileUp,
  Globe,
  ImagePlus,
  Lightbulb,
  Loader2,
  Menu,
  MessageSquarePlus,
  Mic,
  MicOff,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  formatRecordingDuration,
  isAudioFileLike,
  pickBestAudioRecorderMimeType,
} from '@/lib/audio-utils';
import {
  buildDatasetPromptContext,
  parseCsvText,
  parseJsonText,
  parseRowsToDataset,
} from '@/lib/data-analyzer';
import {
  applyTableTransform,
  extractTextFromDocxArrayBuffer,
} from '@/lib/document-utils';
import { trackDeviceEvent } from '@/lib/device-client';
import {
  formatConversationAsMarkdown,
  loadAccountConversations,
  loadGuestConversations,
  mergeAccountConversations,
  saveAccountConversations,
  saveGuestConversations,
} from '@/lib/guest-storage';
import {
  isImageFileLike,
  parseAttachmentPayloadJson,
  prepareChatImageAttachment,
  serializeAttachmentForDb,
  type StoredAttachmentMeta,
} from '@/lib/image-utils';
import type {
  CanvasArtifact,
  ChatMessage,
  ChatMode,
  ChatSource,
  ConversationItem,
  DatasetAnalysis,
  ReasoningDepth,
} from '@/lib/types';
import { ChatMessageList } from './ChatMessageList';
import { type AccountSyncMode, GoogleSignInButton } from './GoogleSignInButton';

const CanvasPanel = dynamic(
  () => import('./CanvasPanel').then((mod) => mod.CanvasPanel),
  { ssr: false }
);

interface AttachmentFile {
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const MODE_LABELS: Record<ChatMode, string> = {
  chat: 'Chat',
  analyst: 'Analisis Data',
  research: 'Riset Web',
  writer: 'Buat & Edit Dokumen',
  coder: 'AI Coding',
};

export function IlhamWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [mode, setMode] = useState<ChatMode>('chat');
  const [depth, setDepth] = useState<ReasoningDepth>('fast');
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const [activeDataset, setActiveDataset] = useState<DatasetAnalysis | null>(null);
  const [attachment, setAttachment] = useState<AttachmentFile | null>(null);
  const [textFileContext, setTextFileContext] = useState<{
    name: string;
    content: string;
  } | null>(null);

  const [canvasOpen, setCanvasOpen] = useState(false);
  const [activeCanvas, setActiveCanvas] = useState<CanvasArtifact | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [guestLoaded, setGuestLoaded] = useState(false);
  const [openPopover, setOpenPopover] = useState<'plus' | 'tools' | 'depth' | null>(null);
  const [pendingDeleteConv, setPendingDeleteConv] = useState<ConversationItem | null>(null);
  const [accountSyncMode, setAccountSyncMode] = useState<AccountSyncMode>('local');
  const [isAdminUser, setIsAdminUser] = useState(false);

  const activeUidRef = useRef<string | null>(null);
  const initialVisitTrackedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingActionRef = useRef<'draft' | 'send' | 'cancel'>('draft');
  const sendMessageRef = useRef<
    ((promptOverride?: string, modeOverride?: ChatMode) => Promise<void>) | null
  >(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const composerToolbarRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);
  const attachmentPayloadCacheRef = useRef<Map<string, AttachmentFile>>(new Map());

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const activeMessages = activeConversation?.messages ?? [];

  const cancelLongPressDelete = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const startLongPressDelete = useCallback(
    (conv: ConversationItem) => {
      cancelLongPressDelete();
      longPressTriggeredRef.current = false;
      longPressTimerRef.current = setTimeout(() => {
        longPressTriggeredRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(12);
        }
        setPendingDeleteConv(conv);
      }, 480);
    },
    [cancelLongPressDelete]
  );

  useEffect(() => {
    return () => {
      cancelLongPressDelete();
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      recordingActionRef.current = 'cancel';
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors during unmount
        }
      }
      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          track.stop();
        }
        mediaStreamRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore recognition cleanup errors
        }
      }
    };
  }, [cancelLongPressDelete]);

  useEffect(() => {
    if (!openPopover && !pendingDeleteConv) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        openPopover &&
        composerToolbarRef.current &&
        !composerToolbarRef.current.contains(event.target as Node)
      ) {
        setOpenPopover(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenPopover(null);
        setPendingDeleteConv(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openPopover, pendingDeleteConv]);

  // Initialize theme, pre-warm /api/chat, and restore guest history
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    fetch('/api/chat', { method: 'GET' }).catch(() => {
      // Non-blocking warm-up ping
    });
    const stored = loadGuestConversations();
    if (stored.length > 0) {
      setConversations((prev) => (prev.length === 0 ? stored : prev));
    }
    setGuestLoaded(true);
  }, []);

  // Persist guest or per-account conversations automatically
  useEffect(() => {
    if (!guestLoaded || isStreaming) return;
    if (user) {
      if (activeUidRef.current === user.uid) {
        saveAccountConversations(user.uid, conversations);
      }
      return;
    }
    if (activeUidRef.current === null) {
      saveGuestConversations(conversations);
    }
  }, [conversations, guestLoaded, user, isStreaming]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('ilhamgpt-theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  };

  // Fetch Cloud SQL data when signed in, keeping per-account local fallback intact
  const syncFromCloudSql = useCallback(
    async (firebaseUser: User, cachedForAccount: ConversationItem[]) => {
      try {
        const token = await firebaseUser.getIdToken();
        const convRes = await fetch('/api/conversations', {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (convRes.ok) {
          const data = (await convRes.json()) as {
            conversations?: Array<{
              id: number;
              title: string;
              mode: string;
              updatedAt: string;
            }>;
          };
          const mapped: ConversationItem[] = (data.conversations ?? []).map((c) => ({
            id: `db_${c.id}`,
            dbId: c.id,
            title: c.title,
            mode: (c.mode as ChatMode) || 'chat',
            messages: [],
            updatedAt: c.updatedAt,
          }));
          const merged = mergeAccountConversations(mapped, cachedForAccount);
          setConversations(merged);
          saveAccountConversations(firebaseUser.uid, merged);
          setAccountSyncMode('cloud');
        } else {
          setAccountSyncMode('local');
        }
      } catch {
        setAccountSyncMode('local');
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;
    const guestFallbackTimer = setTimeout(() => {
      if (!active || initialVisitTrackedRef.current) return;
      initialVisitTrackedRef.current = true;
      void trackDeviceEvent('visit', null);
    }, 800);

    (async () => {
      try {
        const [{ onAuthStateChanged }, { getFirebaseClient }] = await Promise.all([
          import('firebase/auth'),
          import('@/lib/firebase'),
        ]);
        if (!active) return;
        const client = getFirebaseClient();
        if (!client) return;

        unsub = onAuthStateChanged(client.auth, (firebaseUser) => {
          setUser(firebaseUser);
          if (firebaseUser) {
            const switched = activeUidRef.current !== firebaseUser.uid;
            const cachedForAccount = loadAccountConversations(firebaseUser.uid);
            activeUidRef.current = firebaseUser.uid;
            if (switched) {
              setActiveConvId(null);
              setActiveDataset(null);
              setActiveCanvas(null);
              setCanvasOpen(false);
              setConversations(cachedForAccount);
            }
            setAccountSyncMode('checking');
            syncFromCloudSql(firebaseUser, cachedForAccount);

            if (!initialVisitTrackedRef.current || switched) {
              initialVisitTrackedRef.current = true;
              void trackDeviceEvent('visit', () => firebaseUser.getIdToken());
            }

            firebaseUser
              .getIdToken()
              .then((token) =>
                fetch('/api/admin/session', {
                  headers: { Authorization: `Bearer ${token}` },
                })
              )
              .then((res) => (res.ok ? res.json() : { isAdmin: false }))
              .then((data: { isAdmin?: boolean }) => {
                if (active) setIsAdminUser(Boolean(data.isAdmin));
              })
              .catch(() => {
                if (active) setIsAdminUser(false);
              });
          } else {
            if (activeUidRef.current !== null) {
              activeUidRef.current = null;
              setActiveConvId(null);
              setActiveDataset(null);
              setActiveCanvas(null);
              setCanvasOpen(false);
              setConversations(loadGuestConversations());
            }
            setAccountSyncMode('local');
            setIsAdminUser(false);
            if (!initialVisitTrackedRef.current) {
              initialVisitTrackedRef.current = true;
              void trackDeviceEvent('visit', null);
            }
          }
        });
      } catch {
        // Keep workspace functional even if auth storage is blocked in iframe
      }
    })();

    return () => {
      active = false;
      clearTimeout(guestFallbackTimer);
      unsub?.();
    };
  }, [syncFromCloudSql]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      const [{ signInWithPopup }, { getFirebaseClient }] = await Promise.all([
        import('firebase/auth'),
        import('@/lib/firebase'),
      ]);
      const client = getFirebaseClient();
      if (!client) {
        return;
      }
      await signInWithPopup(client.auth, client.googleAuthProvider);
    } catch {
      // Abaikan pembatalan atau penutupan popup masuk Google tanpa menampilkan spanduk merah
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const [{ signOut }, { getFirebaseClient }] = await Promise.all([
        import('firebase/auth'),
        import('@/lib/firebase'),
      ]);
      const client = getFirebaseClient();
      if (client) {
        await signOut(client.auth);
      }
    } catch {
      // Ignore signout errors
    }
    activeUidRef.current = null;
    setUser(null);
    setIsAdminUser(false);
    setAccountSyncMode('local');
    setActiveConvId(null);
    setConversations(loadGuestConversations());
    setActiveDataset(null);
    setActiveCanvas(null);
    setCanvasOpen(false);
  };

  // Auto-scroll message thread internally inside <main> without moving page viewport
  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [activeMessages.length]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [inputText]);

  const handleSelectConversation = async (conv: ConversationItem) => {
    setActiveConvId(conv.id);
    setMode(conv.mode);
    setMobileSidebarOpen(false);

    if (conv.dataset) {
      setActiveDataset(conv.dataset);
    } else {
      setActiveDataset(null);
    }

    if (conv.dbId && conv.messages.length === 0 && user) {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`/api/conversations/${conv.dbId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as {
            messages: Array<{
              id: number;
              role: 'user' | 'assistant';
              content: string;
              sourcesJson?: string | null;
              canvasJson?: string | null;
              attachmentJson?: string | null;
              createdAt: string;
            }>;
            dataset?: {
              id: number;
              name: string;
              rowCount: number;
              columnsJson: string;
              sampleRowsJson: string;
            } | null;
          };

          const loadedMessages: ChatMessage[] = data.messages.map((m) => {
            const parsedAtt = parseAttachmentPayloadJson(m.attachmentJson);
            return {
              id: `msg_${m.id}`,
              role: m.role,
              content: m.content,
              sources: m.sourcesJson ? (JSON.parse(m.sourcesJson) as ChatSource[]) : undefined,
              canvas: m.canvasJson ? (JSON.parse(m.canvasJson) as CanvasArtifact) : undefined,
              datasetName: parsedAtt?.name,
              attachmentPreview: parsedAtt?.dataUrl
                ? {
                    name: parsedAtt.name,
                    mimeType: parsedAtt.mimeType,
                    dataUrl: parsedAtt.dataUrl,
                  }
                : undefined,
              createdAt: m.createdAt,
            };
          });

          let loadedDataset: DatasetAnalysis | null = null;
          if (data.dataset) {
            const sampleRows = JSON.parse(data.dataset.sampleRowsJson) as Record<
              string,
              unknown
            >[];
            loadedDataset = parseRowsToDataset(data.dataset.name, sampleRows);
            setActiveDataset(loadedDataset);
          }

          const lastCanvas = [...loadedMessages].reverse().find((m) => m.canvas)?.canvas;
          if (lastCanvas) {
            setActiveCanvas(lastCanvas);
          } else {
            setActiveCanvas(null);
          }

          setConversations((prev) =>
            prev.map((c) =>
              c.id === conv.id
                ? { ...c, messages: loadedMessages, dataset: loadedDataset }
                : c
            )
          );
        }
      } catch {
        // Keep UI responsive
      }
    } else {
      const lastCanvas = [...conv.messages].reverse().find((m) => m.canvas)?.canvas;
      setActiveCanvas(lastCanvas ?? null);
    }
  };

  const handleNewChat = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveConvId(null);
    setActiveDataset(null);
    setAttachment(null);
    setTextFileContext(null);
    setActiveCanvas(null);
    setCanvasOpen(false);
    setMobileSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const handleDeleteConversation = async (conv: ConversationItem) => {
    if (conv.dbId && user) {
      try {
        const token = await user.getIdToken();
        await fetch(`/api/conversations/${conv.dbId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors on delete
      }
    }
    setConversations((prev) => prev.filter((c) => c.id !== conv.id));
    if (activeConvId === conv.id) {
      setActiveConvId(null);
      setActiveDataset(null);
      setActiveCanvas(null);
      setCanvasOpen(false);
    }
  };

  const handleFileProcess = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

    if (ext === 'csv' || ext === 'tsv') {
      const text = await file.text();
      const parsed = parseCsvText(file.name, text);
      setActiveDataset(parsed);
      if (mode !== 'writer') {
        setMode('analyst');
      }
      setActiveCanvas(
        mode === 'writer'
          ? {
              id: `canvas_${Date.now()}`,
              kind: 'table',
              title: parsed.name,
              table: {
                columns: parsed.columns.map((c) => c.name),
                rows: parsed.allRows.slice(0, 500),
              },
            }
          : parsed.recommendedChart
            ? {
                id: `canvas_${Date.now()}`,
                kind: 'chart',
                title: parsed.name,
                chart: parsed.recommendedChart,
              }
            : {
                id: `canvas_${Date.now()}`,
                kind: 'table',
                title: parsed.name,
                table: {
                  columns: parsed.columns.map((c) => c.name),
                  rows: parsed.allRows.slice(0, 500),
                },
              }
      );
      return;
    }

    if (ext === 'xlsx' || ext === 'xls') {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (firstSheet) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          wb.Sheets[firstSheet]
        );
        const parsed = parseRowsToDataset(file.name, rows);
        setActiveDataset(parsed);
        if (mode !== 'writer') {
          setMode('analyst');
        }
        setActiveCanvas(
          mode === 'writer'
            ? {
                id: `canvas_${Date.now()}`,
                kind: 'table',
                title: parsed.name,
                table: {
                  columns: parsed.columns.map((c) => c.name),
                  rows: parsed.allRows.slice(0, 500),
                },
              }
            : parsed.recommendedChart
              ? {
                  id: `canvas_${Date.now()}`,
                  kind: 'chart',
                  title: parsed.name,
                  chart: parsed.recommendedChart,
                }
              : {
                  id: `canvas_${Date.now()}`,
                  kind: 'table',
                  title: parsed.name,
                  table: {
                    columns: parsed.columns.map((c) => c.name),
                    rows: parsed.allRows.slice(0, 500),
                  },
                }
        );
      }
      return;
    }

    if (ext === 'json') {
      const text = await file.text();
      try {
        const parsed = parseJsonText(file.name, text);
        setActiveDataset(parsed);
        if (mode !== 'writer') {
          setMode('analyst');
        }
        setActiveCanvas(
          mode === 'writer'
            ? {
                id: `canvas_${Date.now()}`,
                kind: 'table',
                title: parsed.name,
                table: {
                  columns: parsed.columns.map((c) => c.name),
                  rows: parsed.allRows.slice(0, 500),
                },
              }
            : parsed.recommendedChart
              ? {
                  id: `canvas_${Date.now()}`,
                  kind: 'chart',
                  title: parsed.name,
                  chart: parsed.recommendedChart,
                }
              : null
        );
      } catch {
        setTextFileContext({ name: file.name, content: text.slice(0, 14000) });
      }
      return;
    }

    if (ext === 'docx') {
      if (file.size > 8 * 1024 * 1024) {
        setVoiceNotice('Ukuran berkas Word (.docx) maksimal 8 MB agar dapat diproses dengan cepat.');
        return;
      }
      try {
        const extractedText = await extractTextFromDocxArrayBuffer(await file.arrayBuffer());
        if (!extractedText) {
          setVoiceNotice(
            'Berkas Word (.docx) tidak berisi teks yang terbaca. Jika isinya gambar pindaian, silakan ekspor ke PDF atau foto.'
          );
          return;
        }
        setTextFileContext({ name: file.name, content: extractedText.slice(0, 14000) });
      } catch {
        setVoiceNotice('Gagal membaca isi berkas Word (.docx). Pastikan berkas tidak rusak atau terkunci password.');
      }
      return;
    }

    if (ext === 'doc') {
      setVoiceNotice('Format .doc lawas belum didukung langsung. Simpan ulang file sebagai .docx atau .pdf terlebih dahulu.');
      return;
    }

    const textExts = new Set([
      'txt', 'md', 'sql', 'py', 'log', 'xml', 'yaml', 'yml', 'html', 'css',
      'js', 'ts', 'tsx', 'jsx', 'php', 'java', 'cpp', 'c', 'sh',
    ]);
    if (textExts.has(ext)) {
      const text = await file.text();
      setTextFileContext({ name: file.name, content: text.slice(0, 14000) });
      return;
    }

    if (isImageFileLike(file)) {
      const processed = await prepareChatImageAttachment(file);
      if (processed) {
        setAttachment(processed);
      }
      return;
    }

    if (isAudioFileLike(file)) {
      if (file.size > 3.8 * 1024 * 1024) {
        setVoiceNotice('Ukuran berkas audio maksimal 3,8 MB agar dapat ditranskripsi dengan cepat.');
        return;
      }
      await transcribeAudioBlob(file, file.type || 'audio/mp3', 'draft');
      return;
    }

    if (file.type === 'application/pdf' || ext === 'pdf') {
      if (file.size > 3.5 * 1024 * 1024) {
        setVoiceNotice('Ukuran PDF maksimal 3,5 MB agar dapat diproses dengan cepat.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        if (base64) {
          setAttachment({
            name: file.name,
            mimeType: 'application/pdf',
            base64Data: base64,
          });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const executeStreamIntoMessage = async ({
    targetConvId,
    existingDbId,
    assistantMsgId,
    prompt,
    priorHistory,
    effectiveMode,
    effectiveDataset,
    combinedDatasetContext,
    currentAttachment,
    attachmentMeta,
    persistUserAndAssistant,
  }: {
    targetConvId: string;
    existingDbId?: number;
    assistantMsgId: string;
    prompt: string;
    priorHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
    effectiveMode: ChatMode;
    effectiveDataset: DatasetAnalysis | null;
    combinedDatasetContext: string;
    currentAttachment: AttachmentFile | null;
    attachmentMeta?: StoredAttachmentMeta | null;
    persistUserAndAssistant: boolean;
  }) => {
    setIsStreaming(true);

    const setStatusNote = (note: string) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, statusNote: note } : m
                ),
              }
            : c
        )
      );
    };

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let finalContent = '';
    let finalSources: ChatSource[] = [];
    let finalCanvas: CanvasArtifact | null = null;
    let finalWebSearchDegraded = false;
    let streamError: string | null = null;

    const abortableSleep = (ms: number, signal: AbortSignal) =>
      new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });

    try {
      for (let clientAttempt = 0; clientAttempt < 3; clientAttempt++) {
        finalContent = '';
        finalSources = [];
        finalCanvas = null;
        finalWebSearchDegraded = false;
        streamError = null;

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: [...priorHistory, { role: 'user', content: prompt }],
            mode: effectiveMode,
            depth,
            webSearch: effectiveMode === 'research',
            datasetContext: combinedDatasetContext,
            attachment: currentAttachment
              ? {
                  name: currentAttachment.name,
                  mimeType: currentAttachment.mimeType,
                  base64Data: currentAttachment.base64Data,
                }
              : null,
          }),
        });

        if (!res.ok || !res.body) {
          const errPayload = (await res.json().catch(() => ({}))) as {
            error?: string;
            retryAfterMs?: number;
          };
          const msg =
            errPayload.error ||
            'Permintaan belum dapat diselesaikan saat ini. Silakan tekan Buat Ulang di bawah.';
          const isTransient = res.status >= 500 || res.status === 429;
          if (clientAttempt < 2 && isTransient && !controller.signal.aborted) {
            const baseWait =
              typeof errPayload.retryAfterMs === 'number' && errPayload.retryAfterMs > 0
                ? errPayload.retryAfterMs
                : res.status === 429
                  ? 5000
                  : 3000;
            const waitMs =
              clientAttempt === 0
                ? baseWait
                : res.status === 429
                  ? Math.max(baseWait + 3000, 8000)
                  : Math.max(baseWait + 2000, 5000);
            setStatusNote(
              clientAttempt === 0
                ? 'Menyelaraskan koneksi...'
                : 'Hampir siap, memproses permintaan...'
            );
            await abortableSleep(waitMs, controller.signal);
            continue;
          }
          throw new Error(msg);
        }

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          if (clientAttempt < 2 && !controller.signal.aborted) {
            setStatusNote('Menyiapkan layanan server...');
            await abortableSleep(clientAttempt === 0 ? 2500 : 4500, controller.signal);
            continue;
          }
          throw new Error('Layanan server sedang dimulai ulang. Silakan kirim ulang pertanyaan Anda.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let flushTimer: ReturnType<typeof setTimeout> | null = null;
        let streamRetryAfterMs = 3000;

        const flushStreamUi = () => {
          flushTimer = null;
          const visibleSoFar = finalContent.split('```ilham-canvas')[0];
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, content: visibleSoFar } : m
                    ),
                  }
                : c
            )
          );
        };

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';

            for (const line of lines) {
              if (!line.trim()) continue;
              if (line.trim().startsWith('<')) {
                throw new Error('Koneksi sempat terputus sebentar. Silakan kirim ulang pertanyaan Anda.');
              }
              const event = JSON.parse(line) as {
                type: 'chunk' | 'done' | 'error' | 'status';
                text?: string;
                displayMarkdown?: string;
                canvas?: CanvasArtifact | null;
                sources?: ChatSource[];
                webSearchDegraded?: boolean;
                retryAfterMs?: number;
                error?: string;
              };

              if (event.type === 'status' && event.text) {
                setStatusNote(event.text);
              } else if (event.type === 'chunk' && event.text) {
                finalContent += event.text;
                if (!flushTimer) {
                  flushTimer = setTimeout(flushStreamUi, 60);
                }
              } else if (event.type === 'done') {
                finalContent = event.displayMarkdown ?? finalContent;
                finalSources = event.sources ?? [];
                finalCanvas = event.canvas ?? null;
                finalWebSearchDegraded = Boolean(event.webSearchDegraded);
              } else if (event.type === 'error') {
                streamError = event.error || 'Terjadi gangguan saat memproses respons.';
                if (typeof event.retryAfterMs === 'number' && event.retryAfterMs > 0) {
                  streamRetryAfterMs = event.retryAfterMs;
                }
              }
            }
          }
        } finally {
          if (flushTimer) {
            clearTimeout(flushTimer);
            flushTimer = null;
          }
        }

        if (!finalContent && streamError && clientAttempt < 2 && !controller.signal.aborted) {
          setStatusNote(
            clientAttempt === 0
              ? 'Menyelaraskan koneksi...'
              : 'Hampir siap, memproses permintaan...'
          );
          await abortableSleep(
            clientAttempt === 0 ? streamRetryAfterMs : Math.max(streamRetryAfterMs + 2500, 6000),
            controller.signal
          );
          continue;
        }
        break;
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        streamError = finalContent ? null : 'Generasi jawaban dihentikan oleh pengguna.';
      } else {
        streamError =
          err instanceof Error
            ? err.message
            : 'Gagal terhubung ke layanan AI server.';
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }

    let resolvedFinalCanvas = finalCanvas;
    let updatedDatasetAfterTransform: DatasetAnalysis | null = null;
    if (
      finalCanvas?.kind === 'table_transform' &&
      finalCanvas.tableTransform &&
      effectiveDataset &&
      effectiveDataset.allRows.length > 0
    ) {
      const transformed = applyTableTransform(
        effectiveDataset.columns.map((c) => c.name),
        effectiveDataset.allRows,
        finalCanvas.tableTransform
      );
      updatedDatasetAfterTransform = parseRowsToDataset(effectiveDataset.name, transformed.rows);
      setActiveDataset(updatedDatasetAfterTransform);
      resolvedFinalCanvas = {
        ...finalCanvas,
        kind: 'table',
        table: {
          columns: transformed.columns,
          rows: transformed.rows.slice(0, 500),
        },
      };
    }

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetConvId
          ? {
              ...c,
              dataset: updatedDatasetAfterTransform ?? c.dataset,
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: streamError && !finalContent ? '' : finalContent,
                      sources: finalSources,
                      canvas: resolvedFinalCanvas ?? undefined,
                      webSearchDegraded: finalWebSearchDegraded,
                      statusNote: undefined,
                      error: streamError ?? undefined,
                      isStreaming: false,
                    }
                  : m
              ),
            }
          : c
      )
    );

    if (resolvedFinalCanvas) {
      setActiveCanvas(resolvedFinalCanvas);
    }

    // Persist to Cloud SQL if user is authenticated and no fatal error
    if (persistUserAndAssistant && user && !streamError && finalContent) {
      try {
        const wasNewConversation = !existingDbId;
        const token = await user.getIdToken();
        const saveRes = await fetch('/api/conversations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            conversationId: existingDbId,
            title: prompt.slice(0, 64),
            mode: effectiveMode,
            messages: [
              {
                role: 'user',
                content: prompt,
                attachmentJson: serializeAttachmentForDb(attachmentMeta),
              },
              {
                role: 'assistant',
                content: finalContent,
                sourcesJson: finalSources.length ? JSON.stringify(finalSources) : null,
                canvasJson: resolvedFinalCanvas ? JSON.stringify(resolvedFinalCanvas) : null,
              },
            ],
          }),
        });

        if (saveRes.ok) {
          const savedData = (await saveRes.json()) as { conversationId: number };
          setAccountSyncMode('cloud');
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId ? { ...c, dbId: savedData.conversationId } : c
            )
          );

          if (effectiveDataset && wasNewConversation) {
            await fetch('/api/datasets', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                conversationId: savedData.conversationId,
                name: effectiveDataset.name,
                rowCount: effectiveDataset.rowCount,
                columns: effectiveDataset.columns,
                summary: effectiveDataset.recommendedChart ?? {},
                sampleRows: effectiveDataset.sampleRows,
              }),
            });
          }
        }
      } catch {
        // Non-blocking persistence error
      }
    }
  };

  const sendMessage = async (
    promptOverride?: string,
    modeOverride?: ChatMode,
    datasetOverride?: DatasetAnalysis | null
  ) => {
    const rawPrompt = (promptOverride ?? inputText).trim();
    const prompt =
      rawPrompt ||
      (attachment || textFileContext
        ? 'Tolong analisis lampiran ini secara lengkap.'
        : (datasetOverride !== undefined ? datasetOverride : activeDataset)
          ? 'Tolong analisis data ini secara lengkap: hitung total metrik utama, item atau kategori terlaris, serta tren waktunya dalam mode chat.'
          : '');
    if (!prompt || isStreaming) return;

    void trackDeviceEvent('message', user ? () => user.getIdToken() : null);

    const effectiveMode = modeOverride ?? mode;
    const effectiveDataset =
      datasetOverride !== undefined ? datasetOverride : activeDataset;

    let targetConvId = activeConvId;
    const existingDbId = activeConversation?.dbId;
    const nowIso = new Date().toISOString();

    const currentAttachment = attachment;
    const currentTextFile = textFileContext;
    const userMsgId = `u_${Date.now()}`;

    if (currentAttachment) {
      attachmentPayloadCacheRef.current.set(userMsgId, currentAttachment);
    }

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: prompt,
      mode: effectiveMode,
      datasetName: effectiveDataset?.name ?? currentAttachment?.name ?? currentTextFile?.name,
      attachmentPreview: currentAttachment?.previewUrl
        ? {
            name: currentAttachment.name,
            mimeType: currentAttachment.mimeType,
            dataUrl: currentAttachment.previewUrl,
          }
        : undefined,
      createdAt: nowIso,
    };

    const assistantMsgId = `a_${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      mode: effectiveMode,
      statusNote: 'Menyusun jawaban...',
      createdAt: nowIso,
      isStreaming: true,
    };

    const existingConvMsgs = conversations.find((c) => c.id === targetConvId)?.messages ?? [];
    const priorHistory = existingConvMsgs
      .filter((m) => !m.isStreaming && !m.error && m.content)
      .map((m) => ({ role: m.role, content: m.content }));

    // Carry forward the latest image in the thread for follow-up visual questions if no new attachment was added
    let effectiveAttachmentForApi = currentAttachment;
    if (!effectiveAttachmentForApi && !currentTextFile) {
      const priorImageMsg = [...existingConvMsgs]
        .reverse()
        .find((m) => m.role === 'user' && m.attachmentPreview?.mimeType.startsWith('image/'));
      if (priorImageMsg) {
        const cachedFull = attachmentPayloadCacheRef.current.get(priorImageMsg.id);
        if (cachedFull) {
          effectiveAttachmentForApi = cachedFull;
        } else if (priorImageMsg.attachmentPreview?.dataUrl) {
          const base64 = priorImageMsg.attachmentPreview.dataUrl.split(',')[1] || '';
          if (base64) {
            effectiveAttachmentForApi = {
              name: priorImageMsg.attachmentPreview.name,
              mimeType: priorImageMsg.attachmentPreview.mimeType,
              base64Data: base64,
              previewUrl: priorImageMsg.attachmentPreview.dataUrl,
            };
          }
        }
      }
    }

    if (!targetConvId) {
      targetConvId = `local_${Date.now()}`;
      const newConv: ConversationItem = {
        id: targetConvId,
        title: prompt.slice(0, 64),
        mode: effectiveMode,
        messages: [userMsg, assistantPlaceholder],
        dataset: effectiveDataset ?? null,
        updatedAt: nowIso,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConvId(targetConvId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                mode: effectiveMode,
                dataset: effectiveDataset ?? c.dataset,
                messages: [...c.messages, userMsg, assistantPlaceholder],
                updatedAt: nowIso,
              }
            : c
        )
      );
    }

    if (!promptOverride) {
      setInputText('');
    }
    setAttachment(null);
    setTextFileContext(null);

    const combinedDatasetContext = [
      effectiveDataset ? buildDatasetPromptContext(effectiveDataset, prompt) : '',
      currentTextFile
        ? `ISI BERKAS "${currentTextFile.name}":\n${currentTextFile.content}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const attachmentMeta: StoredAttachmentMeta | null = userMsg.attachmentPreview
      ? {
          name: userMsg.attachmentPreview.name,
          mimeType: userMsg.attachmentPreview.mimeType,
          dataUrl: userMsg.attachmentPreview.dataUrl,
        }
      : currentAttachment
        ? { name: currentAttachment.name, mimeType: currentAttachment.mimeType }
        : currentTextFile
          ? { name: currentTextFile.name, mimeType: 'text/plain' }
          : null;

    await executeStreamIntoMessage({
      targetConvId,
      existingDbId,
      assistantMsgId,
      prompt,
      priorHistory,
      effectiveMode,
      effectiveDataset,
      combinedDatasetContext,
      currentAttachment: effectiveAttachmentForApi,
      attachmentMeta,
      persistUserAndAssistant: true,
    });
  };

  sendMessageRef.current = async (promptOverride?: string, modeOverride?: ChatMode) => {
    await sendMessage(promptOverride, modeOverride);
  };

  const resolveAttachmentFromMessage = (msg: ChatMessage): AttachmentFile | null => {
    const cached = attachmentPayloadCacheRef.current.get(msg.id);
    if (cached) return cached;
    if (msg.attachmentPreview?.dataUrl) {
      const base64Data = msg.attachmentPreview.dataUrl.split(',')[1] || '';
      if (base64Data) {
        return {
          name: msg.attachmentPreview.name,
          mimeType: msg.attachmentPreview.mimeType,
          base64Data,
          previewUrl: msg.attachmentPreview.dataUrl,
        };
      }
    }
    return null;
  };

  // In-place retry or regenerate without duplicating the user's message bubble
  const handleRegenerateOrRetry = async (assistantMsgId: string) => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    const idx = msgs.findIndex((m) => m.id === assistantMsgId);
    if (idx === -1) return;

    const userIdx = [...msgs.slice(0, idx)].reverse().findIndex((m) => m.role === 'user');
    if (userIdx === -1) return;
    const actualUserIdx = idx - 1 - userIdx;
    const targetUserMsg = msgs[actualUserIdx];
    const targetAssistantMsg = msgs[idx];
    const effectiveMode = targetAssistantMsg.mode ?? mode;

    const priorHistory = msgs
      .slice(0, actualUserIdx)
      .filter((m) => !m.isStreaming && !m.error && m.content)
      .map((m) => ({ role: m.role, content: m.content }));

    let retryAttachment = resolveAttachmentFromMessage(targetUserMsg);
    if (!retryAttachment) {
      const priorImageMsg = [...msgs.slice(0, actualUserIdx)]
        .reverse()
        .find((m) => m.role === 'user' && m.attachmentPreview?.mimeType.startsWith('image/'));
      if (priorImageMsg) {
        retryAttachment = resolveAttachmentFromMessage(priorImageMsg);
      }
    }

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: '',
                      error: undefined,
                      sources: undefined,
                      canvas: undefined,
                      webSearchDegraded: false,
                      statusNote: 'Menyusun ulang jawaban...',
                      isStreaming: true,
                    }
                  : m
              ),
            }
          : c
      )
    );

    const combinedDatasetContext = activeDataset
      ? buildDatasetPromptContext(activeDataset, targetUserMsg.content)
      : '';

    const retryMeta: StoredAttachmentMeta | null = targetUserMsg.attachmentPreview
      ? {
          name: targetUserMsg.attachmentPreview.name,
          mimeType: targetUserMsg.attachmentPreview.mimeType,
          dataUrl: targetUserMsg.attachmentPreview.dataUrl,
        }
      : targetUserMsg.datasetName
        ? { name: targetUserMsg.datasetName, mimeType: 'application/octet-stream' }
        : null;

    await executeStreamIntoMessage({
      targetConvId: activeConversation.id,
      existingDbId: activeConversation.dbId,
      assistantMsgId,
      prompt: targetUserMsg.content,
      priorHistory,
      effectiveMode,
      effectiveDataset: activeDataset,
      combinedDatasetContext,
      currentAttachment: retryAttachment,
      attachmentMeta: retryMeta,
      persistUserAndAssistant: Boolean(targetAssistantMsg.error),
    });
  };

  // Edit an existing user message and branch cleanly with a fresh AI answer
  const handleEditUserMessage = async (userMsgId: string, newContent: string) => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    const userIdx = msgs.findIndex((m) => m.id === userMsgId);
    if (userIdx === -1) return;

    const effectiveMode = msgs[userIdx].mode ?? mode;
    const priorHistory = msgs
      .slice(0, userIdx)
      .filter((m) => !m.isStreaming && !m.error && m.content)
      .map((m) => ({ role: m.role, content: m.content }));

    const newAssistantId = `a_${Date.now()}`;
    const updatedUserMsg: ChatMessage = {
      ...msgs[userIdx],
      content: newContent,
      createdAt: new Date().toISOString(),
    };
    const newAssistantPlaceholder: ChatMessage = {
      id: newAssistantId,
      role: 'assistant',
      content: '',
      mode: effectiveMode,
      statusNote: 'Menyusun jawaban...',
      createdAt: new Date().toISOString(),
      isStreaming: true,
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              messages: [...msgs.slice(0, userIdx), updatedUserMsg, newAssistantPlaceholder],
              updatedAt: new Date().toISOString(),
            }
          : c
      )
    );

    const combinedDatasetContext = activeDataset
      ? buildDatasetPromptContext(activeDataset, newContent)
      : '';

    const editedAttachment = resolveAttachmentFromMessage(msgs[userIdx]);
    const editedMeta: StoredAttachmentMeta | null = msgs[userIdx].attachmentPreview
      ? {
          name: msgs[userIdx].attachmentPreview.name,
          mimeType: msgs[userIdx].attachmentPreview.mimeType,
          dataUrl: msgs[userIdx].attachmentPreview.dataUrl,
        }
      : null;

    await executeStreamIntoMessage({
      targetConvId: activeConversation.id,
      existingDbId: activeConversation.dbId,
      assistantMsgId: newAssistantId,
      prompt: newContent,
      priorHistory,
      effectiveMode,
      effectiveDataset: activeDataset,
      combinedDatasetContext,
      currentAttachment: editedAttachment,
      attachmentMeta: editedMeta,
      persistUserAndAssistant: true,
    });
  };

  const handleExportConversation = () => {
    if (!activeConversation) return;
    const md = formatConversationAsMarkdown(activeConversation);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ilhamgpt-${activeConversation.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const raw = String(reader.result || '');
        const idx = raw.indexOf(',');
        resolve(idx >= 0 ? raw.slice(idx + 1) : '');
      };
      reader.onerror = () => reject(new Error('Gagal membaca audio rekaman.'));
      reader.readAsDataURL(blob);
    });

  const transcribeAudioBlob = async (
    blob: Blob,
    mimeType: string,
    targetAction: 'draft' | 'send'
  ) => {
    if (blob.size < 200) {
      setVoiceNotice('Rekaman terlalu singkat. Mohon tahan sejenak lalu ucapkan pertanyaan Anda.');
      return;
    }

    setIsTranscribingAudio(true);
    setVoiceNotice(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      if (!audioBase64) {
        setVoiceNotice('Audio rekaman tidak dapat dibaca. Silakan coba lagi.');
        return;
      }

      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: (mimeType || blob.type || 'audio/webm').split(';')[0],
        }),
      });

      const data = (await res.json()) as {
        transcript?: string;
        audible?: boolean;
        error?: string;
      };

      if (!res.ok) {
        setVoiceNotice(data.error || 'Gagal memproses suara. Silakan coba rekam ulang.');
        return;
      }

      if (!data.audible || !data.transcript?.trim()) {
        setVoiceNotice('Suara tidak terdengar jelas. Mohon dekatkan mikrofon dan ulangi.');
        return;
      }

      const transcript = data.transcript.trim();
      setIsTranscribingAudio(false);
      if (targetAction === 'send' && sendMessageRef.current && !isStreaming) {
        void sendMessageRef.current(transcript);
      } else {
        setInputText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        setTimeout(() => textareaRef.current?.focus(), 0);
      }
    } catch {
      setVoiceNotice('Gagal mengirim rekaman suara ke server. Periksa koneksi Anda.');
    } finally {
      setIsTranscribingAudio(false);
    }
  };

  const cleanupRecordingStream = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setRecordingSeconds(0);
    setIsListening(false);
  };

  const stopRecordingWithAction = (action: 'draft' | 'send' | 'cancel') => {
    recordingActionRef.current = action;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupRecordingStream();
      }
      return;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore fallback stop errors
      }
      setIsListening(false);
      return;
    }
    cleanupRecordingStream();
  };

  const startBrowserSpeechRecognitionFallback = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice(
        'Perangkat atau browser ini tidak mendukung perekaman mikrofon. Anda tetap bisa mengunggah berkas audio (.mp3/.wav/.m4a) melalui tombol +.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'id-ID';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0]?.transcript ?? '')
          .join(' ')
          .trim();
        if (transcript) {
          if (recordingActionRef.current === 'send' && sendMessageRef.current) {
            void sendMessageRef.current(transcript);
          } else {
            setInputText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          }
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        setVoiceNotice('Akses mikrofon ditolak atau tidak tersedia.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      recordingActionRef.current = 'draft';
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceNotice('Tidak dapat mengaktifkan mikrofon di frame pratinjau ini.');
    }
  };

  const handleToggleVoiceInput = async () => {
    setVoiceNotice(null);
    if (isTranscribingAudio) return;

    if (isListening) {
      stopRecordingWithAction('draft');
      return;
    }

    const canRecordAudio =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    if (!canRecordAudio) {
      startBrowserSpeechRecognitionFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      recordingActionRef.current = 'draft';

      const preferredMime = pickBestAudioRecorderMimeType((m) =>
        typeof MediaRecorder.isTypeSupported === 'function'
          ? MediaRecorder.isTypeSupported(m)
          : false
      );
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      const activeMime = recorder.mimeType || preferredMime || 'audio/webm';
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const action = recordingActionRef.current;
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        cleanupRecordingStream();

        if (action === 'cancel') return;
        const audioBlob = new Blob(chunks, { type: activeMime });
        void transcribeAudioBlob(audioBlob, activeMime, action === 'send' ? 'send' : 'draft');
      };

      recorder.onerror = () => {
        cleanupRecordingStream();
        setVoiceNotice('Terjadi gangguan saat merekam suara. Silakan coba lagi.');
      };

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsListening(true);
      recorder.start(250);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= 115) {
            stopRecordingWithAction('draft');
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupRecordingStream();
      const errName = (err as { name?: string })?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setVoiceNotice(
          'Izin mikrofon ditolak browser. Aktifkan izin mikrofon di pengaturan situs lalu coba lagi.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setVoiceNotice(
          'Mikrofon tidak terdeteksi di perangkat ini. Anda juga bisa mengunggah file audio via tombol +.'
        );
      } else {
        startBrowserSpeechRecognitionFallback();
      }
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#f0f4f9] px-3 py-4 dark:bg-[#1e1f20]">
      <div className="space-y-4">
        <div className="flex items-center justify-between px-2">
          <a
            href="/"
            className="font-display text-lg font-bold tracking-tight text-[#1f1f1f] dark:text-[#e3e3e3]"
          >
            IlhamGPT
          </a>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Tutup menu sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 md:hidden dark:text-[#9aa0a6] dark:hover:bg-[#282a2c]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center gap-2.5 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] shadow-xs hover:bg-slate-50 dark:bg-[#282a2c] dark:text-[#e3e3e3] dark:hover:bg-[#333538] transition-colors"
        >
          <MessageSquarePlus className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
          <span>Percakapan Baru</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari riwayat..."
            aria-label="Cari riwayat percakapan"
            className="w-full rounded-lg border border-transparent bg-white/80 py-2 pl-8 pr-3 text-xs text-[#1f1f1f] placeholder:text-slate-400 focus:border-[#1a73e8] focus:bg-white focus:outline-none dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
          />
        </div>

        <div className="space-y-1">
          <p className="px-2 text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
            Riwayat Terbaru
          </p>
          <div className="max-h-[44vh] space-y-0.5 overflow-y-auto pr-0.5">
            {filteredConversations.length === 0 ? (
              <p className="px-2 py-3 text-xs text-slate-500 dark:text-[#9aa0a6]">
                {user
                  ? 'Belum ada percakapan tersimpan.'
                  : 'Mulai chat atau masuk dengan Google untuk menyimpan riwayat.'}
              </p>
            ) : (
              filteredConversations.map((conv) => {
                const active = conv.id === activeConvId;
                return (
                  <div
                    key={conv.id}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cancelLongPressDelete();
                      setPendingDeleteConv(conv);
                    }}
                    className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs select-none touch-pan-y [-webkit-touch-callout:none] transition-colors ${
                      active
                        ? 'bg-[#d3e3fd] font-medium text-[#041e49] dark:bg-[#004a77] dark:text-[#c2e7ff]'
                        : 'text-slate-700 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
                    }`}
                  >
                    <button
                      type="button"
                      onTouchStart={() => startLongPressDelete(conv)}
                      onTouchEnd={cancelLongPressDelete}
                      onTouchMove={cancelLongPressDelete}
                      onTouchCancel={cancelLongPressDelete}
                      onKeyDown={(e) => {
                        if (e.key === 'Delete' || e.key === 'ContextMenu') {
                          e.preventDefault();
                          setPendingDeleteConv(conv);
                        }
                      }}
                      onClick={() => {
                        if (longPressTriggeredRef.current) {
                          longPressTriggeredRef.current = false;
                          return;
                        }
                        handleSelectConversation(conv);
                      }}
                      className="min-w-0 flex-1 select-none [-webkit-touch-callout:none] truncate py-0.5 text-left"
                    >
                      {conv.title}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="space-y-1 border-t border-slate-200 pt-3 dark:border-[#2e3033]">
        {activeMessages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              handleExportConversation();
              setMobileSidebarOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] transition-colors"
          >
            <Download className="h-4 w-4 text-slate-500 dark:text-[#9aa0a6]" />
            <span>Ekspor Percakapan (.md)</span>
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] transition-colors"
        >
          {isDark ? (
            <Sun className="h-4 w-4 text-slate-500 dark:text-[#9aa0a6]" />
          ) : (
            <Moon className="h-4 w-4 text-slate-500" />
          )}
          <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>

        <div className="flex items-center gap-2.5 px-2.5 pt-2 text-xs text-slate-500 dark:text-[#9aa0a6]">
          <a href="/fitur" className="hover:underline">
            Fitur
          </a>
          <span aria-hidden="true">·</span>
          <a href="/panduan" className="hover:underline">
            Panduan
          </a>
          <span aria-hidden="true">·</span>
          <a href="/tentang" className="hover:underline">
            Tentang
          </a>
          <span className="ml-auto font-mono text-[11px] tabular-nums opacity-80">
            v1.0
          </span>
        </div>
      </div>
    </div>
  );

  const firstName = user?.displayName?.trim().split(/\s+/)[0] || '';

  return (
    <div className="fixed inset-0 flex w-full overflow-hidden overscroll-none bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside
          aria-label="Navigasi Percakapan"
          className="hidden md:block w-[264px] shrink-0 overflow-hidden border-r border-slate-200/80 dark:border-[#2e3033]"
        >
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-[272px] max-w-[85vw] shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Tutup latar sidebar"
            onClick={() => setMobileSidebarOpen(false)}
            className="flex-1 bg-black/40"
          />
        </div>
      )}

      {/* Main Workspace + Optional Split Canvas */}
      <div className="flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
        <div
          className={`flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
            canvasOpen ? 'hidden lg:flex lg:w-[52%]' : 'w-full'
          }`}
        >
          {/* Borderless Pinned Header */}
          <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 bg-white/95 backdrop-blur-sm dark:bg-[#131314]/95"
            />
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 768) {
                    setMobileSidebarOpen(true);
                  } else {
                    setSidebarOpen((v) => !v);
                  }
                }}
                aria-label="Buka atau tutup sidebar"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c] transition-colors shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>

              <span className="font-display text-lg font-medium tracking-tight whitespace-nowrap truncate text-[#1f1f1f] dark:text-[#e3e3e3]">
                IlhamGPT
              </span>

              {mode !== 'chat' && (
                <span className="hidden sm:inline rounded-full bg-[#f0f4f9] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-[#1e1f20] dark:text-[#c4c7c5] whitespace-nowrap">
                  {MODE_LABELS[mode]}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {activeMessages.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportConversation}
                  aria-label="Ekspor percakapan ke Markdown"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-slate-500 dark:text-[#9aa0a6]" />
                  <span>Ekspor</span>
                </button>
              )}

              {(activeDataset || activeCanvas) && (
                <button
                  type="button"
                  onClick={() => setCanvasOpen((v) => !v)}
                  aria-label={canvasOpen ? 'Tutup Panel Canvas' : 'Buka Panel Canvas'}
                  className="inline-flex h-8 sm:h-auto items-center gap-1.5 rounded-full border border-slate-200 bg-[#f8fafc] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#1f1f1f] hover:border-[#1a73e8]/50 hover:bg-[#f0f4f9] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap transition-colors"
                >
                  {canvasOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                  )}
                  <span>{canvasOpen ? 'Tutup Canvas' : 'Buka Canvas'}</span>
                </button>
              )}

              <GoogleSignInButton
                user={user}
                loading={authLoading}
                syncMode={accountSyncMode}
                isDark={isDark}
                isAdmin={isAdminUser}
                onSignIn={handleSignIn}
                onSwitchAccount={handleSignIn}
                onSignOut={handleSignOut}
                onToggleTheme={toggleTheme}
              />
            </div>
          </header>

          {voiceNotice && (
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#f8fafc] px-4 py-1.5 text-xs text-slate-600 dark:border-[#2e3033] dark:bg-[#1e1f20] dark:text-[#9aa0a6]">
              <span>{voiceNotice}</span>
              <button
                type="button"
                onClick={() => setVoiceNotice(null)}
                aria-label="Tutup pemberitahuan suara"
                className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-[#282a2c]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Conversation Canvas Area */}
          <main
            ref={mainScrollRef}
            className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 ${
              dragOver ? 'ring-2 ring-inset ring-[#1a73e8]' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileProcess(file);
            }}
          >
            {activeMessages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center py-8 sm:py-12">
                <div className="space-y-1.5 px-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
                    <Sparkles className="h-4 w-4" />
                    <span>Halo{firstName ? `, ${firstName}` : ''}</span>
                  </div>
                  <h1 className="font-display text-[28px] leading-tight font-medium tracking-tight text-[#1f1f1f] sm:text-4xl dark:text-[#e3e3e3]">
                    Ada yang bisa dibantu?
                  </h1>
                </div>

                {/* Compact Everyday Quick Action Chips */}
                <div className="mt-6 flex flex-wrap gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('chat');
                      setInputText(
                        'Tolong bantu buat atau rapikan teks berikut agar lebih rapi dan profesional:\n'
                      );
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-[#f8fafc] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1f1f1f] hover:border-[#1a73e8]/40 hover:bg-[#f0f4f9] dark:border-[#2e3033] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors"
                  >
                    <PenLine className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Bantu nulis & rapikan teks</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('chat');
                      if (!inputText.trim()) {
                        setInputText(
                          'Tolong ringkas poin-poin penting dari dokumen atau foto ini.'
                        );
                      }
                      setOpenPopover('plus');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-[#f8fafc] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1f1f1f] hover:border-[#1a73e8]/40 hover:bg-[#f0f4f9] dark:border-[#2e3033] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Ringkas dokumen / foto</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      sendMessage(
                        'Rangkum berita dan informasi penting terbaru hari ini di Indonesia dan dunia secara singkat dan terpercaya.',
                        'research'
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-[#f8fafc] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1f1f1f] hover:border-[#1a73e8]/40 hover:bg-[#f0f4f9] dark:border-[#2e3033] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors"
                  >
                    <Globe className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Cari info terbaru hari ini</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('chat');
                      setInputText(
                        'Jelaskan dengan bahasa yang sederhana dan mudah dipahami tentang: '
                      );
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-[#f8fafc] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1f1f1f] hover:border-[#1a73e8]/40 hover:bg-[#f0f4f9] dark:border-[#2e3033] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Bantu ide & belajar cepat</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <ChatMessageList
                  messages={activeMessages}
                  modeLabels={MODE_LABELS}
                  isStreaming={isStreaming}
                  hasDataset={Boolean(activeDataset)}
                  onRetryMessage={handleRegenerateOrRetry}
                  onRegenerateMessage={handleRegenerateOrRetry}
                  onEditUserMessage={handleEditUserMessage}
                  onOpenCanvas={(artifact) => {
                    setActiveCanvas(artifact);
                    setCanvasOpen(true);
                  }}
                  onOpenDatasetCanvas={() => setCanvasOpen(true)}
                />
              </>
            )}
          </main>

          {/* Clean Unified Gemini-Style Bottom Composer */}
          <div className="shrink-0 bg-white px-3 pb-3 pt-1.5 sm:px-6 sm:pb-4 dark:bg-[#131314]">
            <div ref={composerToolbarRef} className="relative mx-auto max-w-3xl">
              {/* Plus Menu Popover (Upload Foto, Ambil Kamera, Upload File) */}
              {openPopover === 'plus' && (
                <div
                  role="menu"
                  aria-label="Menu lampiran media dan berkas"
                  className="absolute bottom-full left-0 z-30 mb-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#3c4043] dark:bg-[#1e1f20]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenPopover(null);
                      photoInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1f1f1f] hover:bg-slate-100 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]"
                  >
                    <ImagePlus className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Upload Foto</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenPopover(null);
                      cameraInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1f1f1f] hover:bg-slate-100 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]"
                  >
                    <Camera className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Ambil Kamera</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenPopover(null);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1f1f1f] hover:bg-slate-100 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]"
                  >
                    <FileUp className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Upload File</span>
                  </button>
                </div>
              )}

              {/* Tools / Mode Popover */}
              {openPopover === 'tools' && (
                <div
                  role="menu"
                  aria-label="Pilih mode kecerdasan"
                  className="absolute bottom-full left-10 z-30 mb-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#3c4043] dark:bg-[#1e1f20]"
                >
                  {[
                    { id: 'chat' as ChatMode, label: 'Otomatis (Chat Cerdas)', icon: Sparkles },
                    { id: 'research' as ChatMode, label: 'Riset Web', icon: Globe },
                    { id: 'analyst' as ChatMode, label: 'Analisis Data & Grafik', icon: BarChart3 },
                    { id: 'writer' as ChatMode, label: 'Buat & Edit Dokumen', icon: FileText },
                    { id: 'coder' as ChatMode, label: 'AI Coding', icon: Code2 },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setMode(item.id);
                          setOpenPopover(null);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1f1f1f] hover:bg-slate-100 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                          <span>{item.label}</span>
                        </span>
                        {active && <Check className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Reasoning Depth Popover */}
              {openPopover === 'depth' && (
                <div
                  role="menu"
                  aria-label="Pilih kedalaman penalaran"
                  className="absolute bottom-full right-14 z-30 mb-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#3c4043] dark:bg-[#1e1f20]"
                >
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={depth === 'fast'}
                    onClick={() => {
                      setDepth('fast');
                      setOpenPopover(null);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#282a2c]"
                  >
                    <div>
                      <div className="text-xs font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                        Cepat
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                        Respons instan sehari-hari
                      </div>
                    </div>
                    {depth === 'fast' && (
                      <Check className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    )}
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={depth === 'deep'}
                    onClick={() => {
                      setDepth('deep');
                      setOpenPopover(null);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#282a2c]"
                  >
                    <div>
                      <div className="text-xs font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                        Mendalam
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                        Penalaran kompleks & teliti
                      </div>
                    </div>
                    {depth === 'deep' && (
                      <Check className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    )}
                  </button>
                </div>
              )}

              <div className="rounded-[26px] border border-slate-200/80 bg-[#f0f4f9] px-3 py-2.5 sm:px-4 sm:py-3 transition-colors focus-within:border-[#1a73e8]/60 focus-within:bg-white dark:border-[#3c4043] dark:bg-[#1e1f20] dark:focus-within:border-[#8ab4f8]/60">
                {/* Active context bar (dataset / file attachment) */}
                {(activeDataset || attachment || textFileContext) && (
                  <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-2 text-xs dark:border-[#2e3033]">
                    {activeDataset && (
                      <div className="flex w-full flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-[#1f1f1f] dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-[#e3e3e3]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">
                              File Data Siap: {activeDataset.name} ({activeDataset.rowCount.toLocaleString('id-ID')} baris · {activeDataset.columns.length} kolom)
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                              Tanyakan di chat untuk melihat penjelasan dulu, atau tekan Buka Canvas untuk melihat grafik &amp; tabel.
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCanvasOpen(true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1a73e8]/10 px-2.5 py-1 text-xs font-medium text-[#1a73e8] hover:bg-[#1a73e8]/20 dark:bg-[#8ab4f8]/15 dark:text-[#8ab4f8]"
                            >
                              <PanelRightOpen className="h-3.5 w-3.5" />
                              <span>Buka Canvas</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveDataset(null)}
                              aria-label="Hapus dataset aktif"
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#3c4043] dark:hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {activeMessages.length === 0 && !isStreaming && (
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              'Ringkas total pendapatan & temuan utama',
                              'Item atau menu apa yang paling laku?',
                              'Buatkan grafik tren penjualan per minggu',
                            ].map((quickPrompt) => (
                              <button
                                key={quickPrompt}
                                type="button"
                                onClick={() => sendMessage(quickPrompt, 'analyst', activeDataset)}
                                className="rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#1a73e8]/50 hover:bg-[#f0f4f9] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#333538] transition-colors"
                              >
                                {quickPrompt}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {attachment && (
                      <div className="inline-flex items-center gap-2 rounded-lg bg-white px-2.5 py-1 text-[#1f1f1f] border border-slate-200 dark:bg-[#282a2c] dark:border-[#3c4043] dark:text-[#e3e3e3]">
                        {attachment.previewUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={attachment.previewUrl}
                            alt={attachment.name}
                            className="h-6 w-6 rounded object-cover"
                          />
                        )}
                        <span className="max-w-[160px] truncate">Lampiran: {attachment.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachment(null)}
                          aria-label="Hapus lampiran"
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {textFileContext && (
                      <div className="inline-flex items-center gap-2 rounded-lg bg-white px-2.5 py-1 text-[#1f1f1f] border border-slate-200 dark:bg-[#282a2c] dark:border-[#3c4043] dark:text-[#e3e3e3]">
                        <span>Dokumen: {textFileContext.name}</span>
                        <button
                          type="button"
                          onClick={() => setTextFileContext(null)}
                          aria-label="Hapus dokumen lampiran"
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {(isListening || isTranscribingAudio) && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1a73e8]/25 bg-white px-3 py-2 text-xs dark:border-[#8ab4f8]/30 dark:bg-[#282a2c]">
                    {isTranscribingAudio ? (
                      <div className="flex items-center gap-2 font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Mengubah suara menjadi teks...</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                          <span
                            aria-hidden="true"
                            className="inline-block h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse"
                          />
                          <span>
                            Merekam suara · {formatRecordingDuration(recordingSeconds)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => stopRecordingWithAction('cancel')}
                            aria-label="Batalkan rekaman suara"
                            className="rounded-lg px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-100 dark:text-[#c4c7c5] dark:hover:bg-[#3c4043]"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => stopRecordingWithAction('draft')}
                            aria-label="Ubah suara menjadi teks"
                            className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-[#1f1f1f] hover:bg-slate-100 dark:border-[#3c4043] dark:text-[#e3e3e3] dark:hover:bg-[#3c4043]"
                          >
                            Transkrip
                          </button>
                          <button
                            type="button"
                            onClick={() => stopRecordingWithAction('send')}
                            aria-label="Kirim pesan suara"
                            className="rounded-lg bg-[#1a73e8] px-2.5 py-1 font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314]"
                          >
                            Kirim Suara
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Tanyakan apa saja..."
                  aria-label="Kolom perintah IlhamGPT"
                  className="max-h-40 w-full resize-none bg-transparent px-1.5 py-1 text-[15px] text-[#1f1f1f] placeholder:text-slate-500 focus:outline-none dark:text-[#e3e3e3] dark:placeholder:text-[#9aa0a6]"
                />

                {mode !== 'chat' && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d3e3fd] px-3 py-1 text-xs font-medium text-[#041e49] dark:bg-[#004a77] dark:text-[#c2e7ff] whitespace-nowrap">
                      <span>{MODE_LABELS[mode]}</span>
                      <button
                        type="button"
                        onClick={() => setMode('chat')}
                        aria-label={`Nonaktifkan mode ${MODE_LABELS[mode]}`}
                        className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  </div>
                )}

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileProcess(file);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileProcess(file);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.tsv,.xlsx,.xls,.json,.docx,.doc,.pdf,.txt,.md,.sql,.py,.log,.xml,.yaml,.yml,.html,.css,.js,.ts,.tsx,.jsx,.php,.java,.cpp,.c,.sh,.mp3,.wav,.m4a,.ogg,.webm,.aac,.flac"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileProcess(file);
                        e.target.value = '';
                      }}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setOpenPopover((prev) => (prev === 'plus' ? null : 'plus'))
                      }
                      aria-label="Tambah lampiran atau data"
                      aria-expanded={openPopover === 'plus'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] transition-colors shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenPopover((prev) => (prev === 'tools' ? null : 'tools'))
                      }
                      aria-label="Pilih mode kecerdasan"
                      aria-expanded={openPopover === 'tools'}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode !== 'chat'
                          ? 'text-[#1a73e8] hover:bg-[#d3e3fd]/50 dark:text-[#8ab4f8] dark:hover:bg-[#004a77]/40'
                          : 'text-slate-600 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Alat</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenPopover((prev) => (prev === 'depth' ? null : 'depth'))
                      }
                      aria-label="Kedalaman Penalaran"
                      aria-expanded={openPopover === 'depth'}
                      className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] transition-colors whitespace-nowrap"
                    >
                      <span>{depth === 'deep' ? 'Mendalam' : 'Cepat'}</span>
                      <ChevronDown className="h-3 w-3 opacity-75" />
                    </button>

                    <button
                      type="button"
                      disabled={isTranscribingAudio}
                      onClick={handleToggleVoiceInput}
                      aria-label={isListening ? 'Selesai merekam suara' : 'Rekam pesan suara'}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                        isListening
                          ? 'bg-red-500/15 text-red-600 dark:bg-red-500/20 dark:text-red-400'
                          : 'text-slate-600 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
                      }`}
                    >
                      {isListening ? (
                        <MicOff className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </button>

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={() => abortControllerRef.current?.abort()}
                        aria-label="Hentikan generasi jawaban"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1f1f1f] text-white hover:opacity-90 dark:bg-[#e3e3e3] dark:text-[#131314]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          !inputText.trim() &&
                          !attachment &&
                          !textFileContext &&
                          !activeDataset
                        }
                        onClick={() => sendMessage()}
                        aria-label="Kirim pesan"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1a73e8] text-white hover:bg-[#1557b0] disabled:bg-slate-300/80 disabled:text-slate-500 dark:bg-[#8ab4f8] dark:text-[#131314] dark:disabled:bg-[#282a2c] dark:disabled:text-[#5f6368] transition-colors"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <p className="mt-1.5 text-center text-[11px] text-slate-400 dark:text-[#8e918f]">
                ©2026 Ilham Fazril. Hak Cipta Dilindungi Undang-Undang.
              </p>
            </div>
          </div>
        </div>

        {/* Split-Screen Right Canvas Panel */}
        {canvasOpen && (
          <div className="w-full lg:w-[48%] shrink-0">
            <CanvasPanel
              artifact={activeCanvas}
              dataset={activeDataset}
              onClose={() => setCanvasOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Confirm Delete Conversation Dialog (Long-press Mobile & Desktop) */}
      {pendingDeleteConv &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-conv-title"
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-[#3c4043] dark:bg-[#1e1f20]"
            >
              <h2
                id="delete-conv-title"
                className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]"
              >
                Hapus percakapan?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
                Percakapan <span className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">&ldquo;{pendingDeleteConv.title}&rdquo;</span> akan dihapus dari daftar riwayat Anda.
              </p>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteConv(null)}
                  className="rounded-full px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const target = pendingDeleteConv;
                    setPendingDeleteConv(null);
                    await handleDeleteConversation(target);
                  }}
                  className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 transition-colors"
                >
                  Hapus
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
