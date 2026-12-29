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

export function extractBugReferences(bug: {
  reference_url?: string | null;
  ticket_url?: string | null;
  figma_url?: string | null;
}): { ticket_url: string | null; figma_url: string | null } {
  const hasExplicitTicket = bug.ticket_url !== undefined;
  const hasExplicitFigma = bug.figma_url !== undefined;

  if (hasExplicitTicket || hasExplicitFigma) {
    const ticket = typeof bug.ticket_url === 'string' ? bug.ticket_url.trim() || null : null;
    const figma = typeof bug.figma_url === 'string' ? bug.figma_url.trim() || null : null;
    if (ticket || figma) {
      return { ticket_url: ticket, figma_url: figma };
    }
  }

  const rawRef = typeof bug.reference_url === 'string' ? bug.reference_url.trim() : '';
  if (!rawRef) {
    return { ticket_url: null, figma_url: null };
  }

  if (rawRef.startsWith('{"__bugflow_refs":1')) {
    try {
      const parsed = JSON.parse(rawRef) as { ticket?: unknown; figma?: unknown };
      return {
        ticket_url: typeof parsed.ticket === 'string' ? parsed.ticket.trim() || null : null,
        figma_url: typeof parsed.figma === 'string' ? parsed.figma.trim() || null : null,
      };
    } catch {
      // Fall back to legacy single URL detection
    }
  }

  if (isFigmaUrl(rawRef)) {
    return { ticket_url: null, figma_url: rawRef };
  }
  return { ticket_url: rawRef, figma_url: null };
}

export function serializeBugReferences(
  ticketUrl: string | null | undefined,
  figmaUrl: string | null | undefined
): string | null {
  const ticket = typeof ticketUrl === 'string' ? ticketUrl.trim() || null : null;
  const figma = typeof figmaUrl === 'string' ? figmaUrl.trim() || null : null;
  if (!ticket && !figma) return null;
  return JSON.stringify({ __bugflow_refs: 1, ticket, figma });
}

function escapeCsvCell(value: string | null | undefined): string {
  const str = value ?? '';
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function extractBugNotes(bug: {
  note?: string | null;
  dev_note?: string | null;
  qa_note?: string | null;
}): { dev_note: string | null; qa_note: string | null } {
  const hasExplicitDev = bug.dev_note !== undefined;
  const hasExplicitQa = bug.qa_note !== undefined;

  if (hasExplicitDev || hasExplicitQa) {
    const dev = typeof bug.dev_note === 'string' ? bug.dev_note.trim() || null : null;
    const qa = typeof bug.qa_note === 'string' ? bug.qa_note.trim() || null : null;
    if (dev || qa) {
      return { dev_note: dev, qa_note: qa };
    }
  }

  const rawNote = typeof bug.note === 'string' ? bug.note.trim() : '';
  if (!rawNote) {
    return { dev_note: null, qa_note: null };
  }

  if (rawNote.startsWith('{"__bugflow_notes":1')) {
    try {
      const parsed = JSON.parse(rawNote) as { dev?: unknown; qa?: unknown };
      return {
        dev_note: typeof parsed.dev === 'string' ? parsed.dev.trim() || null : null,
        qa_note: typeof parsed.qa === 'string' ? parsed.qa.trim() || null : null,
      };
    } catch {
      // Fallback to treating as QA note
    }
  }

  return { dev_note: null, qa_note: rawNote };
}

export function serializeFallbackNotes(
  devNote: string | null | undefined,
  qaNote: string | null | undefined
): string | null {
  const dev = typeof devNote === 'string' ? devNote.trim() || null : null;
  const qa = typeof qaNote === 'string' ? qaNote.trim() || null : null;
  if (!dev && !qa) return null;
  return JSON.stringify({ __bugflow_notes: 1, dev, qa });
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
    'Note Dev',
    'QA Status',
    'Note QA',
    'Actual Result',
    'Expected Result',
    'Documentation URLs',
    'Ticket URL',
    'Figma URL',
  ];

  const rows = bugs.map((bug) => {
    const { dev_note, qa_note } = extractBugNotes(bug);
    const { ticket_url, figma_url } = extractBugReferences(bug);
    return [
      escapeCsvCell(bug.bug_code),
      escapeCsvCell(formatTimestamp(bug.created_at)),
      escapeCsvCell(bug.platform),
      escapeCsvCell(bug.priority),
      escapeCsvCell(bug.dev_status),
      escapeCsvCell(dev_note ?? ''),
      escapeCsvCell(bug.qa_status),
      escapeCsvCell(qa_note ?? ''),
      escapeCsvCell(bug.actual_result),
      escapeCsvCell(bug.expected_result),
      escapeCsvCell(
        bug.documentation
          .map((m) => (m.url.startsWith('blob:') ? `[Local Media: ${m.name}]` : m.url))
          .join(' | ')
      ),
      escapeCsvCell(ticket_url ?? ''),
      escapeCsvCell(figma_url ?? ''),
    ];
  });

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
