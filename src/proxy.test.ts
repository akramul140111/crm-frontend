// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { SESSION_COOKIE } from '@/lib/auth/mock-users'
import { config, proxy } from '@/proxy'

const request = (path: string, userId?: string) =>
  new NextRequest(
    `http://localhost${path}`,
    userId ? { headers: { cookie: `${SESSION_COOKIE}=${userId}` } } : undefined,
  )

/** `null` when the request passes through, otherwise the redirect target. */
function redirectTarget(path: string, userId?: string): string | null {
  const res = proxy(request(path, userId))
  const location = res.headers.get('location')
  if (!location) return null
  const url = new URL(location)
  return url.pathname + url.search
}

const SUPER_ADMIN = 'user_001'
const WHITE_LABEL = 'user_004'
const TEAM_ADMIN = 'user_010'

describe('proxy: signed out', () => {
  it('sends protected pages to /login with a way back', () => {
    expect(redirectTarget('/super-admin/dashboard')).toBe('/login?next=%2Fsuper-admin%2Fdashboard')
    expect(redirectTarget('/white-label/dashboard')).toBe('/login?next=%2Fwhite-label%2Fdashboard')
    expect(redirectTarget('/team-admin/dashboard')).toBe('/login?next=%2Fteam-admin%2Fdashboard')
  })

  it('keeps the query string', () => {
    expect(redirectTarget('/super-admin/tenants?status=TRIAL')).toBe(
      `/login?next=${encodeURIComponent('/super-admin/tenants?status=TRIAL')}`,
    )
  })

  it('lets /login through', () => {
    expect(redirectTarget('/login')).toBeNull()
  })

  it.each(['user_999', 'user_006', 'user_012', 'user_024'])(
    'treats cookie %s (unknown, inactive or no-dashboard user) as signed out',
    (id) => {
      expect(redirectTarget('/super-admin/dashboard', id)).toContain('/login')
    },
  )
})

describe('proxy: signed in', () => {
  it('lets each role into its own area', () => {
    expect(redirectTarget('/super-admin/invoices', SUPER_ADMIN)).toBeNull()
    expect(redirectTarget('/white-label/dashboard', WHITE_LABEL)).toBeNull()
    expect(redirectTarget('/team-admin/dashboard', TEAM_ADMIN)).toBeNull()
  })

  it('keeps every role out of the other areas', () => {
    expect(redirectTarget('/super-admin/dashboard', WHITE_LABEL)).toBe('/white-label/dashboard')
    expect(redirectTarget('/super-admin/dashboard', TEAM_ADMIN)).toBe('/team-admin/dashboard')
    expect(redirectTarget('/white-label/dashboard', SUPER_ADMIN)).toBe('/super-admin/mortgage/dashboard')
    expect(redirectTarget('/white-label/dashboard', TEAM_ADMIN)).toBe('/team-admin/dashboard')
    expect(redirectTarget('/team-admin/dashboard', SUPER_ADMIN)).toBe('/super-admin/mortgage/dashboard')
    expect(redirectTarget('/team-admin/dashboard', WHITE_LABEL)).toBe('/white-label/dashboard')
  })

  it('keeps nested pages inside the area too', () => {
    expect(redirectTarget('/super-admin/ai-governance/models', TEAM_ADMIN)).toBe('/team-admin/dashboard')
  })

  it('sends a signed-in user from /login to their dashboard', () => {
    expect(redirectTarget('/login', SUPER_ADMIN)).toBe('/super-admin/mortgage/dashboard')
    expect(redirectTarget('/login', WHITE_LABEL)).toBe('/white-label/dashboard')
    expect(redirectTarget('/login', TEAM_ADMIN)).toBe('/team-admin/dashboard')
  })
})

describe('proxy matcher', () => {
  it('covers login and every role area, and nothing else', () => {
    expect(config.matcher).toEqual([
      '/login',
      '/super-admin/:path*',
      '/white-label/:path*',
      '/team-admin/:path*',
    ])
  })
})
