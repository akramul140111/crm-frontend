import { describe, expect, it } from 'vitest'
import {
  emptyPlanForm,
  featureOptions,
  formToPlanChanges,
  planIdFromName,
  planNameTaken,
  planSchema,
  planToForm,
  subscribersOf,
  summarizePlans,
} from '@/features/super-admin/commercial/plans/plans'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')

describe('summarizePlans', () => {
  it('counts plans, subscriptions and the plans that have subscribers', () => {
    const s = summarizePlans(mortgage.plans, mortgage.subscriptions)
    expect(s.total).toBe(mortgage.plans.length)
    expect(s.active + s.inactive).toBe(s.total)
    expect(s.inactive).toBe(1) // the retired legacy plan
    expect(s.paidSubscriptions).toBe(mortgage.subscriptions.filter((x) => x.status === 'ACTIVE').length)
    expect(s.trialSubscriptions).toBe(0)
    expect(s.plansWithSubscribers).toBe(
      new Set(
        mortgage.subscriptions
          .filter((x) => x.status === 'ACTIVE' || x.status === 'TRIAL')
          .map((x) => x.planId),
      ).size,
    )
  })

  it('counts a trial subscription in the Realtor CRM', () => {
    const s = summarizePlans(realtor.plans, realtor.subscriptions)
    expect(s.trialSubscriptions).toBe(1)
    expect(s.paidSubscriptions).toBe(2)
  })

  it('has plans with no subscribers', () => {
    const s = summarizePlans(mortgage.plans, mortgage.subscriptions)
    expect(s.plansWithSubscribers).toBeLessThan(s.total)
  })

  it('is all zero for nothing', () => {
    expect(summarizePlans([], [])).toEqual({
      total: 0,
      active: 0,
      inactive: 0,
      paidSubscriptions: 0,
      trialSubscriptions: 0,
      plansWithSubscribers: 0,
    })
  })
})

describe('subscribersOf', () => {
  it('counts active and trial subscriptions, and not suspended or cancelled ones', () => {
    const bronze = mortgage.plans.find((p) => p.id === 'mortgage_plan_bronze')!
    const all = mortgage.subscriptions.filter((s) => s.planId === bronze.id)
    expect(all.some((s) => s.status === 'SUSPENDED')).toBe(true)
    expect(subscribersOf(mortgage.subscriptions, bronze.id).length).toBe(
      all.filter((s) => s.status === 'ACTIVE').length,
    )
    const gold = mortgage.plans.find((p) => p.id === 'mortgage_plan_gold')!
    expect(mortgage.subscriptions.some((s) => s.planId === gold.id && s.status === 'CANCELLED')).toBe(true)
  })

  it('does not count another CRM’s subscribers', () => {
    expect(subscribersOf(realtor.subscriptions, 'mortgage_plan_gold')).toEqual([])
  })
})

describe('plan catalogs', () => {
  it('give each product its own plans with their own ids', () => {
    expect(mortgage.plans.every((p) => p.id.startsWith('mortgage_'))).toBe(true)
    expect(realtor.plans.every((p) => p.id.startsWith('realtor_'))).toBe(true)
  })

  it('keep the generated prices, and give each product its own core module', () => {
    expect(mortgage.plans.find((p) => p.name === 'Platinum')?.priceMonthly).toBe(699)
    expect(mortgage.plans.find((p) => p.name === 'Bronze')?.features).toContain('Mortgage CRM')
    expect(realtor.plans.find((p) => p.name === 'Bronze')?.features).toContain('Realtor CRM')
    expect(realtor.plans.find((p) => p.name === 'Bronze')?.features).not.toContain('Mortgage CRM')
  })

  it('offer the core module of the product and not the other one', () => {
    expect(featureOptions('mortgage')).toContain('Mortgage CRM')
    expect(featureOptions('mortgage')).not.toContain('Realtor CRM')
    expect(featureOptions('realtor')).toContain('Realtor CRM')
    expect(featureOptions('realtor')).not.toContain('Mortgage CRM')
  })
})

describe('planSchema', () => {
  const valid = {
    ...emptyPlanForm,
    name: 'Starter Plus',
    description: 'A small plan',
    features: ['Team Communication'],
    priceMonthly: 99,
    priceAnnual: 990,
  }

  it('accepts a complete plan', () => {
    expect(planSchema.safeParse(valid).success).toBe(true)
  })

  it('accepts a free plan with no trial', () => {
    expect(planSchema.safeParse({ ...valid, priceMonthly: 0, priceAnnual: 0, trialDays: 0 }).success).toBe(
      true,
    )
  })

  it.each([
    ['no name', { name: '' }],
    ['a name over 40 characters', { name: 'x'.repeat(41) }],
    ['no description', { description: '' }],
    ['a negative price', { priceMonthly: -1 }],
    ['no features', { features: [] }],
    ['no users', { maxUsers: 0 }],
    ['a fractional limit', { smsCredits: 10.5 }],
    ['a negative limit', { callMinutes: -1 }],
    ['no API requests', { apiRequestsPerMinute: 0 }],
    ['a trial over 90 days', { trialDays: 91 }],
    ['a price that is not a number', { priceMonthly: 'free' }],
  ])('rejects %s', (_label, change) => {
    expect(planSchema.safeParse({ ...valid, ...change }).success).toBe(false)
  })
})

describe('plan form helpers', () => {
  it('round-trips a plan through the form', () => {
    const plan = mortgage.plans[1]
    const changes = formToPlanChanges(planSchema.parse(planToForm(plan)))
    expect(changes).toMatchObject({
      name: plan.name,
      priceMonthly: plan.priceMonthly,
      status: plan.status,
      limits: plan.limits,
    })
  })

  it('makes a plan id from a name, in the product’s own space', () => {
    expect(planIdFromName('mortgage', ' Gold Plus! ')).toBe('mortgage_plan_gold_plus')
    expect(planIdFromName('realtor', 'Gold Plus')).toBe('realtor_plan_gold_plus')
  })

  it('finds a name or an id another plan has, but not the plan’s own', () => {
    expect(planNameTaken(mortgage.plans, 'mortgage', 'GOLD')).toBe(true)
    expect(planNameTaken(mortgage.plans, 'mortgage', 'gold!')).toBe(true) // same id
    expect(planNameTaken(mortgage.plans, 'mortgage', 'Gold', 'mortgage_plan_gold')).toBe(false)
    expect(planNameTaken(mortgage.plans, 'mortgage', 'Diamond')).toBe(false)
  })
})
