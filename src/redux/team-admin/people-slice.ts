import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  buildGrants,
  buildInvitations,
  buildMemberships,
  buildRoles,
  buildSeats,
  buildTeams,
  buildUsers,
  expiryFrom,
  nowIso,
  poolTypesFor,
} from '@/features/team-admin/people/people-data'
import type {
  GrantEffect,
  Invitation,
  Membership,
  RoleGrant,
  SeatPool,
  StoredGrant,
  TeamRole,
  TeamUnit,
  TeamUser,
  UserStatus,
} from '@/features/team-admin/people/types'
import { effectiveGrants } from '@/features/team-admin/people/roles-model'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'

export interface PeopleState {
  users: TeamUser[]
  teams: TeamUnit[]
  memberships: Membership[]
  invitations: Invitation[]
  roles: TeamRole[]
  grants: StoredGrant[]
  seats: SeatPool[]
}

/** The sample users, teams, roles and invitations of every organization. Changes live in this store only. */
export const makeInitialPeopleState = (): PeopleState => ({
  users: buildUsers(),
  teams: buildTeams(),
  memberships: buildMemberships(),
  invitations: buildInvitations(),
  roles: buildRoles(),
  grants: buildGrants(),
  seats: buildSeats(),
})

export type UserChanges = Partial<
  Pick<TeamUser, 'firstName' | 'lastName' | 'phone' | 'title' | 'roleId' | 'primaryTeamId'>
>
export type TeamChanges = Partial<Pick<TeamUnit, 'name' | 'teamType' | 'parentTeamId' | 'managerUserId'>>
export type RoleChanges = Partial<Pick<TeamRole, 'name' | 'description'>>

/** Makes the user a member of the team. A user's first team becomes their primary one. */
function ensureMember(
  state: PeopleState,
  userId: string,
  teamId: string,
  roleInTeam: Membership['roleInTeam'],
): void {
  const team = state.teams.find((t) => t.id === teamId)
  const user = state.users.find((u) => u.id === userId)
  if (!team || !user) return
  const existing = state.memberships.find((m) => m.userId === userId && m.teamId === teamId)
  if (existing) {
    if (roleInTeam === 'MANAGER') existing.roleInTeam = 'MANAGER'
    return
  }
  const isPrimary = user.primaryTeamId === null || user.primaryTeamId === teamId
  state.memberships.push({
    id: `team_membership_${String(state.memberships.length + 1).padStart(3, '0')}_${userId}_${teamId}`,
    userId,
    teamId,
    tenantId: team.tenantId,
    roleInTeam,
    isPrimary,
  })
  if (isPrimary) user.primaryTeamId = teamId
}

function releaseSeats(state: PeopleState, userId: string): void {
  for (const pool of state.seats) {
    pool.assignedUserIds = pool.assignedUserIds.filter((id) => id !== userId)
  }
}

/** Gives the user a seat in each pool their licence needs. Returns false, and changes nothing, when one is full. */
function takeSeats(state: PeopleState, user: TeamUser): boolean {
  const pools = poolTypesFor(user.licenseType).map((type) =>
    state.seats.find((p) => p.tenantId === user.tenantId && p.licenseType === type),
  )
  const needed = pools.filter((pool) => pool && !pool.assignedUserIds.includes(user.id))
  if (pools.some((pool) => !pool)) return false
  if (needed.some((pool) => pool && pool.assignedUserIds.length >= pool.purchased)) return false
  for (const pool of needed) pool?.assignedUserIds.push(user.id)
  return true
}

export const peopleSlice = createSlice({
  name: 'teamAdminPeople',
  initialState: makeInitialPeopleState,
  reducers: {
    userUpdated: (state, action: PayloadAction<{ id: string; changes: UserChanges }>) => {
      const user = state.users.find((u) => u.id === action.payload.id)
      if (!user) return
      const { primaryTeamId, ...rest } = action.payload.changes
      Object.assign(user, rest)
      if (primaryTeamId !== undefined && primaryTeamId !== user.primaryTeamId) {
        for (const m of state.memberships) if (m.userId === user.id) m.isPrimary = false
        user.primaryTeamId = null
        if (primaryTeamId) {
          ensureMember(state, user.id, primaryTeamId, 'MEMBER')
          for (const m of state.memberships) {
            if (m.userId === user.id && m.teamId === primaryTeamId) m.isPrimary = true
          }
          user.primaryTeamId = primaryTeamId
        }
      }
    },
    userStatusChanged: (state, action: PayloadAction<{ id: string; status: UserStatus }>) => {
      const user = state.users.find((u) => u.id === action.payload.id)
      if (!user || user.status === action.payload.status) return
      if (action.payload.status === 'DEACTIVATED') {
        releaseSeats(state, user.id)
      } else if (user.status === 'DEACTIVATED' && !takeSeats(state, user)) {
        // A deactivated user gave up the seat; it can only come back while the CRM has a free one.
        return
      }
      user.status = action.payload.status
    },
    /**
     * Sets how many seats an organization has bought for a CRM. It cannot go below the seats people hold, or below one. The
     * plan's limit on users is checked by the caller, which knows the plan.
     */
    seatsPurchasedSet: (
      state,
      action: PayloadAction<{ tenantId: string; licenseType: 'MORTGAGE' | 'REALTOR'; purchased: number }>,
    ) => {
      const { tenantId, licenseType, purchased } = action.payload
      const pool = state.seats.find((p) => p.tenantId === tenantId && p.licenseType === licenseType)
      if (!pool || !Number.isInteger(purchased)) return
      const held = pool.assignedUserIds.length
      if (purchased < Math.max(1, held)) return
      pool.purchased = purchased
    },
    /** Clears the user's second factor, so they set it up again the next time they sign in. */
    userMfaReset: (state, action: PayloadAction<string>) => {
      const user = state.users.find((u) => u.id === action.payload)
      if (user) user.mfaEnabled = false
    },
    /** Adds a colleague as an invited user with an open invitation, and gives them a seat. */
    userInvited: (state, action: PayloadAction<{ user: TeamUser; invitation: Invitation }>) => {
      const { user, invitation } = action.payload
      if (!takeSeats(state, user)) return
      // The team place goes through `ensureMember`, so the membership and the user's primary team agree.
      state.users.push({ ...user, primaryTeamId: null })
      state.invitations.unshift(invitation)
      if (user.primaryTeamId) ensureMember(state, user.id, user.primaryTeamId, 'MEMBER')
    },
    invitationResent: (state, action: PayloadAction<string>) => {
      const invitation = state.invitations.find((i) => i.id === action.payload)
      if (!invitation || invitation.status === 'ACCEPTED') return
      invitation.status = 'SENT'
      invitation.sentAt = nowIso()
      invitation.expiresAt = expiryFrom(MOCK_NOW)
    },
    invitationRevoked: (state, action: PayloadAction<string>) => {
      const invitation = state.invitations.find((i) => i.id === action.payload)
      if (!invitation || invitation.status === 'ACCEPTED' || invitation.status === 'REVOKED') return
      invitation.status = 'REVOKED'
      // A colleague who never joined has nothing to keep: the user record, the seat and the team place go.
      const user = invitation.userId ? state.users.find((u) => u.id === invitation.userId) : undefined
      if (user && user.status === 'INVITED') {
        releaseSeats(state, user.id)
        state.memberships = state.memberships.filter((m) => m.userId !== user.id)
        state.users = state.users.filter((u) => u.id !== user.id)
      }
    },

    teamAdded: (state, action: PayloadAction<TeamUnit>) => {
      state.teams.push(action.payload)
      ensureMember(state, action.payload.managerUserId, action.payload.id, 'MANAGER')
    },
    teamUpdated: (state, action: PayloadAction<{ id: string; changes: TeamChanges }>) => {
      const team = state.teams.find((t) => t.id === action.payload.id)
      if (!team) return
      const previousManager = team.managerUserId
      Object.assign(team, action.payload.changes)
      if (team.managerUserId !== previousManager) {
        for (const m of state.memberships) {
          if (m.teamId === team.id && m.userId === previousManager) m.roleInTeam = 'MEMBER'
        }
      }
      ensureMember(state, team.managerUserId, team.id, 'MANAGER')
    },
    teamStatusChanged: (state, action: PayloadAction<{ id: string; status: TeamUnit['status'] }>) => {
      const team = state.teams.find((t) => t.id === action.payload.id)
      if (team) team.status = action.payload.status
    },
    teamMemberAdded: (state, action: PayloadAction<{ teamId: string; userId: string }>) => {
      ensureMember(state, action.payload.userId, action.payload.teamId, 'MEMBER')
    },
    teamMemberRemoved: (state, action: PayloadAction<{ teamId: string; userId: string }>) => {
      const { teamId, userId } = action.payload
      const team = state.teams.find((t) => t.id === teamId)
      const user = state.users.find((u) => u.id === userId)
      // The manager leads the team, so a new manager has to be chosen before the manager can leave.
      if (!team || !user || team.managerUserId === userId) return
      state.memberships = state.memberships.filter((m) => !(m.teamId === teamId && m.userId === userId))
      if (user.primaryTeamId === teamId) {
        const next = state.memberships.find((m) => m.userId === userId)
        user.primaryTeamId = next?.teamId ?? null
        if (next) next.isPrimary = true
      }
    },

    roleAdded: (state, action: PayloadAction<{ role: TeamRole; grants: RoleGrant[] }>) => {
      state.roles.push(action.payload.role)
      state.grants.push(...action.payload.grants)
    },
    roleUpdated: (state, action: PayloadAction<{ id: string; changes: RoleChanges }>) => {
      const role = state.roles.find((r) => r.id === action.payload.id)
      if (role && !role.isPreset) Object.assign(role, action.payload.changes)
    },
    roleRemoved: (state, action: PayloadAction<string>) => {
      const role = state.roles.find((r) => r.id === action.payload)
      // A preset ships with the product, and a role people still hold cannot be deleted.
      if (!role || role.isPreset || state.users.some((u) => u.roleId === role.id)) return
      state.roles = state.roles.filter((r) => r.id !== role.id)
      state.grants = state.grants.filter((g) => g.roleId !== role.id)
    },
    /**
     * Sets one permission of a role: allowed, restricted, or `null` for not allowed. For a role of the organization it changes
     * the role; for a preset it records the organization's own change beside the platform's permission, so no other
     * organization is affected.
     */
    grantSet: (
      state,
      action: PayloadAction<{
        roleId: string
        tenantId: string
        permissionKey: string
        effect: GrantEffect | null
        dataScope: string | null
      }>,
    ) => {
      const { roleId, tenantId, permissionKey, effect, dataScope } = action.payload
      const role = state.roles.find((r) => r.id === roleId)
      if (!role) return
      const entry = { roleId, permissionKey, dataScope: effect === 'ALLOW' ? dataScope : null }
      if (role.isPreset) {
        if (role.tenantId !== null) return
        state.grants = state.grants.filter(
          (g) => !(g.roleId === roleId && g.permissionKey === permissionKey && g.tenantId === tenantId),
        )
        state.grants.push({ ...entry, effect: effect ?? 'NONE', tenantId })
        return
      }
      if (role.tenantId !== tenantId) return
      state.grants = state.grants.filter((g) => !(g.roleId === roleId && g.permissionKey === permissionKey))
      if (effect) state.grants.push({ ...entry, effect })
    },
    /** Changes how far every allowed permission of a role reaches, for the organization. */
    roleScopeChanged: (
      state,
      action: PayloadAction<{ roleId: string; tenantId: string; dataScope: string }>,
    ) => {
      const { roleId, tenantId, dataScope } = action.payload
      const role = state.roles.find((r) => r.id === roleId)
      if (!role) return
      if (role.isPreset) {
        if (role.tenantId !== null) return
        // What the role allows for this organization now, each as a change of the organization's own.
        const now = effectiveGrants(state.grants, tenantId).filter(
          (g) => g.roleId === roleId && g.effect === 'ALLOW',
        )
        for (const g of now) {
          state.grants = state.grants.filter(
            (x) => !(x.roleId === roleId && x.permissionKey === g.permissionKey && x.tenantId === tenantId),
          )
          state.grants.push({ roleId, permissionKey: g.permissionKey, effect: 'ALLOW', dataScope, tenantId })
        }
        return
      }
      if (role.tenantId !== tenantId) return
      for (const grant of state.grants) {
        if (grant.roleId === role.id && grant.effect === 'ALLOW') grant.dataScope = dataScope
      }
    },
    /** Takes back an organization's changes to a preset role, so it is the platform's version again. */
    roleReset: (state, action: PayloadAction<{ roleId: string; tenantId: string }>) => {
      const { roleId, tenantId } = action.payload
      const role = state.roles.find((r) => r.id === roleId)
      if (!role || !role.isPreset) return
      state.grants = state.grants.filter((g) => !(g.roleId === roleId && g.tenantId === tenantId))
    },
  },
})

export const {
  userUpdated,
  userStatusChanged,
  userMfaReset,
  seatsPurchasedSet,
  userInvited,
  invitationResent,
  invitationRevoked,
  teamAdded,
  teamUpdated,
  teamStatusChanged,
  teamMemberAdded,
  teamMemberRemoved,
  roleAdded,
  roleUpdated,
  roleRemoved,
  grantSet,
  roleScopeChanged,
  roleReset,
} = peopleSlice.actions
export const peopleReducer = peopleSlice.reducer

type WithPeople = { teamAdminPeople: PeopleState }
export const selectPeople = (state: WithPeople) => state.teamAdminPeople
