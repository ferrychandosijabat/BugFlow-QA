import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { extractBugNotes, getNextBugCode, serializeFallbackNotes } from '@/lib/utils';
import type { Bug, CreateBugInput } from '@/types/bugflow';

function mapBugRow(row: Record<string, unknown>): Bug {
  const { dev_note, qa_note } = extractBugNotes(row as {
    note?: string | null;
    dev_note?: string | null;
    qa_note?: string | null;
  });
  return {
    ...(row as unknown as Bug),
    documentation: Array.isArray(row.documentation) ? row.documentation : [],
    dev_note,
    qa_note,
  };
}

export async function GET(req: NextRequest) {
  try {
    const projectId = req.nextUrl.searchParams.get('projectId')?.trim();
    if (!projectId) {
      return NextResponse.json({ error: 'projectId wajib diisi.' }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('bugs')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const bugs = (data ?? []).map((row) => mapBugRow(row as Record<string, unknown>));

    return NextResponse.json({ bugs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat daftar bug.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      projectId?: string;
      input?: CreateBugInput;
    };

    const projectId = body.projectId?.trim();
    const input = body.input;

    if (!projectId || !input) {
      return NextResponse.json(
        { error: 'projectId dan input bug wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const [{ data: existingCodes, error: codeErr }, { data: projectRow }] = await Promise.all([
      supabase.from('bugs').select('bug_code').eq('project_id', projectId),
      supabase.from('projects').select('name').eq('id', projectId).maybeSingle(),
    ]);

    if (codeErr) {
      return NextResponse.json({ error: codeErr.message }, { status: 500 });
    }

    const projectName = (projectRow as { name?: string } | null)?.name;
    const bug_code = getNextBugCode(
      (existingCodes ?? []) as Array<Pick<Bug, 'bug_code'>>,
      projectName
    );

    const devNote = input.dev_note?.trim() || null;
    const qaNote = input.qa_note?.trim() || null;

    const baseInsert = {
      project_id: projectId,
      bug_code,
      platform: input.platform,
      actual_result: input.actual_result.trim(),
      expected_result: input.expected_result.trim(),
      documentation: input.documentation ?? [],
      reference_url: input.reference_url?.trim() || null,
      dev_status: input.dev_status,
      priority: input.priority,
      qa_status: input.qa_status,
    };

    let { data, error } = await supabase
      .from('bugs')
      .insert({
        ...baseInsert,
        note: qaNote ?? devNote ?? null,
        dev_note: devNote,
        qa_note: qaNote,
      })
      .select('*')
      .single();

    if (error && /(dev_note|qa_note)/i.test(error.message)) {
      const fallbackRes = await supabase
        .from('bugs')
        .insert({
          ...baseInsert,
          note: serializeFallbackNotes(devNote, qaNote),
        })
        .select('*')
        .single();
      data = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Gagal membuat laporan bug.' },
        { status: 500 }
      );
    }

    const bug = mapBugRow(data as Record<string, unknown>);

    return NextResponse.json({ bug }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat laporan bug.' },
      { status: 500 }
    );
  }
}
