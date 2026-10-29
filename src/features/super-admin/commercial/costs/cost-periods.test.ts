import { describe, expect, it } from 'vitest'
import {
  COST_PERIODS,
  COST_PRIOR_YEAR,
  computeCostPeriod,
  costFiguresIn,
  costIn,
} from '@/features/super-admin/commercial/costs/cost-periods'
import { paymentProcessingCosts } from '@/features/super-admin/commercial/costs/costs'
import { currentWindow } from '@/features/super-admin/commercial/revenue/periods'
import { round2 } from '@/features/super-admin/commercial/shared/format'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { initialGateways } from '@/mocks/commercial/gateways'
import type { CostRecord } from '@/mocks/commercial/types'

const DAY = 86_400_000
const NOW = Date.parse('2026-10-20T16:00:00Z')
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

const startingCosts = (crm: CrmModule) => {
  const d = initialCrmCommercialData(crm)
  return [...d.costs, ...paymentProcessingCosts(crm, d.transactions, initialGateways)]
}
const run = (
  crm: CrmModule,
  period: (typeof COST_PERIODS)[number],
  costs: readonly CostRecord[] = startingCosts(crm),
) => {
  const d = initialCrmCommercialData(crm)
  return computeCostPeriod({ crm, costs, transactions: d.transactions, invoices: d.invoices, period })
}
const added = (changes: Partial<CostRecord> = {}): CostRecord => ({
  id: 'cost_m_added_1',
  crm: 'mortgage',
  category: 'AWS',
  description: 'EC2 instances',
  provider: 'Amazon Web Services (AWS)',
  amount: 120,
  currency: 'USD',
  period: '2026-10',
  incurredOn: '2026-10-19',
  status: 'POSTED',
  recordedAt: '2026-10-19T10:00:00Z',
  tenantId: null,
  ...changes,
})
const sumOf = (costs: readonly CostRecord[]) => round2(costs.reduce((total, c) => total + c.amount, 0))

describe('the cost periods', () => {
  it('are Daily, Monthly and Yearly', () => {
    expect(COST_PERIODS).toEqual(['DAILY', 'MONTHLY', 'YEARLY'])
  })
})

describe('costIn', () => {
  const line = startingCosts('mortgage').find(
    (c) => c.period === '2026-03' && c.category === 'INFRASTRUCTURE',
  )!

  it('spreads a monthly line over its days, so the days add up to the month exactly', () => {
    let sum = 0
    for (let d = 1; d <= 31; d += 1) {
      const at = Date.UTC(2026, 2, d)
      sum += costIn(line, at, at + DAY - 1)
    }
    expect(round2(sum)).toBe(line.amount)
    expect(costIn(line, day('2026-03-01'), day('2026-03-31') + DAY - 1)).toBeCloseTo(line.amount, 6)
  })

  it('gives a day outside the month nothing', () => {
    expect(costIn(line, day('2026-02-28'), day('2026-02-28') + DAY - 1)).toBe(0)
    expect(costIn(line, day('2026-04-01'), day('2026-04-01') + DAY - 1)).toBe(0)
  })

  it('does not give every day the same share', () => {
    const shares = new Set(
      Array.from({ length: 7 }, (_, i) => {
        const at = Date.UTC(2026, 2, 1 + i)
        return round2(costIn(line, at, at + DAY - 1))
      }),
    )
    expect(shares.size).toBeGreaterThan(1)
  })

  it('counts the current month only up to today, so it adds up to what has built up so far', () => {
    const october = startingCosts('mortgage').find(
      (c) => c.period === '2026-10' && c.category === 'INFRASTRUCTURE',
    )!
    expect(costIn(october, day('2026-10-01'), NOW)).toBeCloseTo(october.amount, 6)
    expect(costIn(october, day('2026-10-21'), day('2026-10-31'))).toBe(0)
  })

  it('puts a cost added by hand on its day only', () => {
    const cost = added()
    expect(costIn(cost, day('2026-10-19'), day('2026-10-19') + DAY - 1)).toBe(120)
    expect(costIn(cost, day('2026-10-20'), NOW)).toBe(0)
    expect(costIn(cost, day('2026-10-01'), NOW)).toBe(120)
  })
})

describe.each(CRM_MODULES)('the %s CRM costs by period', (crm) => {
  it('has the Monthly total of the month lines, the same as the monthly operating cost', () => {
    const october = startingCosts(crm).filter((c) => c.period === '2026-10')
    expect(run(crm, 'MONTHLY').current.total).toBeCloseTo(sumOf(october), 1)
  })

  it('has a total that is at least the categories that have a card', () => {
    const { current } = run(crm, 'MONTHLY')
    const named =
      current.aws +
      current.thirdParty +
      current.infrastructure +
      current.ai +
      current.processing +
      current.support
    expect(named).toBeLessThanOrEqual(current.total + 0.01)
  })

  it.each(COST_PERIODS)('is positive in the %s view, so no card is empty by accident', (period) => {
    expect(run(crm, period).current.total).toBeGreaterThan(0)
  })

  it('has a Daily total of about the month divided by its days', () => {
    const daily = run(crm, 'DAILY').current.total
    const perDay = run(crm, 'MONTHLY').current.total / 20
    expect(daily).toBeGreaterThan(perDay / 1.5)
    expect(daily).toBeLessThan(perDay * 1.5)
  })

  it('compares Daily with yesterday and Monthly with the whole of last month', () => {
    expect(run(crm, 'DAILY').previousLabel).toBe('Oct 19, 2026')
    const monthly = run(crm, 'MONTHLY')
    const september = startingCosts(crm).filter((c) => c.period === '2026-09')
    expect(monthly.previousLabel).toBe('Sep 2026')
    expect(monthly.previous.total).toBeCloseTo(sumOf(september), 1)
    expect(monthly.growth).toBeCloseTo(
      ((monthly.current.total - monthly.previous.total) / monthly.previous.total) * 100,
      6,
    )
  })

  it('has the Yearly total of the months of this year, against a fixed baseline for last year', () => {
    const yearly = run(crm, 'YEARLY')
    const thisYear = startingCosts(crm).filter((c) => c.period >= '2026-01')
    expect(yearly.current.total).toBeCloseTo(sumOf(thisYear), 1)
    expect(yearly.previous).toEqual(COST_PRIOR_YEAR[crm].costs)
    expect(yearly.previous.total).toBeLessThan(yearly.current.total)
    expect(yearly.slices.map((s) => s.label)).toEqual(['2025 (to Oct 20)', '2026 (to Oct 20)'])
    expect(yearly.slices[0].costs).toBe(COST_PRIOR_YEAR[crm].costs.total)
  })

  it('has 14 Daily slices, the last of them today', () => {
    const daily = run(crm, 'DAILY')
    expect(daily.slices).toHaveLength(14)
    expect(daily.slices.at(-1)?.costs).toBe(daily.current.total)
  })

  it('has revenue, a net figure and a margin when revenue was collected, and none when it was not', () => {
    const yearly = run(crm, 'YEARLY')
    expect(yearly.revenue).toBeGreaterThan(0)
    expect(yearly.netRevenue).toBeCloseTo(yearly.revenue - yearly.current.total, 1)
    expect(yearly.margin).toBeCloseTo(((yearly.revenue - yearly.current.total) / yearly.revenue) * 100, 4)
    const none = computeCostPeriod({ crm, costs: [], transactions: [], invoices: [], period: 'MONTHLY' })
    expect(none.margin).toBeNull()
    expect(none.netRevenue).toBeNull()
    expect(none.growth).toBeNull()
  })

  it('ranks the breakdowns of the period, largest first, with the category names a person reads', () => {
    const { byCategory, byProvider } = run(crm, 'MONTHLY')
    for (const items of [byCategory, byProvider]) {
      const values = items.map((i) => i.value)
      expect(values).toEqual([...values].sort((a, b) => b - a))
    }
    expect(byCategory.map((i) => i.label)).toContain('Infrastructure')
    expect(byCategory.map((i) => i.label)).not.toContain('INFRASTRUCTURE')
  })
})

describe('a cost added by hand', () => {
  it('shows in the AWS card of the Daily view of its day, and not on another day', () => {
    const today = [...startingCosts('mortgage'), added({ incurredOn: '2026-10-20' })]
    expect(run('mortgage', 'DAILY', today).current.aws).toBe(120)
    const yesterday = [...startingCosts('mortgage'), added({ incurredOn: '2026-10-19' })]
    expect(run('mortgage', 'DAILY', yesterday).current.aws).toBe(0)
    expect(run('mortgage', 'DAILY', yesterday).previous.aws).toBe(120)
  })

  it('moves the Monthly, Yearly and total figures by its amount, and nothing else', () => {
    const base = run('mortgage', 'MONTHLY')
    const withCost = run('mortgage', 'MONTHLY', [...startingCosts('mortgage'), added()])
    expect(withCost.current.total).toBeCloseTo(base.current.total + 120, 2)
    expect(withCost.current.aws).toBe(120)
    expect(withCost.current.thirdParty).toBe(base.current.thirdParty)
    expect(withCost.current.infrastructure).toBe(base.current.infrastructure)
    const yearly = run('mortgage', 'YEARLY', [...startingCosts('mortgage'), added()])
    expect(yearly.current.total).toBeCloseTo(run('mortgage', 'YEARLY').current.total + 120, 2)
  })

  it('goes to the third-party card when it is a third-party cost', () => {
    const { current } = run('mortgage', 'MONTHLY', [
      ...startingCosts('mortgage'),
      added({ category: 'THIRD_PARTY', provider: 'Mock E-sign Service' }),
    ])
    expect(current.thirdParty).toBeCloseTo(run('mortgage', 'MONTHLY').current.thirdParty + 120, 2)
    expect(current.aws).toBe(0)
  })

  it('does not change the Yearly baseline of last year', () => {
    const before = structuredClone(COST_PRIOR_YEAR.mortgage)
    run('mortgage', 'YEARLY', [...startingCosts('mortgage'), added()])
    expect(COST_PRIOR_YEAR.mortgage).toEqual(before)
  })
})

describe('costFiguresIn', () => {
  it('is all zero for no costs', () => {
    expect(costFiguresIn([], 0, NOW)).toEqual({
      total: 0,
      aws: 0,
      thirdParty: 0,
      infrastructure: 0,
      ai: 0,
      processing: 0,
      support: 0,
    })
  })

  it('has different figures for the two CRMs', () => {
    const w = currentWindow('YEARLY')
    expect(costFiguresIn(startingCosts('mortgage'), w.start, w.end).total).not.toBe(
      costFiguresIn(startingCosts('realtor'), w.start, w.end).total,
    )
  })
})
