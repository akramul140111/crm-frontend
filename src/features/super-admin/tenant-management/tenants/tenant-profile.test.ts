import { describe, expect, it } from 'vitest'
import {
  addMonths,
  buildTenantProfile,
  creditMeters,
  planPeriod,
  tenantModules,
  tenantTotals,
} from '@/features/super-admin/tenant-management/tenants/tenant-profile'
import {
  canLoginAs,
  loginAsProblem,
  loginAsTargets,
  nextLoginAsId,
  startedSession,
} from '@/features/super-admin/tenant-management/tenants/login-as'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'
import { mortgagePlans, realtorPlans } from '@/mocks/commercial/plans'
import type { Plan } from '@/mocks/commercial/types'
import type { Tenant } from '@/mocks/tenant-management/types'

const mortgage = initialCrmTenantData('mortgage').tenants
const realtor = initialCrmTenantData('realtor').tenants
const tenant = (id: string, rows: Tenant[] = mortgage) => rows.find((t) => t.id === id)!
const planOf = (t: Tenant, plans: Plan[] = mortgagePlans) => plans.find((p) => p.id === t.planId)
const NOW = Date.parse('2026-10-20T12:00:00Z')

describe('addMonths', () => {
  it('keeps the day, and uses the last day of a shorter month', () => {
    expect(addMonths(new Date('2026-01-15T10:00:00Z'), 1).toISOString()).toBe('2026-02-15T10:00:00.000Z')
    expect(addMonths(new Date('2026-01-31T10:00:00Z'), 1).toISOString()).toBe('2026-02-28T10:00:00.000Z')
    expect(addMonths(new Date('2026-03-10T00:00:00Z'), 12).toISOString()).toBe('2027-03-10T00:00:00.000Z')
  })
})

describe('planPeriod', () => {
  it('renews an active tenant at the next cycle after now, counted from its start', () => {
    const t = { ...tenant('tenant_008'), status: 'ACTIVE' as const, createdAt: '2026-01-15T15:00:00Z' }
    const period = planPeriod(t, planOf(t), undefined, NOW)
    expect(period.startsAt).toBe('2026-01-15T15:00:00Z')
    expect(period.endsAt?.slice(0, 10)).toBe('2026-11-15')
    expect(period.endsLabel).toBe('Renews on')
    expect(period.daysLeft).toBe(27)
  })

  it('steps a yearly subscription by a year', () => {
    const t = { ...tenant('tenant_008'), status: 'ACTIVE' as const }
    const period = planPeriod(
      t,
      planOf(t),
      { startedAt: '2025-11-20T15:00:00Z', billingCycle: 'ANNUAL' } as never,
      NOW,
    )
    expect(period.interval).toBe('ANNUAL')
    expect(period.endsAt?.slice(0, 10)).toBe('2026-11-20')
  })

  it('ends a trial on its trial date, and a cancelled tenant on the day it left, with no days left', () => {
    const trial = { ...tenant('tenant_008'), status: 'TRIAL' as const, trialEndsAt: '2026-11-01T00:00:00Z' }
    expect(planPeriod(trial, undefined, undefined, NOW)).toMatchObject({
      endsAt: '2026-11-01T00:00:00Z',
      endsLabel: 'Trial ends on',
      daysLeft: 12,
    })
    const gone = {
      ...tenant('tenant_008'),
      status: 'CANCELLED' as const,
      cancelledAt: '2026-09-01T00:00:00Z',
    }
    expect(planPeriod(gone, undefined, undefined, NOW)).toMatchObject({
      endsAt: '2026-09-01T00:00:00Z',
      endsLabel: 'Ended on',
      daysLeft: null,
    })
  })

  it('has no end date for a trial with none recorded, and never counts negative days', () => {
    const noEnd = { ...tenant('tenant_008'), status: 'TRIAL' as const, trialEndsAt: null }
    expect(planPeriod(noEnd, undefined, undefined, NOW)).toMatchObject({ endsAt: null, daysLeft: null })
    const late = { ...tenant('tenant_008'), status: 'TRIAL' as const, trialEndsAt: '2026-10-01T00:00:00Z' }
    expect(planPeriod(late, undefined, undefined, NOW).daysLeft).toBe(0)
  })
})

describe('creditMeters', () => {
  const t = tenant('tenant_008')
  const meters = creditMeters(t, planOf(t))

  it('gives AI, SMS, email and voicemail credits from the plan', () => {
    const plan = planOf(t)!
    expect(meters.map((m) => m.key)).toEqual(['ai', 'sms', 'email', 'voicemail'])
    expect(meters[0].total).toBe(plan.limits.aiTokens)
    expect(meters[1].total).toBe(plan.limits.smsCredits)
    expect(meters[2].total).toBe(plan.limits.smsCredits * 5)
    expect(meters[3].total).toBe(Math.round(plan.limits.callMinutes / 5))
  })

  it('adds up: used plus left is the total, within 0 to 100 percent, and is the same every time', () => {
    for (const m of meters) {
      expect(m.used + m.remaining).toBe(m.total)
      expect(m.percent).toBeGreaterThanOrEqual(0)
      expect(m.percent).toBeLessThanOrEqual(100)
    }
    expect(creditMeters(t, planOf(t))).toEqual(meters)
  })

  it('has nothing for a tenant with no plan, and uses less on a trial', () => {
    expect(creditMeters(t, undefined).every((m) => m.total === 0 && m.percent === 0)).toBe(true)
    const trial = creditMeters({ ...t, status: 'TRIAL' }, planOf(t))
    expect(trial.reduce((n, m) => n + m.used, 0)).toBeLessThan(meters.reduce((n, m) => n + m.used, 0))
  })
})

describe('tenantModules', () => {
  it('reads the activations of a generated tenant, with add-ons and optional modules apart', () => {
    const { addOns, optional } = tenantModules(tenant('tenant_001'), 'mortgage')
    expect(addOns.length + optional.length).toBeGreaterThan(0)
    expect(addOns.every((m) => m.name.length > 0)).toBe(true)
    const names = [...addOns, ...optional].map((m) => m.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('picks the same modules every time for a sample tenant, as many as it has, and none of the other CRM', () => {
    const t = tenant('tenant_008')
    const first = tenantModules(t, 'mortgage')
    expect(tenantModules(t, 'mortgage')).toEqual(first)
    expect(first.addOns.length + first.optional.length).toBeLessThanOrEqual(t.activeModules)
    expect(first.addOns.length + first.optional.length).toBeGreaterThan(0)
    expect(tenantModules({ ...t, activeModules: 0 }, 'mortgage')).toEqual({ addOns: [], optional: [] })
  })
})

describe('tenantTotals', () => {
  it('uses the users the table shows, and the teams and leads on record for a generated tenant', () => {
    const t = tenant('tenant_001')
    const totals = tenantTotals(t, 'mortgage')
    expect(totals.users).toBe(t.activeUserCount)
    expect(totals.teams).toBeGreaterThan(0)
    expect(totals.leads).toBeGreaterThan(0)
  })

  it('keeps a hybrid tenant apart per CRM', () => {
    const m = tenantTotals(tenant('tenant_004'), 'mortgage')
    const r = tenantTotals(tenant('tenant_004', realtor), 'realtor')
    expect(m.leads + r.leads).toBeGreaterThan(0)
  })

  it('follows the users for a sample tenant, and is zero with none', () => {
    const t = tenant('tenant_008')
    const totals = tenantTotals(t, 'mortgage')
    expect(totals.teams).toBe(Math.ceil(t.activeUserCount / 5))
    expect(totals.leads).toBeGreaterThanOrEqual(t.activeUserCount * 12)
    expect(tenantTotals({ ...t, activeUserCount: 0 }, 'mortgage')).toMatchObject({ users: 0, teams: 0 })
  })
})

describe('buildTenantProfile', () => {
  it('puts it together', () => {
    const t = tenant('tenant_008')
    const profile = buildTenantProfile({
      tenant: t,
      crm: 'mortgage',
      plan: planOf(t),
      subscription: undefined,
      now: NOW,
    })
    expect(profile.seatLimit).toBe(t.seatLimit)
    expect(profile.users).toBe(t.activeUserCount)
    expect(profile.meters).toHaveLength(4)
    expect(profile.period.endsAt).not.toBeNull()
    expect(realtorPlans.length).toBeGreaterThan(0)
  })
})

describe('login as', () => {
  it('is possible for an active tenant and one on a trial only', () => {
    expect(canLoginAs({ status: 'ACTIVE' })).toBe(true)
    expect(canLoginAs({ status: 'TRIAL' })).toBe(true)
    expect(canLoginAs({ status: 'SUSPENDED' })).toBe(false)
    expect(canLoginAs({ status: 'CANCELLED' })).toBe(false)
    expect(loginAsProblem({ status: 'ACTIVE', name: 'X' })).toBeNull()
    expect(loginAsProblem({ status: 'SUSPENDED', name: 'X' })).toMatch(/suspended/)
    expect(loginAsProblem({ status: 'CANCELLED', name: 'X' })).toMatch(/cancelled/)
  })

  it('offers the active users of the tenant in this CRM, or its contact when it has none', () => {
    const real = loginAsTargets(tenant('tenant_001'), 'mortgage')
    expect(real.length).toBeGreaterThan(0)
    expect(real.every((t) => t.id.startsWith('user_'))).toBe(true)
    const contact = loginAsTargets(tenant('tenant_008'), 'mortgage')
    expect(contact).toEqual([
      { id: 'tenant_008_contact', name: 'Marissa Keane', roleLabel: 'Tenant contact' },
    ])
    const noContact = loginAsTargets({ ...tenant('tenant_008'), contactName: '' }, 'mortgage')
    expect(noContact[0].name).toBe('Ironwood Lending Partners')
  })

  it('counts session ids on from the highest of the CRM, and starts an active session with the reason', () => {
    expect(nextLoginAsId('mortgage', [])).toBe('login_as_m_1')
    expect(nextLoginAsId('realtor', ['login_as_r_4', 'login_as_r_2', 'login_as_m_9', 'x'])).toBe(
      'login_as_r_5',
    )
    const t = tenant('tenant_008')
    const session = startedSession({
      crm: 'mortgage',
      existingIds: ['login_as_m_1'],
      adminUserId: 'user_001',
      tenant: t,
      target: { id: 'tenant_008_contact', name: 'Marissa Keane', roleLabel: 'Tenant contact' },
      reason: '  Check the lender list  ',
      at: '2026-10-20T12:00:00.000Z',
    })
    expect(session).toMatchObject({
      id: 'login_as_m_2',
      status: 'ACTIVE',
      endedAt: null,
      reason: 'Check the lender list',
      targetTenantId: 'tenant_008',
      actionsPerformed: 0,
    })
  })
})
