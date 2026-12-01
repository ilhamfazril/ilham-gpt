import type { ConversationItem } from './types';

export const GUEST_CONVERSATIONS_STORAGE_KEY = 'ilhamgpt_guest_conversations_v1';
const MAX_STORED_CONVERSATIONS = 25;

export function sanitizeConversationForStorage(conv: ConversationItem): ConversationItem {
  return {
    ...conv,
    messages: conv.messages
      .filter((m) => !m.isStreaming)
      .map((m) => ({
        ...m,
        // Strip large base64 data URLs if > 40KB to respect browser localStorage limits
        attachmentPreview:
          m.attachmentPreview && m.attachmentPreview.dataUrl.length <= 45_000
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

export function loadGuestConversations(): ConversationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_CONVERSATIONS_STORAGE_KEY);
    if (!raw) return [];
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
