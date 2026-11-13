// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/features/auth/demo-accounts'
import { SESSION_COOKIE } from '@/lib/auth/mock-users'
import { DELETE, GET, POST } from '@/app/api/mock-auth/session/route'

// `server-only` throws when imported outside a server bundle.
vi.mock('server-only', () => ({}))

const URL_ = 'http://localhost/api/mock-auth/session'
const [superAdmin, whiteLabel, teamAdmin, teamAdminRealtor] = DEMO_ACCOUNTS

const post = (body: unknown) =>
  POST(
    new NextRequest(URL_, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )

const get = (cookie?: string) =>
  GET(new NextRequest(URL_, cookie ? { headers: { cookie: `${SESSION_COOKIE}=${cookie}` } } : undefined))

describe('POST /api/mock-auth/session', () => {
  it.each([
    [superAdmin, '/super-admin/mortgage/dashboard', 'user_001'],
    [whiteLabel, '/white-label/dashboard', 'user_004'],
    [teamAdmin, '/team-admin/mortgage/dashboard', 'user_010'],
    [teamAdminRealtor, '/team-admin/realtor/dashboard', 'user_020'],
  ])('signs in $0.label and redirects to $1', async (account, redirectTo, userId) => {
    const res = await post({ email: account.email, password: DEMO_PASSWORD })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.redirectTo).toBe(redirectTo)
    expect(json.user).toMatchObject({ id: userId, role: account.role })
    expect(res.cookies.get(SESSION_COOKIE)?.value).toBe(userId)
  })

  it('sets an httpOnly, same-site, site-wide cookie that expires', async () => {
    const res = await post({ email: superAdmin.email, password: DEMO_PASSWORD })
    const cookie = res.cookies.get(SESSION_COOKIE)
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' })
    expect(cookie?.maxAge).toBeGreaterThan(0)
  })

  it('keeps the session for 8 hours by default', async () => {
    const res = await post({ email: superAdmin.email, password: DEMO_PASSWORD })
    expect(res.cookies.get(SESSION_COOKIE)?.maxAge).toBe(8 * 3600)
    const explicitOff = await post({ email: superAdmin.email, password: DEMO_PASSWORD, remember: false })
    expect(explicitOff.cookies.get(SESSION_COOKIE)?.maxAge).toBe(8 * 3600)
  })

  it('keeps the session for 30 days when "remember me" is ticked', async () => {
    const res = await post({ email: superAdmin.email, password: DEMO_PASSWORD, remember: true })
    expect(res.cookies.get(SESSION_COOKIE)?.maxAge).toBe(30 * 24 * 3600)
  })

  it('rejects a "remember" value that is not a boolean', async () => {
    const res = await post({ email: superAdmin.email, password: DEMO_PASSWORD, remember: 'yes' })
    expect(res.status).toBe(400)
  })

  it('does not set a long-lived cookie when the login fails, even with "remember me"', async () => {
    const res = await post({ email: superAdmin.email, password: 'wrong', remember: true })
    expect(res.status).toBe(401)
    expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined()
  })

  it('never returns credentials', async () => {
    const res = await post({ email: superAdmin.email, password: DEMO_PASSWORD })
    expect(JSON.stringify(await res.json())).not.toMatch(/hash|password/i)
  })

  it('goes to next when it is inside the user’s own area', async () => {
    const res = await post({
      email: superAdmin.email,
      password: DEMO_PASSWORD,
      next: '/super-admin/invoices',
    })
    expect((await res.json()).redirectTo).toBe('/super-admin/invoices')
  })

  it('sends a Team Admin to a page of their own CRM when next asks for it', async () => {
    const res = await post({
      email: teamAdminRealtor.email,
      password: DEMO_PASSWORD,
      next: '/team-admin/realtor/leads',
    })
    expect((await res.json()).redirectTo).toBe('/team-admin/realtor/leads')
  })

  it('ignores next that points to another role or off site', async () => {
    for (const next of ['/white-label/dashboard', 'https://evil.example.com', '//evil.example.com']) {
      const res = await post({ email: teamAdmin.email, password: DEMO_PASSWORD, next })
      expect((await res.json()).redirectTo).toBe('/team-admin/mortgage/dashboard')
    }
  })

  it('answers 401 with no cookie for a wrong password', async () => {
    const res = await post({ email: superAdmin.email, password: 'nope' })
    expect(res.status).toBe(401)
    expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined()
    expect(await res.json()).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' })
    expect(res.headers.get('content-type')).toContain('application/problem+json')
  })

  it('answers 403 for a disabled account, an inactive invite and an unsupported role', async () => {
    const cases: [string, string][] = [
      ['hannah.brooks@reseller003.example.com', 'ACCOUNT_DISABLED'],
      ['olivia.grant@bluepeak.example.com', 'ACCOUNT_NOT_ACTIVATED'],
      ['sofia.martinez@bluepeak.example.com', 'ROLE_NOT_SUPPORTED'],
    ]
    for (const [email, code] of cases) {
      const res = await post({ email, password: DEMO_PASSWORD })
      expect(res.status).toBe(403)
      expect((await res.json()).code).toBe(code)
      expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined()
    }
  })

  it('answers 400 for a missing body, bad JSON or missing fields', async () => {
    for (const body of [
      'not json',
      {},
      { email: '', password: 'x' },
      { email: 'a@b.co' },
      { email: 'a@b.co', password: '' },
    ]) {
      const res = await post(body)
      expect(res.status).toBe(400)
      expect((await res.json()).code).toBe('VALIDATION_ERROR')
    }
  })

  it('rejects oversized input', async () => {
    const res = await post({ email: 'a@b.co', password: 'x'.repeat(201) })
    expect(res.status).toBe(400)
  })
})

describe('GET /api/mock-auth/session', () => {
  it('returns the signed-in user', async () => {
    const res = get('user_001')
    expect(res.status).toBe(200)
    expect((await res.json()).user).toMatchObject({ id: 'user_001', role: 'super-admin' })
  })

  it('answers 401 without a cookie, with an unknown user or an inactive user', async () => {
    for (const cookie of [undefined, 'user_999', 'user_006', 'user_012']) {
      const res = get(cookie)
      expect(res.status).toBe(401)
      expect((await res.json()).code).toBe('UNAUTHORIZED')
    }
  })
})

describe('DELETE /api/mock-auth/session', () => {
  it('signs out by expiring the cookie', () => {
    const res = DELETE()
    expect(res.status).toBe(204)
    expect(res.cookies.get(SESSION_COOKIE)?.value).toBe('')
  })
})
