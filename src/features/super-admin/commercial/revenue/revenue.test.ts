import { describe, expect, it } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import {
  collected,
  computeRevenue,
  monthlyRecurringRevenue,
  monthsInRange,
  outstandingBalance,
  revenueRecords,
} from '@/features/super-admin/commercial/revenue/revenue'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import type { Transaction } from '@/mocks/commercial/types'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')
const run = (data: typeof mortgage, range = ALL) =>
  computeRevenue({
    transactions: data.transactions,
    invoices: data.invoices,
    subscriptions: data.subscriptions,
    plans: data.plans,
    range,
    allMonths: COST_MONTHS,
  })

describe('revenueRecords', () => {
  it('keeps charges and refunds, and drops credits, prorations and adjustments', () => {
    const records = revenueRecords(mortgage.transactions, mortgage.invoices)
    expect(records.every((r) => r.type === 'CHARGE' || r.type === 'REFUND')).toBe(true)
    expect(records.length).toBe(
      mortgage.transactions.filter((t) => t.type === 'CHARGE' || t.type === 'REFUND').length,
    )
    expect(mortgage.transactions.some((t) => t.type === 'PRORATION')).toBe(true)
  })

  it('makes a refund negative and takes the gateway fee off the net amount', () => {
    const records = revenueRecords(mortgage.transactions, mortgage.invoices)
    const refund = records.find((r) => r.type === 'REFUND')!
    expect(refund.amount).toBeLessThan(0)
    expect(refund.net).toBe(refund.amount)
    const charge = records.find((r) => r.type === 'CHARGE' && r.status === 'SUCCEEDED' && r.fee > 0)!
    expect(charge.net).toBeCloseTo(charge.amount - charge.fee, 2)
  })

  it('names the invoice of a record', () => {
    const records = revenueRecords(realtor.transactions, realtor.invoices)
    expect(records.every((r) => r.invoiceNumber === null || r.invoiceNumber.startsWith('RLT-INV-'))).toBe(
      true,
    )
  })
})

describe('collected, MRR and outstanding', () => {
  it('counts only succeeded charges and refunds as collected money', () => {
    const records = revenueRecords(mortgage.transactions, mortgage.invoices)
    const byHand = mortgage.transactions
      .filter((t) => t.status === 'SUCCEEDED' && (t.type === 'CHARGE' || t.type === 'REFUND'))
      .reduce((sum, t) => sum + (t.type === 'REFUND' ? -t.amount : t.amount), 0)
    expect(collected(records)).toBeCloseTo(byHand, 2)
  })

  it('adds up the MRR of active subscriptions only', () => {
    const active = mortgage.subscriptions
      .filter((s) => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + s.mrr, 0)
    expect(monthlyRecurringRevenue(mortgage.subscriptions)).toBeCloseTo(active, 2)
    expect(mortgage.subscriptions.some((s) => s.status === 'SUSPENDED')).toBe(true)
    expect(monthlyRecurringRevenue(realtor.subscriptions)).toBeLessThan(
      monthlyRecurringRevenue(mortgage.subscriptions),
    )
  })

  it('does not count a trial subscription in the MRR', () => {
    expect(realtor.subscriptions.find((s) => s.status === 'TRIAL')?.mrr).toBeDefined()
    expect(monthlyRecurringRevenue(realtor.subscriptions.filter((s) => s.status === 'TRIAL'))).toBe(0)
  })

  it('is what pending, overdue and part-paid invoices still owe', () => {
    const owed = mortgage.invoices
      .filter((i) => ['PENDING', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status))
      .reduce((sum, i) => sum + i.amountDue, 0)
    expect(outstandingBalance(mortgage.invoices)).toBeCloseTo(owed, 2)
    expect(outstandingBalance(mortgage.invoices)).toBeGreaterThan(0)
  })
})

describe('monthsInRange', () => {
  it('is every month for all time', () => {
    expect(monthsInRange(ALL, COST_MONTHS)).toHaveLength(12)
  })

  it('starts at the month the range reaches', () => {
    expect(monthsInRange('90', COST_MONTHS)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10'])
    expect(monthsInRange('30', COST_MONTHS)).toEqual(['2026-09', '2026-10'])
  })
})

describe('computeRevenue', () => {
  it('has separate figures for each CRM', () => {
    const m = run(mortgage)
    const r = run(realtor)
    expect(m.summary.total).not.toBe(r.summary.total)
    expect(m.summary.mrr).toBeGreaterThan(r.summary.mrr)
    expect(m.records.length).toBeGreaterThan(r.records.length)
  })

  it('makes ARR twelve times MRR', () => {
    const s = run(mortgage).summary
    expect(s.arr).toBeCloseTo(s.mrr * 12, 1)
  })

  it('adds the monthly series up to the total revenue', () => {
    for (const data of [mortgage, realtor]) {
      const result = run(data)
      const sum = result.months.reduce((total, month) => total + month.revenue, 0)
      expect(sum).toBeCloseTo(result.summary.total, 1)
    }
  })

  it('makes each month revenue its charges less its refunds', () => {
    for (const month of run(mortgage).months)
      expect(month.revenue).toBeCloseTo(month.charges - month.refunds, 2)
  })

  it('narrows the records, the total and the months with the date range', () => {
    const all = run(mortgage)
    const recent = run(mortgage, '90')
    expect(recent.records.length).toBeLessThan(all.records.length)
    expect(recent.summary.total).toBeLessThan(all.summary.total)
    expect(recent.months).toHaveLength(4)
    expect(recent.summary.mrr).toBe(all.summary.mrr) // a point in time, not a range
    expect(recent.summary.outstanding).toBe(all.summary.outstanding)
  })

  it('counts failed payments with their amount', () => {
    const s = run(mortgage).summary
    const failed = mortgage.transactions.filter((t) => t.type === 'CHARGE' && t.status === 'FAILED')
    expect(s.failedCount).toBe(failed.length)
    expect(s.failedAmount).toBeCloseTo(
      failed.reduce((sum, t) => sum + t.amount, 0),
      2,
    )
  })

  it('breaks collected revenue down by plan, customer and method, each adding up to it', () => {
    const result = run(mortgage)
    for (const items of [result.byPlan, result.byTenant, result.byMethod]) {
      expect(items.reduce((sum, item) => sum + item.value, 0)).toBeCloseTo(result.summary.total, 1)
    }
    expect(result.byPlan[0].value).toBeGreaterThanOrEqual(result.byPlan.at(-1)!.value)
  })

  it('shows charges by payment status, including failed and pending ones', () => {
    const labels = run(mortgage).byStatus.map((s) => s.label)
    expect(labels).toEqual(expect.arrayContaining(['Succeeded', 'Failed', 'Pending']))
  })

  it('reports growth of the last full month, and none when there is no month before it', () => {
    expect(run(mortgage).summary.growthMonth).toBe('2026-09')
    const empty = computeRevenue({
      transactions: [] as Transaction[],
      invoices: [],
      subscriptions: [],
      plans: [],
      range: ALL,
      allMonths: COST_MONTHS,
    })
    expect(empty.summary).toMatchObject({ total: 0, mrr: 0, growth: null, failedCount: 0 })
    expect(empty.records).toEqual([])
  })
})
