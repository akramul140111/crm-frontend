import { describe, expect, it } from 'vitest'
import { SESSION_COOKIE, getSessionUser } from '@/lib/auth/mock-users'

describe('getSessionUser', () => {
  it('returns the three dashboard roles with their role name and scope', () => {
    expect(getSessionUser('user_001')).toMatchObject({
      id: 'user_001',
      fullName: 'Avery Lindqvist',
      role: 'super-admin',
      roleName: 'Super Admin',
      title: 'Platform Owner',
      tenantId: null,
      resellerId: null,
    })
    expect(getSessionUser('user_004')).toMatchObject({
      role: 'white-label-admin',
      roleName: 'White Label Admin',
      resellerId: 'reseller_001',
    })
    expect(getSessionUser('user_010')).toMatchObject({
      role: 'team-admin',
      roleName: 'Team Admin / Group Manager',
      tenantId: 'tenant_001',
    })
  })

  it('returns null for missing or unknown ids', () => {
    expect(getSessionUser(undefined)).toBeNull()
    expect(getSessionUser(null)).toBeNull()
    expect(getSessionUser('')).toBeNull()
    expect(getSessionUser('user_999')).toBeNull()
  })

  it('returns null for users who are not active', () => {
    // user_006 is a White Label Admin whose reseller is suspended.
    expect(getSessionUser('user_006')).toBeNull()
    // user_016 is invited, user_024 deactivated.
    expect(getSessionUser('user_016')).toBeNull()
    expect(getSessionUser('user_024')).toBeNull()
  })

  it('returns null for active users whose role has no dashboard yet', () => {
    expect(getSessionUser('user_012')).toBeNull() // Loan Officer
    expect(getSessionUser('user_033')).toBeNull() // Underwriter
  })

  it('never exposes credentials or internal fields', () => {
    const user = getSessionUser('user_001')
    expect(Object.keys(user ?? {}).sort()).toEqual(
      ['email', 'fullName', 'id', 'resellerId', 'role', 'roleId', 'roleName', 'tenantId', 'title'].sort(),
    )
  })
})

describe('SESSION_COOKIE', () => {
  it('is a stable cookie name', () => {
    expect(SESSION_COOKIE).toBe('cliq_mock_session')
  })
})
