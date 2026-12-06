'use client';

import React, { useEffect, useState } from 'react';
import { Check, Cloud, Database, Key, Sparkles, X } from 'lucide-react';
import { getStorageMode } from '@/lib/repository';
import { useToast } from '@/components/ToastProvider';

const GEMINI_KEY_STORAGE = 'bugflow_gemini_api_key';

export function getSavedGeminiKey(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(GEMINI_KEY_STORAGE) || '';
}

export function setSavedGeminiKey(value: string): void {
  if (typeof window === 'undefined') return;
  if (value.trim()) {
    window.localStorage.setItem(GEMINI_KEY_STORAGE, value.trim());
  } else {
    window.localStorage.removeItem(GEMINI_KEY_STORAGE);
  }
}

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function SetupGuideModal({ open, onClose }: SetupGuideModalProps) {
  const toast = useToast();
  const mode = getStorageMode();
  const [geminiKey, setGeminiKey] = useState('');
  const [saved, setSaved] = useState(false);
  const [serverGeminiActive, setServerGeminiActive] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) return;
    setGeminiKey(getSavedGeminiKey());
    setSaved(false);
    fetch('/api/ai/analyze-screenshot')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (data && typeof data.configured === 'boolean') {
          setServerGeminiActive(data.configured);
        }
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedGeminiKey(geminiKey);
    setSaved(true);
    toast.success('Pengaturan AI disimpan');
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Database className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Pengaturan</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Tutup pengaturan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Database
              </span>
              {mode === 'supabase' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800/70 dark:text-emerald-300">
                  <Cloud className="h-3.5 w-3.5" />
                  Supabase Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:border-amber-800/70 dark:text-amber-300">
                  <Database className="h-3.5 w-3.5" />
                  Local Mode (IndexedDB)
                </span>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSaveKey}
            className="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-slate-800"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Gemini API Key
                </h3>
              </div>
              {serverGeminiActive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800/70 dark:text-emerald-300">
                  <Check className="h-3 w-3" />
                  Server Key Active
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIza... atau AQ...."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs font-mono text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
              >
                {saved ? <Check className="h-3.5 w-3.5" /> : null}
                Simpan
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
