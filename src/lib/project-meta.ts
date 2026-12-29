import { getSupabaseBucketName } from '@/lib/supabase';
import { getSupabaseServerClient } from '@/lib/supabase-server';

export interface ProjectLinksMeta {
  ticket_url: string | null;
  figma_url: string | null;
}

const META_PREFIX = 'project-meta';

function metaPath(projectId: string): string {
  return `${META_PREFIX}/${projectId}.json`;
}

export function sanitizeProjectLinkUrl(raw: string | null | undefined): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

export async function readProjectLinks(projectId: string): Promise<ProjectLinksMeta> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return { ticket_url: null, figma_url: null };

  try {
    const bucket = getSupabaseBucketName();
    const { data, error } = await supabase.storage.from(bucket).download(metaPath(projectId));
    if (error || !data) return { ticket_url: null, figma_url: null };
    const text = await data.text();
    const parsed = JSON.parse(text) as { ticket_url?: unknown; figma_url?: unknown };
    return {
      ticket_url: typeof parsed.ticket_url === 'string' && parsed.ticket_url.trim() ? parsed.ticket_url.trim() : null,
      figma_url: typeof parsed.figma_url === 'string' && parsed.figma_url.trim() ? parsed.figma_url.trim() : null,
    };
  } catch {
    return { ticket_url: null, figma_url: null };
  }
}

export async function readManyProjectLinks(
  projectIds: string[]
): Promise<Map<string, ProjectLinksMeta>> {
  const result = new Map<string, ProjectLinksMeta>();
  const supabase = getSupabaseServerClient();
  if (!supabase || projectIds.length === 0) return result;

  try {
    const bucket = getSupabaseBucketName();
    const { data: files, error } = await supabase.storage.from(bucket).list(META_PREFIX, {
      limit: 1000,
    });
    if (error || !files || files.length === 0) return result;

    const idSet = new Set(projectIds);
    const matchingIds = files
      .map((f) => f.name.replace(/\.json$/i, ''))
      .filter((id) => idSet.has(id));

    await Promise.all(
      matchingIds.map(async (id) => {
        const links = await readProjectLinks(id);
        result.set(id, links);
      })
    );
  } catch {
    // Non-fatal if metadata folder does not exist yet
  }

  return result;
}

export async function writeProjectLinks(
  projectId: string,
  links: { ticket_url?: string | null; figma_url?: string | null }
): Promise<ProjectLinksMeta> {
  const normalized: ProjectLinksMeta = {
    ticket_url: sanitizeProjectLinkUrl(links.ticket_url),
    figma_url: sanitizeProjectLinkUrl(links.figma_url),
  };

  const supabase = getSupabaseServerClient();
  if (!supabase) return normalized;

  const bucket = getSupabaseBucketName();
  const payload = JSON.stringify(normalized);
  const { error } = await supabase.storage.from(bucket).upload(metaPath(projectId), payload, {
    upsert: true,
    contentType: 'application/json',
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan link proyek.');
  }

  return normalized;
}

export async function deleteProjectLinks(projectId: string): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return;

  try {
    const bucket = getSupabaseBucketName();
    await supabase.storage.from(bucket).remove([metaPath(projectId)]);
  } catch {
    // Best-effort cleanup
  }
}
