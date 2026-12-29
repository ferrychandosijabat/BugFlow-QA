'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Figma,
  Film,
  Globe,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Smartphone,
  TabletSmartphone,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  DEV_STATUSES,
  DEV_STATUS_BADGE_STYLES,
  PRIORITIES,
  PRIORITY_BADGE_STYLES,
  QA_STATUSES,
  QA_STATUS_BADGE_STYLES,
  isReadyForQaRetest,
  type Bug,
  type DevStatus,
  type Platform,
  type Priority,
  type QaStatus,
  type UserRole,
} from '@/types/bugflow';
import {
  cn,
  extractBugNotes,
  extractBugReferences,
  formatTimestamp,
  serializeBugReferences,
} from '@/lib/utils';
import { StatusSelectBadge } from '@/components/StatusSelectBadge';

interface BugTableProps {
  bugs: Bug[];
  role?: UserRole;
  idSortOrder?: 'default' | 'asc' | 'desc';
  onToggleIdSort?: () => void;
  savingBugIds?: Set<string>;
  deletingBugIds?: Set<string>;
  onOpenMedia: (bug: Bug, startIndex: number) => void;
  onEditBug?: (bug: Bug) => void;
  onDeleteBug?: (bug: Bug) => void;
  onInlineUpdate: (
    bugId: number | string,
    patch: Partial<
      Pick<
        Bug,
        'priority' | 'dev_status' | 'qa_status' | 'dev_note' | 'qa_note' | 'note' | 'reference_url'
      >
    >
  ) => void;
}

type ColumnKey =
  | 'id'
  | 'platform'
  | 'result'
  | 'media'
  | 'ref'
  | 'priority'
  | 'dev_status'
  | 'dev_note'
  | 'qa_status'
  | 'qa_note'
  | 'actions';

const COL_WIDTHS_STORAGE_KEY = 'bugflow_col_widths_v2';

const DEFAULT_COL_WIDTHS: Record<ColumnKey, number> = {
  id: 124,
  platform: 136,
  result: 350,
  media: 184,
  ref: 116,
  priority: 124,
  dev_status: 148,
  dev_note: 200,
  qa_status: 136,
  qa_note: 200,
  actions: 112,
};

const MIN_COL_WIDTHS: Record<ColumnKey, number> = {
  id: 96,
  platform: 108,
  result: 200,
  media: 112,
  ref: 88,
  priority: 108,
  dev_status: 128,
  dev_note: 150,
  qa_status: 112,
  qa_note: 150,
  actions: 96,
};

const COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: 'id', label: 'ID' },
  { key: 'platform', label: 'Platform' },
  { key: 'result', label: 'Actual & Expected' },
  { key: 'media', label: 'Media' },
  { key: 'ref', label: 'Ref' },
  { key: 'priority', label: 'Priority' },
  { key: 'dev_status', label: 'Dev Status' },
  { key: 'dev_note', label: 'Note Dev' },
  { key: 'qa_status', label: 'QA Status' },
  { key: 'qa_note', label: 'Note QA' },
  { key: 'actions', label: 'Aksi' },
];

function PlatformBadge({ platform }: { platform: Platform }) {
  const Icon =
    platform === 'Website'
      ? Globe
      : platform === 'Mobile Web'
        ? TabletSmartphone
        : platform === 'Admin Panel/CMS'
          ? LayoutDashboard
          : Smartphone;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
      <Icon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
      <span>{platform}</span>
    </span>
  );
}

function ReferenceLinks({
  bug,
  editable,
  isEditing,
  ticketDraft,
  figmaDraft,
  onTicketDraftChange,
  onFigmaDraftChange,
  onStartEdit,
  onSave,
  onCancel,
}: {
  bug: Bug;
  editable: boolean;
  isEditing: boolean;
  ticketDraft: string;
  figmaDraft: string;
  onTicketDraftChange: (v: string) => void;
  onFigmaDraftChange: (v: string) => void;
  onStartEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { ticket_url, figma_url } = extractBugReferences(bug);

  if (isEditing && editable) {
    return (
      <div className="space-y-1.5 min-w-[150px]">
        <input
          type="url"
          autoFocus
          value={ticketDraft}
          onChange={(e) => onTicketDraftChange(e.target.value)}
          placeholder="URL Ticket Task..."
          aria-label="URL Ticket Task"
          className="w-full rounded-lg border border-indigo-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-indigo-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <input
          type="url"
          value={figmaDraft}
          onChange={(e) => onFigmaDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSave();
            } else if (e.key === 'Escape') {
              onCancel();
            }
          }}
          placeholder="URL Figma..."
          aria-label="URL Figma"
          className="w-full rounded-lg border border-indigo-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-indigo-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSave}
            className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-700 transition-colors"
          >
            Simpan
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            Batal
          </button>
        </div>
      </div>
    );
  }

  if (!ticket_url && !figma_url) {
    if (!editable) {
      return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
    }
    return (
      <button
        type="button"
        onClick={onStartEdit}
        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-500 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-500 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
        title="Tambah link Ticket atau Figma"
      >
        <Plus className="h-3 w-3" />
        <span>Link</span>
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {ticket_url && (
        <a
          href={ticket_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap"
          title={ticket_url}
        >
          <Ticket className="h-3.5 w-3.5" />
          <span>Ticket</span>
        </a>
      )}
      {figma_url && (
        <a
          href={figma_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-800/70 dark:bg-purple-950/50 dark:text-purple-300 dark:hover:bg-purple-900/50 transition-colors whitespace-nowrap"
          title={figma_url}
        >
          <Figma className="h-3.5 w-3.5" />
          <span>Figma</span>
        </a>
      )}
      {editable && (
        <button
          type="button"
          onClick={onStartEdit}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
          title="Edit link Ticket & Figma"
          aria-label="Edit link Ticket & Figma"
        >
          <Pencil className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function DocumentationStrip({
  bug,
  onOpenMedia,
}: {
  bug: Bug;
  onOpenMedia: (bug: Bug, startIndex: number) => void;
}) {
  const items = bug.documentation ?? [];
  if (items.length === 0) {
    return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
  }

  const visible = items.slice(0, 3);
  const extraCount = items.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((media, idx) => (
        <button
          key={media.id}
          type="button"
          onClick={() => onOpenMedia(bug, idx)}
          className="group relative h-12 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 hover:border-indigo-400 hover:ring-2 hover:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 transition-all"
          title={`Lihat ${media.name}`}
        >
          {media.type === 'video' ? (
            <div className="flex h-full w-full items-center justify-center bg-slate-900 text-white">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 group-hover:bg-indigo-500 transition-colors">
                <Play className="h-3 w-3 fill-current ml-0.5" />
              </div>
              <Film className="absolute bottom-1 right-1 h-2.5 w-2.5 text-slate-300" />
            </div>
          ) : (
            <img
              src={media.url}
              alt={media.name}
              loading="lazy"
              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-150"
            />
          )}
        </button>
      ))}
      {extraCount > 0 && (
        <button
          type="button"
          onClick={() => onOpenMedia(bug, 3)}
          className="flex h-12 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs font-bold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          title={`Lihat ${extraCount} media lainnya`}
        >
          +{extraCount}
        </button>
      )}
    </div>
  );
}

export function BugTable({
  bugs,
  role = 'qa',
  idSortOrder = 'default',
  onToggleIdSort,
  savingBugIds,
  deletingBugIds,
  onOpenMedia,
  onEditBug,
  onDeleteBug,
  onInlineUpdate,
}: BugTableProps) {
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [editingRefBugId, setEditingRefBugId] = useState<number | string | null>(null);
  const [ticketDraft, setTicketDraft] = useState('');
  const [figmaDraft, setFigmaDraft] = useState('');
  const [colWidths, setColWidths] = useState<Record<ColumnKey, number>>(DEFAULT_COL_WIDTHS);
  const widthsRef = useRef(colWidths);
  widthsRef.current = colWidths;

  const isDev = role === 'dev';
  const showActionsColumn = !isDev && Boolean(onEditBug || onDeleteBug);
  const visibleColumns = showActionsColumn
    ? COLUMNS
    : COLUMNS.filter((col) => col.key !== 'actions');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(COL_WIDTHS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Record<ColumnKey, number>>;
      setColWidths((prev) => {
        const next = { ...prev };
        for (const col of COLUMNS) {
          const val = parsed[col.key];
          if (typeof val === 'number' && Number.isFinite(val)) {
            next[col.key] = Math.max(MIN_COL_WIDTHS[col.key], Math.min(900, val));
          }
        }
        return next;
      });
    } catch {
      // Ignore malformed stored widths
    }
  }, []);

  const handleResizeStart = (colKey: ColumnKey, e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startWidth = widthsRef.current[colKey];
    const minWidth = MIN_COL_WIDTHS[colKey];
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (moveEvt: MouseEvent) => {
      const delta = moveEvt.clientX - startX;
      const clamped = Math.max(minWidth, Math.min(900, Math.round(startWidth + delta)));
      setColWidths((prev) => {
        const next = { ...prev, [colKey]: clamped };
        widthsRef.current = next;
        return next;
      });
    };

    const onMouseUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      try {
        window.localStorage.setItem(COL_WIDTHS_STORAGE_KEY, JSON.stringify(widthsRef.current));
      } catch {
        // Ignore storage quota errors
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const resetColumnWidth = (colKey: ColumnKey) => {
    setColWidths((prev) => {
      const next = { ...prev, [colKey]: DEFAULT_COL_WIDTHS[colKey] };
      try {
        window.localStorage.setItem(COL_WIDTHS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const startEditNote = (
    bugId: number | string,
    field: 'dev_note' | 'qa_note',
    currentValue: string | null
  ) => {
    setEditingNoteKey(`${bugId}:${field}`);
    setNoteDraft(currentValue ?? '');
  };

  const saveNote = (bugId: number | string, field: 'dev_note' | 'qa_note') => {
    const trimmed = noteDraft.trim() || null;
    onInlineUpdate(bugId, { [field]: trimmed });
    setEditingNoteKey(null);
  };

  const startEditRefs = (bug: Bug) => {
    const refs = extractBugReferences(bug);
    setEditingRefBugId(bug.id);
    setTicketDraft(refs.ticket_url ?? '');
    setFigmaDraft(refs.figma_url ?? '');
  };

  const saveRefs = (bugId: number | string) => {
    onInlineUpdate(bugId, {
      reference_url: serializeBugReferences(ticketDraft, figmaDraft),
    });
    setEditingRefBugId(null);
  };

  const renderNoteEditor = (
    bugId: number | string,
    field: 'dev_note' | 'qa_note',
    value: string | null,
    placeholder: string,
    disabled: boolean
  ) => {
    const isEditing = editingNoteKey === `${bugId}:${field}`;

    if (isEditing && !disabled) {
      return (
        <div className="space-y-1.5">
          <textarea
            rows={3}
            autoFocus
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                saveNote(bugId, field);
              } else if (e.key === 'Escape') {
                setEditingNoteKey(null);
              }
            }}
            className="w-full rounded-lg border border-indigo-300 bg-white p-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-indigo-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder={placeholder}
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => saveNote(bugId, field)}
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 transition-colors"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setEditingNoteKey(null)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              Batal
            </button>
          </div>
        </div>
      );
    }

    if (disabled) {
      return (
        <div className="flex w-full min-w-0 items-start gap-1.5 text-left">
          <MessageSquare className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
          <span
            className={cn(
              'flex-1 min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] break-words text-xs leading-relaxed',
              value
                ? 'text-slate-700 dark:text-slate-200'
                : 'text-slate-400 dark:text-slate-500 italic'
            )}
          >
            {value || '—'}
          </span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => startEditNote(bugId, field, value)}
        className="group flex w-full min-w-0 items-start gap-1.5 rounded-lg border border-transparent p-1 -m-1 text-left hover:border-slate-200 hover:bg-white dark:hover:border-slate-700 dark:hover:bg-slate-800 transition-colors"
        title="Klik untuk edit catatan"
      >
        <MessageSquare className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5 group-hover:text-indigo-500" />
        <span
          className={cn(
            'flex-1 min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] break-words text-xs leading-relaxed',
            value
              ? 'text-slate-700 dark:text-slate-200'
              : 'text-slate-400 dark:text-slate-500 italic'
          )}
        >
          {value || placeholder}
        </span>
      </button>
    );
  };

  if (bugs.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Tidak ada bug untuk filter ini.
        </p>
        {!isDev && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tekan <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">N</kbd> atau klik <strong>+ Bug</strong>.
          </p>
        )}
      </div>
    );
  }

  const totalTableWidth = visibleColumns.reduce((acc, col) => acc + colWidths[col.key], 0);

  return (
    <>
      {/* Desktop Resizable Table View with Horizontal Scroll */}
      <div className="hidden lg:block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="w-full overflow-x-auto">
          <table
            className="table-fixed border-collapse text-left text-sm"
            style={{ width: `${totalTableWidth}px`, minWidth: '100%' }}
          >
            <colgroup>
              {visibleColumns.map((col) => (
                <col key={col.key} style={{ width: `${colWidths[col.key]}px` }} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400">
                {visibleColumns.map((col, idx) => (
                  <th
                    key={col.key}
                    className={cn(
                      'relative select-none py-3',
                      idx === 0 ? 'pl-4 pr-3' : idx === visibleColumns.length - 1 ? 'pl-3 pr-4' : 'px-3'
                    )}
                  >
                    {col.key === 'id' && onToggleIdSort ? (
                      <button
                        type="button"
                        onClick={onToggleIdSort}
                        className="inline-flex items-center gap-1 text-left font-bold uppercase tracking-wider hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        title="Urutkan berdasarkan ID"
                      >
                        <span>{col.label}</span>
                        {idSortOrder === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : idSortOrder === 'desc' ? (
                          <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        )}
                      </button>
                    ) : (
                      <span className="block truncate">{col.label}</span>
                    )}
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Atur lebar kolom ${col.label}`}
                      title="Geser untuk ubah lebar kolom (klik ganda untuk reset)"
                      onMouseDown={(e) => handleResizeStart(col.key, e)}
                      onDoubleClick={() => resetColumnWidth(col.key)}
                      className="group absolute right-0 top-0 bottom-0 w-2 cursor-col-resize flex items-center justify-center"
                    >
                      <span className="h-4 w-[2px] rounded-full bg-slate-200 group-hover:bg-indigo-500 dark:bg-slate-700 dark:group-hover:bg-indigo-400 transition-colors" />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {bugs.map((bug) => {
                const retestReady = isReadyForQaRetest(bug);
                const { dev_note, qa_note } = extractBugNotes(bug);
                const bugKey = String(bug.id);
                const isSaving = Boolean(savingBugIds?.has(bugKey));
                const isDeleting = Boolean(deletingBugIds?.has(bugKey));

                return (
                  <tr
                    key={bugKey}
                    className={cn(
                      'align-top transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40',
                      retestReady && 'bg-violet-50/25 hover:bg-violet-50/45 dark:bg-violet-950/20 dark:hover:bg-violet-950/35',
                      isDeleting && 'opacity-50 pointer-events-none'
                    )}
                  >
                    {/* ID & Timestamp */}
                    <td
                      className={cn(
                        'py-3.5 pl-4 pr-3 border-l-4',
                        retestReady ? 'border-l-violet-500' : 'border-l-transparent'
                      )}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex w-fit items-center rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-slate-800 dark:text-slate-100">
                            {bug.bug_code}
                          </span>
                          {isSaving && (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin text-indigo-500 shrink-0"
                              aria-label="Menyimpan"
                            />
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatTimestamp(bug.created_at)}
                        </span>
                      </div>
                    </td>

                    {/* Platform */}
                    <td className="py-3.5 px-3 overflow-hidden">
                      <PlatformBadge platform={bug.platform} />
                    </td>

                    {/* Actual & Expected (Badge on separate line above content) */}
                    <td className="py-3.5 px-3 min-w-0">
                      <div className="space-y-2.5 text-xs leading-relaxed">
                        <div className="min-w-0">
                          <div className="mb-1">
                            <span className="inline-block rounded border border-rose-200/80 bg-rose-100/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-200">
                              Actual
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-800 dark:text-slate-200">
                            {bug.actual_result}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <div className="mb-1">
                            <span className="inline-block rounded border border-emerald-200/80 bg-emerald-100/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200">
                              Expected
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-700 dark:text-slate-200">
                            {bug.expected_result}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Media */}
                    <td className="py-3.5 px-3">
                      <DocumentationStrip bug={bug} onOpenMedia={onOpenMedia} />
                    </td>

                    {/* Reference */}
                    <td className="py-3.5 px-3">
                      <ReferenceLinks
                        bug={bug}
                        editable={!isDev}
                        isEditing={editingRefBugId === bug.id}
                        ticketDraft={ticketDraft}
                        figmaDraft={figmaDraft}
                        onTicketDraftChange={setTicketDraft}
                        onFigmaDraftChange={setFigmaDraft}
                        onStartEdit={() => startEditRefs(bug)}
                        onSave={() => saveRefs(bug.id)}
                        onCancel={() => setEditingRefBugId(null)}
                      />
                    </td>

                    {/* Priority */}
                    <td className="py-3.5 px-3">
                      <StatusSelectBadge
                        ariaLabel={`Priority ${bug.bug_code}`}
                        value={bug.priority}
                        options={PRIORITIES}
                        styles={PRIORITY_BADGE_STYLES}
                        disabled={isDev}
                        loading={isSaving}
                        onChange={(next: Priority) =>
                          onInlineUpdate(bug.id, { priority: next })
                        }
                      />
                    </td>

                    {/* Dev Status */}
                    <td className="py-3.5 px-3">
                      <StatusSelectBadge
                        ariaLabel={`Dev Status ${bug.bug_code}`}
                        value={bug.dev_status}
                        options={DEV_STATUSES}
                        styles={DEV_STATUS_BADGE_STYLES}
                        loading={isSaving}
                        onChange={(next: DevStatus) =>
                          onInlineUpdate(bug.id, { dev_status: next })
                        }
                      />
                    </td>

                    {/* Note Dev */}
                    <td className="py-3.5 px-3 min-w-0">
                      <div className="min-w-0">
                        {renderNoteEditor(
                          bug.id,
                          'dev_note',
                          dev_note,
                          'Tambah note dev...',
                          false
                        )}
                      </div>
                    </td>

                    {/* QA Status */}
                    <td className="py-3.5 px-3">
                      <StatusSelectBadge
                        ariaLabel={`QA Status ${bug.bug_code}`}
                        value={bug.qa_status}
                        options={QA_STATUSES}
                        styles={QA_STATUS_BADGE_STYLES}
                        disabled={isDev}
                        loading={isSaving}
                        onChange={(next: QaStatus) =>
                          onInlineUpdate(bug.id, { qa_status: next })
                        }
                      />
                    </td>

                    {/* Note QA */}
                    <td className={cn('py-3.5 min-w-0', showActionsColumn ? 'px-3' : 'pl-3 pr-4')}>
                      <div className="min-w-0">
                        {renderNoteEditor(
                          bug.id,
                          'qa_note',
                          qa_note,
                          'Tambah note QA...',
                          isDev
                        )}
                      </div>
                    </td>

                    {/* Dedicated Bug Report Actions Column */}
                    {showActionsColumn && (
                      <td className="py-3.5 pl-3 pr-4">
                        <div className="flex items-center gap-1.5">
                          {onEditBug && (
                            <button
                              type="button"
                              onClick={() => onEditBug(bug)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                              title={`Edit ${bug.bug_code}`}
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          {onDeleteBug && (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => onDeleteBug(bug)}
                              className="inline-flex items-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-rose-800 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                              title={`Hapus report ${bug.bug_code}`}
                              aria-label={`Hapus report ${bug.bug_code}`}
                            >
                              {isDeleting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile / Tablet Responsive Cards */}
      <div className="lg:hidden space-y-3">
        {bugs.map((bug) => {
          const retestReady = isReadyForQaRetest(bug);
          const { dev_note, qa_note } = extractBugNotes(bug);
          const bugKey = String(bug.id);
          const isSaving = Boolean(savingBugIds?.has(bugKey));
          const isDeleting = Boolean(deletingBugIds?.has(bugKey));

          return (
            <div
              key={bugKey}
              className={cn(
                'rounded-2xl border bg-white p-4 shadow-xs space-y-3 dark:bg-slate-900',
                retestReady
                  ? 'border-violet-300 ring-1 ring-violet-200/70 dark:border-violet-700 dark:ring-violet-800/50'
                  : 'border-slate-200 dark:border-slate-800',
                isDeleting && 'opacity-50 pointer-events-none'
              )}
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-slate-800">
                    {bug.bug_code}
                  </span>
                  <PlatformBadge platform={bug.platform} />
                  {isSaving && (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-indigo-500"
                      aria-label="Menyimpan"
                    />
                  )}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatTimestamp(bug.created_at)}
                </span>
              </div>

              {/* Actual & Expected (Separate lines) */}
              <div className="space-y-2 text-xs leading-relaxed">
                <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-2.5 dark:bg-rose-500/15 dark:border-rose-400/35">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-200 mb-1">
                    Actual
                  </div>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-800 dark:text-slate-200">
                    {bug.actual_result}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2.5 dark:bg-emerald-500/15 dark:border-emerald-400/35">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-200 mb-1">
                    Expected
                  </div>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-700 dark:text-slate-200">
                    {bug.expected_result}
                  </p>
                </div>
              </div>

              {/* Media & Reference */}
              {(bug.documentation.length > 0 || bug.reference_url || !isDev) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <DocumentationStrip bug={bug} onOpenMedia={onOpenMedia} />
                  <ReferenceLinks
                    bug={bug}
                    editable={!isDev}
                    isEditing={editingRefBugId === bug.id}
                    ticketDraft={ticketDraft}
                    figmaDraft={figmaDraft}
                    onTicketDraftChange={setTicketDraft}
                    onFigmaDraftChange={setFigmaDraft}
                    onStartEdit={() => startEditRefs(bug)}
                    onSave={() => saveRefs(bug.id)}
                    onCancel={() => setEditingRefBugId(null)}
                  />
                </div>
              )}

              {/* Inline Status Pickers */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Priority
                  </span>
                  <StatusSelectBadge
                    ariaLabel={`Priority ${bug.bug_code}`}
                    value={bug.priority}
                    options={PRIORITIES}
                    styles={PRIORITY_BADGE_STYLES}
                    disabled={isDev}
                    loading={isSaving}
                    onChange={(next: Priority) =>
                      onInlineUpdate(bug.id, { priority: next })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Dev Status
                  </span>
                  <StatusSelectBadge
                    ariaLabel={`Dev Status ${bug.bug_code}`}
                    value={bug.dev_status}
                    options={DEV_STATUSES}
                    styles={DEV_STATUS_BADGE_STYLES}
                    loading={isSaving}
                    onChange={(next: DevStatus) =>
                      onInlineUpdate(bug.id, { dev_status: next })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    QA Status
                  </span>
                  <StatusSelectBadge
                    ariaLabel={`QA Status ${bug.bug_code}`}
                    value={bug.qa_status}
                    options={QA_STATUSES}
                    styles={QA_STATUS_BADGE_STYLES}
                    disabled={isDev}
                    loading={isSaving}
                    onChange={(next: QaStatus) =>
                      onInlineUpdate(bug.id, { qa_status: next })
                    }
                  />
                </div>
              </div>

              {/* Note Dev & Note QA */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Note Dev
                  </span>
                  {renderNoteEditor(
                    bug.id,
                    'dev_note',
                    dev_note,
                    'Tambah note dev...',
                    false
                  )}
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Note QA
                  </span>
                  {renderNoteEditor(
                    bug.id,
                    'qa_note',
                    qa_note,
                    'Tambah note QA...',
                    isDev
                  )}
                </div>
              </div>

              {/* Card Footer Actions (Separated from Note) */}
              {!isDev && (onEditBug || onDeleteBug) && (
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {onEditBug && (
                    <button
                      type="button"
                      onClick={() => onEditBug(bug)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit Bug
                    </button>
                  )}
                  {onDeleteBug && (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => onDeleteBug(bug)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                      aria-label={`Hapus report ${bug.bug_code}`}
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Hapus Bug
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
