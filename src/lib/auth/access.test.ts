import { describe, expect, it } from 'vitest'
import { decideAccess } from '@/lib/auth/access'
import { APP_ROLES, ROLE_BASE_PATH, homeFor, type AppRole } from '@/lib/auth/roles'

const NEXT = { action: 'next' }

describe('decideAccess: signed out', () => {
  it('lets public pages through', () => {
    expect(decideAccess('/', null)).toEqual(NEXT)
    expect(decideAccess('/login', null)).toEqual(NEXT)
    expect(decideAccess('/forgot-password', null)).toEqual(NEXT)
  })

  it.each(APP_ROLES)('sends a protected %s path to /login with a way back', (role) => {
    const path = `${ROLE_BASE_PATH[role]}/dashboard`
    expect(decideAccess(path, null)).toEqual({
      action: 'redirect',
      to: `/login?next=${encodeURIComponent(path)}`,
    })
  })

  it('keeps the query string in next', () => {
    expect(decideAccess('/super-admin/tenants', null, '?status=TRIAL&page=2')).toEqual({
      action: 'redirect',
      to: `/login?next=${encodeURIComponent('/super-admin/tenants?status=TRIAL&page=2')}`,
    })
  })

  it('protects the area root too', () => {
    expect(decideAccess('/super-admin', null).action).toBe('redirect')
  })
})

describe('decideAccess: signed in', () => {
  it.each(APP_ROLES)('lets %s into its own area', (role) => {
    expect(decideAccess(`${ROLE_BASE_PATH[role]}/anything/nested`, role)).toEqual(NEXT)
  })

  const cases: [AppRole, AppRole][] = APP_ROLES.flatMap((role) =>
    APP_ROLES.filter((other) => other !== role).map((other): [AppRole, AppRole] => [role, other]),
  )

  it.each(cases)('sends %s away from the %s area to its own dashboard', (role, other) => {
    expect(decideAccess(`${ROLE_BASE_PATH[other]}/dashboard`, role)).toEqual({
      action: 'redirect',
      to: homeFor(role),
    })
  })

  it.each(APP_ROLES)('sends %s from /login to its dashboard', (role) => {
    expect(decideAccess('/login', role)).toEqual({ action: 'redirect', to: homeFor(role) })
  })

  it('leaves public pages alone', () => {
    expect(decideAccess('/', 'super-admin')).toEqual(NEXT)
  })
})
