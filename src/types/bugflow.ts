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

export type DevAllowedPatch = Partial<Pick<Bug, 'dev_status' | 'note'>>;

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
  dev_status: DevStatus;
  priority: Priority;
  qa_status: QaStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateBugInput {
  platform: Platform;
  actual_result: string;
  expected_result: string;
  documentation: MediaItem[];
  reference_url: string | null;
  dev_status: DevStatus;
  priority: Priority;
  qa_status: QaStatus;
  note: string | null;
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
    'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70 dark:hover:bg-rose-900/50',
  'P2 - Medium':
    'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70 dark:hover:bg-amber-900/50',
  'P3 - Low':
    'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700',
};

export const DEV_STATUS_BADGE_STYLES: Record<DevStatus, string> = {
  'Need to Fix':
    'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70 dark:hover:bg-rose-900/50',
  'Progress Fixing':
    'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70 dark:hover:bg-blue-900/50',
  'Done Fixing':
    'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70 dark:hover:bg-emerald-900/50',
  'On Hold':
    'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700',
};

export const QA_STATUS_BADGE_STYLES: Record<QaStatus, string> = {
  Submitted:
    'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70 dark:hover:bg-indigo-900/50',
  'On Testing':
    'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70 dark:hover:bg-amber-900/50',
  Failed:
    'bg-red-50 text-red-700 border-red-200 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70 dark:hover:bg-red-900/50',
  Retesting:
    'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70 dark:hover:bg-violet-900/50',
  Done:
    'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70 dark:hover:bg-emerald-900/50',
};

export function isReadyForQaRetest(bug: Pick<Bug, 'dev_status' | 'qa_status'>): boolean {
  return bug.dev_status === 'Done Fixing' && bug.qa_status !== 'Done';
}

export function isNeedDevFix(bug: Pick<Bug, 'dev_status'>): boolean {
  return bug.dev_status === 'Need to Fix' || bug.dev_status === 'Progress Fixing';
}

export function isOnHold(bug: Pick<Bug, 'dev_status'>): boolean {
  return bug.dev_status === 'On Hold';
}
