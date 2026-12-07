import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseBucketName } from '@/lib/supabase';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { extractBugNotes, serializeFallbackNotes } from '@/lib/utils';
import type { Bug, MediaItem } from '@/types/bugflow';

function extractStoragePath(media: MediaItem, bucket: string): string | null {
  if (typeof media.storagePath === 'string' && media.storagePath.trim()) {
    return media.storagePath.trim();
  }
  if (typeof media.url === 'string' && media.url) {
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = media.url.indexOf(marker);
    if (idx !== -1) {
      const rawPath = media.url.slice(idx + marker.length).split('?')[0];
      return rawPath ? decodeURIComponent(rawPath) : null;
    }
  }
  return null;
}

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

    let { data, error } = await supabase
      .from('bugs')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error && /(dev_note|qa_note)/i.test(error.message)) {
      const { data: existingRow } = await supabase
        .from('bugs')
        .select('note')
        .eq('id', id)
        .maybeSingle();
      const existingNotes = extractBugNotes({
        note: (existingRow?.note as string | null) ?? null,
      });

      const nextDev =
        'dev_note' in updatePayload
          ? (updatePayload.dev_note as string | null)
          : existingNotes.dev_note;
      const nextQa =
        'qa_note' in updatePayload
          ? (updatePayload.qa_note as string | null)
          : existingNotes.qa_note;

      const fallbackPayload = { ...updatePayload };
      delete fallbackPayload.dev_note;
      delete fallbackPayload.qa_note;
      fallbackPayload.note = serializeFallbackNotes(nextDev, nextQa);

      const fallbackRes = await supabase
        .from('bugs')
        .update(fallbackPayload)
        .eq('id', id)
        .select('*')
        .single();
      data = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Gagal memperbarui bug.' },
        { status: 500 }
      );
    }

    const extracted = extractBugNotes(data as {
      note?: string | null;
      dev_note?: string | null;
      qa_note?: string | null;
    });

    const bug: Bug = {
      ...data,
      documentation: Array.isArray(data.documentation) ? data.documentation : [],
      dev_note: extracted.dev_note,
      qa_note: extracted.qa_note,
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

    const bucket = getSupabaseBucketName();

    // Best-effort cleanup of uploaded storage media attached to this bug
    const { data: existing } = await supabase
      .from('bugs')
      .select('documentation')
      .eq('id', id)
      .maybeSingle();

    if (existing && Array.isArray(existing.documentation)) {
      const paths = (existing.documentation as MediaItem[])
        .map((m) => extractStoragePath(m, bucket))
        .filter((p): p is string => Boolean(p));
      if (paths.length > 0) {
        const { error: storageErr } = await supabase.storage
          .from(bucket)
          .remove(paths);
        if (storageErr) {
          return NextResponse.json(
            { error: `Gagal menghapus media dari storage: ${storageErr.message}` },
            { status: 500 }
          );
        }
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
