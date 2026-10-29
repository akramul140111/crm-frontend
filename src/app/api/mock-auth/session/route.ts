import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { LOGIN_ERROR_MESSAGES, verifyLogin } from '@/lib/auth/mock-credentials'
import { getSessionUser, SESSION_COOKIE } from '@/lib/auth/mock-users'
import { postLoginPath } from '@/lib/auth/roles'
import { serverConfig } from '@/lib/server/config'

/**
 * Mock session for the role-based login, backed by src/mocks. The cookie holds only the user id and is
 * not signed, so this is for development and demos. The real BFF (/api/session) replaces it.
 */

const SESSION_MAX_AGE = 8 * 3600
/** "Remember me" keeps the session for 30 days. */
const REMEMBER_MAX_AGE = 30 * 24 * 3600

const loginBody = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
  next: z.string().max(2000).nullish(),
  remember: z.boolean().optional(),
})

const problem = (status: number, title: string, detail: string, code: string) =>
  NextResponse.json(
    { title, status, detail, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  )

/** Who is signed in: `{ user }`, or 401. */
export function GET(req: NextRequest) {
  const user = getSessionUser(req.cookies.get(SESSION_COOKIE)?.value)
  if (!user) return problem(401, 'Unauthorized', 'You are not signed in.', 'UNAUTHORIZED')
  return NextResponse.json({ user })
}

/** Log in: body is `{ email, password, next? }`. */
export async function POST(req: NextRequest) {
  const body = loginBody.safeParse(await req.json().catch(() => null))
  if (!body.success) return problem(400, 'Bad Request', 'Enter your email and password.', 'VALIDATION_ERROR')

  const result = verifyLogin(body.data.email, body.data.password)
  if (!result.ok) {
    const status = result.error === 'INVALID_CREDENTIALS' ? 401 : 403
    return problem(status, 'Sign-in failed', LOGIN_ERROR_MESSAGES[result.error], result.error)
  }

  const res = NextResponse.json({
    user: result.user,
    redirectTo: postLoginPath(result.user.role, body.data.next),
  })
  res.cookies.set(SESSION_COOKIE, result.user.id, {
    httpOnly: true,
    secure: serverConfig().cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: body.data.remember ? REMEMBER_MAX_AGE : SESSION_MAX_AGE,
  })
  return res
}

/** Log out: drop the cookie. */
export function DELETE() {
  const res = new NextResponse(null, { status: 204 })
  res.cookies.delete(SESSION_COOKIE)
  return res
}
