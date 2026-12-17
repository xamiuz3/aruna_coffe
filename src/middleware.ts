import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/server-auth';

// Ubah ke false jika pembayaran sudah diselesaikan untuk membuka kembali website
const SITE_SUSPENDED = true;

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (SITE_SUSPENDED) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Layanan sementara dinonaktifkan.' },
        { status: 503 }
      );
    }
    if (pathname !== '/suspended') {
      return NextResponse.rewrite(new URL('/suspended', req.url));
    }
    return NextResponse.next();
  }

  if (!pathname.startsWith('/kasir') || pathname.startsWith('/kasir/login')) {
    return NextResponse.next();
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSessionToken(token);

  if (!session) {
    const loginUrl = new URL('/kasir/login', req.url);
    loginUrl.searchParams.set('returnUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith('/kasir/owner') && session.role !== 'owner') {
    return NextResponse.redirect(new URL('/kasir', req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/((?!_next/static|_next/image|favicon.ico|icon.jpg|aruna-logo.jpg).*)'],
};
