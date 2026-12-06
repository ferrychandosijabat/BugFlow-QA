import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Bug } from '@/types/bugflow';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats ISO timestamp strictly as "DD MMM YYYY, HH:mm" per PRD Section 3.
 */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${minutes}`;
}

/**
 * Generates a readable, unique project share token (e.g. sprint-12-checkout-k9x2m4).
 */
export function generateShareToken(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${slug || 'project'}-${suffix}`;
}

/**
 * Derives a short uppercase bug code prefix from a project name:
 * - "Blog Somethinc" -> "BS"
 * - "Somethinc" -> "SOM"
 * - "CMS" -> "CMS"
 * - "Sprint 12 - Web & Apps Checkout" -> "SWAC"
 */
export function getProjectBugPrefix(projectName?: string | null): string {
  const words = (projectName ?? '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((w) => /[A-Z]/.test(w));

  if (words.length === 0) return 'BUG';
  if (words.length === 1) {
    const clean = words[0].replace(/[^A-Z0-9]/g, '');
    if (!clean) return 'BUG';
    return clean.length <= 4 ? clean : clean.slice(0, 3);
  }
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join('');
}

export function formatBugCode(num: number, prefix = 'BUG'): string {
  return `${prefix}-${String(num).padStart(3, '0')}`;
}

export function getNextBugCode(
  existingBugs: Array<Pick<Bug, 'bug_code'>>,
  projectName?: string | null
): string {
  const prefix = getProjectBugPrefix(projectName);
  let maxNum = 0;
  for (const bug of existingBugs) {
    const match = /^[A-Z0-9]+-(\d+)$/i.exec(bug.bug_code.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return formatBugCode(maxNum + 1, prefix);
}

export function isFigmaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /figma\.com/i.test(url);
}

function escapeCsvCell(value: string | null | undefined): string {
  const str = value ?? '';
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Exports filtered or full project bugs as UTF-8 BOM CSV compatible with Excel / Google Sheets.
 */
export function exportBugsToCsv(projectName: string, bugs: Bug[]): void {
  const headers = [
    'Bug ID',
    'Created At',
    'Platform',
    'Priority',
    'Dev Status',
    'QA Status',
    'Actual Result',
    'Expected Result',
    'Documentation URLs',
    'Reference URL',
    'Note',
  ];

  const rows = bugs.map((bug) => [
    escapeCsvCell(bug.bug_code),
    escapeCsvCell(formatTimestamp(bug.created_at)),
    escapeCsvCell(bug.platform),
    escapeCsvCell(bug.priority),
    escapeCsvCell(bug.dev_status),
    escapeCsvCell(bug.qa_status),
    escapeCsvCell(bug.actual_result),
    escapeCsvCell(bug.expected_result),
    escapeCsvCell(
      bug.documentation
        .map((m) => (m.url.startsWith('blob:') ? `[Local Media: ${m.name}]` : m.url))
        .join(' | ')
    ),
    escapeCsvCell(bug.reference_url ?? ''),
    escapeCsvCell(bug.note ?? ''),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  link.href = url;
  link.download = `${safeName || 'bugflow'}-bugs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
