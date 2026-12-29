'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Figma,
  Film,
  Loader2,
  Sparkles,
  Ticket,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DEV_STATUSES,
  PLATFORMS,
  PRIORITIES,
  QA_STATUSES,
  type Bug,
  type CreateBugInput,
  type DevStatus,
  type MediaItem,
  type Platform,
  type Priority,
  type QaStatus,
} from '@/types/bugflow';
import { isSupportedMediaFile, mediaUrlToBase64 } from '@/lib/media';
import { uploadMedia } from '@/lib/repository';
import { cn, extractBugNotes, extractBugReferences, serializeBugReferences } from '@/lib/utils';
import { useToast } from '@/components/ToastProvider';
import { getSavedGeminiKey } from '@/components/SetupGuideModal';

interface BugFormDrawerProps {
  open: boolean;
  projectId: string;
  editingBug: Bug | null;
  onClose: () => void;
  onSubmit: (payload: CreateBugInput, editingBugId?: number | string) => Promise<void>;
  onOpenSettings?: () => void;
}

export function BugFormDrawer({
  open,
  projectId,
  editingBug,
  onClose,
  onSubmit,
  onOpenSettings,
}: BugFormDrawerProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [platform, setPlatform] = useState<Platform>('Website');
  const [priority, setPriority] = useState<Priority>('P2 - Medium');
  const [devStatus, setDevStatus] = useState<DevStatus>('Need to Fix');
  const [qaStatus, setQaStatus] = useState<QaStatus>('Submitted');
  const [actualResult, setActualResult] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [figmaUrl, setFigmaUrl] = useState('');
  const [devNote, setDevNote] = useState('');
  const [qaNote, setQaNote] = useState('');
  const [documentation, setDocumentation] = useState<MediaItem[]>([]);

  const [isDragging, setIsDragging] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiContext, setAiContext] = useState('');
  const aiAbortRef = useRef<AbortController | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) {
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
      return;
    }
    setFormError('');
    setAiContext('');
    if (editingBug) {
      setPlatform(editingBug.platform);
      setPriority(editingBug.priority);
      setDevStatus(editingBug.dev_status);
      setQaStatus(editingBug.qa_status);
      setActualResult(editingBug.actual_result);
      setExpectedResult(editingBug.expected_result);
      const refs = extractBugReferences(editingBug);
      setTicketUrl(refs.ticket_url ?? '');
      setFigmaUrl(refs.figma_url ?? '');
      const notes = extractBugNotes(editingBug);
      setDevNote(notes.dev_note ?? '');
      setQaNote(notes.qa_note ?? '');
      setDocumentation(editingBug.documentation ?? []);
    } else {
      setPlatform('Website');
      setPriority('P2 - Medium');
      setDevStatus('Need to Fix');
      setQaStatus('Submitted');
      setActualResult('');
      setExpectedResult('');
      setTicketUrl('');
      setFigmaUrl('');
      setDevNote('');
      setQaNote('');
      setDocumentation([]);
    }
  }, [open, editingBug]);

  const handleFilesAdded = useCallback(
    async (files: File[]) => {
      const validFiles = files.filter(isSupportedMediaFile);
      if (validFiles.length === 0) {
        toast.error('Format file tidak didukung', 'Gunakan gambar (.png, .jpg, .webp) atau video (.mp4, .webm, .mov).');
        return;
      }

      setUploadingCount((c) => c + validFiles.length);
      try {
        const uploaded = await Promise.all(
          validFiles.map((file) => uploadMedia(projectId, file))
        );
        setDocumentation((prev) => [...prev, ...uploaded]);
        toast.success(
          `${uploaded.length} media ditambahkan`,
          'Gambar otomatis dikompresi dan siap dipreview.'
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal mengunggah media.';
        toast.error('Upload gagal', message);
      } finally {
        setUploadingCount((c) => Math.max(0, c - validFiles.length));
      }
    },
    [projectId, toast]
  );

  // Global clipboard Ctrl+V listener while drawer is open
  useEffect(() => {
    if (!open) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const mediaFiles: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file && isSupportedMediaFile(file)) {
            const ext = file.type.split('/')[1] || 'png';
            const namedFile =
              file.name && file.name !== 'image.png'
                ? file
                : new File([file], `pasted-${Date.now()}.${ext}`, { type: file.type });
            mediaFiles.push(namedFile);
          }
        }
      }

      if (mediaFiles.length > 0) {
        e.preventDefault();
        void handleFilesAdded(mediaFiles);
      }
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };

    window.addEventListener('paste', handlePaste);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open, submitting, onClose, handleFilesAdded]);

  if (!open) return null;

  const firstImage = documentation.find((m) => m.type === 'image');

  const handleCancelAi = () => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
  };

  const handleAiAutoFill = async () => {
    if (!firstImage) {
      toast.info('Tambahkan screenshot dahulu', 'Tempel (Ctrl+V) atau unggah minimal 1 gambar untuk memakai AI Auto-Fill.');
      return;
    }

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setAiLoading(true);
    try {
      const { mimeType, data } = await mediaUrlToBase64(firstImage.url);
      if (controller.signal.aborted) return;

      const savedKey = getSavedGeminiKey();

      const res = await fetch('/api/ai/analyze-screenshot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(savedKey ? { 'x-gemini-api-key': savedKey } : {}),
        },
        body: JSON.stringify({
          imageBase64: data,
          mimeType,
          platform,
          context: aiContext.trim() || undefined,
        }),
        signal: controller.signal,
      });

      const json = (await res.json()) as {
        code?: string;
        error?: string;
        actual_result?: string;
        expected_result?: string;
        priority?: Priority;
        note?: string;
      };

      if (!res.ok) {
        if (json.code === 'MISSING_API_KEY' && onOpenSettings) {
          toast.error('API Key Gemini belum diatur', 'Masukkan Gemini API key di pengaturan untuk mengaktifkan AI Auto-Fill.');
          onOpenSettings();
          return;
        }
        throw new Error(json.error || 'Gagal menganalisis screenshot.');
      }

      if (json.actual_result) setActualResult(json.actual_result);
      if (json.expected_result) setExpectedResult(json.expected_result);
      if (json.priority) setPriority(json.priority);
      if (json.note && !devNote.trim()) setDevNote(json.note);

      toast.success('Draft bug diisi oleh AI', 'Silakan tinjau atau sesuaikan sebelum menyimpan.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info('Analisis AI dibatalkan');
        return;
      }
      toast.error('AI Auto-Fill gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiLoading(false);
    }
  };

  const handleRemoveMedia = (id: string) => {
    setDocumentation((prev) => prev.filter((item) => item.id !== id));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualResult.trim() || !expectedResult.trim()) {
      setFormError('Actual Result dan Expected Result wajib diisi.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      await onSubmit(
        {
          platform,
          priority,
          dev_status: devStatus,
          qa_status: qaStatus,
          actual_result: actualResult.trim(),
          expected_result: expectedResult.trim(),
          documentation,
          reference_url: serializeBugReferences(ticketUrl, figmaUrl),
          dev_note: devNote.trim() || null,
          qa_note: qaNote.trim() || null,
          note: qaNote.trim() || devNote.trim() || null,
        },
        editingBug?.id
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan laporan bug.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={editingBug ? `Edit ${editingBug.bug_code}` : 'Report Bug Baru'}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl animate-slide-in-right dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {editingBug ? `Edit ${editingBug.bug_code}` : 'Tambah Bug'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Tutup form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* Media Paste & Dropzone */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Documentation
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAiAutoFill}
                  disabled={aiLoading || !firstImage}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all border',
                    firstImage
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent hover:opacity-95 shadow-xs'
                      : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
                  )}
                >
                  {aiLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {aiLoading ? 'Menganalisis...' : 'Auto-fill AI'}
                </button>
                {aiLoading && (
                  <button
                    type="button"
                    onClick={handleCancelAi}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/80 dark:text-rose-200 dark:hover:bg-rose-900/80"
                    title="Batalkan analisis AI"
                  >
                    <X className="h-3.5 w-3.5" />
                    Batal
                  </button>
                )}
              </div>
            </div>

            {firstImage && (
              <input
                type="text"
                value={aiContext}
                onChange={(e) => setAiContext(e.target.value)}
                disabled={aiLoading}
                maxLength={200}
                placeholder="Konteks singkat AI (opsional), misal: tombol checkout tidak responsif di mobile"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleFilesAdded(Array.from(e.dataTransfer.files));
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors',
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                  : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-indigo-500'
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFilesAdded(Array.from(e.target.files));
                    e.target.value = '';
                  }
                }}
              />
              <UploadCloud className="mx-auto h-6 w-6 text-indigo-500 mb-1.5" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Paste (<kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 font-mono text-[10px] dark:border-slate-600 dark:bg-slate-800">Ctrl+V</kbd>) atau drag & drop gambar / video
              </p>
              {uploadingCount > 0 && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memproses {uploadingCount} file...
                </div>
              )}
            </div>

            {documentation.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                {documentation.map((item) => (
                  <div
                    key={item.id}
                    className="group relative rounded-lg border border-slate-200 bg-slate-100 overflow-hidden aspect-video dark:border-slate-700 dark:bg-slate-800"
                  >
                    {item.type === 'video' ? (
                      <div className="relative h-full w-full bg-slate-900 flex flex-col items-center justify-center text-white p-2">
                        <Film className="h-6 w-6 text-violet-300 mb-1" />
                        <span className="text-[10px] text-slate-300 truncate w-full text-center">
                          {item.name}
                        </span>
                      </div>
                    ) : (
                      <img
                        src={item.url}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveMedia(item.id);
                      }}
                      className="absolute right-1.5 top-1.5 rounded-md bg-slate-900/75 p-1 text-white opacity-90 hover:bg-rose-600 transition-colors"
                      aria-label={`Hapus ${item.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Platform & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bug-platform"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Platform *
              </label>
              <select
                id="bug-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as Platform)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bug-priority"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Priority *
              </label>
              <select
                id="bug-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Actual Result */}
          <div>
            <label
              htmlFor="bug-actual"
              className="block text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400 mb-1.5"
            >
              Actual Result *
            </label>
            <textarea
              id="bug-actual"
              required
              rows={3}
              value={actualResult}
              onChange={(e) => setActualResult(e.target.value)}
              placeholder="Kondisi bug yang terjadi..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Expected Result */}
          <div>
            <label
              htmlFor="bug-expected"
              className="block text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5"
            >
              Expected Result *
            </label>
            <textarea
              id="bug-expected"
              required
              rows={3}
              value={expectedResult}
              onChange={(e) => setExpectedResult(e.target.value)}
              placeholder="Kondisi yang seharusnya..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Ticket Task & Figma Links (Opsional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bug-ticket-url"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Link Ticket Task (Opsional)
              </label>
              <div className="relative">
                <Ticket className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="bug-ticket-url"
                  type="url"
                  value={ticketUrl}
                  onChange={(e) => setTicketUrl(e.target.value)}
                  placeholder="https://linear.app/... / Jira"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="bug-figma-url"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Link Figma (Opsional)
              </label>
              <div className="relative">
                <Figma className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="bug-figma-url"
                  type="url"
                  value={figmaUrl}
                  onChange={(e) => setFigmaUrl(e.target.value)}
                  placeholder="https://www.figma.com/design/..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

          {/* Dev & QA Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bug-dev-status"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Dev Status
              </label>
              <select
                id="bug-dev-status"
                value={devStatus}
                onChange={(e) => setDevStatus(e.target.value as DevStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {DEV_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bug-qa-status"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                QA Status
              </label>
              <select
                id="bug-qa-status"
                value={qaStatus}
                onChange={(e) => setQaStatus(e.target.value as QaStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {QA_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Note Dev & Note QA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bug-dev-note"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Note Dev
              </label>
              <textarea
                id="bug-dev-note"
                rows={2}
                value={devNote}
                onChange={(e) => setDevNote(e.target.value)}
                placeholder="Catatan untuk/dari developer..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor="bug-qa-note"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Note QA
              </label>
              <textarea
                id="bug-qa-note"
                rows={2}
                value={qaNote}
                onChange={(e) => setQaNote(e.target.value)}
                placeholder="Catatan dari QA..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Footer actions */}
          <div className="sticky bottom-0 -mx-5 -mb-5 flex items-center justify-end gap-2.5 border-t border-slate-200 bg-white/95 backdrop-blur px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingCount > 0}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 shadow-sm"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting
                ? editingBug
                  ? 'Menyimpan...'
                  : 'Mengirim...'
                : editingBug
                  ? 'Simpan'
                  : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
