import { NextRequest, NextResponse } from 'next/server';
import { verifyAndDecodeDevToken } from '@/lib/dev-token';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { extractBugNotes, serializeFallbackNotes } from '@/lib/utils';
import { DEV_STATUSES, type Bug, type DevStatus } from '@/types/bugflow';

const ALLOWED_DEV_KEYS = new Set(['dev_status', 'dev_note', 'note']);
const VALID_DEV_STATUS_SET = new Set<string>(DEV_STATUSES);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      devToken?: string;
      patch?: Record<string, unknown>;
    };

    const devToken = body.devToken?.trim() ?? '';
    const projectId = verifyAndDecodeDevToken(devToken);
    if (!projectId) {
      return NextResponse.json({ error: 'Token developer tidak valid.' }, { status: 401 });
    }

    const patch = body.patch;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      return NextResponse.json({ error: 'Payload perubahan tidak valid.' }, { status: 400 });
    }

    const keys = Object.keys(patch);
    if (keys.length === 0 || keys.some((k) => !ALLOWED_DEV_KEYS.has(k))) {
      return NextResponse.json(
        { error: 'Akses ditolak: Developer hanya diizinkan mengubah Dev Status dan Note.' },
        { status: 403 }
      );
    }

    const allowedUpdate: Record<string, unknown> = {};
    if ('dev_status' in patch) {
      const nextStatus = patch.dev_status;
      if (typeof nextStatus !== 'string' || !VALID_DEV_STATUS_SET.has(nextStatus)) {
        return NextResponse.json({ error: 'Nilai Dev Status tidak valid.' }, { status: 400 });
      }
      allowedUpdate.dev_status = nextStatus as DevStatus;
    }

    if ('dev_note' in patch) {
      const rawNote = patch.dev_note;
      if (rawNote !== null && typeof rawNote !== 'string') {
        return NextResponse.json({ error: 'Format Note Dev tidak valid.' }, { status: 400 });
      }
      allowedUpdate.dev_note = typeof rawNote === 'string' ? rawNote.trim() || null : null;
    }

    if ('note' in patch) {
      const rawNote = patch.note;
      if (rawNote !== null && typeof rawNote !== 'string') {
        return NextResponse.json({ error: 'Format Note tidak valid.' }, { status: 400 });
      }
      allowedUpdate.note = typeof rawNote === 'string' ? rawNote.trim() || null : null;
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    let { data, error } = await supabase
      .from('bugs')
      .update(allowedUpdate)
      .eq('id', id)
      .eq('project_id', projectId)
      .select('*')
      .single();

    if (error && /dev_note/i.test(error.message)) {
      const { data: existingRow } = await supabase
        .from('bugs')
        .select('note')
        .eq('id', id)
        .eq('project_id', projectId)
        .maybeSingle();
      const existingNotes = extractBugNotes({
        note: (existingRow?.note as string | null) ?? null,
      });

      const nextDev =
        'dev_note' in allowedUpdate
          ? (allowedUpdate.dev_note as string | null)
          : existingNotes.dev_note;

      const fallbackUpdate: Record<string, unknown> = { ...allowedUpdate };
      delete fallbackUpdate.dev_note;
      fallbackUpdate.note = serializeFallbackNotes(nextDev, existingNotes.qa_note);

      const fallbackRes = await supabase
        .from('bugs')
        .update(fallbackUpdate)
        .eq('id', id)
        .eq('project_id', projectId)
        .select('*')
        .single();
      data = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Gagal memperbarui status developer.' },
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
      { error: err instanceof Error ? err.message : 'Gagal memperbarui status developer.' },
      { status: 500 }
    );
  }
}
