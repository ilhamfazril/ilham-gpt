'use client';

import { Check, Copy, PanelRightOpen } from 'lucide-react';
import { isValidElement, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { CanvasArtifact } from '@/lib/types';

interface MarkdownRendererProps {
  content: string;
  onOpenCodeInCanvas?: (artifact: CanvasArtifact) => void;
}

function extractTextFromChildren(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromChildren).join('');
  }
  if (isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextFromChildren(node.props.children);
  }
  return '';
}

function CodeBlockFrame({
  language,
  codeText,
  onOpenInCanvas,
}: {
  language: string;
  codeText: string;
  onOpenInCanvas?: (artifact: CanvasArtifact) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted frames
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 bg-[#f8fafc] dark:border-[#2e3033] dark:bg-[#1b1c1d]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:border-[#2e3033] dark:bg-[#232426] dark:text-[#9aa0a6]">
        <span className="uppercase tracking-wide font-mono">{language || 'kode'}</span>
        <div className="flex items-center gap-1.5">
          {onOpenInCanvas && codeText.split('\n').length >= 3 && (
            <button
              type="button"
              onClick={() =>
                onOpenInCanvas({
                  id: `code_${Date.now()}`,
                  kind: 'code',
                  title: `Kode ${language ? language.toUpperCase() : 'Skrip'}`,
                  code: {
                    language: language || 'text',
                    content: codeText,
                  },
                })
              }
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] hover:bg-slate-200/80 dark:hover:bg-[#2e3033]"
            >
              <PanelRightOpen className="h-3 w-3" />
              <span>Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            aria-label={`Salin blok kode ${language || 'teks'}`}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] hover:bg-slate-200/80 dark:hover:bg-[#2e3033]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#0f9d58]" />
                <span className="text-[#0f9d58]">Disalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="ilham-code-pre overflow-x-auto p-3.5 text-xs leading-relaxed font-mono text-[#1f1f1f] dark:text-[#e3e3e3]">
        <code>{codeText}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({
  content,
  onOpenCodeInCanvas,
}: MarkdownRendererProps) {
  return (
    <div className="ilham-prose text-[#1f1f1f] dark:text-[#e3e3e3]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            if (isValidElement<{ className?: string; children?: React.ReactNode }>(children)) {
              const cls = children.props.className || '';
              const match = /language-([\w-]+)/.exec(cls);
              const language = match ? match[1] : '';
              const rawCode = extractTextFromChildren(children.props.children).replace(/\n$/, '');
              return (
                <CodeBlockFrame
                  language={language}
                  codeText={rawCode}
                  onOpenInCanvas={onOpenCodeInCanvas}
                />
              );
            }
            return <pre>{children}</pre>;
          },
          table({ children }) {
            return (
              <div className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-[#2e3033]">
                <table className="!my-0 w-full border-collapse text-sm">{children}</table>
              </div>
            );
          },
          code({ className, children, ...rest }) {
            const isBlock = Boolean(className && className.includes('language-'));
            if (isBlock) {
              return (
                <code className={className} {...rest}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-[#1f1f1f] dark:bg-[#282a2c] dark:text-[#e3e3e3]"
                {...rest}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
