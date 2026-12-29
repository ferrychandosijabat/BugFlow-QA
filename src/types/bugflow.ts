export type Platform = 'Website' | 'Mobile Web' | 'Admin Panel/CMS' | 'Apps';

export type DevStatus = 'Need to Fix' | 'Progress Fixing' | 'Done Fixing' | 'On Hold';

export type Priority = 'P1 - High' | 'P2 - Medium' | 'P3 - Low';

export type QaStatus = 'Submitted' | 'On Testing' | 'Failed' | 'Retesting' | 'Done';

export type QuickFilter =
  | 'all'
  | 'need_dev_fix'
  | 'ready_for_retest'
  | 'on_hold'
  | 'completed';

export type UserRole = 'qa' | 'dev';

export type DevAllowedPatch = Partial<Pick<Bug, 'dev_status' | 'dev_note' | 'note'>>;

export type ProjectCollaborationEvent =
  | {
      type: 'dev_status_changed';
      bugId: string | number;
      bugCode: string;
      devStatus: DevStatus;
      ts: number;
    }
  | {
      type: 'qa_ready_notify';
      projectName: string;
      pendingCount: number;
      ts: number;
    };

export interface NotificationHistoryItem {
  id: string;
  groupKey?: string;
  title: string;
  description: string;
  badge: string;
  createdAt: string;
  read: boolean;
}

export interface MediaItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  name: string;
  size?: number;
  localBlobKey?: string;
  storagePath?: string;
}

export interface Project {
  id: string;
  name: string;
  share_token: string;
  dev_token?: string;
  access_pin: string | null;
  has_pin?: boolean;
  created_at: string;
}

export interface Bug {
  id: number | string;
  project_id: string;
  bug_code: string;
  platform: Platform;
  actual_result: string;
  expected_result: string;
  documentation: MediaItem[];
  reference_url: string | null;
  ticket_url?: string | null;
  figma_url?: string | null;
  dev_status: DevStatus;
  priority: Priority;
  qa_status: QaStatus;
  note: string | null;
  dev_note?: string | null;
  qa_note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateBugInput {
  platform: Platform;
  actual_result: string;
  expected_result: string;
  documentation: MediaItem[];
  reference_url: string | null;
  ticket_url?: string | null;
  figma_url?: string | null;
  dev_status: DevStatus;
  priority: Priority;
  qa_status: QaStatus;
  note?: string | null;
  dev_note: string | null;
  qa_note: string | null;
}

export const PLATFORMS: Platform[] = [
  'Website',
  'Mobile Web',
  'Admin Panel/CMS',
  'Apps',
];

export const DEV_STATUSES: DevStatus[] = [
  'Need to Fix',
  'Progress Fixing',
  'Done Fixing',
  'On Hold',
];

export const PRIORITIES: Priority[] = [
  'P1 - High',
  'P2 - Medium',
  'P3 - Low',
];

export const QA_STATUSES: QaStatus[] = [
  'Submitted',
  'On Testing',
  'Failed',
  'Retesting',
  'Done',
];

export const PRIORITY_BADGE_STYLES: Record<Priority, string> = {
  'P1 - High':
    'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800 dark:hover:bg-rose-900',
  'P2 - Medium':
    'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-yellow-500/25 dark:text-yellow-200 dark:border-yellow-400/60 dark:hover:bg-yellow-500/35',
  'P3 - Low':
    'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700',
};

export const DEV_STATUS_BADGE_STYLES: Record<DevStatus, string> = {
  'Need to Fix':
    'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800 dark:hover:bg-rose-900',
  'Progress Fixing':
    'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-800 dark:hover:bg-blue-900',
  'Done Fixing':
    'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800 dark:hover:bg-emerald-900',
  'On Hold':
    'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700',
};

export const QA_STATUS_BADGE_STYLES: Record<QaStatus, string> = {
  Submitted:
    'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-200 dark:border-indigo-800 dark:hover:bg-indigo-900',
  'On Testing':
    'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800 dark:hover:bg-amber-900',
  Failed:
    'bg-red-50 text-red-700 border-red-200 hover:bg-red-100 dark:bg-red-950 dark:text-red-200 dark:border-red-800 dark:hover:bg-red-900',
  Retesting:
    'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100 dark:bg-violet-950 dark:text-violet-200 dark:border-violet-800 dark:hover:bg-violet-900',
  Done:
    'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800 dark:hover:bg-emerald-900',
};

export interface ProjectCardColorPreset {
  id: string;
  label: string;
  swatchClass: string;
  cardClass: string;
}

export const PROJECT_CARD_COLORS: ProjectCardColorPreset[] = [
  {
    id: 'default',
    label: 'Default',
    swatchClass: 'bg-slate-200 border-slate-300 dark:bg-slate-700 dark:border-slate-500',
    cardClass:
      'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700/80 dark:bg-slate-900 dark:hover:border-indigo-500/80',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatchClass: 'bg-indigo-200/90 border-indigo-300 dark:bg-indigo-700/80 dark:border-indigo-500/70',
    cardClass:
      'border-indigo-200/80 bg-indigo-50/45 hover:border-indigo-300 dark:border-indigo-700/70 dark:bg-indigo-900/40 dark:hover:border-indigo-500/80',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatchClass: 'bg-sky-200/90 border-sky-300 dark:bg-sky-700/80 dark:border-sky-500/70',
    cardClass:
      'border-sky-200/80 bg-sky-50/45 hover:border-sky-300 dark:border-sky-700/70 dark:bg-sky-900/40 dark:hover:border-sky-500/80',
  },
  {
    id: 'teal',
    label: 'Teal',
    swatchClass: 'bg-teal-200/90 border-teal-300 dark:bg-teal-700/80 dark:border-teal-500/70',
    cardClass:
      'border-teal-200/80 bg-teal-50/45 hover:border-teal-300 dark:border-teal-700/70 dark:bg-teal-900/40 dark:hover:border-teal-500/80',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatchClass: 'bg-emerald-200/90 border-emerald-300 dark:bg-emerald-700/80 dark:border-emerald-500/70',
    cardClass:
      'border-emerald-200/80 bg-emerald-50/45 hover:border-emerald-300 dark:border-emerald-700/70 dark:bg-emerald-900/40 dark:hover:border-emerald-500/80',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatchClass: 'bg-amber-200/90 border-amber-300 dark:bg-amber-700/80 dark:border-amber-500/70',
    cardClass:
      'border-amber-200/80 bg-amber-50/45 hover:border-amber-300 dark:border-amber-700/70 dark:bg-amber-900/35 dark:hover:border-amber-500/80',
  },
  {
    id: 'orange',
    label: 'Peach',
    swatchClass: 'bg-orange-200/90 border-orange-300 dark:bg-orange-700/80 dark:border-orange-500/70',
    cardClass:
      'border-orange-200/80 bg-orange-50/45 hover:border-orange-300 dark:border-orange-700/70 dark:bg-orange-900/35 dark:hover:border-orange-500/80',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatchClass: 'bg-rose-200/90 border-rose-300 dark:bg-rose-700/80 dark:border-rose-500/70',
    cardClass:
      'border-rose-200/80 bg-rose-50/45 hover:border-rose-300 dark:border-rose-700/70 dark:bg-rose-900/40 dark:hover:border-rose-500/80',
  },
  {
    id: 'violet',
    label: 'Lavender',
    swatchClass: 'bg-violet-200/90 border-violet-300 dark:bg-violet-700/80 dark:border-violet-500/70',
    cardClass:
      'border-violet-200/80 bg-violet-50/45 hover:border-violet-300 dark:border-violet-700/70 dark:bg-violet-900/40 dark:hover:border-violet-500/80',
  },
  {
    id: 'stone',
    label: 'Stone',
    swatchClass: 'bg-stone-300/90 border-stone-400 dark:bg-stone-600 dark:border-stone-500',
    cardClass:
      'border-stone-200/90 bg-stone-100/60 hover:border-stone-300 dark:border-stone-600/80 dark:bg-stone-800/70 dark:hover:border-stone-500',
  },
];

export function isReadyForQaRetest(bug: Pick<Bug, 'dev_status' | 'qa_status'>): boolean {
  return bug.dev_status === 'Done Fixing' && bug.qa_status !== 'Done';
}

export function isNeedDevFix(bug: Pick<Bug, 'dev_status'>): boolean {
  return bug.dev_status === 'Need to Fix' || bug.dev_status === 'Progress Fixing';
}

export function isOnHold(bug: Pick<Bug, 'dev_status'>): boolean {
  return bug.dev_status === 'On Hold';
}
