import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import { mortgagePartnerApplications, realtorPartnerApplications } from '@/mocks/white-label/applications'
import { mortgagePartners, realtorPartners } from '@/mocks/white-label/partners'
import { initialPartnerPlans } from '@/mocks/white-label/plans'
import { buildRevenue } from '@/mocks/white-label/revenue'
import { mortgageSubTenants, realtorSubTenants } from '@/mocks/white-label/sub-tenants'
import type { Partner, PartnerApplication, RevenueRecord, SubTenant } from '@/mocks/white-label/types'

/** Everything the White Label Partners pages keep for one CRM product. */
export interface CrmWhiteLabelData {
  partners: Partner[]
  applications: PartnerApplication[]
  subTenants: SubTenant[]
  plans: Plan[]
  revenue: RevenueRecord[]
}

/** A deep copy, so a store never shares a record with another store or product. */
const copy = <T extends object>(rows: readonly T[]): T[] => rows.map((row) => structuredClone(row))

/** A fresh copy of one product's partners, applications, sub-tenants, plans and revenue records. */
export function initialCrmWhiteLabelData(crm: CrmModule): CrmWhiteLabelData {
  const partners = copy(crm === 'mortgage' ? mortgagePartners : realtorPartners)
  const subTenants = copy(crm === 'mortgage' ? mortgageSubTenants : realtorSubTenants)
  const plans = initialPartnerPlans(crm)
  return {
    partners,
    applications: copy(crm === 'mortgage' ? mortgagePartnerApplications : realtorPartnerApplications),
    subTenants,
    plans,
    revenue: buildRevenue(crm, partners, subTenants, plans),
  }
}
