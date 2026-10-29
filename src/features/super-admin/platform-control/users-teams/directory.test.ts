import { describe, expect, it } from 'vitest'
import {
  buildPlatformTeams,
  buildPlatformUsers,
  crmsAvailableTo,
  emailTaken,
  nextTeamId,
  teamManagerCandidates,
} from '@/features/super-admin/platform-control/users-teams/directory'
import { teams, users } from '@/mocks/modules/users-roles-permissions'

const platformUsers = buildPlatformUsers()
const platformTeams = buildPlatformTeams()

describe('buildPlatformUsers', () => {
  it('has every generated user, once', () => {
    expect(platformUsers).toHaveLength(users.length)
    expect(new Set(platformUsers.map((u) => u.id)).size).toBe(users.length)
  })

  it('gives CRM access from the license: one CRM, or both for BOTH and for platform staff', () => {
    const byId = new Map(platformUsers.map((u) => [u.id, u]))
    for (const user of users) {
      const crms = byId.get(user.id)?.crms
      if (user.licenseType === 'MORTGAGE') expect(crms, user.id).toEqual(['mortgage'])
      else if (user.licenseType === 'REALTOR') expect(crms, user.id).toEqual(['realtor'])
      else expect(crms, user.id).toEqual(['mortgage', 'realtor'])
    }
  })

  it('has users in each CRM and some in both', () => {
    expect(platformUsers.some((u) => u.crms.length === 1 && u.crms[0] === 'mortgage')).toBe(true)
    expect(platformUsers.some((u) => u.crms.length === 1 && u.crms[0] === 'realtor')).toBe(true)
    expect(platformUsers.some((u) => u.crms.length === 2)).toBe(true)
  })

  it('has every status the page filters by', () => {
    expect(new Set(platformUsers.map((u) => u.status))).toEqual(
      new Set(['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED']),
    )
  })

  it('returns copies the store can change without touching the mock data', () => {
    const first = buildPlatformUsers()[0]
    first.firstName = 'Changed'
    first.crms.push('realtor')
    expect(buildPlatformUsers()[0].firstName).toBe(users[0].firstName)
  })
})

describe('buildPlatformTeams', () => {
  it('has every generated team, in its own CRM and tenant', () => {
    expect(platformTeams).toHaveLength(teams.length)
    for (const team of teams) {
      const built = platformTeams.find((t) => t.id === team.id)
      expect(built?.tenantId, team.id).toBe(team.tenantId)
      expect(built?.crm, team.id).toBe(team.vertical.toLowerCase())
    }
  })

  it('counts the people in the membership records, with the manager always a member', () => {
    for (const team of platformTeams) {
      expect(team.memberIds, team.id).toContain(team.managerUserId)
      expect(new Set(team.memberIds).size, team.id).toBe(team.memberIds.length)
    }
  })

  it('starts a team of a suspended tenant as inactive, and the others active', () => {
    expect(platformTeams.find((t) => t.id === 'team_012')?.status).toBe('INACTIVE')
    expect(platformTeams.find((t) => t.id === 'team_001')?.status).toBe('ACTIVE')
  })
})

describe('nextTeamId', () => {
  it('follows the highest id, and starts at team_001', () => {
    expect(nextTeamId(platformTeams)).toBe('team_013')
    expect(nextTeamId([])).toBe('team_001')
    expect(nextTeamId([{ id: 'team_009' }, { id: 'team_002' }])).toBe('team_010')
  })
})

describe('emailTaken', () => {
  it('finds an email that is used, ignoring case and spaces', () => {
    const email = platformUsers[3].email
    expect(emailTaken(platformUsers, ` ${email.toUpperCase()} `)).toBe(true)
  })

  it('does not count the user being edited', () => {
    const user = platformUsers[3]
    expect(emailTaken(platformUsers, user.email, user.id)).toBe(false)
    expect(emailTaken(platformUsers, user.email, 'someone_else')).toBe(true)
  })

  it('allows a new address', () => {
    expect(emailTaken(platformUsers, 'new.person@example.test')).toBe(false)
  })
})

describe('CRMs a user can have', () => {
  it('limits a tenant user to the CRMs the tenant has, and lets staff have both', () => {
    expect(crmsAvailableTo('tenant_001')).toEqual(['mortgage'])
    expect(crmsAvailableTo('tenant_002')).toEqual(['realtor'])
    expect(crmsAvailableTo('tenant_004')).toEqual(['mortgage', 'realtor'])
    expect(crmsAvailableTo(null)).toEqual(['mortgage', 'realtor'])
  })
})

describe('teamManagerCandidates', () => {
  it('lists the tenant’s users who can still work, not those of another tenant', () => {
    const candidates = teamManagerCandidates(platformUsers, 'tenant_002')
    expect(candidates.length).toBeGreaterThan(0)
    expect(candidates.every((u) => u.tenantId === 'tenant_002')).toBe(true)
    expect(candidates.some((u) => u.status === 'DEACTIVATED')).toBe(false)
  })

  it('is empty for a tenant with no users', () => {
    expect(teamManagerCandidates(platformUsers, 'tenant_999')).toEqual([])
  })
})
