import { NextResponse } from 'next/server';
import { supabaseServer, isServerSupabaseConfigured } from '@/lib/supabase/server';

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB max untuk hemat storage & egress
const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function hasValidMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return false;
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'Tidak ada file yang diunggah' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: 'Ukuran file maksimal 2 MB' }, { status: 413 });
    }

    const safeExt = ALLOWED_MIME_TYPES[file.type];
    if (!safeExt) {
      return NextResponse.json(
        { error: 'Format file tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    if (!hasValidMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        { error: 'Isi file tidak sesuai dengan format gambar/PDF yang diizinkan.' },
        { status: 400 }
      );
    }

    if (isServerSupabaseConfigured && supabaseServer) {
      const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

      let { data, error } = await supabaseServer.storage
        .from('payment_proofs')
        .upload(fileName, buffer, {
          contentType: file.type,
          cacheControl: '31536000',
          upsert: false,
        });

      if (error && error.message?.toLowerCase().includes('bucket')) {
        await supabaseServer.storage.createBucket('payment_proofs', { public: true });
        const retry = await supabaseServer.storage
          .from('payment_proofs')
          .upload(fileName, buffer, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false,
          });
        data = retry.data;
        error = retry.error;
      }

      if (!error && data) {
        const { data: publicUrlData } = supabaseServer.storage
          .from('payment_proofs')
          .getPublicUrl(fileName);

        return NextResponse.json({
          url: publicUrlData.publicUrl,
        });
      }

      return NextResponse.json(
        { error: error?.message || 'Gagal mengunggah bukti ke storage server.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Storage server belum terkonfigurasi.' },
      { status: 500 }
    );
  } catch (error: unknown) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload gagal' },
      { status: 500 }
    );
  }
}
