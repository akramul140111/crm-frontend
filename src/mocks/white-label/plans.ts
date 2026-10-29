/**
 * The plans of each CRM's white-label ecosystem, kept apart. Each CRM starts with a copy of its own plans from
 * the Commercial Management data (the platform tiers Bronze, Gold, Platinum and Enterprise, the retired Legacy
 * Starter, and the generated partner packages of Summit and HarborView) and adds a default package for each
 * sample partner. A package is a plan with a `resellerId`: it belongs to one partner and is made from a
 * platform tier, which the partner can customize. After the copy the two lists are separate: a change here is
 * not a change on the Commercial Management Plans page. Prices of the added packages are made up.
 */
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import type { Plan } from '@/mocks/commercial/types'

/** A partner's package: a copy of a platform tier with its own id, owner, name and price. */
export function partnerPackage(
  tier: Plan,
  spec: {
    id: string
    partnerId: string
    name: string
    description: string
    priceMonthly: number
    priceAnnual: number
    createdAt: string
  },
): Plan {
  return {
    ...structuredClone(tier),
    id: spec.id,
    name: spec.name,
    description: spec.description,
    priceMonthly: spec.priceMonthly,
    priceAnnual: spec.priceAnnual,
    trialDays: 30,
    status: 'ACTIVE',
    resellerId: spec.partnerId,
    createdAt: spec.createdAt,
    updatedAt: spec.createdAt,
  }
}

const tier = (plans: readonly Plan[], crm: CrmModule, name: string) => {
  const found = plans.find((p) => p.crm === crm && p.resellerId === null && p.name === name)
  if (!found) throw new Error(`No ${name} plan in the ${crm} CRM`)
  return found
}

export function initialPartnerPlans(crm: CrmModule): Plan[] {
  const base = initialCrmCommercialData(crm).plans
  const bronze = tier(base, crm, 'Bronze')
  const gold = tier(base, crm, 'Gold')
  const platinum = tier(base, crm, 'Platinum')
  const extra: Plan[] =
    crm === 'mortgage'
      ? [
          partnerPackage(gold, {
            id: 'mortgage_plan_cornerstone_standard',
            partnerId: 'partner_m_1',
            name: 'Cornerstone Standard (custom package)',
            description: 'Gold with Cornerstone’s own price, for its broker network.',
            priceMonthly: 379,
            priceAnnual: 3790,
            createdAt: '2026-03-12T14:00:00Z',
          }),
          partnerPackage(bronze, {
            id: 'mortgage_plan_atlas_starter',
            partnerId: 'partner_m_2',
            name: 'Atlas Starter (custom package)',
            description: 'Bronze with Atlas’s own price, for small lenders.',
            priceMonthly: 139,
            priceAnnual: 1390,
            createdAt: '2026-05-20T14:00:00Z',
          }),
          partnerPackage(bronze, {
            id: 'mortgage_plan_pacific_default',
            partnerId: 'partner_m_3',
            name: 'Pacific Loan Technologies Default (custom package)',
            description: 'The default package made when the partner was created: a copy of Bronze.',
            priceMonthly: bronze.priceMonthly,
            priceAnnual: bronze.priceAnnual,
            createdAt: '2026-10-09T14:00:00Z',
          }),
          partnerPackage(gold, {
            id: 'mortgage_plan_ridgeline_standard',
            partnerId: 'partner_m_4',
            name: 'Ridgeline Standard (custom package)',
            description: 'Gold for Ridgeline’s customers.',
            priceMonthly: gold.priceMonthly,
            priceAnnual: gold.priceAnnual,
            createdAt: '2026-02-03T14:00:00Z',
          }),
        ]
      : [
          partnerPackage(gold, {
            id: 'realtor_plan_homestead_standard',
            partnerId: 'partner_r_1',
            name: 'Homestead Standard (custom package)',
            description: 'Gold with Homestead’s own price, for its agencies.',
            priceMonthly: 359,
            priceAnnual: 3590,
            createdAt: '2026-04-06T14:00:00Z',
          }),
          partnerPackage(platinum, {
            id: 'realtor_plan_landmark_platinum_plus',
            partnerId: 'partner_r_2',
            name: 'Landmark Platinum Plus (custom package)',
            description: 'Platinum with Landmark’s own price, for large brokerages.',
            priceMonthly: 749,
            priceAnnual: 7490,
            createdAt: '2026-06-15T14:00:00Z',
          }),
          partnerPackage(bronze, {
            id: 'realtor_plan_beacon_default',
            partnerId: 'partner_r_3',
            name: 'Beacon Realty Software Default (custom package)',
            description: 'The default package made when the partner was created: a copy of Bronze.',
            priceMonthly: bronze.priceMonthly,
            priceAnnual: bronze.priceAnnual,
            createdAt: '2026-10-12T14:00:00Z',
          }),
        ]
  return [...base, ...extra]
}
