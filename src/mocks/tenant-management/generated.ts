/**
 * Tenant records of the tenants in the generated data (`03-tenant-management/`), read for one CRM. The status,
 * plan, seats, onboarding, reseller and dates are the generated ones; the contact is the tenant's account
 * admin (`role_team_admin`). A tenant that has both products is read once for each, as two separate records.
 */
import type { CrmModule } from '@/lib/crm-module'
import { modules } from '@/mocks/modules/platform-administration'
import {
  tenantModuleActivations,
  tenantOnboarding,
  tenants as generatedTenants,
} from '@/mocks/modules/tenant-management'
import { users } from '@/mocks/modules/users-roles-permissions'
import type { BusinessType, OnboardingStatus, Tenant, TenantStatus } from '@/mocks/tenant-management/types'

const moduleName = (id: string) => modules.find((m) => m.id === id)?.name ?? id

/** The id of the plan of a CRM that is based on a generated plan (the same rule the Plans page uses). */
export const planIdFor = (crm: CrmModule, generatedPlanId: string) => `${crm}_${generatedPlanId}`

export function tenantFromGenerated(crm: CrmModule, id: string): Tenant {
  const source = generatedTenants.find((t) => t.id === id)
  if (!source) throw new Error(`Unknown generated tenant ${id}`)
  const admin = users.find((u) => u.tenantId === id && u.roleId === 'role_team_admin')
  const onboarding = tenantOnboarding.find((o) => o.tenantId === id)
  const logins = users
    .filter((u) => u.tenantId === id && u.lastLoginAt)
    .map((u) => u.lastLoginAt as string)
    .sort()
  const activeModules = tenantModuleActivations.filter(
    (a) => a.tenantId === id && a.status === 'ACTIVE',
  ).length
  return {
    id: source.id,
    crm,
    name: source.name,
    slug: source.slug,
    contactName: admin?.fullName ?? 'Not set',
    contactEmail: admin?.email ?? '',
    contactPhone: admin?.phone ?? '',
    businessType: source.businessType as BusinessType,
    planId: planIdFor(crm, source.currentPlanId),
    resellerId: source.resellerId,
    status: source.status as TenantStatus,
    headquarters: { city: source.headquarters.city, state: source.headquarters.state },
    timezone: source.timezone,
    primaryDomain: source.primaryDomain,
    seatLimit: source.seatLimit,
    activeUserCount: source.activeUserCount,
    activeModules,
    onboardingStatus: (onboarding?.status ?? 'NOT_STARTED') as OnboardingStatus,
    onboardingPercent: onboarding?.percentComplete ?? 0,
    trialEndsAt: source.trialEndsAt,
    suspendedAt: source.suspendedAt,
    suspensionReason: source.suspensionReason,
    cancelledAt: null,
    downgradedFromPlanId: source.downgradedFromPlanId ? planIdFor(crm, source.downgradedFromPlanId) : null,
    readOnlyFeatures: source.readOnlyFeatures.map(moduleName),
    applicationId: null,
    provisionedByUserId: source.provisionedByUserId,
    createdAt: source.createdAt,
    lastActivityAt: logins.at(-1) ?? null,
    updatedAt: source.suspendedAt ?? source.createdAt,
  }
}
