'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bug as BugIcon,
  Clock,
  Copy,
  ExternalLink,
  Figma,
  FolderPlus,
  Loader2,
  Lock,
  Palette,
  RefreshCw,
  Ticket,
  Trash2,
} from 'lucide-react';
import { PROJECT_CARD_COLORS, type Project } from '@/types/bugflow';
import { createProject, deleteProject, listBugs, listProjects } from '@/lib/repository';
import { cn, formatTimestamp } from '@/lib/utils';
import { useToast } from '@/components/ToastProvider';
import { ThemeToggle } from '@/components/ThemeProvider';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';

const PROJECT_COLORS_STORAGE_KEY = 'bugflow_project_colors_v1';

function getStoredProjectColors(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PROJECT_COLORS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export default function HomePage() {
  const router = useRouter();
  const toast = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newTicketUrl, setNewTicketUrl] = useState('');
  const [newFigmaUrl, setNewFigmaUrl] = useState('');
  const [newColor, setNewColor] = useState<string>('default');
  const [creating, setCreating] = useState(false);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [projectColors, setProjectColors] = useState<Record<string, string>>({});
  const [openColorPickerId, setOpenColorPickerId] = useState<string | null>(null);
  const [inProgressCounts, setInProgressCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    setProjectColors(getStoredProjectColors());
  }, []);

  const updateProjectColor = (projectId: string, colorId: string) => {
    setProjectColors((prev) => {
      const next = { ...prev, [projectId]: colorId };
      try {
        window.localStorage.setItem(PROJECT_COLORS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    setOpenColorPickerId(null);
  };

  const loadProjects = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const data = await listProjects();
      setProjects(data);

      const countEntries = await Promise.all(
        data.map(async (proj) => {
          try {
            const bugs = await listBugs(proj.id);
            const count = bugs.filter((b) => b.qa_status !== 'Done').length;
            return [proj.id, count] as const;
          } catch {
            return [proj.id, 0] as const;
          }
        })
      );
      setInProgressCounts(Object.fromEntries(countEntries));
    } catch (err) {
      toast.error(
        'Gagal memuat proyek',
        err instanceof Error ? err.message : 'Periksa koneksi database.'
      );
    } finally {
      if (isRefresh) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [toast]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setCreating(true);
    try {
      const created = await createProject({
        name: newName,
        access_pin: newPin.trim() || null,
        ticket_url: newTicketUrl.trim() || null,
        figma_url: newFigmaUrl.trim() || null,
      });
      setProjects((prev) => [created, ...prev]);
      setInProgressCounts((prev) => ({ ...prev, [created.id]: 0 }));
      if (newColor !== 'default') {
        updateProjectColor(created.id, newColor);
      }
      setNewName('');
      setNewPin('');
      setNewTicketUrl('');
      setNewFigmaUrl('');
      setNewColor('default');
      setCreateOpen(false);
      toast.success('Proyek dibuat', created.name);
    } catch (err) {
      toast.error(
        'Gagal membuat proyek',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleCopyDevLink = async (devToken: string | undefined, name: string) => {
    if (!devToken) return;
    const devUrl = `${window.location.origin}/d/${devToken}`;
    try {
      await navigator.clipboard.writeText(devUrl);
      toast.success('Dev Link disalin!', name);
    } catch {
      toast.info('Salin URL Developer:', devUrl);
    }
  };

  const handleCopyQaLink = async (token: string, name: string) => {
    const qaUrl = `${window.location.origin}/p/${token}`;
    try {
      await navigator.clipboard.writeText(qaUrl);
      toast.success('QA Link disalin!', name);
    } catch {
      toast.info('Salin URL QA:', qaUrl);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!deletingProject) return;
    setIsDeleting(true);
    try {
      await deleteProject(deletingProject.share_token);
      setProjects((prev) => prev.filter((p) => p.id !== deletingProject.id));
      toast.success('Proyek dihapus', deletingProject.name);
      setDeletingProject(null);
    } catch (err) {
      toast.error(
        'Gagal menghapus proyek',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Minimal Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <BugIcon className="h-5 w-5" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
              BugFlow <span className="text-indigo-600 dark:text-indigo-400">QA</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <FolderPlus className="h-4 w-4" />
              Proyek Baru
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Workspace Proyek
          </h1>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {projects.length} proyek
            </span>
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadProjects(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
              title="Refresh daftar proyek"
              aria-label="Refresh daftar proyek"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''}`}
              />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-32 rounded-2xl border border-slate-200 bg-white animate-pulse p-5 dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Belum ada proyek.
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <FolderPlus className="h-4 w-4" />
              Buat Proyek Pertama
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((project) => {
              const selectedColorId = projectColors[project.id] ?? 'default';
              const colorPreset =
                PROJECT_CARD_COLORS.find((c) => c.id === selectedColorId) ??
                PROJECT_CARD_COLORS[0];
              const onProgressCount = inProgressCounts[project.id] ?? 0;
              const isPickerOpen = openColorPickerId === project.id;

              return (
                <div
                  key={project.id}
                  role="link"
                  tabIndex={0}
                  onClick={() => router.push(`/p/${project.share_token}`)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      router.push(`/p/${project.share_token}`);
                    }
                  }}
                  className={cn(
                    'group cursor-pointer flex flex-col justify-between rounded-2xl border p-5 shadow-xs hover:shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/40',
                    colorPreset.cardClass
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-400 transition-colors">
                        {project.name}
                      </h2>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(project.has_pin || project.access_pin) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                            <Lock className="h-3 w-3" />
                            PIN
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenColorPickerId(isPickerOpen ? null : project.id);
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200/80 bg-white/70 text-slate-500 hover:bg-white hover:text-slate-800 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
                          title="Pilih warna kontainer proyek"
                          aria-label={`Pilih warna ${project.name}`}
                        >
                          <Palette className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{formatTimestamp(project.created_at)}</span>
                      <span className="text-slate-300 dark:text-slate-700">•</span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          onProgressCount > 0
                            ? 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                        )}
                      >
                        <Clock className="h-3 w-3" />
                        {onProgressCount > 0
                          ? `${onProgressCount} bug on progress`
                          : '0 bug on progress'}
                      </span>
                    </div>

                    {(project.ticket_url || project.figma_url) && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-3 flex flex-wrap items-center gap-1.5"
                      >
                        {project.ticket_url && (
                          <a
                            href={project.ticket_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/80 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/50 transition-colors"
                            title={project.ticket_url}
                          >
                            <Ticket className="h-3 w-3" />
                            ClickUp
                            <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                          </a>
                        )}
                        {project.figma_url && (
                          <a
                            href={project.figma_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50/80 px-2 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-300 dark:hover:bg-violet-900/50 transition-colors"
                            title={project.figma_url}
                          >
                            <Figma className="h-3 w-3" />
                            Figma
                            <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                          </a>
                        )}
                      </div>
                    )}

                    {isPickerOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 p-2 dark:border-slate-700/90 dark:bg-slate-900/90"
                      >
                        {PROJECT_CARD_COLORS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => updateProjectColor(project.id, preset.id)}
                            title={preset.label}
                            aria-label={`Warna ${preset.label}`}
                            className={cn(
                              'h-5 w-5 rounded-full border transition-transform hover:scale-110',
                              preset.swatchClass,
                              selectedColorId === preset.id &&
                                'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900'
                            )}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-5 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800/80"
                  >
                    <Link
                      href={`/p/${project.share_token}`}
                      className="inline-flex flex-1 min-w-[120px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500 transition-colors"
                    >
                      Buka
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleCopyDevLink(project.dev_token, project.name)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/50 transition-colors"
                      title="Salin link khusus Developer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Dev Link
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyQaLink(project.share_token, project.name)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors"
                      title="Salin link akses penuh QA"
                    >
                      <Copy className="h-3.5 w-3.5 text-slate-400" />
                      QA Link
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingProject(project)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-rose-800 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 transition-colors"
                      title="Hapus proyek"
                      aria-label={`Hapus proyek ${project.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Create Project Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Buat Proyek Baru"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Proyek Baru
            </h2>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="project-name-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Nama Proyek *
                </label>
                <input
                  id="project-name-input"
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Blog Somethinc"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="project-pin-optional"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  PIN (Opsional)
                </label>
                <input
                  id="project-pin-optional"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Kosongkan jika tanpa PIN"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="project-ticket-url"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Link ClickUp (Opsional)
                  </label>
                  <input
                    id="project-ticket-url"
                    type="url"
                    value={newTicketUrl}
                    onChange={(e) => setNewTicketUrl(e.target.value)}
                    placeholder="https://app.clickup.com/t/..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="project-figma-url"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Link Figma (Opsional)
                  </label>
                  <input
                    id="project-figma-url"
                    type="url"
                    value={newFigmaUrl}
                    onChange={(e) => setNewFigmaUrl(e.target.value)}
                    placeholder="https://figma.com/..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  Warna Kontainer
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {PROJECT_CARD_COLORS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setNewColor(preset.id)}
                      title={preset.label}
                      aria-label={`Warna ${preset.label}`}
                      className={cn(
                        'h-6 w-6 rounded-full border transition-transform hover:scale-110',
                        preset.swatchClass,
                        newColor === preset.id &&
                          'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900'
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  disabled={creating}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating || !newName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {creating ? 'Menyimpan...' : 'Buat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingProject)}
        title={`Hapus "${deletingProject?.name ?? ''}"?`}
        description="Proyek ini beserta seluruh laporan bug dan media lampirannya akan dihapus permanen."
        loading={isDeleting}
        onCancel={() => setDeletingProject(null)}
        onConfirm={handleConfirmDeleteProject}
      />
    </div>
  );
}
