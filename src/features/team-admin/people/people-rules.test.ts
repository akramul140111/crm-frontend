import { describe, expect, it } from 'vitest'
import { buildRoles, buildUsers } from '@/features/team-admin/people/people-data'
import { rolesForCrms, userRoleProblem, userStatusProblem } from '@/features/team-admin/people/people-rules'

// The rules take the users of one organization, as the pages pass them.
const users = buildUsers().filter((u) => u.tenantId === 'tenant_001')
const user = (id: string) => {
  const found = buildUsers().find((u) => u.id === id)
  if (!found) throw new Error(`no user ${id}`)
  return found
}

describe('userStatusProblem', () => {
  it('lets anyone be reactivated', () => {
    expect(userStatusProblem(users, user('user_016'), 'ACTIVE', 'user_010')).toBeNull()
  })

  it('does not let you suspend or deactivate yourself', () => {
    expect(userStatusProblem(users, user('user_010'), 'SUSPENDED', 'user_010')).toMatch(/your own account/)
    expect(userStatusProblem(users, user('user_010'), 'DEACTIVATED', 'user_010')).toMatch(/your own account/)
  })

  it('does not let the only active Team Admin be taken away by someone else', () => {
    const other = { ...user('user_011'), id: 'actor' }
    expect(userStatusProblem([...users, other], user('user_010'), 'DEACTIVATED', 'actor')).toMatch(
      /only active Team Admin/,
    )
  })

  it('lets a Team Admin go when another active one remains', () => {
    const second = { ...user('user_011'), id: 'second_admin', roleId: 'role_team_admin' }
    expect(userStatusProblem([...users, second], user('user_010'), 'DEACTIVATED', 'second_admin')).toBeNull()
  })

  it('lets an ordinary user be suspended', () => {
    expect(userStatusProblem(users, user('user_012'), 'SUSPENDED', 'user_010')).toBeNull()
  })
})

describe('userRoleProblem', () => {
  it('is fine when the role does not change, even for yourself', () => {
    expect(userRoleProblem(users, user('user_010'), 'role_team_admin', 'user_010')).toBeNull()
  })

  it('does not let you change your own role', () => {
    expect(userRoleProblem(users, user('user_010'), 'role_loan_officer', 'user_010')).toMatch(/your own role/)
  })

  it('does not let the only Team Admin lose the role', () => {
    expect(userRoleProblem(users, user('user_010'), 'role_loan_officer', 'user_012')).toMatch(
      /only active Team Admin/,
    )
  })

  it('lets another user change role', () => {
    expect(userRoleProblem(users, user('user_012'), 'role_loan_processor', 'user_010')).toBeNull()
  })
})

describe('rolesForCrms', () => {
  const roles = buildRoles()

  it('offers a Realtor-only account no mortgage-only role', () => {
    const offered = rolesForCrms(roles, ['realtor']).map((r) => r.id)
    expect(offered).toContain('role_realtor')
    expect(offered).toContain('role_team_admin')
    expect(offered).not.toContain('role_loan_officer')
  })

  it('offers a Mortgage-only account no realtor-only role', () => {
    const offered = rolesForCrms(roles, ['mortgage']).map((r) => r.id)
    expect(offered).toContain('role_loan_officer')
    expect(offered).not.toContain('role_realtor')
  })

  it('offers every role to an account with both CRMs, and none to one with no CRM', () => {
    expect(rolesForCrms(roles, ['mortgage', 'realtor'])).toHaveLength(roles.length)
    expect(rolesForCrms(roles, [])).toEqual([])
  })
})
