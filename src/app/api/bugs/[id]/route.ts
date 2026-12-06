import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseBucketName } from '@/lib/supabase';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import type { Bug, MediaItem } from '@/types/bugflow';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const patch = (await req.json()) as Partial<Bug>;

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const updatePayload: Record<string, unknown> = { ...patch };
    delete updatePayload.id;
    delete updatePayload.project_id;
    delete updatePayload.created_at;

    const { data, error } = await supabase
      .from('bugs')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const bug: Bug = {
      ...data,
      documentation: Array.isArray(data.documentation) ? data.documentation : [],
    } as Bug;

    return NextResponse.json({ bug });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memperbarui bug.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    // Best-effort cleanup of uploaded storage media attached to this bug
    const { data: existing } = await supabase
      .from('bugs')
      .select('documentation')
      .eq('id', id)
      .maybeSingle();

    if (existing && Array.isArray(existing.documentation)) {
      const paths = (existing.documentation as MediaItem[])
        .map((m) => m.storagePath)
        .filter((p): p is string => typeof p === 'string' && p.length > 0);
      if (paths.length > 0) {
        await supabase.storage
          .from(getSupabaseBucketName())
          .remove(paths)
          .catch(() => {});
      }
    }

    const { error } = await supabase.from('bugs').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menghapus bug.' },
      { status: 500 }
    );
  }
}
