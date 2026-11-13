import { CRM_OPTIONS } from '@/features/super-admin/crm/crm-options'
import type { CrmModule } from '@/lib/crm-module'
import { tenantModuleActivations } from '@/mocks/modules/tenant-management'
import { permissions, rolePermissions } from '@/mocks/modules/users-roles-permissions'

/** What a signed-in user may see in the sidebar: the permission keys of the role and the modules the tenant has on. */
export interface TeamAdminAccess {
  /** `resource:action` keys the role is allowed (an `ALLOW` row with no `DENY` row for the same key) */
  permissions: ReadonlySet<string>
  /** ids of the modules the tenant has switched on */
  modules: ReadonlySet<string>
  /** the CRMs the tenant has switched on (its Mortgage CRM and Realtor CRM modules), in the usual order */
  crms: readonly CrmModule[]
}

/**
 * Module activation statuses that still show a module's pages. A module in `READ_ONLY` (after a downgrade) keeps its
 * pages so the data can be read; `SUSPENDED` hides them.
 */
const VISIBLE_MODULE_STATUSES: ReadonlySet<string> = new Set(['ACTIVE', 'TRIAL', 'READ_ONLY'])

const permissionKeyById = new Map(permissions.map((p) => [p.id, p.key]))

/** The permission keys of a role for a tenant. `DENY` overrides `ALLOW`, as the role-permission data says. */
export function permissionKeysFor(roleId: string, tenantId: string | null): Set<string> {
  const allowed = new Set<string>()
  const denied = new Set<string>()
  for (const row of rolePermissions) {
    if (row.roleId !== roleId) continue
    if (row.tenantId !== null && row.tenantId !== tenantId) continue
    const key = permissionKeyById.get(row.permissionId)
    if (!key) continue
    ;(row.effect === 'DENY' ? denied : allowed).add(key)
  }
  for (const key of denied) allowed.delete(key)
  return allowed
}

/** The ids of the modules a tenant has switched on. */
export function activeModuleIdsFor(tenantId: string | null): Set<string> {
  return new Set(
    tenantModuleActivations
      .filter((a) => a.tenantId === tenantId && VISIBLE_MODULE_STATUSES.has(a.status))
      .map((a) => a.moduleId),
  )
}

/** The CRMs a tenant can open: those whose CRM module it has switched on. */
export function crmsForModules(modules: ReadonlySet<string>): CrmModule[] {
  return CRM_OPTIONS.filter((option) => modules.has(option.moduleId)).map((option) => option.value)
}

export function teamAdminAccessFor(args: { roleId: string; tenantId: string | null }): TeamAdminAccess {
  const modules = activeModuleIdsFor(args.tenantId)
  return {
    permissions: permissionKeysFor(args.roleId, args.tenantId),
    modules,
    crms: crmsForModules(modules),
  }
}

/**
 * Where a Team Admin starts after login: the dashboard of the organization's CRM, so a Mortgage Team Admin lands in
 * `/team-admin/mortgage/dashboard` and a Realtor one in `/team-admin/realtor/dashboard`. Null when the organization has
 * no CRM on.
 */
export function teamAdminStartPath(args: { tenantId: string | null }): string | null {
  const crm = crmsForModules(activeModuleIdsFor(args.tenantId))[0]
  return crm ? `/team-admin/${crm}/dashboard` : null
}
