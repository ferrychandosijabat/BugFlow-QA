import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/**
 * Normalizes a Supabase URL so even a dashboard link
 * (e.g. https://supabase.com/dashboard/project/<ref>) resolves to
 * https://<ref>.supabase.co.
 */
export function normalizeSupabaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim() ?? '';
  if (!trimmed) return '';
  const dashboardMatch = /^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i.exec(
    trimmed
  );
  if (dashboardMatch) {
    return `https://${dashboardMatch[1]}.supabase.co`;
  }
  return trimmed.replace(/\/+$/, '');
}

export function isSupabaseConfigured(): boolean {
  const url = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

export function getSupabaseBucketName(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_BUCKET?.trim() || 'bug-media';
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(
      normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(),
      {
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      }
    );
  }
  return client;
}
