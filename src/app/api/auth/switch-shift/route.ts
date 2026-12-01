import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getSessionCookieOptions,
  signAdminSession,
  verifyAdminSessionToken,
} from '@/lib/server-auth';
import { verifyKasirShiftPassword } from '@/lib/staff-credentials';

export async function POST(req: NextRequest) {
  const currentToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const current = await verifyAdminSessionToken(currentToken);
  if (!current) {
    return NextResponse.json({ success: false, error: 'Sesi tidak valid atau telah berakhir' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const newShift = body?.shift as 'Shift Pagi' | 'Shift Malam' | 'Admin Owner';
    const ownerPassword = String(body?.password || '').trim();

    if (newShift !== 'Shift Pagi' && newShift !== 'Shift Malam' && newShift !== 'Admin Owner') {
      return NextResponse.json({ success: false, error: 'Shift tidak valid' }, { status: 400 });
    }

    // Mencegah eskalasi hak akses dari kasir ke Admin Owner tanpa verifikasi password owner
    if (newShift === 'Admin Owner' && current.role !== 'owner') {
      if (!ownerPassword || !(await verifyKasirShiftPassword('Admin Owner', ownerPassword))) {
        return NextResponse.json(
          { success: false, error: 'Password Admin Owner diperlukan untuk beralih ke mode Owner' },
          { status: 403 }
        );
      }
    }

    const nextRole = newShift === 'Admin Owner' ? 'owner' : 'kasir';
    const nextName =
      newShift === 'Shift Pagi'
        ? 'Aruna S. (Kasir Pagi)'
        : newShift === 'Shift Malam'
        ? 'Aruna B. (Kasir Malam)'
        : 'Owner Aruna Cafe';

    const { token, payload } = await signAdminSession({
      username: current.username,
      role: nextRole,
      shift: newShift,
      name: nextName,
    });

    const res = NextResponse.json({ success: true, session: payload });
    res.cookies.set(ADMIN_COOKIE_NAME, token, getSessionCookieOptions(payload.expiresAt));
    return res;
  } catch {
    return NextResponse.json({ success: false, error: 'Gagal mengganti shift' }, { status: 500 });
  }
}
