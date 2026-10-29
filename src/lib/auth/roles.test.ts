import { describe, expect, it } from 'vitest'
import { APP_ROLES, ROLE_BASE_PATH, appRoleFor, areaOf, homeFor, postLoginPath } from '@/lib/auth/roles'

describe('appRoleFor', () => {
  it('maps the three supported role ids', () => {
    expect(appRoleFor('role_super_admin')).toBe('super-admin')
    expect(appRoleFor('role_white_label_admin')).toBe('white-label-admin')
    expect(appRoleFor('role_team_admin')).toBe('team-admin')
  })

  it('returns null for roles without a dashboard, unknown ids and empty input', () => {
    expect(appRoleFor('role_loan_officer')).toBeNull()
    expect(appRoleFor('role_borrower')).toBeNull()
    expect(appRoleFor('nope')).toBeNull()
    expect(appRoleFor('')).toBeNull()
    expect(appRoleFor(null)).toBeNull()
    expect(appRoleFor(undefined)).toBeNull()
  })
})

describe('homeFor', () => {
  it('gives each role its own dashboard', () => {
    expect(homeFor('super-admin')).toBe('/super-admin/mortgage/dashboard')
    expect(homeFor('white-label-admin')).toBe('/white-label/dashboard')
    expect(homeFor('team-admin')).toBe('/team-admin/dashboard')
  })
})

describe('areaOf', () => {
  it('finds the role area of a path, including nested paths', () => {
    expect(areaOf('/super-admin')).toBe('super-admin')
    expect(areaOf('/super-admin/users')).toBe('super-admin')
    expect(areaOf('/white-label/dashboard')).toBe('white-label-admin')
    expect(areaOf('/team-admin/a/b/c')).toBe('team-admin')
  })

  it('returns null for public paths', () => {
    expect(areaOf('/')).toBeNull()
    expect(areaOf('/login')).toBeNull()
    expect(areaOf('/leads')).toBeNull()
  })

  it('does not match a path that only shares a prefix', () => {
    expect(areaOf('/super-admin-tools')).toBeNull()
    expect(areaOf('/team-administrators')).toBeNull()
  })

  it('has a distinct base path for every role', () => {
    const paths = APP_ROLES.map((r) => ROLE_BASE_PATH[r])
    expect(new Set(paths).size).toBe(APP_ROLES.length)
  })
})

describe('postLoginPath', () => {
  it('goes to the role dashboard when there is no next', () => {
    expect(postLoginPath('super-admin', null)).toBe('/super-admin/mortgage/dashboard')
    expect(postLoginPath('team-admin', undefined)).toBe('/team-admin/dashboard')
    expect(postLoginPath('super-admin', '')).toBe('/super-admin/mortgage/dashboard')
  })

  it('honours next inside the user’s own area, keeping the query', () => {
    expect(postLoginPath('super-admin', '/super-admin/invoices')).toBe('/super-admin/invoices')
    expect(postLoginPath('super-admin', '/super-admin/tenants?status=TRIAL#top')).toBe(
      '/super-admin/tenants?status=TRIAL#top',
    )
  })

  it('ignores next that belongs to another role or is public', () => {
    expect(postLoginPath('team-admin', '/super-admin/invoices')).toBe('/team-admin/dashboard')
    expect(postLoginPath('super-admin', '/login')).toBe('/super-admin/mortgage/dashboard')
    expect(postLoginPath('super-admin', '/')).toBe('/super-admin/mortgage/dashboard')
  })

  it('never redirects off site', () => {
    expect(postLoginPath('super-admin', 'https://evil.example.com')).toBe('/super-admin/mortgage/dashboard')
    expect(postLoginPath('super-admin', '//evil.example.com/super-admin')).toBe(
      '/super-admin/mortgage/dashboard',
    )
    expect(postLoginPath('super-admin', '/\\evil.example.com')).toBe('/super-admin/mortgage/dashboard')
    expect(postLoginPath('super-admin', 'javascript:alert(1)')).toBe('/super-admin/mortgage/dashboard')
  })

  it('rejects parent-directory tricks that would leave the area', () => {
    expect(postLoginPath('super-admin', '/super-admin/../white-label/dashboard')).toBe(
      '/super-admin/mortgage/dashboard',
    )
  })
})
