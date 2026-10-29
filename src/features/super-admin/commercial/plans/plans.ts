import { z } from 'zod'
import { round2 } from '@/features/super-admin/commercial/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { modules } from '@/mocks/modules/platform-administration'
import { BILLING_INTERVALS, type Plan, type Subscription } from '@/mocks/commercial/types'

export interface PlanSummary {
  total: number
  active: number
  inactive: number
  paidSubscriptions: number
  trialSubscriptions: number
  /** Plans that have at least one active or trial subscription. */
  plansWithSubscribers: number
}

/** The subscriptions that count as "on" a plan: active and trial ones. A cancelled or suspended one does not. */
export const subscribersOf = (subscriptions: readonly Subscription[], planId: string) =>
  subscriptions.filter((s) => s.planId === planId && (s.status === 'ACTIVE' || s.status === 'TRIAL'))

export function summarizePlans(plans: readonly Plan[], subscriptions: readonly Subscription[]): PlanSummary {
  return {
    total: plans.length,
    active: plans.filter((p) => p.status === 'ACTIVE').length,
    inactive: plans.filter((p) => p.status === 'INACTIVE').length,
    paidSubscriptions: subscriptions.filter((s) => s.status === 'ACTIVE').length,
    trialSubscriptions: subscriptions.filter((s) => s.status === 'TRIAL').length,
    plansWithSubscribers: plans.filter((p) => subscribersOf(subscriptions, p.id).length > 0).length,
  }
}

/** The modules a plan of this product can include: the ones the module catalog offers for it. */
export const featureOptions = (crm: CrmModule) =>
  modules
    .filter((m) => m.verticals.includes(crm.toUpperCase()))
    .map((m) => m.name)
    .sort((a, b) => a.localeCompare(b))

export const planSchema = z.object({
  name: z.string().trim().min(1, 'Enter a plan name').max(40, 'Use 40 characters or fewer'),
  description: z.string().trim().min(1, 'Describe the plan').max(200, 'Use 200 characters or fewer'),
  interval: z.enum(BILLING_INTERVALS),
  priceMonthly: z.coerce.number().min(0, 'The price cannot be negative').max(100_000, 'Use 100,000 or less'),
  priceAnnual: z.coerce
    .number()
    .min(0, 'The price cannot be negative')
    .max(1_000_000, 'Use 1,000,000 or less'),
  currency: z.enum(['USD', 'CAD']),
  features: z.array(z.string()).min(1, 'Include at least one feature'),
  maxUsers: z.coerce
    .number()
    .int('Use a whole number')
    .min(1, 'Allow at least 1 user')
    .max(10_000, 'Use 10,000 or fewer'),
  smsCredits: z.coerce.number().int('Use a whole number').min(0, 'Cannot be negative'),
  callMinutes: z.coerce.number().int('Use a whole number').min(0, 'Cannot be negative'),
  aiTokens: z.coerce.number().int('Use a whole number').min(0, 'Cannot be negative'),
  apiRequestsPerMinute: z.coerce
    .number()
    .int('Use a whole number')
    .min(1, 'Allow at least 1 request')
    .max(100_000, 'Use 100,000 or fewer'),
  trialDays: z.coerce
    .number()
    .int('Use a whole number')
    .min(0, 'Cannot be negative')
    .max(90, 'Use 90 days or fewer'),
  active: z.boolean(),
})

export type PlanFormValues = z.infer<typeof planSchema>
export type PlanFormInput = z.input<typeof planSchema>

export const emptyPlanForm: PlanFormInput = {
  name: '',
  description: '',
  interval: 'MONTHLY',
  priceMonthly: 0,
  priceAnnual: 0,
  currency: 'USD',
  features: [],
  maxUsers: 5,
  smsCredits: 1000,
  callMinutes: 300,
  aiTokens: 200_000,
  apiRequestsPerMinute: 120,
  trialDays: 14,
  active: true,
}

export const planToForm = (plan: Plan): PlanFormInput => ({
  name: plan.name,
  description: plan.description,
  interval: plan.interval,
  priceMonthly: plan.priceMonthly,
  priceAnnual: plan.priceAnnual,
  currency: plan.currency,
  features: [...plan.features],
  maxUsers: plan.limits.maxUsers,
  smsCredits: plan.limits.smsCredits,
  callMinutes: plan.limits.callMinutes,
  aiTokens: plan.limits.aiTokens,
  apiRequestsPerMinute: plan.limits.apiRequestsPerMinute,
  trialDays: plan.trialDays,
  active: plan.status === 'ACTIVE',
})

export function formToPlanChanges(values: PlanFormValues) {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    interval: values.interval,
    priceMonthly: round2(values.priceMonthly),
    priceAnnual: round2(values.priceAnnual),
    currency: values.currency,
    features: values.features,
    limits: {
      maxUsers: values.maxUsers,
      smsCredits: values.smsCredits,
      callMinutes: values.callMinutes,
      aiTokens: values.aiTokens,
      apiRequestsPerMinute: values.apiRequestsPerMinute,
    },
    trialDays: values.trialDays,
    status: values.active ? ('ACTIVE' as const) : ('INACTIVE' as const),
  }
}

/** A plan id from a name: "mortgage_plan_gold_plus" for "Gold Plus". */
export const planIdFromName = (crm: CrmModule, name: string) =>
  `${crm}_plan_${name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')}`

/** True when another plan of this product has this name or would get the same id. */
export const planNameTaken = (plans: readonly Plan[], crm: CrmModule, name: string, exceptId?: string) =>
  plans.some(
    (p) =>
      p.id !== exceptId &&
      (p.name.toLowerCase() === name.trim().toLowerCase() || p.id === planIdFromName(crm, name)),
  )
