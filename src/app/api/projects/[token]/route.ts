import { NextRequest, NextResponse } from 'next/server';
import { createDevToken } from '@/lib/dev-token';
import {
  deleteProjectLinks,
  readProjectLinks,
  writeProjectLinks,
} from '@/lib/project-meta';
import { getSupabaseBucketName } from '@/lib/supabase';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import type { MediaItem, Project } from '@/types/bugflow';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('share_token', token)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Proyek tidak ditemukan.' }, { status: 404 });
    }

    const row = data as Record<string, unknown>;
    const rawPin = row.access_pin;
    const id = String(row.id);
    const links = await readProjectLinks(id);
    const project: Project = {
      id,
      name: String(row.name),
      share_token: String(row.share_token),
      dev_token: createDevToken(id),
      access_pin: null,
      has_pin: typeof rawPin === 'string' && rawPin.trim().length > 0,
      ticket_url: links.ticket_url,
      figma_url: links.figma_url,
      created_at: String(row.created_at),
    };

    return NextResponse.json({ project });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengambil proyek.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('share_token', token)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Proyek tidak ditemukan.' }, { status: 404 });
    }

    const body = (await req.json()) as {
      ticket_url?: string | null;
      figma_url?: string | null;
    };

    const row = data as Record<string, unknown>;
    const rawPin = row.access_pin;
    const id = String(row.id);
    const links = await writeProjectLinks(id, {
      ticket_url: body.ticket_url,
      figma_url: body.figma_url,
    });

    const project: Project = {
      id,
      name: String(row.name),
      share_token: String(row.share_token),
      dev_token: createDevToken(id),
      access_pin: null,
      has_pin: typeof rawPin === 'string' && rawPin.trim().length > 0,
      ticket_url: links.ticket_url,
      figma_url: links.figma_url,
      created_at: String(row.created_at),
    };

    return NextResponse.json({ project });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memperbarui link proyek.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    // Lookup strictly by QA share_token so dev_... tokens cannot delete projects
    const { data: project, error: findErr } = await supabase
      .from('projects')
      .select('id')
      .eq('share_token', token)
      .maybeSingle();

    if (findErr) {
      return NextResponse.json({ error: findErr.message }, { status: 500 });
    }

    if (!project) {
      return NextResponse.json({ error: 'Proyek tidak ditemukan.' }, { status: 404 });
    }

    const projectId = String(project.id);

    // Best-effort cleanup of uploaded storage media attached to bugs in this project
    const { data: projectBugs } = await supabase
      .from('bugs')
      .select('documentation')
      .eq('project_id', projectId);

    if (Array.isArray(projectBugs) && projectBugs.length > 0) {
      const storagePaths: string[] = [];
      for (const row of projectBugs) {
        if (Array.isArray(row.documentation)) {
          for (const item of row.documentation as MediaItem[]) {
            if (typeof item?.storagePath === 'string' && item.storagePath.length > 0) {
              storagePaths.push(item.storagePath);
            }
          }
        }
      }

      if (storagePaths.length > 0) {
        const bucket = getSupabaseBucketName();
        for (let i = 0; i < storagePaths.length; i += 100) {
          const chunk = storagePaths.slice(i, i + 100);
          await supabase.storage
            .from(bucket)
            .remove(chunk)
            .catch(() => {});
        }
      }
    }

    // Delete bugs explicitly before project in case ON DELETE CASCADE is absent
    await supabase.from('bugs').delete().eq('project_id', projectId);

    const { error: deleteErr } = await supabase
      .from('projects')
      .delete()
      .eq('id', projectId);

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 500 });
    }

    await deleteProjectLinks(projectId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menghapus proyek.' },
      { status: 500 }
    );
  }
}
