import { describe, expect, it } from 'vitest'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import {
  buildInvitations,
  buildRoles,
  buildSeats,
  buildTeamTree,
  buildTeams,
  buildUsers,
  descendantIds,
  emailTaken,
  expiryFrom,
  fullName,
  hasFreeSeat,
  invitationStatus,
  licenseOptions,
  nameTaken,
  nextId,
  parentCandidates,
  poolTypesFor,
  seatSummaries,
  teamPathOf,
  userInitials,
} from '@/features/team-admin/people/people-data'
import type { Invitation, TeamUnit } from '@/features/team-admin/people/types'

const users = buildUsers()
const seats = buildSeats()
const teams = buildTeams()

describe('the seeded people', () => {
  it('has only users that belong to an organization, never platform or reseller staff', () => {
    expect(users.length).toBeGreaterThan(0)
    expect(users.every((u) => u.tenantId.startsWith('tenant_'))).toBe(true)
  })

  it('offers only roles an organization can give', () => {
    const roles = buildRoles()
    expect(roles.some((r) => r.id === 'role_super_admin')).toBe(false)
    expect(roles.some((r) => r.id === 'role_white_label_admin')).toBe(false)
    expect(roles.some((r) => r.id === 'role_borrower')).toBe(false)
    expect(roles.some((r) => r.id === 'role_team_admin')).toBe(true)
    // BluePeak's own custom role is there, and is not a preset.
    expect(roles.find((r) => r.id === 'role_assistant_lo')).toMatchObject({
      isPreset: false,
      tenantId: 'tenant_001',
    })
  })

  it('opens an invitation for a colleague who was invited and has not joined', () => {
    const invitations = buildInvitations()
    const olivia = invitations.find((i) => i.userId === 'user_016')
    expect(olivia).toMatchObject({
      kind: 'TEAM_MEMBER',
      status: 'SENT',
      tenantId: 'tenant_001',
      expiresAt: null,
    })
    // Only invited colleagues get one; active users do not.
    expect(invitations.filter((i) => i.kind === 'TEAM_MEMBER').map((i) => i.userId)).toEqual(['user_016'])
  })

  it('reads the portal invitations with the login email and what the login is for', () => {
    const portal = buildInvitations().filter((i) => i.kind === 'PORTAL')
    expect(portal).toHaveLength(40)
    expect(portal.every((i) => i.email.includes('@'))).toBe(true)
    expect(portal.find((i) => i.id === 'portal_invite_033')).toMatchObject({
      status: 'SENT',
      tenantId: 'tenant_002',
    })
    expect(portal.some((i) => i.portalType === 'Referral partner')).toBe(true)
  })
})

describe('names', () => {
  it('joins the first and last name and takes two initials', () => {
    expect(fullName({ firstName: 'Emily', lastName: 'Carter' })).toBe('Emily Carter')
    expect(userInitials({ firstName: 'Emily', lastName: 'Carter' })).toBe('EC')
  })

  it('copes with a missing last name', () => {
    expect(fullName({ firstName: 'Cher', lastName: '' })).toBe('Cher')
    expect(userInitials({ firstName: 'Cher', lastName: '' })).toBe('C')
  })
})

describe('seats', () => {
  it('counts the seats used against the seats bought, for each CRM', () => {
    expect(seatSummaries(seats, users, 'tenant_001')).toEqual([
      { licenseType: 'MORTGAGE', purchased: 16, used: 7, available: 9 },
    ])
  })

  it('lists a CRM per pool for an organization with both', () => {
    const lakeshore = seatSummaries(seats, users, 'tenant_004')
    expect(lakeshore.map((s) => s.licenseType)).toEqual(['MORTGAGE', 'REALTOR'])
    // The Team Admin has a BOTH licence, so takes a seat in each.
    expect(lakeshore.map((s) => s.used)).toEqual([3, 2])
  })

  it('has no seats left when the pool is full', () => {
    expect(seatSummaries(seats, users, 'tenant_005')[0]).toMatchObject({
      used: 2,
      purchased: 2,
      available: 0,
    })
    expect(hasFreeSeat(seats, users, 'tenant_005', 'REALTOR')).toBe(false)
  })

  it('does not count a deactivated user as holding a seat', () => {
    const deactivated = users.map((u) => (u.id === 'user_016' ? { ...u, status: 'DEACTIVATED' as const } : u))
    expect(seatSummaries(seats, deactivated, 'tenant_001')[0].used).toBe(6)
  })

  it('needs a free seat in each pool for a licence that covers both CRMs', () => {
    expect(hasFreeSeat(seats, users, 'tenant_004', 'BOTH')).toBe(true)
    const full = seats.map((s) => (s.id === 'seat_alloc_005' ? { ...s, purchased: 2 } : s))
    expect(hasFreeSeat(full, users, 'tenant_004', 'BOTH')).toBe(false)
    expect(hasFreeSeat(full, users, 'tenant_004', 'MORTGAGE')).toBe(true)
  })

  it('has no free seat for an organization with no pool at all', () => {
    expect(seatSummaries(seats, users, 'tenant_does_not_exist')).toEqual([])
    expect(hasFreeSeat(seats, users, 'tenant_does_not_exist', 'MORTGAGE')).toBe(false)
  })

  it('maps a licence to the pools it takes a seat in', () => {
    expect(poolTypesFor('MORTGAGE')).toEqual(['MORTGAGE'])
    expect(poolTypesFor('BOTH')).toEqual(['MORTGAGE', 'REALTOR'])
  })

  it('offers "both" only to an organization that has both CRMs', () => {
    expect(licenseOptions(['mortgage'])).toEqual(['MORTGAGE'])
    expect(licenseOptions(['realtor'])).toEqual(['REALTOR'])
    expect(licenseOptions(['mortgage', 'realtor'])).toEqual(['MORTGAGE', 'REALTOR', 'BOTH'])
    expect(licenseOptions([])).toEqual([])
  })
})

describe('ids and duplicates', () => {
  it('gives the next number after the highest, ignoring other prefixes', () => {
    expect(nextId('team', [{ id: 'team_001' }, { id: 'team_012' }, { id: 'user_099' }])).toBe('team_013')
    expect(nextId('team', [])).toBe('team_001')
    expect(nextId('invitation', [{ id: 'invitation_user_016' }, { id: 'portal_invite_001' }])).toBe(
      'invitation_001',
    )
  })

  it('finds a taken email without regard to case or spaces, and ignores the user being edited', () => {
    expect(emailTaken(users, '  EMILY.CARTER@bluepeak.example.com ')).toBe(true)
    expect(emailTaken(users, 'emily.carter@bluepeak.example.com', 'user_010')).toBe(false)
    expect(emailTaken(users, 'someone.new@example.com')).toBe(false)
  })

  it('finds a taken name without regard to case, and ignores the item being edited', () => {
    const items = [{ id: 'a', name: 'Sales East' }]
    expect(nameTaken(items, ' sales east ')).toBe(true)
    expect(nameTaken(items, 'sales east', 'a')).toBe(false)
    expect(nameTaken(items, 'Sales West')).toBe(false)
  })
})

describe('the team hierarchy', () => {
  const inTenant = teams.filter((t) => t.tenantId === 'tenant_001')

  it('puts sub-teams and departments under their branch', () => {
    const tree = buildTeamTree(inTenant)
    expect(tree).toHaveLength(1)
    expect(tree[0].team.name).toBe('BluePeak HQ')
    expect(tree[0].children.map((c) => c.team.name)).toEqual(['Lending Team East', 'Processing Desk'])
    expect(tree[0].children.every((c) => c.depth === 1)).toBe(true)
  })

  it('shows a team at the top when its parent is not in the list', () => {
    const tree = buildTeamTree(inTenant.filter((t) => t.id !== 'team_001'))
    expect(tree.map((n) => n.team.id).sort()).toEqual(['team_002', 'team_003'])
  })

  it('returns an empty tree for no teams', () => {
    expect(buildTeamTree([])).toEqual([])
  })

  it('finds everything under a team, and the team itself', () => {
    expect([...descendantIds(inTenant, 'team_001')].sort()).toEqual(['team_001', 'team_002', 'team_003'])
    expect([...descendantIds(inTenant, 'team_002')]).toEqual(['team_002'])
  })

  it('does not offer a team itself or anything beneath it as its parent, so the hierarchy cannot loop', () => {
    expect(parentCandidates(inTenant, 'team_001')).toEqual([])
    expect(
      parentCandidates(inTenant, 'team_002')
        .map((t) => t.id)
        .sort(),
    ).toEqual(['team_001', 'team_003'])
    expect(parentCandidates(inTenant, null)).toHaveLength(3)
  })

  it('does not offer an inactive team as a parent', () => {
    const off: TeamUnit[] = inTenant.map((t) => (t.id === 'team_003' ? { ...t, status: 'INACTIVE' } : t))
    expect(parentCandidates(off, null).map((t) => t.id)).not.toContain('team_003')
  })

  it('survives a corrupt parent loop without hanging', () => {
    const loop: TeamUnit[] = [
      { ...inTenant[0], id: 'x', parentTeamId: 'y' },
      { ...inTenant[0], id: 'y', parentTeamId: 'x' },
    ]
    expect(descendantIds(loop, 'x').size).toBe(2)
  })
})

describe('invitation status', () => {
  const base: Invitation = {
    id: 'i',
    tenantId: 'tenant_001',
    kind: 'PORTAL',
    email: 'a@b.c',
    name: null,
    roleId: null,
    portalType: 'Contact',
    userId: null,
    invitedByUserId: 'user_010',
    sentAt: '2026-10-01T00:00:00Z',
    expiresAt: '2026-10-08T00:00:00Z',
    acceptedAt: null,
    status: 'SENT',
  }

  it('reads an open invitation past its end date as expired', () => {
    expect(invitationStatus(base)).toBe('EXPIRED')
  })

  it('keeps an open invitation pending before its end date, and one with no end date pending for ever', () => {
    expect(invitationStatus({ ...base, expiresAt: new Date(MOCK_NOW + 1000).toISOString() })).toBe('SENT')
    expect(invitationStatus({ ...base, expiresAt: null })).toBe('SENT')
  })

  it('does not change an accepted or revoked invitation, even past its end date', () => {
    expect(invitationStatus({ ...base, status: 'ACCEPTED' })).toBe('ACCEPTED')
    expect(invitationStatus({ ...base, status: 'REVOKED' })).toBe('REVOKED')
  })

  it('ends seven days after it was sent', () => {
    expect(Date.parse(expiryFrom(MOCK_NOW)) - MOCK_NOW).toBe(7 * 86_400_000)
  })
})

describe('teamPathOf', () => {
  const inTenant = teams.filter((t) => t.tenantId === 'tenant_001')

  it('writes the chain a team sits in, from the top', () => {
    expect(teamPathOf(inTenant, 'team_002')).toBe('BluePeak HQ / Lending Team East')
    expect(teamPathOf(inTenant, 'team_001')).toBe('BluePeak HQ')
  })

  it('is null for no team or an unknown team', () => {
    expect(teamPathOf(inTenant, null)).toBeNull()
    expect(teamPathOf(inTenant, 'team_does_not_exist')).toBeNull()
  })

  it('stops at a parent that is not in the list, and survives a corrupt loop', () => {
    expect(
      teamPathOf(
        inTenant.filter((t) => t.id !== 'team_001'),
        'team_002',
      ),
    ).toBe('Lending Team East')
    const loop: TeamUnit[] = [
      { ...inTenant[0], id: 'x', name: 'X', parentTeamId: 'y' },
      { ...inTenant[0], id: 'y', name: 'Y', parentTeamId: 'x' },
    ]
    expect(teamPathOf(loop, 'x')).toBe('Y / X')
  })
})
