import { NextRequest, NextResponse } from 'next/server';
import { createDevToken } from '@/lib/dev-token';
import {
  readManyProjectLinks,
  sanitizeProjectLinkUrl,
  writeProjectLinks,
} from '@/lib/project-meta';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { generateShareToken } from '@/lib/utils';
import type { Project } from '@/types/bugflow';

function mapProjectRow(
  row: Record<string, unknown>,
  links?: { ticket_url: string | null; figma_url: string | null }
): Project {
  const rawPin = row.access_pin;
  const id = String(row.id);
  return {
    id,
    name: String(row.name),
    share_token: String(row.share_token),
    dev_token: createDevToken(id),
    access_pin: null,
    has_pin: typeof rawPin === 'string' && rawPin.trim().length > 0,
    ticket_url: links?.ticket_url ?? null,
    figma_url: links?.figma_url ?? null,
    created_at: String(row.created_at),
  };
}

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    const linksMap = await readManyProjectLinks(rows.map((r) => String(r.id)));
    const projects = rows.map((row) => mapProjectRow(row, linksMap.get(String(row.id))));
    return NextResponse.json({ projects });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat daftar proyek.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      access_pin?: string | null;
      ticket_url?: string | null;
      figma_url?: string | null;
    };
    const name = body.name?.trim() ?? '';
    if (!name) {
      return NextResponse.json({ error: 'Nama proyek wajib diisi.' }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const trimmedPin = body.access_pin?.trim() || null;
    const share_token = generateShareToken(name);
    const payload: Record<string, unknown> = {
      name,
      share_token,
      ...(trimmedPin ? { access_pin: trimmedPin } : {}),
    };

    const { data, error } = await supabase
      .from('projects')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      if (/access_pin/i.test(error.message)) {
        return NextResponse.json(
          {
            error:
              'Kolom access_pin belum ada di tabel projects Supabase. Kosongkan PIN untuk membuat proyek sekarang, atau jalankan: ALTER TABLE projects ADD COLUMN IF NOT EXISTS access_pin TEXT; di Supabase SQL Editor.',
          },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const createdRow = data as Record<string, unknown>;
    const projectId = String(createdRow.id);
    const ticketUrl = sanitizeProjectLinkUrl(body.ticket_url);
    const figmaUrl = sanitizeProjectLinkUrl(body.figma_url);
    let links = { ticket_url: ticketUrl, figma_url: figmaUrl };
    if (ticketUrl || figmaUrl) {
      links = await writeProjectLinks(projectId, links);
    }

    return NextResponse.json(
      { project: mapProjectRow(createdRow, links) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat proyek.' },
      { status: 500 }
    );
  }
}
