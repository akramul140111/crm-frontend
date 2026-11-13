import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type { GrantEffect, RoleGrant, StoredGrant, TeamRole } from '@/features/team-admin/people/types'
import { permissions as permissionCatalog } from '@/mocks/modules/users-roles-permissions'

export type Permission = (typeof permissionCatalog)[number]

/** The four actions every row of the matrix shows. The others (approve, export, assign and so on) go in "More". */
export const CRUD_ACTIONS = ['CREATE', 'READ', 'UPDATE', 'DELETE'] as const
export type CrudAction = (typeof CRUD_ACTIONS)[number]

export const CRUD_LABEL: Record<CrudAction, string> = {
  CREATE: 'Create',
  READ: 'View',
  UPDATE: 'Change',
  DELETE: 'Delete',
}

/** What a role has on one permission. A restriction wins over an allowance. */
export type CellState = 'NONE' | GrantEffect

export const CELL_LABEL: Record<CellState, string> = {
  NONE: 'Not allowed',
  ALLOW: 'Allowed',
  DENY: 'Restricted',
}

/** None, then allowed, then restricted, then back to none. */
export const nextCell = (state: CellState): CellState =>
  state === 'NONE' ? 'ALLOW' : state === 'ALLOW' ? 'DENY' : 'NONE'

export const grantEffect = (state: CellState): GrantEffect | null => (state === 'NONE' ? null : state)

/** How far a permission reaches. Each is a scope the sample role-permission data uses for an organization's staff. */
export const DATA_SCOPES = [
  { value: 'TENANT', label: 'Whole organization', hint: 'Every record of the account' },
  { value: 'TEAM', label: 'Their team', hint: 'Records of the teams they belong to' },
  { value: 'ASSIGNED', label: 'Assigned to them', hint: 'Records they are assigned' },
  { value: 'OWN', label: 'Their own', hint: 'Records they created' },
] as const

export const dataScopeLabel = (scope: string | null) =>
  DATA_SCOPES.find((s) => s.value === scope)?.label ?? (scope ? humanize(scope) : 'Not set')

export function cellState(grants: readonly RoleGrant[], roleId: string, permissionKey: string): CellState {
  const found = grants.filter((g) => g.roleId === roleId && g.permissionKey === permissionKey)
  if (found.some((g) => g.effect === 'DENY')) return 'DENY'
  return found.some((g) => g.effect === 'ALLOW') ? 'ALLOW' : 'NONE'
}

/** The keys a role is allowed: allowed and not restricted. */
export function allowedKeys(grants: readonly RoleGrant[], roleId: string): Set<string> {
  const allowed = new Set<string>()
  const denied = new Set<string>()
  for (const grant of grants) {
    if (grant.roleId !== roleId) continue
    ;(grant.effect === 'DENY' ? denied : allowed).add(grant.permissionKey)
  }
  for (const key of denied) allowed.delete(key)
  return allowed
}

export function restrictedKeys(grants: readonly RoleGrant[], roleId: string): Set<string> {
  return new Set(grants.filter((g) => g.roleId === roleId && g.effect === 'DENY').map((g) => g.permissionKey))
}

/** The most common data scope among a role's allowed permissions, to show how wide the role reaches. */
export function mainScope(grants: readonly RoleGrant[], roleId: string): string | null {
  const counts = new Map<string, number>()
  for (const grant of grants) {
    if (grant.roleId === roleId && grant.effect === 'ALLOW' && grant.dataScope) {
      counts.set(grant.dataScope, (counts.get(grant.dataScope) ?? 0) + 1)
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export interface MatrixRow {
  resource: string
  label: string
  module: string
  /** Permission by action, for the four CRUD actions and the rest. */
  byAction: Map<string, Permission>
  /** The actions beyond create, view, change and delete. */
  more: Permission[]
}

export interface MatrixGroup {
  module: string
  label: string
  rows: MatrixRow[]
}

const MODULE_LABEL: Record<string, string> = {
  IAM: 'Users and roles',
  LEADS: 'Leads',
  MORTGAGE: 'Mortgage',
  REALTOR: 'Realtor',
  UNDERWRITING: 'Underwriting',
  LENDERS: 'Lenders',
  PARTNERS: 'Partners',
  COMMUNICATION: 'Communication',
  TASKS: 'Tasks',
  PIPELINE: 'Pipelines',
  REPORTING: 'Reports',
  COMPLIANCE: 'Compliance',
  HR: 'HR and attendance',
  BILLING: 'Billing',
  MARKETING: 'Marketing',
  SUPPORT: 'Support',
  AI: 'AI',
  PORTAL: 'Customer portal',
  TENANT: 'Organization',
  FINANCIAL_GOVERNANCE: 'Financial governance',
  PLATFORM: 'Platform',
  WHITE_LABEL: 'White label',
}

/** The areas a Team Admin reaches for first come first in the matrix; the rest follow in alphabetical order. */
const MODULE_ORDER = [
  'IAM',
  'LEADS',
  'MORTGAGE',
  'REALTOR',
  'TASKS',
  'COMMUNICATION',
  'PIPELINE',
  'UNDERWRITING',
  'LENDERS',
  'PARTNERS',
]
const moduleRank = (module: string) => {
  const index = MODULE_ORDER.indexOf(module)
  return index === -1 ? MODULE_ORDER.length : index
}

export const moduleLabel = (module: string) => MODULE_LABEL[module] ?? humanize(module)

/**
 * The permissions a role can be given, grouped for the matrix. A Team Admin can give only what their own role holds
 * (`grantable`), and never a portal permission, which belongs to customers. Permissions the role already has are
 * listed too, so a preset role shows everything it does. The other permissions of a listed resource are included so the
 * matrix can show them as locked.
 */
export function buildMatrix(options: {
  catalog?: readonly Permission[]
  grantable: ReadonlySet<string>
  held: ReadonlySet<string>
}): MatrixGroup[] {
  const { catalog = permissionCatalog, grantable, held } = options
  // A resource is listed when the role has something on it, or the Team Admin can give something on it.
  const listedResources = new Set(
    catalog
      .filter((p) => held.has(p.key) || (grantable.has(p.key) && !p.isPortalPermission))
      .map((p) => p.resource),
  )
  const rows = new Map<string, MatrixRow>()
  for (const permission of catalog) {
    if (!listedResources.has(permission.resource)) continue
    // The rest of a listed resource is shown too, as locked squares, so the row reads as a whole.
    if (permission.isPortalPermission && !held.has(permission.key)) continue
    let row = rows.get(permission.resource)
    if (!row) {
      row = {
        resource: permission.resource,
        label: humanize(permission.resource),
        module: permission.module,
        byAction: new Map(),
        more: [],
      }
      rows.set(permission.resource, row)
    }
    row.byAction.set(permission.action, permission)
    if (!(CRUD_ACTIONS as readonly string[]).includes(permission.action)) row.more.push(permission)
  }

  const groups = new Map<string, MatrixGroup>()
  for (const row of rows.values()) {
    const group = groups.get(row.module) ?? { module: row.module, label: moduleLabel(row.module), rows: [] }
    group.rows.push(row)
    groups.set(row.module, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, rows: group.rows.sort((a, b) => a.label.localeCompare(b.label)) }))

    .sort((a, b) => moduleRank(a.module) - moduleRank(b.module) || a.label.localeCompare(b.label))
}

/** A short sentence for one permission, such as "Change lead". */
export function permissionLabel(permission: Pick<Permission, 'action' | 'resource'>): string {
  const action = (CRUD_LABEL as Record<string, string>)[permission.action] ?? humanize(permission.action)
  return `${action} ${humanize(permission.resource).toLowerCase()}`
}

export const nameOfRole = (roles: readonly TeamRole[], roleId: string) =>
  roles.find((role) => role.id === roleId)?.name ?? 'Unknown role'

/** The roles of an organization: the preset roles of the product and the ones it made itself. */
export const rolesOfTenant = (roles: readonly TeamRole[], tenantId: string | null): TeamRole[] =>
  roles.filter((role) => role.tenantId === null || role.tenantId === tenantId)

/**
 * A role the Team Admin may change the permissions of: one this organization made, or a preset, which the organization
 * changes for itself while the platform's original stays as it is. A role of another organization is never editable.
 */
export const isEditableRole = (role: TeamRole, tenantId: string | null) =>
  role.isPreset ? role.tenantId === null : role.tenantId !== null && role.tenantId === tenantId

/** The permissions of the roles for one organization: the platform's, with that organization's own changes put over them. */
export function effectiveGrants(stored: readonly StoredGrant[], tenantId: string | null): RoleGrant[] {
  const changed = new Set(
    stored.filter((g) => g.tenantId && g.tenantId === tenantId).map((g) => `${g.roleId}|${g.permissionKey}`),
  )
  const out: RoleGrant[] = []
  for (const g of stored) {
    if (g.tenantId) {
      if (g.tenantId !== tenantId || g.effect === 'NONE') continue
    } else if (changed.has(`${g.roleId}|${g.permissionKey}`)) {
      continue
    }
    out.push({
      roleId: g.roleId,
      permissionKey: g.permissionKey,
      effect: g.effect as GrantEffect,
      dataScope: g.dataScope,
    })
  }
  return out
}

/** Whether an organization has changed a preset role from what the platform gives. */
export const isCustomized = (stored: readonly StoredGrant[], roleId: string, tenantId: string | null) =>
  tenantId !== null && stored.some((g) => g.roleId === roleId && g.tenantId === tenantId)

export interface PermissionSummaryRow {
  resource: string
  label: string
  /** What the role may do on the resource, such as "View" and "Change". */
  allowed: string[]
  restricted: string[]
}

export interface PermissionSummaryGroup {
  module: string
  label: string
  rows: PermissionSummaryRow[]
}

const actionLabel = (action: string) => (CRUD_LABEL as Record<string, string>)[action] ?? humanize(action)
const actionOrder = (action: string) => {
  const index = (CRUD_ACTIONS as readonly string[]).indexOf(action)
  return index === -1 ? CRUD_ACTIONS.length : index
}

/**
 * What a role can and cannot do, resource by resource and grouped by area, for reading rather than editing. A resource
 * appears only if the role has something allowed or restricted on it.
 */
export function describeRolePermissions(
  grants: readonly RoleGrant[],
  roleId: string,
  catalog: readonly Permission[] = permissionCatalog,
): PermissionSummaryGroup[] {
  const allowed = allowedKeys(grants, roleId)
  const restricted = restrictedKeys(grants, roleId)
  const rows = new Map<string, PermissionSummaryRow & { module: string; sort: Permission[] }>()
  for (const permission of catalog) {
    const isAllowed = allowed.has(permission.key)
    const isRestricted = restricted.has(permission.key)
    if (!isAllowed && !isRestricted) continue
    let row = rows.get(permission.resource)
    if (!row) {
      row = {
        resource: permission.resource,
        label: humanize(permission.resource),
        module: permission.module,
        allowed: [],
        restricted: [],
        sort: [],
      }
      rows.set(permission.resource, row)
    }
    row.sort.push(permission)
  }
  const groups = new Map<string, PermissionSummaryGroup>()
  for (const row of rows.values()) {
    const ordered = row.sort.sort(
      (a, b) => actionOrder(a.action) - actionOrder(b.action) || a.action.localeCompare(b.action),
    )
    const summary: PermissionSummaryRow = {
      resource: row.resource,
      label: row.label,
      allowed: ordered
        .filter((p) => allowed.has(p.key) && !restricted.has(p.key))
        .map((p) => actionLabel(p.action)),
      restricted: ordered.filter((p) => restricted.has(p.key)).map((p) => actionLabel(p.action)),
    }
    const group = groups.get(row.module) ?? { module: row.module, label: moduleLabel(row.module), rows: [] }
    group.rows.push(summary)
    groups.set(row.module, group)
  }
  return [...groups.values()]
    .map((g) => ({ ...g, rows: g.rows.sort((a, b) => a.label.localeCompare(b.label)) }))
    .sort((a, b) => moduleRank(a.module) - moduleRank(b.module) || a.label.localeCompare(b.label))
}
