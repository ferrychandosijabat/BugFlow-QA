import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';

interface VerifyPinBody {
  token?: string;
  pin?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as VerifyPinBody;
    const token = body.token?.trim();
    const pin = body.pin?.trim() ?? '';

    if (!token) {
      return NextResponse.json({ valid: false, error: 'Token proyek wajib diisi.' }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { valid: false, error: 'Supabase belum dikonfigurasi di server.' },
        { status: 500 }
      );
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('share_token', token)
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

    const valid = accessPin.trim() === pin;
    return NextResponse.json({ valid });
  } catch (err) {
    return NextResponse.json(
      { valid: false, error: err instanceof Error ? err.message : 'Gagal memverifikasi PIN.' },
      { status: 500 }
    );
  }
}
