import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/server-auth';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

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
  matcher: ['/kasir/:path*'],
};
