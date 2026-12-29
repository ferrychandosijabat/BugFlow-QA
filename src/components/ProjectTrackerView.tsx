'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BellRing,
  Bug as BugIcon,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Figma,
  Filter,
  Link2,
  Loader2,
  PauseCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Ticket,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEV_STATUSES,
  PLATFORMS,
  PRIORITIES,
  QA_STATUSES,
  isNeedDevFix,
  isOnHold,
  isReadyForQaRetest,
  type Bug,
  type CreateBugInput,
  type DevAllowedPatch,
  type DevStatus,
  type NotificationHistoryItem,
  type Platform,
  type Priority,
  type Project,
  type ProjectCollaborationEvent,
  type QaStatus,
  type QuickFilter,
  type UserRole,
} from '@/types/bugflow';
import {
  createBug,
  deleteBug,
  deleteProject,
  devUpdateBug,
  getProjectByDevToken,
  getProjectByToken,
  listBugs,
  notifyDevProjectReady,
  subscribeToProjectBugs,
  updateBug,
  updateProjectLinks,
  verifyDevProjectPin,
  verifyProjectPin,
} from '@/lib/repository';
import { cn, exportBugsToCsv, extractBugNotes } from '@/lib/utils';
import { useToast } from '@/components/ToastProvider';
import { ThemeToggle } from '@/components/ThemeProvider';
import { BugTable } from '@/components/BugTable';
import { BugFormDrawer } from '@/components/BugFormDrawer';
import { MediaLightboxModal } from '@/components/MediaLightboxModal';
import { PinGate } from '@/components/PinGate';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { NotificationHistoryButton } from '@/components/NotificationHistoryButton';

interface ProjectTrackerViewProps {
  mode: UserRole;
  token: string;
}

export function ProjectTrackerView({ mode, token }: ProjectTrackerViewProps) {
  const router = useRouter();
  const toast = useToast();
  const isDev = mode === 'dev';

  const [project, setProject] = useState<Project | null>(null);
  const [bugs, setBugs] = useState<Bug[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  // Filters & search
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<Platform | 'ALL'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'ALL'>('ALL');
  const [devStatusFilter, setDevStatusFilter] = useState<DevStatus | 'ALL'>('ALL');
  const [qaStatusFilter, setQaStatusFilter] = useState<QaStatus | 'ALL'>('ALL');
  const [idSortOrder, setIdSortOrder] = useState<'default' | 'asc' | 'desc'>('default');

  // Modals / Drawers
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBug, setEditingBug] = useState<Bug | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    bug: Bug | null;
    index: number;
  }>({ bug: null, index: 0 });
  const [copiedLinkType, setCopiedLinkType] = useState<'dev' | 'qa' | null>(null);
  const [linksModalOpen, setLinksModalOpen] = useState(false);
  const [ticketUrlInput, setTicketUrlInput] = useState('');
  const [figmaUrlInput, setFigmaUrlInput] = useState('');
  const [savingLinks, setSavingLinks] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [deletingProjectLoading, setDeletingProjectLoading] = useState(false);
  const [deletingBugTarget, setDeletingBugTarget] = useState<Bug | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notifyingDev, setNotifyingDev] = useState(false);
  const [devNotified, setDevNotified] = useState(false);
  const [notifyCooldownSec, setNotifyCooldownSec] = useState(0);
  const [savingBugIds, setSavingBugIds] = useState<Set<string>>(() => new Set());
  const [deletingBugIds, setDeletingBugIds] = useState<Set<string>>(() => new Set());
  const [notifications, setNotifications] = useState<NotificationHistoryItem[]>([]);

  const notifStorageKey = project?.id
    ? `bugflow_notif_history_v1_${project.id}_${mode}`
    : null;
  const notifyCooldownKey = project?.id
    ? `bugflow_notify_dev_cooldown_v1_${project.id}`
    : null;

  useEffect(() => {
    if (!notifyCooldownKey || isDev) return;
    try {
      const raw = window.localStorage.getItem(notifyCooldownKey);
      const until = raw ? Number.parseInt(raw, 10) : 0;
      const remaining = Math.ceil((until - Date.now()) / 1000);
      setNotifyCooldownSec(remaining > 0 ? remaining : 0);
    } catch {
      setNotifyCooldownSec(0);
    }
  }, [notifyCooldownKey, isDev]);

  useEffect(() => {
    if (notifyCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setNotifyCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [notifyCooldownSec]);

  useEffect(() => {
    if (!notifStorageKey) return;
    try {
      const raw = window.localStorage.getItem(notifStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as NotificationHistoryItem[];
        if (Array.isArray(parsed)) {
          setNotifications(parsed);
          return;
        }
      }
    } catch {
      // Ignore malformed stored notifications
    }
    setNotifications([]);
  }, [notifStorageKey]);

  const persistNotifications = useCallback(
    (updater: (prev: NotificationHistoryItem[]) => NotificationHistoryItem[]) => {
      setNotifications((prev) => {
        const next = updater(prev).slice(0, 50);
        if (notifStorageKey) {
          try {
            window.localStorage.setItem(notifStorageKey, JSON.stringify(next));
          } catch {
            // Ignore storage quota errors
          }
        }
        return next;
      });
    },
    [notifStorageKey]
  );

  const bugsRef = useRef<Bug[]>([]);
  bugsRef.current = bugs;
  const selfMutatedIdsRef = useRef<Map<string, number>>(new Map());
  const recentAlertKeysRef = useRef<Map<string, number>>(new Map());
  const recentGroupKeysRef = useRef<Map<string, number>>(new Map());
  const toastBurstTimestampsRef = useRef<number[]>([]);

  const pushDedupedNotify = useCallback(
    (
      dedupeKey: string,
      title: string,
      description: string,
      badge: string,
      groupKey?: string
    ) => {
      const now = Date.now();

      // 1. Exact duplicate suppression (15s window)
      const lastExact = recentAlertKeysRef.current.get(dedupeKey) ?? 0;
      if (now - lastExact < 15000) return;
      recentAlertKeysRef.current.set(dedupeKey, now);

      // 2. Per-group cooldown (30s for QA Ready, 5s for same-bug updates)
      const groupCooldownMs = groupKey?.startsWith('qa-ready:') ? 30000 : 5000;
      const lastGroup = groupKey ? recentGroupKeysRef.current.get(groupKey) ?? 0 : 0;
      const isGroupThrottled = Boolean(groupKey && now - lastGroup < groupCooldownMs);
      if (groupKey && !isGroupThrottled) {
        recentGroupKeysRef.current.set(groupKey, now);
      }

      // 3. Global burst cap: max 4 floating toasts per 30s window
      if (!isGroupThrottled) {
        toastBurstTimestampsRef.current = toastBurstTimestampsRef.current.filter(
          (ts) => now - ts < 30000
        );
        if (toastBurstTimestampsRef.current.length < 4) {
          toastBurstTimestampsRef.current.push(now);
          toast.notify(title, description, { badge, durationMs: 6500 });
        } else {
          const lastSummary = recentAlertKeysRef.current.get('burst-summary') ?? 0;
          if (now - lastSummary > 15000) {
            recentAlertKeysRef.current.set('burst-summary', now);
            toast.info(
              'Beberapa pembaruan masuk',
              'Cek ikon lonceng untuk melihat seluruh riwayat notifikasi.'
            );
          }
        }
      } else if (groupKey?.startsWith('qa-ready:')) {
        // Drop repeated QA Ready pings during 30s cooldown completely
        return;
      }

      // 4. Coalesce unread history items sharing the same groupKey
      persistNotifications((prev) => {
        const entry: NotificationHistoryItem = {
          id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
          groupKey,
          title,
          description,
          badge,
          createdAt: new Date(now).toISOString(),
          read: false,
        };
        if (groupKey) {
          const filtered = prev.filter((item) => !(item.groupKey === groupKey && !item.read));
          return [entry, ...filtered];
        }
        return [entry, ...prev];
      });
    },
    [toast, persistNotifications]
  );

  const fetchBugs = useCallback(
    async (projectId: string, showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const previousById = new Map(bugsRef.current.map((b) => [String(b.id), b]));
        const data = await listBugs(projectId);

        // In QA mode, detect any external dev_status change (e.g. from Dev Link)
        if (!isDev && previousById.size > 0) {
          const now = Date.now();
          for (const nextBug of data) {
            const key = String(nextBug.id);
            const prevBug = previousById.get(key);
            const selfMutatedAt = selfMutatedIdsRef.current.get(key) ?? 0;
            if (
              prevBug &&
              prevBug.dev_status !== nextBug.dev_status &&
              now - selfMutatedAt > 4000
            ) {
              pushDedupedNotify(
                `dev-status:${key}:${nextBug.dev_status}`,
                `${nextBug.bug_code} • Dev Status diubah`,
                `Status diubah menjadi "${nextBug.dev_status}" dari Dev Link.`,
                'Dev Update',
                `bug:${key}`
              );
            }
          }
        }

        setBugs(data);
      } catch (err) {
        toast.error(
          'Gagal menyinkronkan bug',
          err instanceof Error ? err.message : 'Coba muat ulang halaman.'
        );
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    [isDev, pushDedupedNotify, toast]
  );

  useEffect(() => {
    if (!token) return;
    let active = true;

    const init = async () => {
      setLoading(true);
      try {
        const proj = isDev
          ? await getProjectByDevToken(token)
          : await getProjectByToken(token);
        if (!active) return;

        if (!proj) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        setProject(proj);

        const isPinProtected = Boolean(proj.has_pin || proj.access_pin);
        if (!isPinProtected) {
          setPinUnlocked(true);
        } else {
          const unlocked =
            typeof window !== 'undefined' &&
            window.sessionStorage.getItem(`bugflow_unlocked_${mode}_${token}`) === 'true';
          setPinUnlocked(unlocked);
        }

        const initialBugs = await listBugs(proj.id);
        if (!active) return;
        setBugs(initialBugs);
      } catch (err) {
        if (!active) return;
        toast.error(
          'Gagal membuka proyek',
          err instanceof Error ? err.message : 'Periksa koneksi.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [token, mode, isDev, toast]);

  useEffect(() => {
    if (!project?.id) return;
    const unsubscribe = subscribeToProjectBugs(
      project.id,
      () => {
        void fetchBugs(project.id);
      },
      (collabEvent: ProjectCollaborationEvent) => {
        if (collabEvent.type === 'dev_status_changed' && !isDev) {
          pushDedupedNotify(
            `dev-status:${collabEvent.bugId}:${collabEvent.devStatus}`,
            `${collabEvent.bugCode} • Dev Status diubah`,
            `Status diubah menjadi "${collabEvent.devStatus}" dari Dev Link.`,
            'Dev Update',
            `bug:${collabEvent.bugId}`
          );
        } else if (collabEvent.type === 'qa_ready_notify' && isDev) {
          const countText =
            collabEvent.pendingCount > 0
              ? `${collabEvent.pendingCount} bug siap dikerjakan.`
              : 'Laporan bug siap untuk dicek.';
          pushDedupedNotify(
            `qa-ready:${collabEvent.ts}`,
            `Laporan bug siap dikerjakan!`,
            `QA menandai "${collabEvent.projectName}": ${countText}`,
            'QA Ready',
            `qa-ready:${project.id}`
          );
        }
      }
    );
    return unsubscribe;
  }, [project?.id, isDev, fetchBugs, pushDedupedNotify]);

  useEffect(() => {
    if (isDev || !project || !pinUnlocked) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (drawerOpen || lightboxState.bug) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingBug(null);
        setDrawerOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDev, project, pinUnlocked, drawerOpen, lightboxState.bug]);

  const counts = useMemo(() => {
    let needDevFix = 0;
    let readyForRetest = 0;
    let onHold = 0;
    let completed = 0;
    for (const b of bugs) {
      if (isNeedDevFix(b)) needDevFix += 1;
      if (isReadyForQaRetest(b)) readyForRetest += 1;
      if (isOnHold(b)) onHold += 1;
      if (b.qa_status === 'Done') completed += 1;
    }
    return {
      all: bugs.length,
      needDevFix,
      readyForRetest,
      onHold,
      completed,
    };
  }, [bugs]);

  const filteredBugs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = bugs.filter((bug) => {
      if (quickFilter === 'need_dev_fix' && !isNeedDevFix(bug)) return false;
      if (quickFilter === 'ready_for_retest' && !isReadyForQaRetest(bug)) return false;
      if (quickFilter === 'on_hold' && !isOnHold(bug)) return false;
      if (quickFilter === 'completed' && bug.qa_status !== 'Done') return false;

      if (platformFilter !== 'ALL' && bug.platform !== platformFilter) return false;
      if (priorityFilter !== 'ALL' && bug.priority !== priorityFilter) return false;
      if (devStatusFilter !== 'ALL' && bug.dev_status !== devStatusFilter) return false;
      if (qaStatusFilter !== 'ALL' && bug.qa_status !== qaStatusFilter) return false;

      if (q) {
        const { dev_note, qa_note } = extractBugNotes(bug);
        const haystack = [
          bug.bug_code,
          bug.actual_result,
          bug.expected_result,
          dev_note ?? '',
          qa_note ?? '',
          bug.note ?? '',
          bug.platform,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    if (idSortOrder === 'default') return list;

    return [...list].sort((a, b) => {
      const cmp = a.bug_code.localeCompare(b.bug_code, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      return idSortOrder === 'asc' ? cmp : -cmp;
    });
  }, [
    bugs,
    quickFilter,
    searchQuery,
    platformFilter,
    priorityFilter,
    devStatusFilter,
    qaStatusFilter,
    idSortOrder,
  ]);

  const toggleIdSort = () => {
    setIdSortOrder((prev) =>
      prev === 'default' ? 'asc' : prev === 'asc' ? 'desc' : 'default'
    );
  };

  const hasActiveSecondaryFilters =
    Boolean(searchQuery.trim()) ||
    platformFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    devStatusFilter !== 'ALL' ||
    qaStatusFilter !== 'ALL';

  const resetAllFilters = () => {
    setQuickFilter('all');
    setSearchQuery('');
    setPlatformFilter('ALL');
    setPriorityFilter('ALL');
    setDevStatusFilter('ALL');
    setQaStatusFilter('ALL');
  };

  const handleCopyDevLink = async () => {
    const devTok = isDev ? token : project?.dev_token;
    if (!devTok) return;
    const url = `${window.location.origin}/d/${devTok}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLinkType('dev');
      toast.success('Dev Link disalin!');
      setTimeout(() => setCopiedLinkType(null), 2000);
    } catch {
      toast.info('Salin URL Developer:', url);
    }
  };

  const handleCopyQaLink = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLinkType('qa');
      toast.success('QA Link disalin!');
      setTimeout(() => setCopiedLinkType(null), 2000);
    } catch {
      toast.info('Salin URL QA:', url);
    }
  };

  const handleSaveBug = async (
    payload: CreateBugInput,
    editingBugId?: number | string
  ) => {
    if (!project || isDev) return;
    if (editingBugId !== undefined) {
      const updated = await updateBug(editingBugId, payload);
      setBugs((prev) => prev.map((b) => (b.id === editingBugId ? updated : b)));
      toast.success(`${updated.bug_code} diperbarui`);
    } else {
      const created = await createBug(project.id, payload);
      setBugs((prev) => [created, ...prev]);
      toast.success(`${created.bug_code} ditambahkan`);
    }
  };

  const handleInlineUpdate = async (
    bugId: number | string,
    patch: Partial<
      Pick<
        Bug,
        'priority' | 'dev_status' | 'qa_status' | 'dev_note' | 'qa_note' | 'note' | 'reference_url'
      >
    >
  ) => {
    if (!project) return;
    const previous = bugs.find((b) => b.id === bugId);
    if (!previous) return;
    const bugKey = String(bugId);
    selfMutatedIdsRef.current.set(bugKey, Date.now());

    const markSaving = (active: boolean) => {
      setSavingBugIds((prev) => {
        const next = new Set(prev);
        if (active) next.add(bugKey);
        else next.delete(bugKey);
        return next;
      });
    };

    if (isDev) {
      const devPatch: DevAllowedPatch = {};
      if ('dev_status' in patch && patch.dev_status !== undefined) {
        devPatch.dev_status = patch.dev_status;
      }
      if ('dev_note' in patch && patch.dev_note !== undefined) {
        devPatch.dev_note = patch.dev_note;
      }
      if ('note' in patch && patch.note !== undefined) {
        devPatch.note = patch.note;
      }
      if (Object.keys(devPatch).length === 0) return;

      const optimisticBug: Bug = {
        ...previous,
        ...devPatch,
        updated_at: new Date().toISOString(),
      };
      setBugs((prev) => prev.map((b) => (b.id === bugId ? optimisticBug : b)));
      markSaving(true);

      try {
        const persisted = await devUpdateBug(token, project.id, bugId, devPatch);
        setBugs((prev) => prev.map((b) => (b.id === bugId ? persisted : b)));
      } catch (err) {
        setBugs((prev) => prev.map((b) => (b.id === bugId ? previous : b)));
        toast.error(
          'Gagal menyimpan',
          err instanceof Error ? err.message : 'Perubahan dikembalikan.'
        );
      } finally {
        markSaving(false);
      }
      return;
    }

    const effectivePatch: Partial<Bug> = { ...patch };
    if (patch.qa_status === 'Failed' && previous.dev_status === 'Done Fixing') {
      effectivePatch.dev_status = 'Need to Fix';
    }

    const optimisticBug: Bug = {
      ...previous,
      ...effectivePatch,
      updated_at: new Date().toISOString(),
    };
    setBugs((prev) => prev.map((b) => (b.id === bugId ? optimisticBug : b)));
    markSaving(true);

    try {
      const persisted = await updateBug(bugId, effectivePatch);
      setBugs((prev) => prev.map((b) => (b.id === bugId ? persisted : b)));
      if (effectivePatch.dev_status === 'Need to Fix' && patch.qa_status === 'Failed') {
        toast.info(`${previous.bug_code} dibuka ulang`, 'Dev Status → Need to Fix.');
      }
    } catch (err) {
      setBugs((prev) => prev.map((b) => (b.id === bugId ? previous : b)));
      toast.error(
        'Gagal menyimpan',
        err instanceof Error ? err.message : 'Perubahan dikembalikan.'
      );
    } finally {
      markSaving(false);
    }
  };

  const handleDeleteBug = (bug: Bug) => {
    if (isDev) return;
    setDeletingBugTarget(bug);
  };

  const handleConfirmDeleteBug = async () => {
    if (isDev || !deletingBugTarget) return;
    const bug = deletingBugTarget;
    const bugKey = String(bug.id);
    setDeletingBugIds((prev) => new Set(prev).add(bugKey));
    try {
      await deleteBug(bug.id);
      setBugs((prev) => prev.filter((b) => b.id !== bug.id));
      toast.success(`${bug.bug_code} dihapus`);
      setDeletingBugTarget(null);
    } catch (err) {
      toast.error(
        'Gagal menghapus',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setDeletingBugIds((prev) => {
        const next = new Set(prev);
        next.delete(bugKey);
        return next;
      });
    }
  };

  const handleNotifyDev = async () => {
    if (!project || isDev || notifyingDev || notifyCooldownSec > 0) return;
    setNotifyingDev(true);
    try {
      await notifyDevProjectReady(project.id, {
        projectName: project.name,
        pendingCount: counts.needDevFix,
      });
      setDevNotified(true);
      setNotifyCooldownSec(60);
      if (notifyCooldownKey) {
        try {
          window.localStorage.setItem(notifyCooldownKey, String(Date.now() + 60000));
        } catch {
          // Ignore storage quota errors
        }
      }
      toast.success(
        'Notifikasi terkirim ke Dev Link',
        counts.needDevFix > 0
          ? `${counts.needDevFix} bug ditandai siap dikerjakan.`
          : 'Developer mendapat penanda bahwa bug report siap dicek.'
      );
      setTimeout(() => setDevNotified(false), 2500);
    } catch (err) {
      toast.error(
        'Gagal mengirim notifikasi',
        err instanceof Error ? err.message : 'Coba lagi.'
      );
    } finally {
      setNotifyingDev(false);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (isDev || !project?.share_token) return;
    setDeletingProjectLoading(true);
    try {
      await deleteProject(project.share_token);
      toast.success('Proyek dihapus', project.name);
      router.push('/');
    } catch (err) {
      toast.error(
        'Gagal menghapus proyek',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
      setDeletingProjectLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          Memuat proyek...
        </div>
      </div>
    );
  }

  if (notFound || !project) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Proyek Tidak Ditemukan
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Tautan tidak valid atau belum tersedia.
          </p>
          {!isDev && (
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Link>
          )}
        </div>
      </div>
    );
  }

  if ((project.has_pin || project.access_pin) && !pinUnlocked) {
    return (
      <PinGate
        projectName={project.name}
        onVerifyPin={(pin) =>
          isDev ? verifyDevProjectPin(token, pin) : verifyProjectPin(token, pin)
        }
        onUnlock={() => {
          window.sessionStorage.setItem(`bugflow_unlocked_${mode}_${token}`, 'true');
          setPinUnlocked(true);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Clean Decluttered Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isDev && (
              <Link
                href="/"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white shrink-0"
                title="Daftar Proyek"
                aria-label="Kembali ke Daftar Proyek"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
            )}
            <div
              className={cn(
                'hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-white shrink-0',
                isDev ? 'bg-slate-900 dark:bg-slate-700' : 'bg-indigo-600'
              )}
            >
              {isDev ? <Code2 className="h-4 w-4" /> : <BugIcon className="h-4 w-4" />}
            </div>
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {project.name}
            </h1>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0',
                isDev
                  ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300'
              )}
            >
              {isDev ? <Code2 className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
              {isDev ? 'Dev' : 'QA'}
            </span>

            {project.ticket_url && (
              <a
                href={project.ticket_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60 shrink-0 transition-colors"
                title={project.ticket_url}
              >
                <Ticket className="h-3 w-3" />
                <span className="hidden md:inline">ClickUp</span>
                <ExternalLink className="h-2.5 w-2.5 opacity-70" />
              </a>
            )}
            {project.figma_url && (
              <a
                href={project.figma_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-300 dark:hover:bg-violet-900/60 shrink-0 transition-colors"
                title={project.figma_url}
              >
                <Figma className="h-3 w-3" />
                <span className="hidden md:inline">Figma</span>
                <ExternalLink className="h-2.5 w-2.5 opacity-70" />
              </a>
            )}
            {!isDev && (
              <button
                type="button"
                onClick={() => {
                  setTicketUrlInput(project.ticket_url ?? '');
                  setFigmaUrlInput(project.figma_url ?? '');
                  setLinksModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 shrink-0 transition-colors"
                title="Atur link ClickUp & Figma proyek"
              >
                {project.ticket_url || project.figma_url ? (
                  <Pencil className="h-3 w-3" />
                ) : (
                  <Link2 className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">
                  {project.ticket_url || project.figma_url ? 'Link' : '+ Link'}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savingBugIds.size > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                Menyimpan...
              </span>
            )}

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchBugs(project.id, true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Refresh data bug"
              aria-label="Refresh data bug"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin text-indigo-600 dark:text-indigo-400')} />
            </button>

            <NotificationHistoryButton
              items={notifications}
              onMarkAllRead={() =>
                persistNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onRemoveItem={(id) =>
                persistNotifications((prev) => prev.filter((n) => n.id !== id))
              }
              onClearAll={() => persistNotifications(() => [])}
            />

            <ThemeToggle />

            {!isDev && (
              <button
                type="button"
                onClick={() => setDeleteProjectOpen(true)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-rose-800 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 transition-colors"
                title="Hapus proyek"
                aria-label="Hapus proyek"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            {!isDev && (
              <button
                type="button"
                disabled={notifyingDev || notifyCooldownSec > 0}
                onClick={() => void handleNotifyDev()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 disabled:cursor-not-allowed dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/50 transition-colors"
                title={
                  notifyCooldownSec > 0
                    ? `Tunggu ${notifyCooldownSec} detik sebelum mengirim notifikasi lagi`
                    : 'Beri tahu Developer bahwa bug report sudah siap dikerjakan'
                }
              >
                {notifyingDev ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : devNotified ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <BellRing className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {notifyingDev
                    ? 'Mengirim...'
                    : notifyCooldownSec > 0
                      ? devNotified
                        ? `Terkirim (${notifyCooldownSec}s)`
                        : `Notify Dev (${notifyCooldownSec}s)`
                      : 'Notify Dev'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyDevLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/50 transition-colors"
              title="Salin link Developer"
            >
              {copiedLinkType === 'dev' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedLinkType === 'dev' ? 'Tersalin' : 'Dev Link'}</span>
            </button>

            {!isDev && (
              <button
                type="button"
                onClick={handleCopyQaLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                title="Salin link QA"
              >
                {copiedLinkType === 'qa' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                )}
                <span className="hidden sm:inline">
                  {copiedLinkType === 'qa' ? 'Tersalin' : 'QA Link'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                exportBugsToCsv(project.name, filteredBugs);
                toast.success('CSV diunduh', `${filteredBugs.length} bug diekspor.`);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Export CSV"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            {!isDev && (
              <button
                type="button"
                onClick={() => {
                  setEditingBug(null);
                  setDrawerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 shadow-xs transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>Bug</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-4 space-y-3.5">
        {/* Quick Filter Tabs (All, Need Fix, Retest, On Hold, Completed) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickFilter('all')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
              quickFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            )}
          >
            <span>All</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                quickFilter === 'all'
                  ? 'bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              )}
            >
              {counts.all}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter('need_dev_fix')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
              quickFilter === 'need_dev_fix'
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:border-rose-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:border-rose-800'
            )}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Need Fix</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                quickFilter === 'need_dev_fix'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
              )}
            >
              {counts.needDevFix}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter('ready_for_retest')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
              quickFilter === 'ready_for_retest'
                ? 'border-violet-600 bg-violet-600 text-white'
                : 'border-violet-200 bg-violet-50/70 text-violet-800 hover:bg-violet-100 dark:border-violet-800/70 dark:bg-violet-950/40 dark:text-violet-300 dark:hover:bg-violet-900/50'
            )}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retest</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                quickFilter === 'ready_for_retest'
                  ? 'bg-white/20 text-white'
                  : 'bg-violet-200/80 text-violet-900 dark:bg-violet-900/70 dark:text-violet-200'
              )}
            >
              {counts.readyForRetest}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter('on_hold')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
              quickFilter === 'on_hold'
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-amber-50 hover:border-amber-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-amber-950/40 dark:hover:border-amber-800'
            )}
          >
            <PauseCircle className="h-3.5 w-3.5" />
            <span>On Hold</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                quickFilter === 'on_hold'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
              )}
            >
              {counts.onHold}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter('completed')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
              quickFilter === 'completed'
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-emerald-950/40 dark:hover:border-emerald-800'
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Completed</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                quickFilter === 'completed'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
              )}
            >
              {counts.completed}
            </span>
          </button>
        </div>

        {/* Multi-Filter & Search Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari bug..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />

            <select
              aria-label="Filter Platform"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as Platform | 'ALL')}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Platform</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as Priority | 'ALL')}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Priority</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Dev Status"
              value={devStatusFilter}
              onChange={(e) => setDevStatusFilter(e.target.value as DevStatus | 'ALL')}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Dev Status</option>
              {DEV_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter QA Status"
              value={qaStatusFilter}
              onChange={(e) => setQaStatusFilter(e.target.value as QaStatus | 'ALL')}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">QA Status</option>
              {QA_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Urutkan berdasarkan ID"
              value={idSortOrder}
              onChange={(e) =>
                setIdSortOrder(e.target.value as 'default' | 'asc' | 'desc')
              }
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="default">Sort: Terbaru</option>
              <option value="asc">ID: Kecil → Besar</option>
              <option value="desc">ID: Besar → Kecil</option>
            </select>

            {(hasActiveSecondaryFilters || quickFilter !== 'all') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-600 bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 dark:border-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500 shadow-xs transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Table / Mobile Cards */}
        <BugTable
          bugs={filteredBugs}
          role={mode}
          idSortOrder={idSortOrder}
          onToggleIdSort={toggleIdSort}
          savingBugIds={savingBugIds}
          deletingBugIds={deletingBugIds}
          onOpenMedia={(bug, index) => setLightboxState({ bug, index })}
          onEditBug={
            isDev
              ? undefined
              : (bug) => {
                  setEditingBug(bug);
                  setDrawerOpen(true);
                }
          }
          onDeleteBug={isDev ? undefined : handleDeleteBug}
          onInlineUpdate={handleInlineUpdate}
        />
      </main>

      {!isDev && (
        <>
          <BugFormDrawer
            open={drawerOpen}
            projectId={project.id}
            editingBug={editingBug}
            onClose={() => {
              setDrawerOpen(false);
              setEditingBug(null);
            }}
            onSubmit={handleSaveBug}
          />
          <ConfirmDeleteModal
            open={deleteProjectOpen}
            title={`Hapus "${project.name}"?`}
            description="Proyek ini beserta seluruh laporan bug dan media lampirannya akan dihapus permanen."
            loading={deletingProjectLoading}
            onCancel={() => setDeleteProjectOpen(false)}
            onConfirm={handleConfirmDeleteProject}
          />
          <ConfirmDeleteModal
            open={Boolean(deletingBugTarget)}
            title={`Hapus "${deletingBugTarget?.bug_code ?? ''}"?`}
            description="Laporan bug ini beserta media lampirannya akan dihapus permanen."
            confirmLabel="Hapus Bug"
            loading={Boolean(
              deletingBugTarget && deletingBugIds.has(String(deletingBugTarget.id))
            )}
            onCancel={() => {
              if (
                deletingBugTarget &&
                deletingBugIds.has(String(deletingBugTarget.id))
              ) {
                return;
              }
              setDeletingBugTarget(null);
            }}
            onConfirm={handleConfirmDeleteBug}
          />
        </>
      )}

      <MediaLightboxModal
        bug={lightboxState.bug}
        initialIndex={lightboxState.index}
        onClose={() => setLightboxState({ bug: null, index: 0 })}
      />

      {!isDev && linksModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Atur Link Proyek"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingLinks) setLinksModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Link Referensi Proyek
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Opsional — dapat diakses oleh QA maupun Developer.
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingLinks(true);
                try {
                  const updated = await updateProjectLinks(project.share_token, {
                    ticket_url: ticketUrlInput.trim() || null,
                    figma_url: figmaUrlInput.trim() || null,
                  });
                  setProject(updated);
                  setLinksModalOpen(false);
                  toast.success('Link proyek disimpan');
                } catch (err) {
                  toast.error(
                    'Gagal menyimpan link',
                    err instanceof Error ? err.message : 'Terjadi kesalahan.'
                  );
                } finally {
                  setSavingLinks(false);
                }
              }}
              className="mt-4 space-y-4"
            >
              <div>
                <label
                  htmlFor="edit-project-ticket-url"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Link ClickUp (Opsional)
                </label>
                <input
                  id="edit-project-ticket-url"
                  type="url"
                  value={ticketUrlInput}
                  onChange={(e) => setTicketUrlInput(e.target.value)}
                  placeholder="https://app.clickup.com/t/..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-project-figma-url"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Link Figma
                </label>
                <input
                  id="edit-project-figma-url"
                  type="url"
                  value={figmaUrlInput}
                  onChange={(e) => setFigmaUrlInput(e.target.value)}
                  placeholder="https://figma.com/..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingLinks}
                  onClick={() => setLinksModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingLinks}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingLinks && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {savingLinks ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
