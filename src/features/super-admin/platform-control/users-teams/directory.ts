import { tenants } from '@/mocks/modules/tenant-management'
import { roles, teamMemberships, teams, users } from '@/mocks/modules/users-roles-permissions'
import {
  crmsOfLicense,
  crmsOfTenant,
  tenantRecord,
  verticalToCrm,
} from '@/features/super-admin/platform-control/shared/lookups'
import type {
  PlatformTeam,
  PlatformUser,
  TeamType,
  UserStatus,
} from '@/features/super-admin/platform-control/users-teams/types'
import type { CrmModule } from '@/lib/crm-module'

const USER_STATUS_SET = new Set<string>(['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED'])

/** The generated users as Platform Users rows. Their CRM access comes from the license type. */
export function buildPlatformUsers(): PlatformUser[] {
  return users.map((user) => ({
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    title: user.title,
    roleId: user.roleId,
    tenantId: user.tenantId,
    primaryTeamId: user.primaryTeamId,
    crms: crmsOfLicense(user.licenseType),
    status: (USER_STATUS_SET.has(user.status) ? user.status : 'ACTIVE') as UserStatus,
    mfaEnabled: user.mfaEnabled,
    timezone: user.timezone,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  }))
}

/**
 * The generated teams as Platform Teams rows. Members come from the membership records, so the count is
 * the real number of people in the team (a few teams declare a smaller `memberCount`). A team of a
 * suspended tenant starts inactive.
 */
export function buildPlatformTeams(): PlatformTeam[] {
  return teams.map((team) => {
    const memberIds = teamMemberships.filter((m) => m.teamId === team.id).map((m) => m.userId)
    if (!memberIds.includes(team.managerUserId)) memberIds.unshift(team.managerUserId)
    return {
      id: team.id,
      name: team.name,
      tenantId: team.tenantId,
      teamType: team.teamType as TeamType,
      crm: verticalToCrm(team.vertical) ?? 'mortgage',
      managerUserId: team.managerUserId,
      memberIds,
      status: tenantRecord(team.tenantId)?.status === 'SUSPENDED' ? 'INACTIVE' : 'ACTIVE',
      createdAt: team.createdAt,
    }
  })
}

/** The next free team id, such as `team_013` after `team_012`. */
export function nextTeamId(existing: readonly { id: string }[]): string {
  const highest = existing.reduce((max, team) => Math.max(max, Number(team.id.replace(/\D/g, '')) || 0), 0)
  return `team_${String(highest + 1).padStart(3, '0')}`
}

/** Roles that can be given to a platform or tenant user. Portal roles (borrower, buyer, ...) are not for staff. */
export const assignableRoles = roles.filter((role) => role.tier !== 'EXTERNAL')

/** The tenants a team can be created in. */
export const teamTenants = tenants

/** The CRMs a user of this tenant can be given. Platform staff (no tenant) can have both. */
export const crmsAvailableTo = (tenantId: string | null): CrmModule[] => crmsOfTenant(tenantId)

/** Whether another user already has this email, ignoring case and the user being edited. */
export function emailTaken(all: readonly PlatformUser[], email: string, exceptUserId?: string): boolean {
  const wanted = email.trim().toLowerCase()
  return all.some((user) => user.id !== exceptUserId && user.email.toLowerCase() === wanted)
}

/** The users who can lead a team of a tenant: active users of that tenant. */
export function teamManagerCandidates(all: readonly PlatformUser[], tenantId: string): PlatformUser[] {
  return all.filter((user) => user.tenantId === tenantId && user.status !== 'DEACTIVATED')
}
