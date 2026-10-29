import { NextResponse, type NextRequest } from 'next/server'
import { decideAccess } from '@/lib/auth/access'
import { getSessionUser, SESSION_COOKIE } from '@/lib/auth/mock-users'

/** Route guard: signed-out users go to /login, and each role stays inside its own area. */
export function proxy(req: NextRequest) {
  const role = getSessionUser(req.cookies.get(SESSION_COOKIE)?.value)?.role ?? null
  const { pathname, search } = req.nextUrl
  const decision = decideAccess(pathname, role, search)
  return decision.action === 'redirect'
    ? NextResponse.redirect(new URL(decision.to, req.url))
    : NextResponse.next()
}

export const config = {
  matcher: ['/login', '/super-admin/:path*', '/white-label/:path*', '/team-admin/:path*'],
}
