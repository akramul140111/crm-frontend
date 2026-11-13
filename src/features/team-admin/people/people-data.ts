import { MOCK_NOW, humanize, initials } from '@/features/super-admin/platform-control/shared/format'
import { verticalToCrm } from '@/features/super-admin/platform-control/shared/lookups'
import type {
  Invitation,
  InvitationStatus,
  LicenseType,
  Membership,
  RoleGrant,
  SeatPool,
  TeamRole,
  TeamType,
  TeamUnit,
  TeamUser,
  UserStatus,
} from '@/features/team-admin/people/types'
import type { CrmModule } from '@/lib/crm-module'
import { portalAccounts, portalInvitations } from '@/mocks/modules/customer-portals'
import {
  permissions as permissionCatalog,
  rolePermissions,
  roles as roleRecords,
  seatAllocations,
  teamMemberships,
  teams as teamRecords,
  users as userRecords,
} from '@/mocks/modules/users-roles-permissions'

/** How long an invitation stays open, in days. The portal invitations in the sample data all run for seven. */
export const INVITATION_DAYS = 7
const DAY = 86_400_000

const USER_STATUS_SET = new Set<string>(['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED'])
const LICENSE_SET = new Set<string>(['MORTGAGE', 'REALTOR', 'BOTH'])
const INVITATION_STATUS_SET = new Set<string>(['SENT', 'ACCEPTED', 'EXPIRED', 'REVOKED'])

/** The roles a Team Admin can give: not the platform, reseller or portal roles, which belong to other areas. */
const ASSIGNABLE_TIERS = new Set(['C', 'USER'])

export const nowIso = () => new Date(MOCK_NOW).toISOString()

export function buildUsers(): TeamUser[] {
  return userRecords
    .filter((user) => user.tenantId !== null)
    .map((user) => ({
      id: user.id,
      tenantId: user.tenantId as string,
      roleId: user.roleId,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      title: user.title,
      status: (USER_STATUS_SET.has(user.status) ? user.status : 'ACTIVE') as UserStatus,
      licenseType: (LICENSE_SET.has(user.licenseType) ? user.licenseType : 'MORTGAGE') as LicenseType,
      primaryTeamId: user.primaryTeamId,
      managerUserId: user.managerUserId,
      mfaEnabled: user.mfaEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    }))
}

export function buildTeams(): TeamUnit[] {
  return teamRecords.map((team) => ({
    id: team.id,
    tenantId: team.tenantId,
    name: team.name,
    teamType: team.teamType as TeamType,
    parentTeamId: team.parentTeamId,
    managerUserId: team.managerUserId,
    crm: verticalToCrm(team.vertical) ?? 'mortgage',
    status: 'ACTIVE',
    createdAt: team.createdAt,
  }))
}

export function buildMemberships(): Membership[] {
  return teamMemberships.map((m) => ({
    id: m.id,
    userId: m.userId,
    teamId: m.teamId,
    tenantId: m.tenantId,
    roleInTeam: m.roleInTeam === 'MANAGER' ? 'MANAGER' : 'MEMBER',
    isPrimary: m.isPrimary,
  }))
}

/**
 * The invitations of every organization. A colleague who has been invited and has not joined yet (a user in the
 * `INVITED` state) has an open invitation that does not expire; the portal invitations come from the portal data.
 */
export function buildInvitations(): Invitation[] {
  const team: Invitation[] = userRecords
    .filter((user) => user.tenantId !== null && user.status === 'INVITED')
    .map((user) => ({
      id: `invitation_${user.id}`,
      tenantId: user.tenantId as string,
      kind: 'TEAM_MEMBER',
      email: user.email,
      name: user.fullName,
      roleId: user.roleId,
      portalType: null,
      userId: user.id,
      invitedByUserId: invitedBy(user.tenantId as string),
      sentAt: user.createdAt,
      expiresAt: null,
      acceptedAt: null,
      status: 'SENT',
    }))

  const portal: Invitation[] = portalInvitations.map((invite) => {
    const account = portalAccounts.find((a) => a.id === invite.portalAccountId)
    return {
      id: invite.id,
      tenantId: invite.tenantId,
      kind: 'PORTAL',
      email: account?.loginEmail ?? 'unknown',
      name: null,
      roleId: null,
      portalType: humanize(account?.subjectType ?? 'portal'),
      userId: null,
      invitedByUserId: invite.invitedByUserId,
      sentAt: invite.sentAt,
      expiresAt: invite.expiresAt,
      acceptedAt: invite.status === 'ACCEPTED' ? invite.acceptedAt : null,
      status: (INVITATION_STATUS_SET.has(invite.status) ? invite.status : 'SENT') as InvitationStatus,
    }
  })

  return [...team, ...portal]
}

/** The Team Admin of a tenant, who sent the invitations that have no sender of their own. */
function invitedBy(tenantId: string): string {
  return (
    userRecords.find((u) => u.tenantId === tenantId && u.roleId === 'role_team_admin')?.id ??
    userRecords.find((u) => u.tenantId === tenantId)?.id ??
    ''
  )
}

export function buildRoles(): TeamRole[] {
  return roleRecords
    .filter((role) => ASSIGNABLE_TIERS.has(role.tier))
    .map((role) => ({
      id: role.id,
      name: role.name,
      description: role.recordLimitation ?? '',
      tier: role.tier,
      // A role that belongs to no organization ships with the product, whatever the sample record says.
      isPreset: role.isPreset || role.tenantId === null,
      tenantId: role.tenantId,
      clonedFromRoleId: role.clonedFromRoleId,
      verticals: role.verticals.map(verticalToCrm).filter((crm): crm is CrmModule => crm !== null),
      createdAt: role.createdAt,
    }))
}

export function buildGrants(): RoleGrant[] {
  const keyById = new Map(permissionCatalog.map((p) => [p.id, p.key]))
  return rolePermissions.flatMap((row) => {
    const permissionKey = keyById.get(row.permissionId)
    if (!permissionKey) return []
    return [
      {
        roleId: row.roleId,
        permissionKey,
        effect: row.effect === 'DENY' ? ('DENY' as const) : ('ALLOW' as const),
        dataScope: row.dataScope,
      },
    ]
  })
}

export function buildSeats(): SeatPool[] {
  return seatAllocations.map((seat) => ({
    id: seat.id,
    tenantId: seat.tenantId,
    licenseType: seat.licenseType === 'REALTOR' ? 'REALTOR' : 'MORTGAGE',
    purchased: seat.seatsPurchased,
    assignedUserIds: [...seat.assignedUserIds],
  }))
}

// ---------------------------------------------------------------------------------------------------------------------
// Names and labels

export const fullName = (user: Pick<TeamUser, 'firstName' | 'lastName'>) =>
  `${user.firstName} ${user.lastName}`.trim()

export const userInitials = (user: Pick<TeamUser, 'firstName' | 'lastName'>) => initials(fullName(user))

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: 'Active',
  INVITED: 'Invited',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
}

export const TEAM_TYPE_LABEL: Record<TeamType, string> = {
  BRANCH: 'Branch',
  DEPARTMENT: 'Department',
  TEAM: 'Team',
  SUB_TEAM: 'Sub-team',
}

export const LICENSE_LABEL: Record<LicenseType, string> = {
  MORTGAGE: 'Mortgage CRM',
  REALTOR: 'Realtor CRM',
  BOTH: 'Both CRMs',
}

export const CRM_LICENSE: Record<CrmModule, 'MORTGAGE' | 'REALTOR'> = {
  mortgage: 'MORTGAGE',
  realtor: 'REALTOR',
}

/** The seat pools a licence takes a seat in: one for a single CRM, both for `BOTH`. */
export const poolTypesFor = (license: LicenseType): Array<'MORTGAGE' | 'REALTOR'> =>
  license === 'BOTH' ? ['MORTGAGE', 'REALTOR'] : [license]

/** The licences an organization can give, from the CRMs it has on: a single CRM, or both when it has both. */
export function licenseOptions(crms: readonly CrmModule[]): LicenseType[] {
  const single = crms.map((crm) => CRM_LICENSE[crm])
  return single.length > 1 ? [...single, 'BOTH'] : single
}

/** The next free id with a prefix and a three-digit number, such as `team_013` after `team_012`. */
export function nextId(prefix: string, existing: readonly { id: string }[]): string {
  const highest = existing.reduce((max, item) => {
    if (!item.id.startsWith(`${prefix}_`)) return max
    const n = Number(item.id.slice(prefix.length + 1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}_${String(highest + 1).padStart(3, '0')}`
}

export const emailTaken = (
  users: readonly Pick<TeamUser, 'id' | 'email'>[],
  email: string,
  exceptUserId?: string,
): boolean => {
  const wanted = email.trim().toLowerCase()
  return users.some((user) => user.id !== exceptUserId && user.email.toLowerCase() === wanted)
}

// ---------------------------------------------------------------------------------------------------------------------
// Seats

export interface SeatSummary {
  licenseType: 'MORTGAGE' | 'REALTOR'
  purchased: number
  used: number
  available: number
}

/** The seats of an organization, one entry per CRM it bought seats for. A deactivated user holds no seat. */
export function seatSummaries(
  seats: readonly SeatPool[],
  users: readonly TeamUser[],
  tenantId: string,
): SeatSummary[] {
  const live = new Set(
    users.filter((u) => u.tenantId === tenantId && u.status !== 'DEACTIVATED').map((u) => u.id),
  )
  return seats
    .filter((pool) => pool.tenantId === tenantId)
    .map((pool) => {
      const used = pool.assignedUserIds.filter((id) => live.has(id)).length
      return {
        licenseType: pool.licenseType,
        purchased: pool.purchased,
        used,
        available: Math.max(0, pool.purchased - used),
      }
    })
}

/** Whether every pool a licence needs has a free seat. */
export function hasFreeSeat(
  seats: readonly SeatPool[],
  users: readonly TeamUser[],
  tenantId: string,
  license: LicenseType,
): boolean {
  const summaries = seatSummaries(seats, users, tenantId)
  return poolTypesFor(license).every(
    (type) => (summaries.find((s) => s.licenseType === type)?.available ?? 0) > 0,
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Teams

export interface TeamNode {
  team: TeamUnit
  depth: number
  children: TeamNode[]
}

/** Teams as a tree. A team whose parent is not in the list (another CRM, or removed) is shown at the top. */
export function buildTeamTree(teams: readonly TeamUnit[]): TeamNode[] {
  const ids = new Set(teams.map((t) => t.id))
  const byParent = new Map<string | null, TeamUnit[]>()
  for (const team of teams) {
    const parent = team.parentTeamId && ids.has(team.parentTeamId) ? team.parentTeamId : null
    byParent.set(parent, [...(byParent.get(parent) ?? []), team])
  }
  const grow = (parent: string | null, depth: number): TeamNode[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((team) => ({ team, depth, children: grow(team.id, depth + 1) }))
  return grow(null, 0)
}

/** A team and everything under it. */
export function descendantIds(teams: readonly TeamUnit[], teamId: string): Set<string> {
  const found = new Set<string>([teamId])
  let grew = true
  while (grew) {
    grew = false
    for (const team of teams) {
      if (team.parentTeamId && found.has(team.parentTeamId) && !found.has(team.id)) {
        found.add(team.id)
        grew = true
      }
    }
  }
  return found
}

/** The teams a team can sit under: not itself or anything beneath it, so the hierarchy cannot loop. */
export function parentCandidates(teams: readonly TeamUnit[], teamId: string | null): TeamUnit[] {
  const blocked = teamId ? descendantIds(teams, teamId) : new Set<string>()
  return teams.filter((t) => !blocked.has(t.id) && t.status === 'ACTIVE')
}

export const nameOfTeam = (teams: readonly { id: string; name: string }[], id: string | null) =>
  teams.find((t) => t.id === id)?.name ?? 'No team'

export const membersOf = (memberships: readonly Membership[], teamId: string) =>
  memberships.filter((m) => m.teamId === teamId)

export const nameTaken = (items: readonly { id: string; name: string }[], name: string, exceptId?: string) =>
  items.some((item) => item.id !== exceptId && item.name.trim().toLowerCase() === name.trim().toLowerCase())

// ---------------------------------------------------------------------------------------------------------------------
// Invitations

/** An open invitation past its end date reads as expired, whatever was stored. */
export function invitationStatus(invitation: Invitation, now = MOCK_NOW): InvitationStatus {
  if (invitation.status === 'SENT' && invitation.expiresAt && Date.parse(invitation.expiresAt) < now) {
    return 'EXPIRED'
  }
  return invitation.status
}

export const INVITATION_STATUS_LABEL: Record<InvitationStatus, string> = {
  SENT: 'Pending',
  ACCEPTED: 'Accepted',
  EXPIRED: 'Expired',
  REVOKED: 'Revoked',
}

export const expiryFrom = (sentAtMs: number) => new Date(sentAtMs + INVITATION_DAYS * DAY).toISOString()

/** The chain a team sits in, from the top: "BluePeak HQ / Lending Team East". Null when there is no such team. */
export function teamPathOf(teams: readonly TeamUnit[], teamId: string | null): string | null {
  const names: string[] = []
  const seen = new Set<string>()
  let current = teams.find((t) => t.id === teamId)
  // `seen` stops a corrupt parent loop from running for ever.
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    names.unshift(current.name)
    current = teams.find((t) => t.id === current?.parentTeamId)
  }
  return names.length === 0 ? null : names.join(' / ')
}
