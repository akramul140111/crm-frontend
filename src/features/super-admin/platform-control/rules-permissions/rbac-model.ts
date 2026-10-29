import type { CrmModule } from '@/lib/crm-module'
import {
  RBAC_SCOPES,
  isExternalRole,
  rbacPermissions,
  type RbacPermission,
  type RbacRole,
  type RbacScope,
} from '@/mocks/platform-control/rbac-matrix'

/** A permission group belongs to one CRM, or is shared by both. */
export type GroupScope = 'SHARED' | CrmModule

/** Groups that belong to one CRM. Every other group is shared by both. */
const GROUP_CRM: Record<string, CrmModule> = {
  Loans: 'mortgage',
  Conditions: 'mortgage',
  Lenders: 'mortgage',
  Realtor: 'realtor',
}

export const groupScope = (group: string): GroupScope => GROUP_CRM[group] ?? 'SHARED'

/** A group is shown in a CRM's view when it is shared or belongs to that CRM. */
export const groupInCrm = (group: string, crm: CrmModule): boolean => {
  const scope = groupScope(group)
  return scope === 'SHARED' || scope === crm
}

export interface PermissionGroup {
  group: string
  scope: GroupScope
  permissions: RbacPermission[]
  /** Permissions that are denied to every role. */
  deniedCount: number
}

/** The permission groups in the order of the matrix. */
export const permissionGroups: readonly PermissionGroup[] = rbacPermissions.reduce<PermissionGroup[]>(
  (groups, permission) => {
    let entry = groups.find((g) => g.group === permission.group)
    if (!entry) {
      entry = {
        group: permission.group,
        scope: groupScope(permission.group),
        permissions: [],
        deniedCount: 0,
      }
      groups.push(entry)
    }
    entry.permissions.push(permission)
    if (permission.permanentlyDenied) entry.deniedCount += 1
    return groups
  },
  [],
)

/** The roles in the order of the matrix columns: the 19 of the PDF, then the custom roles in the order added. */
type Roles = readonly Pick<RbacRole, 'code'>[]

const roleIndex = (roles: Roles, roleCode: string) => roles.findIndex((role) => role.code === roleCode)

/** The matrix as it is now: a string of one scope per role for each permission key. */
export type Matrix = Readonly<Record<string, string>>

export const seedMatrix = (): Record<string, string> =>
  Object.fromEntries(rbacPermissions.map((permission) => [permission.key, permission.cells]))

export function scopeAt(
  matrix: Matrix,
  permissionKey: string,
  roleCode: string,
  roles: Roles,
): RbacScope | null {
  const index = roleIndex(roles, roleCode)
  const cell = index < 0 ? undefined : matrix[permissionKey]?.[index]
  return cell && cell !== '.' ? (cell as RbacScope) : null
}

/** The scopes a role may be given on a permission. None for a permission that is denied to everyone. */
export function allowedScopes(role: RbacRole, permission: RbacPermission): RbacScope[] {
  if (permission.permanentlyDenied) return []
  if (role.code === 'SA') return ['A']
  if (isExternalRole(role)) return ['L', 'S']
  return RBAC_SCOPES.filter((scope) => scope !== 'A')
}

export interface PermissionChange {
  permissionKey: string
  roleCode: string
  /** `null` removes access. */
  scope: RbacScope | null
}

export const pendingKey = (permissionKey: string, roleCode: string) => `${permissionKey}|${roleCode}`

/** Staged changes as a list, leaving out any that would not change what is allowed now. */
export function pendingChanges(
  pending: Readonly<Record<string, RbacScope | null>>,
  matrix: Matrix,
  roles: Roles,
): PermissionChange[] {
  return Object.entries(pending).flatMap(([key, scope]) => {
    const [permissionKey, roleCode] = key.split('|')
    return scopeAt(matrix, permissionKey, roleCode, roles) === scope
      ? []
      : [{ permissionKey, roleCode, scope }]
  })
}

/** The cells string of a permission with one role's scope replaced. */
export function withScope(cells: string, roleCode: string, scope: RbacScope | null, roles: Roles): string {
  const index = roleIndex(roles, roleCode)
  if (index < 0) return cells
  return cells.slice(0, index) + (scope ?? '.') + cells.slice(index + 1)
}

export interface RoleSummary {
  total: number
  byScope: Record<RbacScope, number>
  /** How many permissions the role holds in each group. */
  byGroup: Array<{ group: string; count: number }>
}

export function summarizeRole(roleCode: string, matrix: Matrix, roles: Roles): RoleSummary {
  const byScope = Object.fromEntries(RBAC_SCOPES.map((scope) => [scope, 0])) as Record<RbacScope, number>
  const byGroup: RoleSummary['byGroup'] = []
  let total = 0
  for (const group of permissionGroups) {
    let count = 0
    for (const permission of group.permissions) {
      const scope = scopeAt(matrix, permission.key, roleCode, roles)
      if (!scope) continue
      count += 1
      byScope[scope] += 1
    }
    total += count
    if (count > 0) byGroup.push({ group: group.group, count })
  }
  return { total, byScope, byGroup }
}

/** The generated user role each matrix role stands for, so users can be counted. Roles with no entry have no users. */
export const USER_ROLE_ID: Record<string, string> = {
  SA: 'role_super_admin',
  WLA: 'role_white_label_admin',
  TA: 'role_team_admin',
  BM: 'role_branch_manager',
  LO: 'role_loan_officer',
  LOA: 'role_assistant_lo',
  PROC: 'role_loan_processor',
  UW: 'role_underwriter',
  AGT: 'role_realtor',
  ASST: 'role_assistant',
  PART: 'role_referral_partner',
  BORR: 'role_borrower',
  BUY: 'role_buyer',
  SELL: 'role_seller',
}

/** Notes the PDF makes about a role. */
export function roleNote(role: RbacRole): string | null {
  if (role.code === 'COMP') return 'A proposed role: see open question 5 in the Roles document.'
  if (isExternalRole(role)) {
    return 'External user on a separate auth boundary. Its scope is always L or S, never T, B or A.'
  }
  if (role.code === 'SA') return 'The only role that holds scope A, across every tenant.'
  return null
}
