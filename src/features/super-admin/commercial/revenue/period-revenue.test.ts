import { describe, expect, it } from 'vitest'
import {
  PRIOR_YEAR_BASELINE,
  SOURCE_KEYS,
  computePeriodRevenue,
  figuresIn,
} from '@/features/super-admin/commercial/revenue/period-revenue'
import { REVENUE_PERIODS, currentWindow } from '@/features/super-admin/commercial/revenue/periods'
import { revenueRecords } from '@/features/super-admin/commercial/revenue/revenue'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData, revenueStreamsFor } from '@/mocks/commercial/by-crm'

const data = (crm: CrmModule) => initialCrmCommercialData(crm)
const run = (crm: CrmModule, period: (typeof REVENUE_PERIODS)[number], d = data(crm)) =>
  computePeriodRevenue({
    crm,
    transactions: d.transactions,
    invoices: d.invoices,
    subscriptions: d.subscriptions,
    period,
  })
const NOW = Date.parse('2026-10-20T16:00:00Z')

describe.each(CRM_MODULES)('period revenue of the %s CRM', (crm) => {
  it.each(REVENUE_PERIODS)('adds the five sources up to the total in the %s view', (period) => {
    const { current, previous } = run(crm, period)
    for (const f of [current, previous]) {
      expect(SOURCE_KEYS.reduce((sum, key) => sum + f[key], 0)).toBeCloseTo(f.total, 2)
    }
  })

  it.each(REVENUE_PERIODS)('has revenue in every period, so no view is empty (%s)', (period) => {
    expect(run(crm, period).current.total).toBeGreaterThan(0)
  })

  it.each(REVENUE_PERIODS)('has a growth that is the total against the previous period (%s)', (period) => {
    const { current, previous, growth } = run(crm, period)
    expect(previous.total).toBeGreaterThan(0)
    expect(growth).toBeCloseTo(((current.total - previous.total) / previous.total) * 100, 6)
  })

  it('counts a failed payment and its amount apart', () => {
    const { current } = run(crm, 'YEARLY')
    const d = data(crm)
    const failedCharges = d.transactions.filter((t) => t.type === 'CHARGE' && t.status === 'FAILED')
    const failedStreams = revenueStreamsFor(crm).filter((s) => s.status === 'FAILED')
    const start = currentWindow('YEARLY', NOW).start
    const inYear = <T extends { occurredAt: string }>(rows: T[]) =>
      rows.filter((r) => Date.parse(r.occurredAt) >= start)
    expect(current.failedCount).toBe(inYear(failedCharges).length + inYear(failedStreams).length)
    const amount = [...inYear(failedCharges), ...inYear(failedStreams)].reduce((sum, r) => sum + r.amount, 0)
    expect(current.failedAmount).toBeCloseTo(amount, 2)
    expect(current.failedAmount).not.toBe(current.failedCount)
  })

  it('does not count a failed payment as revenue', () => {
    const records = revenueRecords(data(crm).transactions, data(crm).invoices)
    const streams = revenueStreamsFor(crm)
    const all = figuresIn(records, streams, 0, NOW)
    const succeeded =
      records.filter((r) => r.status === 'SUCCEEDED').reduce((s, r) => s + r.amount, 0) +
      streams.filter((s) => s.status === 'SUCCEEDED').reduce((s, r) => s + r.amount, 0)
    expect(all.total).toBeCloseTo(succeeded, 1)
  })

  it('has one slice per bucket, and slices that add up to the monthly total', () => {
    const monthly = run(crm, 'MONTHLY')
    expect(monthly.slices).toHaveLength(12)
    const all = figuresIn(
      revenueRecords(data(crm).transactions, data(crm).invoices),
      revenueStreamsFor(crm),
      0,
      NOW,
    )
    expect(monthly.slices.reduce((sum, s) => sum + s.total, 0)).toBeCloseTo(all.total, 1)
    expect(run(crm, 'DAILY').slices).toHaveLength(14)
    expect(run(crm, 'WEEKLY').slices).toHaveLength(12)
    expect(run(crm, 'YEARLY').slices).toHaveLength(2)
  })

  it('has slices whose subscription revenue is the charges less the refunds', () => {
    for (const s of run(crm, 'MONTHLY').slices) expect(s.revenue).toBeCloseTo(s.charges - s.refunds, 2)
  })

  it('compares the yearly view with a fixed baseline for the year before', () => {
    const yearly = run(crm, 'YEARLY')
    expect(yearly.previous).toEqual(PRIOR_YEAR_BASELINE[crm])
    expect(yearly.slices[0].total).toBe(PRIOR_YEAR_BASELINE[crm].total)
    expect(yearly.slices[1].total).toBeCloseTo(yearly.current.total, 2)
  })

  it('has a baseline that is a share of this year’s figures, different for each source', () => {
    const now = run(crm, 'YEARLY').current
    const ratios = SOURCE_KEYS.map((key) => PRIOR_YEAR_BASELINE[crm][key] / now[key])
    expect(new Set(ratios.map((r) => r.toFixed(2))).size).toBeGreaterThan(2)
  })

  it('names the period and the one it is compared with', () => {
    const result = run(crm, 'MONTHLY')
    expect(result.label).toBe('Oct 2026')
    expect(result.previousLabel).toBe('Sep 2026')
    expect(run(crm, 'DAILY').label).toBe('Oct 20, 2026')
  })
})

describe('the two CRMs', () => {
  it('have different figures for every period', () => {
    for (const period of REVENUE_PERIODS) {
      expect(run('mortgage', period).current.total).not.toBe(run('realtor', period).current.total)
    }
  })

  it('have different baselines', () => {
    expect(PRIOR_YEAR_BASELINE.mortgage.total).not.toBe(PRIOR_YEAR_BASELINE.realtor.total)
  })

  it('never use the other CRM’s records', () => {
    const mortgage = data('mortgage')
    const crossed = computePeriodRevenue({
      crm: 'realtor',
      transactions: mortgage.transactions,
      invoices: mortgage.invoices,
      subscriptions: mortgage.subscriptions,
      period: 'MONTHLY',
    })
    // The Realtor streams are still the Realtor's, so only the subscription part could change; it must not match the Mortgage CRM.
    expect(crossed.current.total).not.toBe(run('mortgage', 'MONTHLY').current.total)
    expect(revenueStreamsFor('realtor').every((s) => s.crm === 'realtor')).toBe(true)
    expect(revenueStreamsFor('mortgage').every((s) => s.crm === 'mortgage')).toBe(true)
  })
})

describe('what a payment marked as paid changes', () => {
  it('adds to the tenant revenue of the period it was made in, and to no other source', () => {
    const d = data('mortgage')
    const before = run('mortgage', 'MONTHLY', d).current
    const extra = {
      ...d.transactions.find((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED')!,
      id: 'txn_extra',
      amount: 100,
      fee: 0,
      occurredAt: '2026-10-20T12:00:00Z',
    }
    const after = run('mortgage', 'MONTHLY', { ...d, transactions: [...d.transactions, extra] }).current
    expect(after.tenant).toBeCloseTo(before.tenant + 100, 2)
    expect(after.wlp).toBe(before.wlp)
    expect(after.addOn).toBe(before.addOn)
    expect(after.total).toBeCloseTo(before.total + 100, 2)
  })

  it('does not change the yearly baseline', () => {
    const d = data('mortgage')
    const base = { ...PRIOR_YEAR_BASELINE.mortgage }
    run('mortgage', 'YEARLY', { ...d, transactions: [] })
    expect(PRIOR_YEAR_BASELINE.mortgage).toEqual(base)
  })
})

describe('figuresIn', () => {
  it('is all zero for no records, and for a span with nothing in it', () => {
    expect(figuresIn([], [], 0, NOW)).toEqual({
      tenant: 0,
      wlp: 0,
      addOn: 0,
      optional: 0,
      aiCredit: 0,
      total: 0,
      failedCount: 0,
      failedAmount: 0,
    })
    const records = revenueRecords(data('mortgage').transactions, data('mortgage').invoices)
    expect(
      figuresIn(records, revenueStreamsFor('mortgage'), 0, Date.parse('2025-01-01T00:00:00Z')).total,
    ).toBe(0)
  })

  it('includes both ends of the span', () => {
    const streams = revenueStreamsFor('mortgage')
    const entry = streams.find((s) => s.status === 'SUCCEEDED')!
    const at = Date.parse(entry.occurredAt)
    expect(figuresIn([], [entry], at, at).total).toBeCloseTo(entry.amount, 2)
    expect(figuresIn([], [entry], at + 1, at + 10).total).toBe(0)
  })
})
