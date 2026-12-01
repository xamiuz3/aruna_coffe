import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/server-auth';
import {
  getStaffCredentialsMeta,
  KasirShiftKey,
  setKasirShiftPassword,
} from '@/lib/staff-credentials';

export async function GET(req: NextRequest) {
  const session = await verifyAdminSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner') {
    return NextResponse.json({ success: false, error: 'Hanya Admin Owner yang dapat mengakses' }, { status: 403 });
  }

  const meta = await getStaffCredentialsMeta();
  return NextResponse.json({ success: true, meta });
}

export async function POST(req: NextRequest) {
  const session = await verifyAdminSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner') {
    return NextResponse.json({ success: false, error: 'Hanya Admin Owner yang dapat mengubah password kasir' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const shift = body?.shift as KasirShiftKey;
    const newPassword = String(body?.newPassword || '').trim();

    if (shift !== 'Shift Pagi' && shift !== 'Shift Malam' && shift !== 'Admin Owner') {
      return NextResponse.json({ success: false, error: 'Shift harus Shift Pagi, Shift Malam, atau Admin Owner' }, { status: 400 });
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      return NextResponse.json({ success: false, error: 'Password baru minimal 4 karakter' }, { status: 400 });
    }

    await setKasirShiftPassword(shift, newPassword, session.name || session.username);
    const meta = await getStaffCredentialsMeta();
    return NextResponse.json({
      success: true,
      message: `Password ${shift} berhasil diperbarui.`,
      meta,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Gagal menyimpan password kasir' },
      { status: 500 }
    );
  }
}
