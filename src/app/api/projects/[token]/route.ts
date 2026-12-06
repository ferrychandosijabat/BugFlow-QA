import { NextRequest, NextResponse } from 'next/server';
import { createDevToken } from '@/lib/dev-token';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import type { Project } from '@/types/bugflow';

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
    const project: Project = {
      id,
      name: String(row.name),
      share_token: String(row.share_token),
      dev_token: createDevToken(id),
      access_pin: null,
      has_pin: typeof rawPin === 'string' && rawPin.trim().length > 0,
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
