import { NextRequest, NextResponse } from 'next/server';
import { verifyAndDecodeDevToken } from '@/lib/dev-token';
import { readProjectLinks } from '@/lib/project-meta';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import type { Project } from '@/types/bugflow';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ devToken: string }> }
) {
  try {
    const { devToken } = await context.params;
    const projectId = verifyAndDecodeDevToken(devToken);
    if (!projectId) {
      return NextResponse.json({ error: 'Tautan developer tidak valid.' }, { status: 404 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Proyek tidak ditemukan.' }, { status: 404 });
    }

    const row = data as Record<string, unknown>;
    const rawPin = row.access_pin;
    const links = await readProjectLinks(projectId);
    const project: Project = {
      id: String(row.id),
      name: String(row.name),
      share_token: '', // Never expose QA share_token to Developer endpoints
      dev_token: devToken,
      access_pin: null,
      has_pin: typeof rawPin === 'string' && rawPin.trim().length > 0,
      ticket_url: links.ticket_url,
      figma_url: links.figma_url,
      created_at: String(row.created_at),
    };

    return NextResponse.json({ project });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat proyek developer.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ devToken: string }> }
) {
  try {
    const { devToken } = await context.params;
    const projectId = verifyAndDecodeDevToken(devToken);
    if (!projectId) {
      return NextResponse.json({ valid: false, error: 'Tautan developer tidak valid.' }, { status: 404 });
    }

    const body = (await req.json()) as { pin?: string };
    const pin = body.pin?.trim() ?? '';

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ valid: false, error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ valid: false, error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ valid: false, error: 'Proyek tidak ditemukan.' }, { status: 404 });
    }

    const accessPin = (data as Record<string, unknown>).access_pin;
    if (typeof accessPin !== 'string' || !accessPin.trim()) {
      return NextResponse.json({ valid: true });
    }

    return NextResponse.json({ valid: accessPin.trim() === pin });
  } catch (err) {
    return NextResponse.json(
      { valid: false, error: err instanceof Error ? err.message : 'Gagal memverifikasi PIN.' },
      { status: 500 }
    );
  }
}
