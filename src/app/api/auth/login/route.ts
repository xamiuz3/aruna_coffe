import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getOwnerValidPasswords,
  getSessionCookieOptions,
  matchesAnySecret,
  signAdminSession,
} from '@/lib/server-auth';
import { verifyKasirShiftPassword } from '@/lib/staff-credentials';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const usernameInput = String(body?.username || '').trim().toLowerCase();
    const passwordInput = String(body?.password || '').trim();
    const shiftChoice = body?.shiftChoice as 'Shift Pagi' | 'Shift Malam' | 'Admin Owner' | undefined;

    if (!passwordInput) {
      return NextResponse.json({ success: false, error: 'Password / PIN wajib diisi' }, { status: 400 });
    }

    let matched: {
      username: string;
      role: 'owner' | 'kasir';
      name: string;
      shift: 'Shift Pagi' | 'Shift Malam' | 'Admin Owner';
    } | null = null;

    if (shiftChoice === 'Shift Pagi' || shiftChoice === 'Shift Malam') {
      if (await verifyKasirShiftPassword(shiftChoice, passwordInput)) {
        matched = {
          username: shiftChoice === 'Shift Pagi' ? 'kasir_pagi' : 'kasir_malam',
          role: 'kasir',
          name: shiftChoice === 'Shift Pagi' ? 'Aruna S. (Kasir Pagi)' : 'Aruna B. (Kasir Malam)',
          shift: shiftChoice,
        };
      }
    } else if (shiftChoice === 'Admin Owner' || usernameInput === 'admin') {
      if (await verifyKasirShiftPassword('Admin Owner', passwordInput)) {
        matched = {
          username: 'admin_owner',
          role: 'owner',
          name: 'Owner Aruna Cafe',
          shift: 'Admin Owner',
        };
      }
    } else if (usernameInput === 'kasir' || usernameInput === 'kasir_pagi' || usernameInput === 'kasir_malam') {
      const defaultShift = usernameInput === 'kasir_malam' ? 'Shift Malam' : 'Shift Pagi';
      if (await verifyKasirShiftPassword(defaultShift, passwordInput)) {
        matched = {
          username: usernameInput,
          role: 'kasir',
          name: defaultShift === 'Shift Malam' ? 'Aruna B. (Kasir Malam)' : 'Aruna S. (Kasir Pagi)',
          shift: defaultShift,
        };
      }
    }

    if (!matched) {
      return NextResponse.json(
        {
          success: false,
          error:
            shiftChoice === 'Admin Owner'
              ? 'Password Admin Owner salah.'
              : 'PIN shift atau password salah.',
        },
        { status: 401 }
      );
    }

    const { token, payload } = await signAdminSession(matched);
    const res = NextResponse.json({ success: true, session: payload });
    res.cookies.set(ADMIN_COOKIE_NAME, token, getSessionCookieOptions(payload.expiresAt));
    return res;
  } catch {
    return NextResponse.json({ success: false, error: 'Gagal memproses login' }, { status: 500 });
  }
}
