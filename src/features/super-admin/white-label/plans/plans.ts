import { z } from 'zod'
import { planSchema } from '@/features/super-admin/commercial/plans/plans'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner, SubTenant } from '@/mocks/white-label/types'

export interface PlanSummary {
  total: number
  active: number
  inactive: number
  /** Plans that are a partner's own package. */
  assigned: number
}

export function summarizePlans(plans: readonly Plan[]): PlanSummary {
  return {
    total: plans.length,
    active: plans.filter((p) => p.status === 'ACTIVE').length,
    inactive: plans.filter((p) => p.status === 'INACTIVE').length,
    assigned: plans.filter((p) => p.resellerId !== null).length,
  }
}

/**
 * The partners that use a plan: the partner whose package it is, and every partner that has a sub-tenant on it.
 * A platform tier is used by the partners that put sub-tenants on it.
 */
export function partnersUsing(
  plan: Plan,
  partners: readonly Partner[],
  subTenants: readonly SubTenant[],
): Partner[] {
  const ids = new Set<string>()
  if (plan.resellerId) ids.add(plan.resellerId)
  for (const p of partners) if (p.planId === plan.id) ids.add(p.id)
  for (const s of subTenants) if (s.planId === plan.id) ids.add(s.partnerId)
  return partners.filter((p) => ids.has(p.id))
}

/** The sub-tenants on a plan. */
export const subTenantsOn = (subTenants: readonly SubTenant[], planId: string) =>
  subTenants.filter((s) => s.planId === planId)

/** What kind of plan it is, for a filter: a platform tier, or a partner's package. */
export const planKind = (plan: Plan) => (plan.resellerId === null ? 'TIER' : 'PACKAGE')

/**
 * The plan form of the Commercial Management Plans page, plus the partner that owns the package. An empty
 * partner means a platform tier.
 */
export const partnerPlanSchema = z.object({ ...planSchema.shape, resellerId: z.string() })
export type PartnerPlanValues = z.infer<typeof partnerPlanSchema>
export type PartnerPlanInput = z.input<typeof partnerPlanSchema>

/** The value of the partner select that means a platform tier. */
export const NO_PARTNER = 'NONE'
