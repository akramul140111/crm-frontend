import { describe, expect, it } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import { computeCosts, paymentProcessingCosts } from '@/features/super-admin/commercial/costs/costs'
import { costsFor, initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { initialGateways } from '@/mocks/commercial/gateways'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')
const costsOf = (crm: 'mortgage' | 'realtor', data: typeof mortgage) => [
  ...costsFor(crm),
  ...paymentProcessingCosts(crm, data.transactions, initialGateways),
]
const run = (crm: 'mortgage' | 'realtor', data: typeof mortgage, range = ALL) =>
  computeCosts({
    costs: costsOf(crm, data),
    transactions: data.transactions,
    invoices: data.invoices,
    range,
    allMonths: COST_MONTHS,
  })

describe('paymentProcessingCosts', () => {
  it('adds up the fees of succeeded charges, per provider and month', () => {
    const records = paymentProcessingCosts('mortgage', mortgage.transactions, initialGateways)
    const total = records.reduce((sum, r) => sum + r.amount, 0)
    const fees = mortgage.transactions
      .filter((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED')
      .reduce((sum, t) => sum + t.fee, 0)
    expect(total).toBeCloseTo(fees, 2)
    expect(records.every((r) => r.category === 'PAYMENT_PROCESSING' && r.crm === 'mortgage')).toBe(true)
  })

  it('has no cost for a manual payment, which has no fee', () => {
    const records = paymentProcessingCosts('mortgage', mortgage.transactions, initialGateways)
    expect(records.some((r) => r.provider === 'Manual payments')).toBe(false)
  })

  it('names the provider of each record and keeps the ids unique', () => {
    const records = paymentProcessingCosts('mortgage', mortgage.transactions, initialGateways)
    expect(new Set(records.map((r) => r.provider))).toEqual(new Set(['Stripe', 'Chargebee']))
    expect(new Set(records.map((r) => r.id)).size).toBe(records.length)
  })

  it('follows the transactions: a new succeeded charge adds fees', () => {
    const extra = {
      ...mortgage.transactions.find((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED' && t.fee > 0)!,
      id: 'txn_extra',
      occurredAt: '2026-10-19T10:00:00Z',
    }
    const before = paymentProcessingCosts('mortgage', mortgage.transactions, initialGateways)
    const after = paymentProcessingCosts('mortgage', [...mortgage.transactions, extra], initialGateways)
    const sum = (rows: typeof before) => rows.reduce((total, r) => total + r.amount, 0)
    expect(sum(after)).toBeGreaterThan(sum(before))
  })

  it('has nothing for no transactions', () => {
    expect(paymentProcessingCosts('realtor', [], initialGateways)).toEqual([])
  })
})

describe('computeCosts', () => {
  it('has separate totals for each CRM', () => {
    const m = run('mortgage', mortgage).summary
    const r = run('realtor', realtor).summary
    expect(m.total).toBeGreaterThan(r.total)
    expect(m.monthly).toBeGreaterThan(r.monthly)
  })

  it('has category cards that add up to no more than the total', () => {
    const s = run('mortgage', mortgage).summary
    expect(s.infrastructure + s.ai + s.processing + s.support).toBeLessThanOrEqual(s.total)
    expect(s.infrastructure).toBeGreaterThan(0)
    expect(s.ai).toBeGreaterThan(0)
    expect(s.processing).toBeGreaterThan(0)
    expect(s.support).toBeGreaterThan(0)
  })

  it('breaks the total down by category and by provider, each adding up to it', () => {
    const result = run('mortgage', mortgage)
    for (const items of [result.byCategory, result.byProvider]) {
      expect(items.reduce((sum, item) => sum + item.value, 0)).toBeCloseTo(result.summary.total, 1)
    }
  })

  it('adds the monthly series up to the total', () => {
    const result = run('realtor', realtor)
    expect(result.months.reduce((sum, m) => sum + m.costs, 0)).toBeCloseTo(result.summary.total, 1)
  })

  it('narrows the records and the total with the date range', () => {
    const all = run('mortgage', mortgage)
    const recent = run('mortgage', mortgage, '90')
    expect(recent.records.length).toBeLessThan(all.records.length)
    expect(recent.summary.total).toBeLessThan(all.summary.total)
    expect(recent.months).toHaveLength(4)
  })

  it('works out the margin from revenue collected and costs, and none without revenue', () => {
    const s = run('mortgage', mortgage).summary
    expect(s.netRevenue).not.toBeNull()
    expect(s.margin).toBeCloseTo(((s.netRevenue ?? 0) / (s.netRevenue! + s.total)) * 100, 1)
    const none = computeCosts({
      costs: costsFor('mortgage'),
      transactions: [],
      invoices: [],
      range: ALL,
      allMonths: COST_MONTHS,
    })
    expect(none.summary.margin).toBeNull()
    expect(none.summary.netRevenue).toBeNull()
  })

  it('reports growth of the last full month against the one before', () => {
    expect(run('mortgage', mortgage).summary.growthMonth).toBe('2026-09')
    expect(run('mortgage', mortgage).summary.growth).not.toBeNull()
  })

  it('has no records for no costs', () => {
    const empty = computeCosts({
      costs: [],
      transactions: [],
      invoices: [],
      range: ALL,
      allMonths: COST_MONTHS,
    })
    expect(empty.summary).toMatchObject({ total: 0, monthly: 0, margin: null })
    expect(empty.records).toEqual([])
    expect(empty.byCategory).toEqual([])
  })
})
