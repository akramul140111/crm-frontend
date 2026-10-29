import type { CrmModule } from '@/lib/crm-module'
import { mortgageApplications } from '@/mocks/tenant-management/mortgage-applications'
import { mortgageTenants } from '@/mocks/tenant-management/mortgage-tenants'
import { realtorApplications } from '@/mocks/tenant-management/realtor-applications'
import { realtorTenants } from '@/mocks/tenant-management/realtor-tenants'
import type { Tenant, TenantApplication } from '@/mocks/tenant-management/types'

/** Everything the Tenants pages keep for one CRM product. */
export interface CrmTenantData {
  tenants: Tenant[]
  applications: TenantApplication[]
}

/** A deep copy, so a store never shares a record with another store or product. */
const copy = <T extends object>(rows: readonly T[]): T[] => rows.map((row) => structuredClone(row))

/** A fresh copy of one product's tenants and applications. */
export function initialCrmTenantData(crm: CrmModule): CrmTenantData {
  return crm === 'mortgage'
    ? { tenants: copy(mortgageTenants), applications: copy(mortgageApplications) }
    : { tenants: copy(realtorTenants), applications: copy(realtorApplications) }
}
