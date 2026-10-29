import roles from '@/mocks/04-users-roles-permissions/roles.json'
import users from '@/mocks/04-users-roles-permissions/users.json'
import { appRoleFor, type AppRole } from '@/lib/auth/roles'

/** Name of the httpOnly cookie that holds the signed-in mock user's id. Mock auth only; the real BFF replaces it. */
export const SESSION_COOKIE = 'cliq_mock_session'

/** The signed-in user as the browser may see them. Never includes credentials. */
export interface SessionUser {
  id: string
  fullName: string
  email: string
  roleId: string
  roleName: string
  /** Job title from the user record, e.g. "Platform Owner". */
  title: string | null
  role: AppRole
  tenantId: string | null
  resellerId: string | null
}

const roleNameById = new Map(roles.map((r) => [r.id, r.name]))

/** A user who may hold a session: active, and in a role that has a dashboard. */
export function getSessionUser(userId: string | null | undefined): SessionUser | null {
  const user = userId ? users.find((u) => u.id === userId) : undefined
  if (!user || user.status !== 'ACTIVE') return null
  const role = appRoleFor(user.roleId)
  if (!role) return null
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    roleId: user.roleId,
    roleName: roleNameById.get(user.roleId) ?? user.roleId,
    title: user.title ?? null,
    role,
    tenantId: user.tenantId,
    resellerId: user.resellerId,
  }
}
