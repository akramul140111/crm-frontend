import type { StaffRole, StaffTeam, StaffUser } from '@/mocks/internal-staff'

/** Whether a job role fits a team: a role belongs to one department, and so does a team. */
export const roleFitsTeam = (role: StaffRole | undefined, team: StaffTeam | undefined) =>
  role !== undefined && team !== undefined && role.department === team.department

const norm = (email: string) => email.trim().toLowerCase()

export const emailTaken = (users: readonly StaffUser[], email: string, ignoreId?: string) =>
  users.some((u) => u.id !== ignoreId && norm(u.email) === norm(email))

export const teamNameTaken = (teams: readonly StaffTeam[], name: string, ignoreId?: string) =>
  teams.some((t) => t.id !== ignoreId && t.name.trim().toLowerCase() === name.trim().toLowerCase())

export const roleNameTaken = (roles: readonly StaffRole[], name: string, ignoreId?: string) =>
  roles.some((r) => r.id !== ignoreId && r.name.trim().toLowerCase() === name.trim().toLowerCase())

const CRM_ROLE_NAMES = ['loan officer', 'realtor', 'team admin', 'white label admin', 'white label partner']

/** CRM roles belong to tenants and partners, never to the internal staff. */
export const crmRoleName = (name: string) => CRM_ROLE_NAMES.includes(name.trim().toLowerCase())

const SUPER_ADMIN = 'staff_role_super_admin'
const isLiveSuperAdmin = (u: StaffUser) => u.roleId === SUPER_ADMIN && u.status === 'ACTIVE'

/**
 * Why a change to a user is not allowed, or null. The platform must always keep one active Super Admin, and you cannot
 * suspend or deactivate your own account.
 */
export function userChangeProblem(
  users: readonly StaffUser[],
  userId: string,
  change: { status?: StaffUser['status']; roleId?: string },
  actingUserId: string,
): string | null {
  const user = users.find((u) => u.id === userId)
  if (!user) return 'This user does not exist.'
  const leaving = change.status !== undefined && change.status !== 'ACTIVE' && change.status !== 'INVITED'
  if (leaving && userId === actingUserId) return 'You cannot suspend or deactivate your own account.'
  const losingSuperAdmin =
    isLiveSuperAdmin(user) && (leaving || (change.roleId !== undefined && change.roleId !== SUPER_ADMIN))
  if (losingSuperAdmin && users.filter(isLiveSuperAdmin).length <= 1)
    return 'At least one active Super Admin must remain on the platform.'
  return null
}

/** Why a team cannot be deactivated: people who can still sign in belong to it. */
export function teamDeactivationProblem(users: readonly StaffUser[], teamId: string): string | null {
  const live = users.filter((u) => u.teamId === teamId && (u.status === 'ACTIVE' || u.status === 'INVITED'))
  return live.length > 0
    ? `${live.length} active or invited ${live.length === 1 ? 'person belongs' : 'people belong'} to this team. Move them to another team first.`
    : null
}

/** The members of a team, any status. */
export const membersOf = (users: readonly StaffUser[], teamId: string) =>
  users.filter((u) => u.teamId === teamId)

export const fullName = (u: Pick<StaffUser, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName}`
