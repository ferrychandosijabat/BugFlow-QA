'use client';

import React, { useState } from 'react';
import { Lock, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';

interface PinGateProps {
  projectName: string;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onUnlock: () => void;
}

export function PinGate({ projectName, onVerifyPin, onUnlock }: PinGateProps) {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setError('Masukkan PIN terlebih dahulu.');
      return;
    }

    setVerifying(true);
    setError('');
    try {
      const ok = await onVerifyPin(pinInput);
      if (ok) {
        onUnlock();
      } else {
        setError('PIN akses tidak cocok.');
      }
    } catch {
      setError('Gagal memverifikasi PIN.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-400 dark:border-indigo-800/70">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-center text-lg font-bold text-slate-900 dark:text-white">
          Masukkan PIN Proyek
        </h1>
        <p className="mt-1 text-center text-sm text-slate-500 dark:text-slate-400">
          {projectName}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <input
              id="project-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="••••"
              aria-label="PIN Akses Proyek"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.3em] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {error && <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={verifying}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors shadow-sm"
          >
            {verifying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {verifying ? 'Memverifikasi...' : 'Buka'}
            {!verifying && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
