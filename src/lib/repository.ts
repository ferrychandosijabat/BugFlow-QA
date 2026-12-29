import type {
  Bug,
  CreateBugInput,
  DevAllowedPatch,
  MediaItem,
  Project,
  ProjectCollaborationEvent,
} from '@/types/bugflow';
import {
  localCreateBug,
  localCreateProject,
  localDeleteBug,
  localDeleteProject,
  localDevUpdateBug,
  localGetProjectByDevToken,
  localGetProjectByToken,
  localListBugs,
  localListProjects,
  localStoreMedia,
  localUpdateBug,
  localUpdateProjectLinks,
  notifyLocalCollabEvent,
  subscribeLocalRealtime,
} from '@/lib/local-db';
import { compressImageFile, detectMediaType } from '@/lib/media';
import { getSupabaseBucketName, getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export function getStorageMode(): 'supabase' | 'local' {
  return isSupabaseConfigured() ? 'supabase' : 'local';
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(json.error || `Request gagal (${res.status}).`);
  }
  return json;
}

async function notifySupabaseBroadcast(
  projectId: string,
  event = 'bug_mutated',
  payload: Record<string, unknown> = {}
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    const channel = supabase.channel(`bugs-project-${projectId}`);
    await channel.send({
      type: 'broadcast',
      event,
      payload: { projectId, ts: Date.now(), ...payload },
    });
  } catch {
    // Non-fatal if Realtime broadcast isn't subscribed yet
  }
}

export async function notifyDevProjectReady(
  projectId: string,
  payload: { projectName: string; pendingCount: number }
): Promise<void> {
  const eventPayload: ProjectCollaborationEvent = {
    type: 'qa_ready_notify',
    projectName: payload.projectName,
    pendingCount: payload.pendingCount,
    ts: Date.now(),
  };

  if (!isSupabaseConfigured()) {
    notifyLocalCollabEvent(projectId, eventPayload);
    return;
  }

  await notifySupabaseBroadcast(projectId, 'qa_ready_notify', eventPayload);
}

export async function listProjects(): Promise<Project[]> {
  if (!isSupabaseConfigured()) return localListProjects();

  const res = await fetch('/api/projects', { cache: 'no-store' });
  const data = await parseApiJson<{ projects: Project[] }>(res);
  return data.projects;
}

export async function createProject(input: {
  name: string;
  access_pin?: string | null;
  ticket_url?: string | null;
  figma_url?: string | null;
}): Promise<Project> {
  if (!isSupabaseConfigured()) return localCreateProject(input);

  const res = await fetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseApiJson<{ project: Project }>(res);
  return data.project;
}

export async function updateProjectLinks(
  shareToken: string,
  input: { ticket_url?: string | null; figma_url?: string | null }
): Promise<Project> {
  if (!isSupabaseConfigured()) return localUpdateProjectLinks(shareToken, input);

  const res = await fetch(`/api/projects/${encodeURIComponent(shareToken)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseApiJson<{ project: Project }>(res);
  return data.project;
}

export async function getProjectByToken(token: string): Promise<Project | null> {
  if (!isSupabaseConfigured()) return localGetProjectByToken(token);

  const res = await fetch(`/api/projects/${encodeURIComponent(token)}`, {
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  const data = await parseApiJson<{ project: Project }>(res);
  return data.project;
}

export async function deleteProject(shareToken: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    return localDeleteProject(shareToken);
  }

  const res = await fetch(`/api/projects/${encodeURIComponent(shareToken)}`, {
    method: 'DELETE',
  });
  await parseApiJson<{ ok: boolean }>(res);
}

export async function verifyProjectPin(token: string, pin: string): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    const localProj = await localGetProjectByToken(token);
    if (!localProj) return false;
    if (!localProj.access_pin) return true;
    return localProj.access_pin.trim() === pin.trim();
  }

  const res = await fetch('/api/projects/verify-pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, pin }),
  });

  if (!res.ok) return false;
  const json = (await res.json()) as { valid?: boolean };
  return Boolean(json.valid);
}

export async function getProjectByDevToken(devToken: string): Promise<Project | null> {
  if (!isSupabaseConfigured()) return localGetProjectByDevToken(devToken);

  const res = await fetch(`/api/dev/projects/${encodeURIComponent(devToken)}`, {
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  const data = await parseApiJson<{ project: Project }>(res);
  return data.project;
}

export async function verifyDevProjectPin(devToken: string, pin: string): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    const localProj = await localGetProjectByDevToken(devToken);
    if (!localProj) return false;
    if (!localProj.access_pin) return true;
    return localProj.access_pin.trim() === pin.trim();
  }

  const res = await fetch(`/api/dev/projects/${encodeURIComponent(devToken)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });

  if (!res.ok) return false;
  const json = (await res.json()) as { valid?: boolean };
  return Boolean(json.valid);
}

export async function devUpdateBug(
  devToken: string,
  projectId: string,
  bugId: number | string,
  patch: DevAllowedPatch
): Promise<Bug> {
  if (!isSupabaseConfigured()) {
    return localDevUpdateBug(projectId, bugId, patch);
  }

  const allowedPatch: DevAllowedPatch = {};
  if ('dev_status' in patch) allowedPatch.dev_status = patch.dev_status;
  if ('note' in patch) allowedPatch.note = patch.note;

  const res = await fetch(`/api/dev/bugs/${encodeURIComponent(String(bugId))}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ devToken, patch: allowedPatch }),
  });
  const data = await parseApiJson<{ bug: Bug }>(res);
  void notifySupabaseBroadcast(data.bug.project_id);
  if (allowedPatch.dev_status !== undefined) {
    void notifySupabaseBroadcast(data.bug.project_id, 'dev_status_changed', {
      type: 'dev_status_changed',
      bugId: data.bug.id,
      bugCode: data.bug.bug_code,
      devStatus: data.bug.dev_status,
    });
  }
  return data.bug;
}

export async function listBugs(projectId: string): Promise<Bug[]> {
  if (!isSupabaseConfigured()) return localListBugs(projectId);

  const res = await fetch(`/api/bugs?projectId=${encodeURIComponent(projectId)}`, {
    cache: 'no-store',
  });
  const data = await parseApiJson<{ bugs: Bug[] }>(res);
  return data.bugs;
}

export async function createBug(projectId: string, input: CreateBugInput): Promise<Bug> {
  if (!isSupabaseConfigured()) return localCreateBug(projectId, input);

  const res = await fetch('/api/bugs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, input }),
  });
  const data = await parseApiJson<{ bug: Bug }>(res);
  void notifySupabaseBroadcast(projectId);
  return data.bug;
}

export async function updateBug(
  bugId: number | string,
  patch: Partial<Bug>
): Promise<Bug> {
  if (!isSupabaseConfigured()) return localUpdateBug(bugId, patch);

  const res = await fetch(`/api/bugs/${encodeURIComponent(String(bugId))}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parseApiJson<{ bug: Bug }>(res);
  void notifySupabaseBroadcast(data.bug.project_id);
  return data.bug;
}

export async function deleteBug(bugId: number | string): Promise<void> {
  if (!isSupabaseConfigured()) return localDeleteBug(bugId);

  const res = await fetch(`/api/bugs/${encodeURIComponent(String(bugId))}`, {
    method: 'DELETE',
  });
  await parseApiJson<{ ok: boolean }>(res);
}

export async function uploadMedia(projectId: string, rawFile: File): Promise<MediaItem> {
  const mediaType = detectMediaType(rawFile);
  const processedFile = mediaType === 'image' ? await compressImageFile(rawFile) : rawFile;

  const supabase = getSupabaseClient();
  if (!supabase) {
    return localStoreMedia(processedFile, mediaType);
  }

  const ext = processedFile.name.split('.').pop() || (mediaType === 'video' ? 'mp4' : 'webp');
  const signRes = await fetch('/api/media/signed-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, ext }),
  });
  const { storagePath, token, publicUrl } = await parseApiJson<{
    storagePath: string;
    token: string;
    publicUrl: string;
  }>(signRes);

  const bucket = getSupabaseBucketName();
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .uploadToSignedUrl(storagePath, token, processedFile, {
      contentType: processedFile.type || undefined,
    });

  if (uploadError) {
    throw new Error(`Gagal mengunggah media ke Supabase Storage: ${uploadError.message}`);
  }

  return {
    id: crypto.randomUUID(),
    url: publicUrl,
    type: mediaType,
    name: processedFile.name,
    size: processedFile.size,
    storagePath,
  };
}

export function subscribeToProjectBugs(
  projectId: string,
  onChange: () => void,
  onCollabEvent?: (event: ProjectCollaborationEvent) => void
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return subscribeLocalRealtime(projectId, onChange, onCollabEvent);
  }

  const channel = supabase
    .channel(`bugs-project-${projectId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'bugs',
        filter: `project_id=eq.${projectId}`,
      },
      () => {
        onChange();
      }
    )
    .on('broadcast', { event: 'bug_mutated' }, () => {
      onChange();
    })
    .on('broadcast', { event: 'dev_status_changed' }, (msg) => {
      if (onCollabEvent && msg.payload) {
        onCollabEvent(msg.payload as ProjectCollaborationEvent);
      }
    })
    .on('broadcast', { event: 'qa_ready_notify' }, (msg) => {
      if (onCollabEvent && msg.payload) {
        onCollabEvent(msg.payload as ProjectCollaborationEvent);
      }
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
