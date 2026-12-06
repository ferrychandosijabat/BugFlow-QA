import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { getNextBugCode } from '@/lib/utils';
import type { Bug, CreateBugInput } from '@/types/bugflow';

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

    const bugs = (data ?? []).map((row) => ({
      ...row,
      documentation: Array.isArray(row.documentation) ? row.documentation : [],
    })) as Bug[];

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

    const { data, error } = await supabase
      .from('bugs')
      .insert({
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
        note: input.note?.trim() || null,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const bug: Bug = {
      ...data,
      documentation: Array.isArray(data.documentation) ? data.documentation : [],
    } as Bug;

    return NextResponse.json({ bug }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat laporan bug.' },
      { status: 500 }
    );
  }
}
