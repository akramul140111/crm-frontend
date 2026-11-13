'use client'

import { useMemo } from 'react'
import { useTenantBilling, type TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { useAppSelector } from '@/redux/hooks'
import {
  domainsTakenBy,
  selectOrganization,
  type OrgPreferences,
  type OrgProfile,
} from '@/redux/team-admin/organization-slice'
import { tenantOnboarding, tenants, type Tenant } from '@/mocks/modules/tenant-management'

/** The organization's profile and preferences, with the account facts that sit beside them. */
export interface TenantOrganization {
  billing: TenantBilling
  /** The record the platform keeps: slug, business type, status, CRMs, seat limit, start date. */
  tenant: Tenant
  profile: OrgProfile
  preferences: OrgPreferences
  /** The domains other organizations use, so a profile cannot take one. */
  takenDomains: Set<string>
  onboarding: (typeof tenantOnboarding)[number] | null
  /** The status of a module for this organization, or null when it does not have it. */
  moduleStatus: (moduleId: string) => string | null
}

/** The profile and preferences of the signed-in organization, or null while the session loads or it has no CRM. */
export function useTenantOrganization(): TenantOrganization | null {
  const billing = useTenantBilling()
  const org = useAppSelector(selectOrganization)

  return useMemo(() => {
    if (!billing) return null
    const tenantId = billing.people.tenantId
    const tenant = tenants.find((t) => t.id === tenantId)
    const profile = org.profiles[tenantId]
    const preferences = org.preferences[tenantId]
    if (!tenant || !profile || !preferences) return null
    return {
      billing,
      tenant,
      profile,
      preferences,
      takenDomains: domainsTakenBy(org, tenantId),
      onboarding: tenantOnboarding.find((o) => o.tenantId === tenantId) ?? null,
      moduleStatus: (moduleId: string) => {
        const row = billing.moduleRows.find((m) => m.id === moduleId)
        return row && row.status !== 'OFF' ? row.status : null
      },
    }
  }, [billing, org])
}
