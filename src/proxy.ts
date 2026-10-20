import { NextResponse, type NextRequest } from 'next/server';

const REFRESH_COOKIE = 'cliq_rt';
const PREVIEW_COOKIE = 'cliq_preview';

const PUBLIC_PAGES = ['/login', '/forgot-password', '/reset-password', '/accept-invitation'];

/**
 * Optimistic check only: sends visitors without a session cookie to the login page.
 * Real authorization happens in the gateway and services on every API call.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (req.cookies.has(REFRESH_COOKIE) || req.cookies.has(PREVIEW_COOKIE)) return NextResponse.next();

  const login = new URL('/login', req.url);
  if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  // Pages only: skip the BFF, Next internals and static files.
  matcher: ['/((?!api/|_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)'],
};
