import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseBucketName } from '@/lib/supabase';
import { getSupabaseServerClient } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { projectId?: string; ext?: string };
    const projectId = body.projectId?.trim();
    if (!projectId) {
      return NextResponse.json({ error: 'projectId wajib diisi.' }, { status: 400 });
    }

    const safeExt = (body.ext ?? 'webp').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'webp';
    const storagePath = `${projectId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 500 });
    }

    const bucket = getSupabaseBucketName();
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Gagal membuat signed upload URL.' },
        { status: 500 }
      );
    }

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(storagePath);

    return NextResponse.json({
      storagePath,
      token: data.token,
      signedUrl: data.signedUrl,
      publicUrl: urlData.publicUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyiapkan upload media.' },
      { status: 500 }
    );
  }
}
