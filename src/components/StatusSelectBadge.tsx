'use client';

import React from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatusSelectBadgeProps<T extends string> {
  value: T;
  options: readonly T[];
  styles: Record<T, string>;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}

export function StatusSelectBadge<T extends string>({
  value,
  options,
  styles,
  onChange,
  ariaLabel,
  className,
  disabled = false,
  loading = false,
}: StatusSelectBadgeProps<T>) {
  if (disabled) {
    return (
      <span
        aria-label={`${ariaLabel} (hanya lihat)`}
        className={cn(
          'inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold leading-tight select-none pointer-events-none whitespace-nowrap',
          styles[value],
          className
        )}
      >
        {value}
      </span>
    );
  }

  return (
    <div className={cn('relative inline-flex items-center', className)}>
      <select
        aria-label={ariaLabel}
        value={value}
        disabled={loading}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn(
          'appearance-none cursor-pointer rounded-full border pl-2.5 pr-6 py-1 text-xs font-semibold leading-tight transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-65 disabled:cursor-wait',
          styles[value]
        )}
      >
        {options.map((option) => (
          <option
            key={option}
            value={option}
            className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 font-medium"
          >
            {option}
          </option>
        ))}
      </select>
      {loading ? (
        <Loader2 className="pointer-events-none absolute right-2 h-3 w-3 animate-spin opacity-80" />
      ) : (
        <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 opacity-70" />
      )}
    </div>
  );
}
