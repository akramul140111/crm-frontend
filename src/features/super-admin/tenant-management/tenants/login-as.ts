import { crmsOfLicense, roleName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import type { LoginAsSession } from '@/mocks/platform-control/types'
import type { Tenant, TenantStatus } from '@/mocks/tenant-management/types'
import { users } from '@/mocks/modules/users-roles-permissions'

/** A tenant user a Super Admin can log in as. */
export interface LoginAsTarget {
  id: string
  name: string
  /** What the person is: their role, or "Tenant contact" when the tenant has no user record yet. */
  roleLabel: string
}

/** The shortest reason a Super Admin must give: the sessions are audited and need to say why. */
export const MIN_REASON_LENGTH = 10
export const MAX_REASON_LENGTH = 200

/**
 * A Super Admin can log in as a tenant that is working: active or on a trial. A suspended tenant is locked and a
 * cancelled one has left, so there is nothing to look at as the tenant.
 */
export const LOGIN_AS_STATUSES: readonly TenantStatus[] = ['ACTIVE', 'TRIAL']

export const canLoginAs = (tenant: Pick<Tenant, 'status'>) => LOGIN_AS_STATUSES.includes(tenant.status)

/** Why a tenant cannot be logged into, or null. */
export function loginAsProblem(tenant: Pick<Tenant, 'status' | 'name'>): string | null {
  if (canLoginAs(tenant)) return null
  return tenant.status === 'SUSPENDED'
    ? `${tenant.name} is suspended. Reactivate it before logging in as the tenant.`
    : `${tenant.name} is cancelled, so there is no account to log in to.`
}

/**
 * The people of a tenant that a Super Admin can log in as: its active users of this CRM. A tenant with no user
 * record yet (a new one) can be entered as its contact person.
 */
export function loginAsTargets(tenant: Tenant, crm: CrmModule): LoginAsTarget[] {
  const people = users
    .filter(
      (u) => u.tenantId === tenant.id && u.status === 'ACTIVE' && crmsOfLicense(u.licenseType).includes(crm),
    )
    .map((u) => ({ id: u.id, name: u.fullName, roleLabel: roleName(u.roleId) }))
  if (people.length > 0) return people
  return [
    { id: `${tenant.id}_contact`, name: tenant.contactName || tenant.name, roleLabel: 'Tenant contact' },
  ]
}

/** The next free id of a session started here, counting on from the sessions that exist. */
export function nextLoginAsId(crm: CrmModule, existingIds: readonly string[]): string {
  const prefix = `login_as_${crm[0]}_`
  const highest = existingIds.reduce((max, id) => {
    if (!id.startsWith(prefix)) return max
    const n = Number(id.slice(prefix.length))
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}${highest + 1}`
}

/** The Login As session that logging in as a tenant user starts. It is a record only: nobody is really signed in. */
export function startedSession(input: {
  crm: CrmModule
  existingIds: readonly string[]
  adminUserId: string
  tenant: Tenant
  target: LoginAsTarget
  reason: string
  at: string
}): LoginAsSession {
  const { crm, existingIds, adminUserId, tenant, target, reason, at } = input
  return {
    id: nextLoginAsId(crm, existingIds),
    crm,
    adminUserId,
    targetUserId: target.id,
    targetName: target.name,
    targetTenantId: tenant.id,
    supportTicketId: null,
    reason: reason.trim(),
    startedAt: at,
    endedAt: null,
    status: 'ACTIVE',
    ipAddress: '192.0.2.1',
    actionsPerformed: 0,
    endedByUserId: null,
  }
}
