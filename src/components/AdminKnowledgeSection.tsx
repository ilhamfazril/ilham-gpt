'use client';

import type { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  KnowledgeCategory,
  KnowledgeEntryRecord,
} from '@/lib/knowledge-brain';

interface AdminKnowledgeSectionProps {
  user: User;
  unlockToken: string;
  visible: boolean;
  onCountChange?: (count: number) => void;
  onUnauthorized?: (reason?: string) => void;
}

type StatusFilter = 'all' | 'active' | 'inactive';

const CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  platform: 'Platform & Rilis',
  profil: 'Profil Seseorang',
  panduan: 'Panduan / FAQ',
  umum: 'Pengetahuan Umum',
};

function formatDateId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function AdminKnowledgeSection({
  user,
  unlockToken,
  visible,
  onCountChange,
  onUnauthorized,
}: AdminKnowledgeSectionProps) {
  const [entries, setEntries] = useState<KnowledgeEntryRecord[]>([]);
  const [databaseConfigured, setDatabaseConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<KnowledgeCategory>('profil');
  const [keywordsInput, setKeywordsInput] = useState('');
  const [contentInput, setContentInput] = useState('');
  const [isActiveInput, setIsActiveInput] = useState(true);
  const [isCoreInput, setIsCoreInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [busyRowId, setBusyRowId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const onCountChangeRef = useRef(onCountChange);
  const onUnauthorizedRef = useRef(onUnauthorized);
  onCountChangeRef.current = onCountChange;
  onUnauthorizedRef.current = onUnauthorized;

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let idToken = await user.getIdToken();
      let res = await fetch('/api/admin/knowledge', {
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Unlock': unlockToken,
        },
        cache: 'no-store',
      });

      if (res.status === 401) {
        idToken = await user.getIdToken(true);
        res = await fetch('/api/admin/knowledge', {
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Unlock': unlockToken,
          },
          cache: 'no-store',
        });
      }

      const data = (await res.json()) as {
        databaseConfigured?: boolean;
        entries?: KnowledgeEntryRecord[];
        error?: string;
      };

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          onUnauthorizedRef.current?.(data.error);
          return;
        }
        setError(data.error || 'Gagal memuat kamus Otak IlhamGPT.');
        return;
      }

      const list = Array.isArray(data.entries) ? data.entries : [];
      setEntries(list);
      setDatabaseConfigured(data.databaseConfigured !== false);
      onCountChangeRef.current?.(list.length);
    } catch {
      setError('Tidak dapat terhubung ke server untuk memuat Otak IlhamGPT.');
    } finally {
      setLoading(false);
    }
  }, [user, unlockToken]);

  useEffect(() => {
    void fetchEntries();
  }, [fetchEntries]);

  const openCreateForm = () => {
    setEditingId(null);
    setTitleInput('');
    setCategoryInput('profil');
    setKeywordsInput('');
    setContentInput('');
    setIsActiveInput(true);
    setIsCoreInput(false);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (entry: KnowledgeEntryRecord) => {
    setEditingId(entry.id);
    setTitleInput(entry.title);
    setCategoryInput(entry.category);
    setKeywordsInput(entry.keywords);
    setContentInput(entry.content);
    setIsActiveInput(entry.isActive);
    setIsCoreInput(entry.isCore);
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedTitle = titleInput.trim();
    const trimmedContent = contentInput.trim();
    if (trimmedTitle.length < 2) {
      setFormError('Judul topik minimal 2 karakter.');
      return;
    }
    if (trimmedContent.length < 5) {
      setFormError('Isi fakta atau jawaban minimal 5 karakter.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setNotice(null);

    try {
      const idToken = await user.getIdToken();
      const endpoint =
        editingId !== null
          ? `/api/admin/knowledge/${editingId}`
          : '/api/admin/knowledge';
      const method = editingId !== null ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Unlock': unlockToken,
        },
        body: JSON.stringify({
          title: trimmedTitle,
          category: categoryInput,
          keywords: keywordsInput.trim(),
          content: trimmedContent,
          isActive: isActiveInput,
          isCore: isCoreInput,
        }),
      });

      const data = (await res.json()) as {
        entry?: KnowledgeEntryRecord;
        error?: string;
      };

      if (!res.ok || !data.entry) {
        if (res.status === 401 || res.status === 403) {
          onUnauthorizedRef.current?.(data.error);
          return;
        }
        setFormError(data.error || 'Gagal menyimpan pengetahuan.');
        return;
      }

      const savedEntry = data.entry;
      setEntries((prev) => {
        const next =
          editingId !== null
            ? prev.map((item) => (item.id === editingId ? savedEntry : item))
            : [savedEntry, ...prev];
        onCountChangeRef.current?.(next.length);
        return next;
      });
      setNotice(
        editingId !== null
          ? `Topik "${savedEntry.title}" berhasil diperbarui.`
          : `Topik "${savedEntry.title}" ditambahkan ke Otak IlhamGPT.`
      );
      closeForm();
    } catch {
      setFormError('Koneksi ke server terganggu saat menyimpan data.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (entry: KnowledgeEntryRecord) => {
    if (busyRowId !== null) return;
    setBusyRowId(entry.id);
    setError(null);
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch(`/api/admin/knowledge/${entry.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Unlock': unlockToken,
        },
        body: JSON.stringify({ isActive: !entry.isActive }),
      });

      const data = (await res.json()) as {
        entry?: KnowledgeEntryRecord;
        error?: string;
      };

      if (!res.ok || !data.entry) {
        if (res.status === 401 || res.status === 403) {
          onUnauthorizedRef.current?.(data.error);
          return;
        }
        setError(data.error || 'Gagal mengubah status entri.');
        return;
      }

      const updatedEntry = data.entry;
      setEntries((prev) =>
        prev.map((item) => (item.id === updatedEntry.id ? updatedEntry : item))
      );
      setNotice(
        updatedEntry.isActive
          ? `"${updatedEntry.title}" diaktifkan.`
          : `"${updatedEntry.title}" dinonaktifkan sementara.`
      );
    } catch {
      setError('Gagal memperbarui status entri.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (busyRowId !== null) return;
    setBusyRowId(id);
    setError(null);
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch(`/api/admin/knowledge/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Unlock': unlockToken,
        },
      });

      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          onUnauthorizedRef.current?.(data.error);
          return;
        }
        setError(data.error || 'Gagal menghapus entri.');
        return;
      }

      setEntries((prev) => {
        const next = prev.filter((item) => item.id !== id);
        onCountChangeRef.current?.(next.length);
        return next;
      });
      setConfirmDeleteId(null);
      if (editingId === id) {
        closeForm();
      }
      setNotice('Entri pengetahuan berhasil dihapus.');
    } catch {
      setError('Gagal menghubungi server saat menghapus entri.');
    } finally {
      setBusyRowId(null);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.keywords} ${item.content} ${CATEGORY_LABELS[item.category]}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, searchQuery, statusFilter]);

  const activeCount = useMemo(
    () => entries.filter((e) => e.isActive).length,
    [entries]
  );

  if (!visible) return null;

  return (
    <div className="space-y-5">
      {/* Info Banner */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e3033] dark:bg-[#1e1f20]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            <BookOpen className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
            <span>Kamus & Otak Resmi IlhamGPT</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
            Fakta yang Anda simpan di sini otomatis diprioritaskan oleh IlhamGPT saat pengguna bertanya, lengkap dengan sitasi{' '}
            <span className="font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
              Sumber Resmi Platform IlhamGPT
            </span>{' '}
            di bawah jawaban.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchEntries()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 disabled:opacity-60 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1a73e8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Pengetahuan</span>
          </button>
        </div>
      </div>

      {!databaseConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          Database PostgreSQL belum tersambung di lingkungan ini. Menampilkan data bawaan rilis v1.0 sebagai pratinjau baca-saja sampai <span className="font-mono font-medium">DATABASE_URL</span> dihubungkan.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="rounded p-0.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit Knowledge Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-[#2e3033] dark:bg-[#1e1f20]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-[#2e3033]">
            <h2 className="font-display text-base font-semibold">
              {editingId !== null ? 'Edit Pengetahuan IlhamGPT' : 'Tambah Pengetahuan Baru'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Tutup formulir pengetahuan"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="brain-title"
                className="block text-xs font-medium text-slate-700 dark:text-[#c4c7c5]"
              >
                Judul Topik
              </label>
              <input
                id="brain-title"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                maxLength={160}
                placeholder="Misal: Profil Budi Santoso atau Jadwal Rilis Fitur"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
              />
            </div>

            <div>
              <label
                htmlFor="brain-category"
                className="block text-xs font-medium text-slate-700 dark:text-[#c4c7c5]"
              >
                Kategori
              </label>
              <select
                id="brain-category"
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value as KnowledgeCategory)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
              >
                <option value="platform">Platform & Rilis</option>
                <option value="profil">Profil Seseorang</option>
                <option value="panduan">Panduan / FAQ</option>
                <option value="umum">Pengetahuan Umum</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="brain-keywords"
              className="block text-xs font-medium text-slate-700 dark:text-[#c4c7c5]"
            >
              Kata Kunci Pemicu <span className="font-normal text-slate-400">(pisahkan dengan koma)</span>
            </label>
            <input
              id="brain-keywords"
              type="text"
              value={keywordsInput}
              onChange={(e) => setKeywordsInput(e.target.value)}
              maxLength={400}
              placeholder="Misal: siapa budi, profil budi, budi santoso, pembuat web"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="brain-content"
                className="block text-xs font-medium text-slate-700 dark:text-[#c4c7c5]"
              >
                Isi Fakta / Jawaban Resmi
              </label>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {contentInput.length}/6000
              </span>
            </div>
            <textarea
              id="brain-content"
              rows={5}
              value={contentInput}
              onChange={(e) => setContentInput(e.target.value)}
              maxLength={6000}
              placeholder="Tuliskan fakta lengkap dan akurat yang harus dijawab oleh IlhamGPT saat topik ini ditanyakan..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
            />
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:gap-6">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#c4c7c5] cursor-pointer">
              <input
                type="checkbox"
                checked={isActiveInput}
                onChange={(e) => setIsActiveInput(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#1a73e8]"
              />
              <span>Aktif digunakan AI saat menjawab</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#c4c7c5] cursor-pointer">
              <input
                type="checkbox"
                checked={isCoreInput}
                onChange={(e) => setIsCoreInput(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#1a73e8]"
              />
              <span>Prioritas Inti Platform (pembuat, rilis, profil utama)</span>
            </label>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-[#2e3033]">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] disabled:opacity-60 dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>
                {editingId !== null ? 'Simpan Perubahan' : 'Simpan Pengetahuan'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Search, Filter & Entries List */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-[#2e3033] dark:bg-[#1e1f20]">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e3033]">
          <div
            role="tablist"
            aria-label="Filter status kamus pengetahuan"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#131314]"
          >
            {(
              [
                { id: 'all', label: `Semua (${entries.length})` },
                { id: 'active', label: `Aktif (${activeCount})` },
                { id: 'inactive', label: `Nonaktif (${entries.length - activeCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                    : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari topik, kata kunci, atau isi..."
              aria-label="Cari pengetahuan di Otak IlhamGPT"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
            />
          </div>
        </div>

        {loading && entries.length === 0 ? (
          <div className="space-y-3 p-5">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-lg border border-slate-200 bg-[#f8fafc] dark:border-[#2e3033] dark:bg-[#131314]"
              />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
              {entries.length === 0
                ? 'Belum ada pengetahuan tersimpan di Otak IlhamGPT.'
                : 'Tidak ada entri yang cocok dengan pencarian Anda.'}
            </p>
            {entries.length === 0 && (
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Pengetahuan Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-[#2e3033]">
            {filteredEntries.map((entry) => {
              const isBusy = busyRowId === entry.id;
              const isConfirmingDelete = confirmDeleteId === entry.id;
              return (
                <article key={entry.id} className="p-5 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#9aa0a6]">
                        <span>{CATEGORY_LABELS[entry.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            entry.isActive
                              ? 'font-medium text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-[#9aa0a6]'
                          }
                        >
                          {entry.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                        {entry.isCore && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
                              <ShieldCheck className="h-3 w-3" />
                              <span>Prioritas Inti</span>
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Diperbarui {formatDateId(entry.updatedAt)}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                        {entry.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(entry)}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                      >
                        {entry.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditForm(entry)}
                        aria-label={`Edit ${entry.title}`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 disabled:opacity-60 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(entry.id)}
                            className="inline-flex min-h-[36px] items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
                          >
                            {isBusy ? 'Menghapus...' : 'Ya, Hapus'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#c4c7c5]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(entry.id)}
                          aria-label={`Hapus ${entry.title}`}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-900/50 dark:bg-[#131314] dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap dark:text-[#c4c7c5]">
                    {entry.content}
                  </p>

                  {entry.keywords && (
                    <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">
                      Kata kunci pemicu: <span className="font-mono">{entry.keywords}</span>
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
