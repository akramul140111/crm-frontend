import type { TeamRole, TeamUser, UserStatus } from '@/features/team-admin/people/types'

export const TEAM_ADMIN_ROLE_ID = 'role_team_admin'

const isLiveTeamAdmin = (user: TeamUser) => user.roleId === TEAM_ADMIN_ROLE_ID && user.status === 'ACTIVE'

/**
 * Why a change to a user is not allowed, or null. `users` are the users of one organization. Nobody can suspend or deactivate their own account, and the
 * organization must always keep one active Team Admin, or nobody could manage it any more.
 */
export function userStatusProblem(
  users: readonly TeamUser[],
  target: TeamUser,
  next: UserStatus,
  actorId: string,
): string | null {
  if (next === 'ACTIVE') return null
  if (target.id === actorId) return 'You cannot suspend or deactivate your own account.'
  const stillHasAdmin = users.some((u) => u.id !== target.id && isLiveTeamAdmin(u))
  if (isLiveTeamAdmin(target) && !stillHasAdmin) {
    return 'This is the only active Team Admin. Make someone else a Team Admin first.'
  }
  return null
}

/** Why a user cannot get a new role, or null. You cannot change your own role, and the last Team Admin keeps theirs. */
export function userRoleProblem(
  users: readonly TeamUser[],
  target: TeamUser,
  nextRoleId: string,
  actorId: string,
): string | null {
  if (nextRoleId === target.roleId) return null
  if (target.id === actorId) return 'You cannot change your own role.'
  const stillHasAdmin = users.some((u) => u.id !== target.id && isLiveTeamAdmin(u))
  if (isLiveTeamAdmin(target) && !stillHasAdmin) {
    return 'This is the only active Team Admin. Make someone else a Team Admin first.'
  }
  return null
}

/** The roles that fit the CRMs an organization has: a Realtor-only account is not offered the Loan Officer role. */
export function rolesForCrms(roles: readonly TeamRole[], crms: readonly string[]): TeamRole[] {
  return roles.filter((role) => role.verticals.some((crm) => crms.includes(crm)))
}
