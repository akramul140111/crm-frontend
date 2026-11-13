import {
  allowedKeys,
  effectiveGrants,
  isCustomized,
  restrictedKeys,
} from '@/features/team-admin/people/roles-model'
import { describe, expect, it } from 'vitest'
import { seatSummaries } from '@/features/team-admin/people/people-data'
import type { Invitation, TeamUnit, TeamUser } from '@/features/team-admin/people/types'
import {
  grantSet,
  invitationResent,
  invitationRevoked,
  makeInitialPeopleState,
  peopleReducer,
  roleAdded,
  roleRemoved,
  roleReset,
  roleScopeChanged,
  roleUpdated,
  seatsPurchasedSet,
  teamAdded,
  teamMemberAdded,
  teamMemberRemoved,
  teamStatusChanged,
  teamUpdated,
  userInvited,
  userMfaReset,
  userStatusChanged,
  userUpdated,
  type PeopleState,
} from '@/redux/team-admin/people-slice'

const fresh = (): PeopleState => makeInitialPeopleState()
const run = (state: PeopleState, ...actions: Parameters<typeof peopleReducer>[1][]) =>
  actions.reduce((s, action) => peopleReducer(s, action), state)

const newUser = (patch: Partial<TeamUser> = {}): TeamUser => ({
  id: 'user_900',
  tenantId: 'tenant_001',
  roleId: 'role_loan_officer',
  firstName: 'Nina',
  lastName: 'Park',
  email: 'nina.park@bluepeak.example.com',
  phone: '',
  title: 'Loan Officer',
  status: 'INVITED',
  licenseType: 'MORTGAGE',
  primaryTeamId: 'team_002',
  managerUserId: 'user_011',
  mfaEnabled: false,
  lastLoginAt: null,
  createdAt: '2026-10-20T00:00:00Z',
  ...patch,
})
const invitationFor = (user: TeamUser): Invitation => ({
  id: 'invitation_001',
  tenantId: user.tenantId,
  kind: 'TEAM_MEMBER',
  email: user.email,
  name: 'Nina Park',
  roleId: user.roleId,
  portalType: null,
  userId: user.id,
  invitedByUserId: 'user_010',
  sentAt: '2026-10-20T00:00:00Z',
  expiresAt: '2026-10-27T00:00:00Z',
  acceptedAt: null,
  status: 'SENT',
})
const used = (s: PeopleState, tenantId: string, type: 'MORTGAGE' | 'REALTOR') =>
  seatSummaries(s.seats, s.users, tenantId).find((x) => x.licenseType === type)?.used

const userOf = (s: PeopleState, id: string) => s.users.find((u) => u.id === id)
const teamOf = (s: PeopleState, id: string) => s.teams.find((t) => t.id === id)
const membersOf = (s: PeopleState, teamId: string) =>
  s.memberships.filter((m) => m.teamId === teamId).map((m) => m.userId)

describe('inviting', () => {
  it('adds an invited user and an open invitation, takes a seat and places them in the team', () => {
    const user = newUser()
    const s = run(fresh(), userInvited({ user, invitation: invitationFor(user) }))
    expect(userOf(s, 'user_900')).toMatchObject({ status: 'INVITED', primaryTeamId: 'team_002' })
    expect(s.invitations[0].id).toBe('invitation_001')
    expect(used(s, 'tenant_001', 'MORTGAGE')).toBe(8)
    expect(membersOf(s, 'team_002')).toContain('user_900')
    expect(s.memberships.find((m) => m.userId === 'user_900')).toMatchObject({
      isPrimary: true,
      roleInTeam: 'MEMBER',
    })
  })

  it('does nothing when no seat is free', () => {
    const user = newUser({
      id: 'user_901',
      tenantId: 'tenant_005',
      licenseType: 'REALTOR',
      primaryTeamId: 'team_010',
    })
    const before = fresh()
    const s = run(before, userInvited({ user, invitation: invitationFor(user) }))
    expect(s.users).toHaveLength(before.users.length)
    expect(s.invitations).toHaveLength(before.invitations.length)
  })

  it('takes a seat in each CRM for a licence that covers both', () => {
    const user = newUser({ tenantId: 'tenant_004', licenseType: 'BOTH', primaryTeamId: null })
    const s = run(fresh(), userInvited({ user, invitation: invitationFor(user) }))
    expect(used(s, 'tenant_004', 'MORTGAGE')).toBe(4)
    expect(used(s, 'tenant_004', 'REALTOR')).toBe(3)
    expect(userOf(s, 'user_900')?.primaryTeamId).toBeNull()
  })

  it('does not take any seat when only one of the two CRMs has room', () => {
    const base = fresh()
    base.seats = base.seats.map((p) => (p.id === 'seat_alloc_005' ? { ...p, purchased: 2 } : p))
    const user = newUser({ tenantId: 'tenant_004', licenseType: 'BOTH', primaryTeamId: null })
    const s = run(base, userInvited({ user, invitation: invitationFor(user) }))
    expect(userOf(s, 'user_900')).toBeUndefined()
    expect(used(s, 'tenant_004', 'MORTGAGE')).toBe(3)
  })
})

describe('invitations', () => {
  it('resends with a fresh seven days and sets it pending again', () => {
    const s = run(fresh(), invitationResent('portal_invite_039'))
    const invite = s.invitations.find((i) => i.id === 'portal_invite_039')
    expect(invite?.status).toBe('SENT')
    expect(Date.parse(invite?.expiresAt ?? '') - Date.parse(invite?.sentAt ?? '')).toBe(7 * 86_400_000)
  })

  it('does not resend an accepted invitation', () => {
    const before = fresh().invitations.find((i) => i.id === 'portal_invite_001')
    const s = run(fresh(), invitationResent('portal_invite_001'))
    expect(s.invitations.find((i) => i.id === 'portal_invite_001')).toEqual(before)
  })

  it('revokes a portal invitation and keeps everything else', () => {
    const s = run(fresh(), invitationRevoked('portal_invite_033'))
    expect(s.invitations.find((i) => i.id === 'portal_invite_033')?.status).toBe('REVOKED')
    expect(s.users).toHaveLength(fresh().users.length)
  })

  it('revoking a colleague’s invitation removes their account, their seat and their team place', () => {
    const s = run(fresh(), invitationRevoked('invitation_user_016'))
    expect(s.invitations.find((i) => i.id === 'invitation_user_016')?.status).toBe('REVOKED')
    expect(userOf(s, 'user_016')).toBeUndefined()
    expect(used(s, 'tenant_001', 'MORTGAGE')).toBe(6)
    expect(s.memberships.some((m) => m.userId === 'user_016')).toBe(false)
  })

  it('revoking twice, or an unknown invitation, changes nothing', () => {
    const once = run(fresh(), invitationRevoked('portal_invite_033'))
    expect(run(once, invitationRevoked('portal_invite_033'))).toEqual(once)
    expect(run(once, invitationRevoked('nope'))).toEqual(once)
  })
})

describe('user status', () => {
  it('suspends and reactivates without touching the seat', () => {
    let s = run(fresh(), userStatusChanged({ id: 'user_012', status: 'SUSPENDED' }))
    expect(userOf(s, 'user_012')?.status).toBe('SUSPENDED')
    expect(used(s, 'tenant_001', 'MORTGAGE')).toBe(7)
    s = run(s, userStatusChanged({ id: 'user_012', status: 'ACTIVE' }))
    expect(userOf(s, 'user_012')?.status).toBe('ACTIVE')
  })

  it('frees the seat when a user is deactivated, and takes one again on reactivation', () => {
    let s = run(fresh(), userStatusChanged({ id: 'user_012', status: 'DEACTIVATED' }))
    expect(used(s, 'tenant_001', 'MORTGAGE')).toBe(6)
    s = run(s, userStatusChanged({ id: 'user_012', status: 'ACTIVE' }))
    expect(used(s, 'tenant_001', 'MORTGAGE')).toBe(7)
  })

  it('keeps a deactivated user deactivated when every seat has been taken meanwhile', () => {
    // user_024 is deactivated in the sample data; Keystone has 4 of 10 seats used. Fill the rest.
    const base = fresh()
    base.seats = base.seats.map((p) => (p.tenantId === 'tenant_002' ? { ...p, purchased: 4 } : p))
    const s = run(base, userStatusChanged({ id: 'user_024', status: 'ACTIVE' }))
    expect(userOf(s, 'user_024')?.status).toBe('DEACTIVATED')
  })

  it('ignores an unknown user and a change to the same status', () => {
    const base = fresh()
    expect(run(base, userStatusChanged({ id: 'nope', status: 'SUSPENDED' }))).toEqual(base)
    expect(run(base, userStatusChanged({ id: 'user_012', status: 'ACTIVE' }))).toEqual(base)
  })
})

describe('editing a user', () => {
  it('changes the name, contact details and role', () => {
    const s = run(
      fresh(),
      userUpdated({
        id: 'user_012',
        changes: { firstName: 'Lena', phone: '+1-555-0100', roleId: 'role_loan_processor' },
      }),
    )
    expect(userOf(s, 'user_012')).toMatchObject({
      firstName: 'Lena',
      phone: '+1-555-0100',
      roleId: 'role_loan_processor',
    })
  })

  it('moves the primary team, keeping the old place as an extra one', () => {
    const s = run(fresh(), userUpdated({ id: 'user_012', changes: { primaryTeamId: 'team_003' } }))
    expect(userOf(s, 'user_012')?.primaryTeamId).toBe('team_003')
    const own = s.memberships.filter((m) => m.userId === 'user_012')
    expect(own.filter((m) => m.isPrimary)).toHaveLength(1)
    expect(own.find((m) => m.isPrimary)?.teamId).toBe('team_003')
    expect(own.map((m) => m.teamId).sort()).toEqual(['team_002', 'team_003'])
  })

  it('clears the primary team when "no team" is chosen', () => {
    const s = run(fresh(), userUpdated({ id: 'user_012', changes: { primaryTeamId: null } }))
    expect(userOf(s, 'user_012')?.primaryTeamId).toBeNull()
    expect(s.memberships.filter((m) => m.userId === 'user_012').some((m) => m.isPrimary)).toBe(false)
  })
})

describe('teams', () => {
  const unit = (patch: Partial<TeamUnit> = {}): TeamUnit => ({
    id: 'team_900',
    tenantId: 'tenant_001',
    name: 'Closing Desk',
    teamType: 'TEAM',
    parentTeamId: 'team_001',
    managerUserId: 'user_014',
    crm: 'mortgage',
    status: 'ACTIVE',
    createdAt: '2026-10-20T00:00:00Z',
    ...patch,
  })

  it('adds a team with its manager as a member', () => {
    const s = run(fresh(), teamAdded(unit()))
    expect(teamOf(s, 'team_900')?.name).toBe('Closing Desk')
    expect(s.memberships.find((m) => m.teamId === 'team_900' && m.userId === 'user_014')).toMatchObject({
      roleInTeam: 'MANAGER',
      isPrimary: false,
    })
  })

  it('makes a new team the primary team of a manager who had none', () => {
    const base = fresh()
    base.users = base.users.map((u) => (u.id === 'user_014' ? { ...u, primaryTeamId: null } : u))
    base.memberships = base.memberships.filter((m) => m.userId !== 'user_014')
    const s = run(base, teamAdded(unit()))
    expect(userOf(s, 'user_014')?.primaryTeamId).toBe('team_900')
  })

  it('changing the manager demotes the old one to member and promotes the new one', () => {
    const s = run(fresh(), teamUpdated({ id: 'team_002', changes: { managerUserId: 'user_012' } }))
    const roles = Object.fromEntries(
      s.memberships.filter((m) => m.teamId === 'team_002').map((m) => [m.userId, m.roleInTeam]),
    )
    expect(roles.user_012).toBe('MANAGER')
    expect(roles.user_011).toBe('MEMBER')
  })

  it('renames and re-parents a team', () => {
    const s = run(
      fresh(),
      teamUpdated({ id: 'team_002', changes: { name: 'East Lending', parentTeamId: 'team_003' } }),
    )
    expect(teamOf(s, 'team_002')).toMatchObject({ name: 'East Lending', parentTeamId: 'team_003' })
  })

  it('deactivates and reactivates a team', () => {
    const s = run(fresh(), teamStatusChanged({ id: 'team_002', status: 'INACTIVE' }))
    expect(teamOf(s, 'team_002')?.status).toBe('INACTIVE')
    expect(teamOf(run(s, teamStatusChanged({ id: 'team_002', status: 'ACTIVE' })), 'team_002')?.status).toBe(
      'ACTIVE',
    )
  })

  it('adds a member once, even if asked twice', () => {
    const s = run(
      fresh(),
      teamMemberAdded({ teamId: 'team_003', userId: 'user_012' }),
      teamMemberAdded({ teamId: 'team_003', userId: 'user_012' }),
    )
    expect(membersOf(s, 'team_003').filter((id) => id === 'user_012')).toHaveLength(1)
    // user_012 already has a primary team, so this is an extra place.
    expect(s.memberships.find((m) => m.teamId === 'team_003' && m.userId === 'user_012')?.isPrimary).toBe(
      false,
    )
  })

  it('removes a member', () => {
    const s = run(fresh(), teamMemberRemoved({ teamId: 'team_002', userId: 'user_013' }))
    expect(membersOf(s, 'team_002')).not.toContain('user_013')
  })

  it('moves the primary team to another place when the primary one is left, or to none', () => {
    const base = fresh()
    // user_015 is in team_002 (primary) and team_003.
    const s = run(base, teamMemberRemoved({ teamId: 'team_002', userId: 'user_015' }))
    expect(userOf(s, 'user_015')?.primaryTeamId).toBe('team_003')
    expect(s.memberships.find((m) => m.userId === 'user_015')?.isPrimary).toBe(true)
    // user_013 has only one place, so leaving it leaves no team.
    const alone = run(base, teamMemberRemoved({ teamId: 'team_002', userId: 'user_013' }))
    expect(userOf(alone, 'user_013')?.primaryTeamId).toBeNull()
  })

  it('does not remove the manager of a team', () => {
    const base = fresh()
    const s = run(base, teamMemberRemoved({ teamId: 'team_002', userId: 'user_011' }))
    expect(membersOf(s, 'team_002')).toContain('user_011')
  })
})

describe('roles', () => {
  const custom = (id = 'role_custom_001') => ({
    id,
    name: 'Closer',
    description: '',
    tier: 'USER',
    isPreset: false,
    tenantId: 'tenant_001',
    clonedFromRoleId: null,
    verticals: ['mortgage' as const],
    createdAt: '2026-10-20T00:00:00Z',
  })

  it('adds a custom role with its grants', () => {
    const s = run(
      fresh(),
      roleAdded({
        role: custom(),
        grants: [
          { roleId: 'role_custom_001', permissionKey: 'lead:read', effect: 'ALLOW', dataScope: 'TEAM' },
        ],
      }),
    )
    expect(s.roles.at(-1)?.id).toBe('role_custom_001')
    expect(s.grants.some((g) => g.roleId === 'role_custom_001' && g.permissionKey === 'lead:read')).toBe(true)
  })

  it('sets a permission as allowed, then restricted, then removes it', () => {
    const base = run(fresh(), roleAdded({ role: custom(), grants: [] }))
    const of = (s: PeopleState) =>
      s.grants.filter((g) => g.roleId === 'role_custom_001' && g.permissionKey === 'lead:read')
    let s = run(
      base,
      grantSet({
        roleId: 'role_custom_001',
        tenantId: 'tenant_001',
        permissionKey: 'lead:read',
        effect: 'ALLOW',
        dataScope: 'OWN',
      }),
    )
    expect(of(s)).toEqual([
      { roleId: 'role_custom_001', permissionKey: 'lead:read', effect: 'ALLOW', dataScope: 'OWN' },
    ])
    s = run(
      s,
      grantSet({
        roleId: 'role_custom_001',
        tenantId: 'tenant_001',
        permissionKey: 'lead:read',
        effect: 'DENY',
        dataScope: 'OWN',
      }),
    )
    expect(of(s)).toEqual([
      { roleId: 'role_custom_001', permissionKey: 'lead:read', effect: 'DENY', dataScope: null },
    ])
    s = run(
      s,
      grantSet({
        roleId: 'role_custom_001',
        tenantId: 'tenant_001',
        permissionKey: 'lead:read',
        effect: null,
        dataScope: null,
      }),
    )
    expect(of(s)).toEqual([])
  })

  it('does not change the platform’s own permissions of a preset when an organization changes it', () => {
    const base = fresh()
    const s = run(
      base,
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:delete',
        effect: 'ALLOW',
        dataScope: 'TENANT',
      }),
    )
    const platform = (state: PeopleState) => state.grants.filter((g) => !g.tenantId)
    expect(platform(s)).toEqual(platform(base))
    expect(s.grants.filter((g) => g.tenantId === 'tenant_001')).toEqual([
      {
        roleId: 'role_loan_officer',
        permissionKey: 'lead:delete',
        effect: 'ALLOW',
        dataScope: 'TENANT',
        tenantId: 'tenant_001',
      },
    ])
  })

  it('gives the organization the change and no other organization', () => {
    const s = run(
      fresh(),
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:delete',
        effect: 'ALLOW',
        dataScope: 'TENANT',
      }),
    )
    const keys = (tenant: string) => allowedKeys(effectiveGrants(s.grants, tenant), 'role_loan_officer')
    expect(keys('tenant_001').has('lead:delete')).toBe(true)
    expect(keys('tenant_002').has('lead:delete')).toBe(false)
  })

  it('takes a permission away from a preset for the organization only, and restricts one', () => {
    let s = fresh()
    const before = allowedKeys(effectiveGrants(s.grants, 'tenant_001'), 'role_loan_officer')
    expect(before.has('lead:read')).toBe(true)
    s = run(
      s,
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:read',
        effect: null,
        dataScope: null,
      }),
    )
    expect(allowedKeys(effectiveGrants(s.grants, 'tenant_001'), 'role_loan_officer').has('lead:read')).toBe(
      false,
    )
    expect(allowedKeys(effectiveGrants(s.grants, 'tenant_002'), 'role_loan_officer').has('lead:read')).toBe(
      true,
    )
    s = run(
      s,
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:read',
        effect: 'DENY',
        dataScope: null,
      }),
    )
    expect(
      restrictedKeys(effectiveGrants(s.grants, 'tenant_001'), 'role_loan_officer').has('lead:read'),
    ).toBe(true)
  })

  it('keeps one change for each permission of a preset, the newest', () => {
    const s = run(
      fresh(),
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:delete',
        effect: 'ALLOW',
        dataScope: 'OWN',
      }),
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:delete',
        effect: 'DENY',
        dataScope: null,
      }),
    )
    expect(
      s.grants.filter((g) => g.tenantId === 'tenant_001' && g.permissionKey === 'lead:delete'),
    ).toHaveLength(1)
    expect(
      s.grants.find((g) => g.tenantId === 'tenant_001' && g.permissionKey === 'lead:delete')?.effect,
    ).toBe('DENY')
  })

  it('changes how far a preset reaches for the organization, leaving other organizations alone', () => {
    const base = fresh()
    const s = run(
      base,
      roleScopeChanged({ roleId: 'role_loan_officer', tenantId: 'tenant_001', dataScope: 'OWN' }),
    )
    const mine = effectiveGrants(s.grants, 'tenant_001').filter(
      (g) => g.roleId === 'role_loan_officer' && g.effect === 'ALLOW',
    )
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.every((g) => g.dataScope === 'OWN')).toBe(true)
    const theirs = effectiveGrants(s.grants, 'tenant_002').filter(
      (g) => g.roleId === 'role_loan_officer' && g.effect === 'ALLOW',
    )
    expect(theirs.some((g) => g.dataScope !== 'OWN')).toBe(true)
    expect(allowedKeys(effectiveGrants(s.grants, 'tenant_001'), 'role_loan_officer')).toEqual(
      allowedKeys(effectiveGrants(base.grants, 'tenant_001'), 'role_loan_officer'),
    )
  })

  it('resets a preset to the platform’s version for the organization', () => {
    let s = run(
      fresh(),
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_001',
        permissionKey: 'lead:delete',
        effect: 'ALLOW',
        dataScope: 'TENANT',
      }),
      grantSet({
        roleId: 'role_loan_officer',
        tenantId: 'tenant_002',
        permissionKey: 'lead:delete',
        effect: 'ALLOW',
        dataScope: 'TENANT',
      }),
    )
    s = run(s, roleReset({ roleId: 'role_loan_officer', tenantId: 'tenant_001' }))
    expect(s.grants.some((g) => g.tenantId === 'tenant_001')).toBe(false)
    expect(s.grants.some((g) => g.tenantId === 'tenant_002')).toBe(true)
    expect(isCustomized(s.grants, 'role_loan_officer', 'tenant_001')).toBe(false)
    expect(isCustomized(s.grants, 'role_loan_officer', 'tenant_002')).toBe(true)
  })

  it('does not reset a role of the organization, or one that does not exist', () => {
    const base = run(
      fresh(),
      roleAdded({
        role: custom(),
        grants: [
          { roleId: 'role_custom_001', permissionKey: 'lead:read', effect: 'ALLOW', dataScope: 'OWN' },
        ],
      }),
    )
    expect(run(base, roleReset({ roleId: 'role_custom_001', tenantId: 'tenant_001' })).grants).toEqual(
      base.grants,
    )
    expect(run(base, roleReset({ roleId: 'role_nope', tenantId: 'tenant_001' }))).toBe(base)
  })

  it('does not change a custom role of another organization, nor a role that does not exist', () => {
    const base = run(fresh(), roleAdded({ role: custom(), grants: [] }))
    expect(
      run(
        base,
        grantSet({
          roleId: 'role_custom_001',
          tenantId: 'tenant_002',
          permissionKey: 'lead:read',
          effect: 'ALLOW',
          dataScope: 'OWN',
        }),
      ).grants,
    ).toEqual(base.grants)
    expect(
      run(base, roleScopeChanged({ roleId: 'role_custom_001', tenantId: 'tenant_002', dataScope: 'OWN' }))
        .grants,
    ).toEqual(base.grants)
    expect(
      run(
        base,
        grantSet({
          roleId: 'role_nope',
          tenantId: 'tenant_001',
          permissionKey: 'lead:read',
          effect: 'ALLOW',
          dataScope: 'OWN',
        }),
      ),
    ).toBe(base)
  })

  it('changes how far every allowed permission reaches, leaving restrictions alone', () => {
    let s = run(fresh(), roleAdded({ role: custom(), grants: [] }))
    s = run(
      s,
      grantSet({
        roleId: 'role_custom_001',
        tenantId: 'tenant_001',
        permissionKey: 'lead:read',
        effect: 'ALLOW',
        dataScope: 'OWN',
      }),
      grantSet({
        roleId: 'role_custom_001',
        tenantId: 'tenant_001',
        permissionKey: 'lead:delete',
        effect: 'DENY',
        dataScope: 'OWN',
      }),
      roleScopeChanged({ roleId: 'role_custom_001', tenantId: 'tenant_001', dataScope: 'TENANT' }),
    )
    const grants = s.grants.filter((g) => g.roleId === 'role_custom_001')
    expect(grants.find((g) => g.permissionKey === 'lead:read')?.dataScope).toBe('TENANT')
    expect(grants.find((g) => g.permissionKey === 'lead:delete')?.dataScope).toBeNull()
  })

  it('renames a custom role but not a preset', () => {
    const s = run(
      fresh(),
      roleUpdated({ id: 'role_assistant_lo', changes: { name: 'LO Helper' } }),
      roleUpdated({ id: 'role_loan_officer', changes: { name: 'Hacked' } }),
    )
    expect(s.roles.find((r) => r.id === 'role_assistant_lo')?.name).toBe('LO Helper')
    expect(s.roles.find((r) => r.id === 'role_loan_officer')?.name).toBe('Loan Officer')
  })

  it('deletes an unused custom role with its grants', () => {
    const s = run(
      fresh(),
      roleAdded({
        role: custom(),
        grants: [
          { roleId: 'role_custom_001', permissionKey: 'lead:read', effect: 'ALLOW', dataScope: 'TEAM' },
        ],
      }),
      roleRemoved('role_custom_001'),
    )
    expect(s.roles.some((r) => r.id === 'role_custom_001')).toBe(false)
    expect(s.grants.some((g) => g.roleId === 'role_custom_001')).toBe(false)
  })

  it('does not delete a role someone still holds, or a preset', () => {
    const base = fresh()
    // user_015 holds the custom Assistant LO role.
    expect(run(base, roleRemoved('role_assistant_lo')).roles).toEqual(base.roles)
    expect(run(base, roleRemoved('role_loan_officer')).roles).toEqual(base.roles)
  })
})

describe('resetting MFA', () => {
  it('clears the second factor of a user who had one', () => {
    expect(userOf(fresh(), 'user_012')?.mfaEnabled).toBe(true)
    const s = run(fresh(), userMfaReset('user_012'))
    expect(userOf(s, 'user_012')?.mfaEnabled).toBe(false)
    // Nobody else is touched.
    expect(userOf(s, 'user_013')?.mfaEnabled).toBe(fresh().users.find((u) => u.id === 'user_013')?.mfaEnabled)
  })

  it('does nothing for a user who does not exist, or one without MFA', () => {
    const base = fresh()
    expect(run(base, userMfaReset('nobody'))).toEqual(base)
    const once = run(base, userMfaReset('user_012'))
    expect(run(once, userMfaReset('user_012'))).toEqual(once)
  })
})

describe('seats bought', () => {
  const fresh = makeInitialPeopleState()
  const poolOf = (state: PeopleState, tenantId: string, licenseType: 'MORTGAGE' | 'REALTOR') =>
    state.seats.find((p) => p.tenantId === tenantId && p.licenseType === licenseType)!
  const set = (
    purchased: number,
    tenantId = 'tenant_001',
    licenseType: 'MORTGAGE' | 'REALTOR' = 'MORTGAGE',
  ) => peopleReducer(fresh, seatsPurchasedSet({ tenantId, licenseType, purchased }))

  it('buys more seats and releases free ones', () => {
    expect(poolOf(set(20), 'tenant_001', 'MORTGAGE').purchased).toBe(20)
    expect(poolOf(set(7), 'tenant_001', 'MORTGAGE').purchased).toBe(7)
  })
  it('cannot go below the seats people hold, or below one', () => {
    const held = poolOf(fresh, 'tenant_001', 'MORTGAGE').assignedUserIds.length
    expect(set(held - 1)).toBe(fresh)
    expect(set(0)).toBe(fresh)
    expect(set(-3)).toBe(fresh)
  })
  it('ignores a number that is not whole and a pool the organization does not have', () => {
    expect(set(10.5)).toBe(fresh)
    expect(set(Number.NaN)).toBe(fresh)
    expect(set(10, 'tenant_001', 'REALTOR')).toBe(fresh)
    expect(set(10, 'tenant_999')).toBe(fresh)
  })
  it('changes only the pool of the organization and the CRM asked for', () => {
    const next = set(12, 'tenant_004', 'REALTOR')
    expect(poolOf(next, 'tenant_004', 'REALTOR').purchased).toBe(12)
    expect(poolOf(next, 'tenant_004', 'MORTGAGE').purchased).toBe(
      poolOf(fresh, 'tenant_004', 'MORTGAGE').purchased,
    )
    expect(poolOf(next, 'tenant_001', 'MORTGAGE').purchased).toBe(
      poolOf(fresh, 'tenant_001', 'MORTGAGE').purchased,
    )
  })
  it('lets people take the new seats', () => {
    const summary = seatSummaries(set(20).seats, fresh.users, 'tenant_001').find(
      (x) => x.licenseType === 'MORTGAGE',
    )!
    expect(summary.purchased).toBe(20)
    expect(summary.available).toBe(20 - summary.used)
  })
})
