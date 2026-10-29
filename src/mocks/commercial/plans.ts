/**
 * The subscription plans of each CRM product. Each product has its own list with its own ids, so a plan, its
 * subscribers and its price changes never reach the other product. The plans are based on the generated
 * plans (`03-tenant-management/subscription-plans.json`), which allow both products; the product only adds
 * its own core module. Illustrative assumptions, not confirmed requirements: the Realtor catalog repeats the
 * generated prices, and each product has one retired "Legacy Starter" plan so inactive plans can be shown.
 */
import type { CrmModule } from '@/lib/crm-module'
import { modules } from '@/mocks/modules/platform-administration'
import { subscriptionPlans } from '@/mocks/modules/tenant-management'
import type { Plan } from '@/mocks/commercial/types'

const moduleName = (id: string) => modules.find((m) => m.id === id)?.name ?? id

const CORE: Record<CrmModule, string> = { mortgage: 'module_mortgage_crm', realtor: 'module_realtor_crm' }

/** A module only one product has, added to the higher tiers of that product. */
const EXTRA: Record<CrmModule, { tiers: readonly string[]; moduleId: string }> = {
  mortgage: { tiers: ['ENTERPRISE'], moduleId: 'module_direct_lender_layer' },
  realtor: { tiers: ['GOLD', 'PLATINUM', 'ENTERPRISE'], moduleId: 'module_vendor_marketplace' },
}

const planIdFor = (crm: CrmModule, sourceId: string) => `${crm}_${sourceId}`

function fromGenerated(crm: CrmModule): Plan[] {
  return subscriptionPlans.map((source) => {
    const featureIds = new Set([CORE[crm], ...source.includedModuleIds])
    if (EXTRA[crm].tiers.includes(source.tier)) featureIds.add(EXTRA[crm].moduleId)
    else if (crm === 'mortgage') featureIds.delete(EXTRA.mortgage.moduleId)
    return {
      id: planIdFor(crm, source.id),
      crm,
      sourcePlanId: source.id,
      name: source.name,
      description: source.isCustomPackage
        ? `Custom package for ${source.resellerId} customers.`
        : `${source.name} plan with ${source.includedSeats} seats included.`,
      interval: 'MONTHLY',
      priceMonthly: source.priceMonthly,
      priceAnnual: source.priceAnnual,
      currency: 'USD',
      features: [...featureIds].map(moduleName),
      limits: {
        maxUsers: source.maxUsers,
        smsCredits: source.includedAllocations.SMS_CREDITS,
        callMinutes: source.includedAllocations.CALL_MINUTES,
        aiTokens: source.includedAllocations.AI_TOKENS,
        apiRequestsPerMinute: source.apiRateLimitPerMinute,
      },
      trialDays: source.isCustomPackage ? 30 : 14,
      status: 'ACTIVE',
      resellerId: source.resellerId,
      createdAt: '2025-09-01T12:00:00Z',
      updatedAt: '2026-01-14T15:00:00Z',
    } satisfies Plan
  })
}

const legacy = (crm: CrmModule): Plan => ({
  id: `${crm}_plan_legacy_starter`,
  crm,
  sourcePlanId: null,
  name: 'Legacy Starter',
  description: 'Retired entry plan. Kept so old invoices still point at it; not offered to new customers.',
  interval: 'MONTHLY',
  priceMonthly: 99,
  priceAnnual: 990,
  currency: 'USD',
  features: [moduleName(CORE[crm]), moduleName('module_team_communication')],
  limits: { maxUsers: 3, smsCredits: 500, callMinutes: 150, aiTokens: 100_000, apiRequestsPerMinute: 60 },
  trialDays: 0,
  status: 'INACTIVE',
  resellerId: null,
  createdAt: '2025-03-01T12:00:00Z',
  updatedAt: '2025-12-01T12:00:00Z',
})

export const mortgagePlans: Plan[] = [...fromGenerated('mortgage'), legacy('mortgage')]
export const realtorPlans: Plan[] = [...fromGenerated('realtor'), legacy('realtor')]

export const planIdOf = planIdFor
