'use client';

import { Globe, Loader2, Send, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { ConnectorRecord, DatasetAnalysis } from '@/lib/types';

interface ConnectorModalProps {
  open: boolean;
  initialTab?: 'fetch' | 'webhook';
  initialSummary?: string;
  isSignedIn: boolean;
  savedConnectors: ConnectorRecord[];
  onClose: () => void;
  onDatasetFetched: (dataset: DatasetAnalysis) => void;
  onTextFetched: (name: string, preview: string) => void;
  onSaveConnector: (payload: {
    name: string;
    type: 'rest_api' | 'webhook';
    endpointUrl: string;
    lastStatus?: string;
  }) => Promise<void>;
  onDeleteConnector: (id: number) => Promise<void>;
}

const PUBLIC_API_PRESETS = [
  {
    name: 'Data Postingan JSONPlaceholder',
    url: 'https://jsonplaceholder.typicode.com/posts?_limit=20',
  },
  {
    name: 'Data Pengguna JSONPlaceholder',
    url: 'https://jsonplaceholder.typicode.com/users',
  },
];

export function ConnectorModal({
  open,
  initialTab = 'fetch',
  initialSummary = '',
  isSignedIn,
  savedConnectors,
  onClose,
  onDatasetFetched,
  onTextFetched,
  onSaveConnector,
  onDeleteConnector,
}: ConnectorModalProps) {
  const [activeTab, setActiveTab] = useState<'fetch' | 'webhook'>(initialTab);
  const [name, setName] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [webhookTitle, setWebhookTitle] = useState('Ringkasan Analisis IlhamGPT');
  const [webhookBody, setWebhookBody] = useState(initialSummary);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleFetchData = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/connectors/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: endpointUrl,
          name: name.trim() || undefined,
          bearerToken: bearerToken.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        kind?: 'dataset' | 'text';
        dataset?: DatasetAnalysis;
        name?: string;
        textPreview?: string;
      };

      if (!res.ok) {
        setError(json.error || 'Gagal menarik data dari URL.');
        return;
      }

      if (isSignedIn && endpointUrl.trim()) {
        await onSaveConnector({
          name: name.trim() || new URL(endpointUrl.trim()).hostname,
          type: 'rest_api',
          endpointUrl: endpointUrl.trim(),
          lastStatus: 'Berhasil ditarik',
        });
      }

      if (json.kind === 'dataset' && json.dataset) {
        onDatasetFetched(json.dataset);
        onClose();
      } else if (json.kind === 'text' && json.textPreview) {
        onTextFetched(json.name || 'Data Eksternal', json.textPreview);
        onClose();
      }
    } catch {
      setError('Terjadi gangguan jaringan saat menghubungi endpoint.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/connectors/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: endpointUrl,
          title: webhookTitle,
          summary: webhookBody,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok) {
        setError(json.error || 'Gagal mengirim ringkasan ke webhook.');
        return;
      }

      if (isSignedIn && endpointUrl.trim()) {
        await onSaveConnector({
          name: name.trim() || 'Webhook Tim',
          type: 'webhook',
          endpointUrl: endpointUrl.trim(),
          lastStatus: 'Terkirim',
        });
      }

      setSuccessMsg('Ringkasan analisis berhasil dikirim ke endpoint webhook.');
    } catch {
      setError('Terjadi gangguan saat mengirim ke webhook.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connector-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-[#3c4043] dark:bg-[#1e1f20]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-[#2e3033]">
          <div>
            <h2
              id="connector-modal-title"
              className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]"
            >
              Konektor Data & Integrasi Eksternal
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">
              Hubungkan sumber REST API/CSV publik atau kirim ringkasan ke webhook tim.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal konektor"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#131314]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('fetch');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'fetch'
                  ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                  : 'text-slate-600 dark:text-[#9aa0a6]'
              }`}
            >
              Tarik Data API / URL
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('webhook');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'webhook'
                  ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                  : 'text-slate-600 dark:text-[#9aa0a6]'
              }`}
            >
              Kirim ke Webhook
            </button>
          </div>
        </div>

        {activeTab === 'fetch' ? (
          <form onSubmit={handleFetchData} className="space-y-4 p-6">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-[#c4c7c5]">
                Contoh Endpoint Publik Siap Uji
              </span>
              <div className="flex flex-wrap gap-2">
                {PUBLIC_API_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      setName(preset.name);
                      setEndpointUrl(preset.url);
                    }}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                  Nama Sumber (Opsional)
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Misal: Laporan Penjualan API"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3]"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                  Bearer Token (Opsional)
                </span>
                <input
                  type="password"
                  value={bearerToken}
                  onChange={(e) => setBearerToken(e.target.value)}
                  placeholder="Token API privat jika diperlukan"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3]"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                URL Endpoint JSON / CSV
              </span>
              <input
                type="url"
                required
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://api.domainanda.com/v1/data.json"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3]"
              />
            </label>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] disabled:opacity-60 dark:bg-[#8ab4f8] dark:text-[#131314]"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                <span>{loading ? 'Mengambil Data...' : 'Ambil & Analisis Data'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSendWebhook} className="space-y-4 p-6">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                URL Webhook (Slack / Discord / n8n / Zapier)
              </span>
              <input
                type="url"
                required
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3]"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                Judul Laporan
              </span>
              <input
                type="text"
                value={webhookTitle}
                onChange={(e) => setWebhookTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3]"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-[#c4c7c5]">
                Isi Ringkasan
              </span>
              <textarea
                rows={4}
                required
                value={webhookBody}
                onChange={(e) => setWebhookBody(e.target.value)}
                placeholder="Tulis atau tempel ringkasan analisis yang ingin dikirim..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3]"
              />
            </label>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            )}
            {successMsg && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                {successMsg}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c]"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] disabled:opacity-60 dark:bg-[#8ab4f8] dark:text-[#131314]"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{loading ? 'Mengirim...' : 'Kirim Ringkasan'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Saved Connectors stored in Cloud SQL */}
        {savedConnectors.length > 0 && (
          <div className="border-t border-slate-200 px-6 py-4 dark:border-[#2e3033]">
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
              Konektor Tersimpan di Akun Anda
            </p>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {savedConnectors.map((conn) => (
                <div
                  key={conn.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#2e3033]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab(conn.type === 'webhook' ? 'webhook' : 'fetch');
                      setName(conn.name);
                      setEndpointUrl(conn.endpointUrl);
                    }}
                    className="min-w-0 text-left hover:underline"
                  >
                    <p className="truncate font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                      {conn.name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                      {conn.type === 'webhook' ? 'Webhook' : 'REST API'} · {conn.endpointUrl}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteConnector(conn.id)}
                    aria-label={`Hapus konektor ${conn.name}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-[#282a2c]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
