'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Bug } from '@/types/bugflow';
import { cn } from '@/lib/utils';

interface MediaLightboxModalProps {
  bug: Bug | null;
  initialIndex: number;
  onClose: () => void;
}

export function MediaLightboxModal({
  bug,
  initialIndex,
  onClose,
}: MediaLightboxModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setIndex(initialIndex);
    setZoom(1);
  }, [bug, initialIndex]);

  useEffect(() => {
    if (!bug) return;
    const total = bug.documentation.length;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && total > 1) {
        setIndex((prev) => (prev - 1 + total) % total);
        setZoom(1);
      } else if (e.key === 'ArrowRight' && total > 1) {
        setIndex((prev) => (prev + 1) % total);
        setZoom(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bug, onClose]);

  if (!bug || bug.documentation.length === 0) return null;

  const safeIndex = Math.min(index, bug.documentation.length - 1);
  const current = bug.documentation[safeIndex];
  const total = bug.documentation.length;

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + total) % total);
    setZoom(1);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % total);
    setZoom(1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/92 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview media ${bug.bug_code}`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/70 px-4 py-3 text-white">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center rounded-md bg-indigo-500/20 border border-indigo-400/30 px-2 py-0.5 text-xs font-bold text-indigo-200">
            {bug.bug_code}
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 truncate max-w-[220px] sm:max-w-md">
            {current.type === 'video' ? (
              <Film className="h-4 w-4 text-violet-300 shrink-0" />
            ) : (
              <ImageIcon className="h-4 w-4 text-sky-300 shrink-0" />
            )}
            <span className="truncate">{current.name}</span>
          </span>
          <span className="text-xs text-slate-400">
            {safeIndex + 1} / {total}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {current.type === 'image' && (
            <div className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="p-1.5 rounded hover:bg-white/10 text-slate-200"
                title="Perkecil"
                aria-label="Perkecil gambar"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs font-mono text-slate-200 min-w-[48px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="p-1.5 rounded hover:bg-white/10 text-slate-200"
                title="Perbesar"
                aria-label="Perbesar gambar"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1.5 rounded hover:bg-white/10 text-slate-200"
                title="Reset Zoom"
                aria-label="Reset zoom"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <a
            href={current.url}
            download={current.name}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Unduh</span>
          </a>

          <a
            href={current.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tab Baru</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            className="ml-1 rounded-lg bg-white/10 p-1.5 text-white hover:bg-rose-500/80 transition-colors"
            aria-label="Tutup lightbox"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Viewer */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-auto p-4 sm:p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {total > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 rounded-full bg-slate-900/80 border border-white/20 p-2.5 text-white hover:bg-slate-800 shadow-lg"
            aria-label="Media sebelumnya"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {current.type === 'video' ? (
          <video
            key={current.url}
            src={current.url}
            controls
            autoPlay
            playsInline
            className="max-h-[72vh] max-w-full rounded-xl bg-black shadow-2xl border border-white/10"
          />
        ) : (
          <div className="flex items-center justify-center">
            <img
              src={current.url}
              alt={current.name}
              style={{ transform: `scale(${zoom})` }}
              className="max-h-[72vh] max-w-full object-contain rounded-lg shadow-2xl transition-transform duration-150 origin-center select-none"
            />
          </div>
        )}

        {total > 1 && (
          <button
            type="button"
            onClick={handleNext}
            className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 rounded-full bg-slate-900/80 border border-white/20 p-2.5 text-white hover:bg-slate-800 shadow-lg"
            aria-label="Media berikutnya"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Strip & Bug Summary */}
      <div className="border-t border-white/10 bg-slate-950/90 px-4 py-3 text-white">
        {total > 1 && (
          <div className="flex items-center justify-center gap-2 overflow-x-auto pb-2.5">
            {bug.documentation.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIndex(idx);
                  setZoom(1);
                }}
                className={cn(
                  'relative h-12 w-16 rounded-md overflow-hidden border-2 transition-all shrink-0 bg-slate-900',
                  idx === safeIndex
                    ? 'border-indigo-400 ring-2 ring-indigo-400/40'
                    : 'border-white/15 opacity-60 hover:opacity-100'
                )}
              >
                {item.type === 'video' ? (
                  <div className="flex h-full w-full items-center justify-center bg-slate-800 text-violet-300">
                    <Film className="h-5 w-5" />
                  </div>
                ) : (
                  <img
                    src={item.url}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                )}
              </button>
            ))}
          </div>
        )}

        <div className="mx-auto max-w-5xl grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-rose-500/10 border border-rose-400/20 px-3 py-2">
            <div className="font-bold text-rose-300 uppercase tracking-wider mb-0.5">
              Actual
            </div>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-200">
              {bug.actual_result}
            </p>
          </div>
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/20 px-3 py-2">
            <div className="font-bold text-emerald-300 uppercase tracking-wider mb-0.5">
              Expected
            </div>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-200">
              {bug.expected_result}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
