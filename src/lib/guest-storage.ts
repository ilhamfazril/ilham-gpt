import type { ConversationItem } from './types';

export const GUEST_CONVERSATIONS_STORAGE_KEY = 'ilhamgpt_guest_conversations_v1';
const ACCOUNT_CONVERSATIONS_KEY_PREFIX = 'ilhamgpt_account_conversations_v1_';
const MAX_STORED_CONVERSATIONS = 25;

export function getAccountStorageKey(uid: string): string {
  return `${ACCOUNT_CONVERSATIONS_KEY_PREFIX}${uid.trim()}`;
}

export function sanitizeConversationForStorage(conv: ConversationItem): ConversationItem {
  return {
    ...conv,
    messages: conv.messages
      .filter((m) => !m.isStreaming)
      .map((m) => ({
        ...m,
        // Keep compressed preview thumbnails (<= 95KB) across browser restarts while guarding localStorage quota
        attachmentPreview:
          m.attachmentPreview && m.attachmentPreview.dataUrl.length <= 95_000
            ? m.attachmentPreview
            : undefined,
      })),
    dataset: conv.dataset
      ? {
          ...conv.dataset,
          allRows: conv.dataset.allRows.slice(0, 80),
        }
      : null,
  };
}

function parseStoredConversationList(raw: string | null): ConversationItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ConversationItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.messages)
    );
  } catch {
    return [];
  }
}

export function loadGuestConversations(): ConversationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseStoredConversationList(
      window.localStorage.getItem(GUEST_CONVERSATIONS_STORAGE_KEY)
    );
  } catch {
    return [];
  }
}

export function saveGuestConversations(conversations: ConversationItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = conversations
      .filter((c) => !c.dbId && c.messages.length > 0)
      .slice(0, MAX_STORED_CONVERSATIONS)
      .map(sanitizeConversationForStorage);
    window.localStorage.setItem(GUEST_CONVERSATIONS_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota / restricted iframe errors gracefully
  }
}

export function loadAccountConversations(uid: string): ConversationItem[] {
  if (typeof window === 'undefined' || !uid.trim()) return [];
  try {
    return parseStoredConversationList(
      window.localStorage.getItem(getAccountStorageKey(uid))
    );
  } catch {
    return [];
  }
}

export function saveAccountConversations(
  uid: string,
  conversations: ConversationItem[]
): void {
  if (typeof window === 'undefined' || !uid.trim()) return;
  try {
    const compact = conversations
      .filter((c) => c.messages.length > 0 || Boolean(c.dbId))
      .slice(0, MAX_STORED_CONVERSATIONS)
      .map(sanitizeConversationForStorage);
    window.localStorage.setItem(getAccountStorageKey(uid), JSON.stringify(compact));
  } catch {
    // Ignore storage quota / restricted iframe errors gracefully
  }
}

export function mergeAccountConversations(
  cloudList: ConversationItem[],
  cachedList: ConversationItem[]
): ConversationItem[] {
  const cachedByDbId = new Map<number, ConversationItem>();
  for (const item of cachedList) {
    if (typeof item.dbId === 'number') {
      cachedByDbId.set(item.dbId, item);
    }
  }

  const hydratedCloud = cloudList.map((cloudItem) => {
    if (typeof cloudItem.dbId !== 'number') return cloudItem;
    const cached = cachedByDbId.get(cloudItem.dbId);
    if (!cached) return cloudItem;
    return {
      ...cloudItem,
      messages: cloudItem.messages.length > 0 ? cloudItem.messages : cached.messages,
      dataset: cloudItem.dataset ?? cached.dataset ?? null,
    };
  });

  const seenIds = new Set(hydratedCloud.map((c) => c.id));
  const unsyncedLocal = cachedList.filter(
    (c) => !c.dbId && c.messages.length > 0 && !seenIds.has(c.id)
  );

  return [...unsyncedLocal, ...hydratedCloud]
    .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''))
    .slice(0, MAX_STORED_CONVERSATIONS);
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' blok kode tersedia di layar. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]{1,3}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatConversationAsMarkdown(conv: ConversationItem): string {
  const lines: string[] = [
    `# ${conv.title}`,
    '',
    `Mode: ${conv.mode} · Diperbarui: ${conv.updatedAt}`,
    '',
    '---',
    '',
  ];

  for (const msg of conv.messages) {
    if (msg.error) continue;
    lines.push(msg.role === 'user' ? '## Pengguna' : '## IlhamGPT');
    lines.push('');
    lines.push(msg.content);
    if (msg.sources && msg.sources.length > 0) {
      lines.push('');
      lines.push('**Sumber:**');
      for (const s of msg.sources) {
        lines.push(`- [${s.title}](${s.uri})`);
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
