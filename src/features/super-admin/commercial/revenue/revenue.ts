import { ALL } from '@/components/admin/table-state'
import {
  CURRENT_MONTH,
  monthLabel,
  monthOf,
  percentChange,
  previousMonth,
  round2,
} from '@/features/super-admin/commercial/shared/format'
import { inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { planName, tenantName } from '@/features/super-admin/commercial/shared/lookups'
import type { BreakdownItem } from '@/features/super-admin/commercial/shared/commercial-charts'
import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import type {
  Invoice,
  PaymentMethod,
  Plan,
  Subscription,
  Transaction,
  TransactionStatus,
} from '@/mocks/commercial/types'

/** One line of the revenue table: a charge, or a refund (which takes revenue back). */
export interface RevenueRecord {
  id: string
  reference: string
  tenantId: string
  invoiceId: string | null
  invoiceNumber: string | null
  planId: string | null
  gatewayId: string
  method: PaymentMethod
  methodLabel: string
  type: 'CHARGE' | 'REFUND'
  status: TransactionStatus
  /** Signed: a refund is negative. */
  amount: number
  fee: number
  /** The amount less the gateway's fee; for a refund, the same as the amount. */
  net: number
  currency: Transaction['currency']
  occurredAt: string
}

/** The charges and refunds among the transactions, as revenue records. Credits, prorations and adjustments are not revenue. */
export function revenueRecords(
  transactions: readonly Transaction[],
  invoices: readonly Invoice[],
): RevenueRecord[] {
  const numberById = new Map(invoices.map((i) => [i.id, i.number]))
  return transactions
    .filter(
      (t): t is Transaction & { type: 'CHARGE' | 'REFUND' } => t.type === 'CHARGE' || t.type === 'REFUND',
    )
    .map((t) => {
      const amount = t.type === 'REFUND' ? -t.amount : t.amount
      return {
        id: t.id,
        reference: t.reference,
        tenantId: t.tenantId,
        invoiceId: t.invoiceId,
        invoiceNumber: t.invoiceId ? (numberById.get(t.invoiceId) ?? null) : null,
        planId: t.planId,
        gatewayId: t.gatewayId,
        method: t.method,
        methodLabel: t.methodLabel,
        type: t.type,
        status: t.status,
        amount,
        fee: t.fee,
        net: round2(amount - t.fee),
        currency: t.currency,
        occurredAt: t.occurredAt,
      }
    })
}

/** Money that came in: succeeded charges less succeeded refunds. */
export const collected = (records: readonly RevenueRecord[]) =>
  round2(records.filter((r) => r.status === 'SUCCEEDED').reduce((sum, r) => sum + r.amount, 0))

/** Monthly recurring revenue: the monthly value of the subscriptions that are active now. A trial, a suspended or a cancelled subscription is not counted. */
export const monthlyRecurringRevenue = (subscriptions: readonly Subscription[]) =>
  round2(subscriptions.filter((s) => s.status === 'ACTIVE').reduce((sum, s) => sum + s.mrr, 0))

/** What invoices still owe: pending, overdue and partly paid invoices. A draft or a void invoice owes nothing yet. */
export const outstandingBalance = (invoices: readonly Invoice[]) =>
  round2(
    invoices
      .filter((i) => i.status === 'PENDING' || i.status === 'OVERDUE' || i.status === 'PARTIALLY_PAID')
      .reduce((sum, i) => sum + i.amountDue, 0),
  )

/** The months ("YYYY-MM") from the first month a range reaches to the current month. */
export function monthsInRange(range: string, allMonths: readonly string[]): string[] {
  if (range === ALL) return [...allMonths]
  const first = monthOf(new Date(MOCK_NOW - Number(range) * 86_400_000).toISOString())
  return allMonths.filter((month) => month >= first)
}

export interface RevenueSummary {
  total: number
  mrr: number
  arr: number
  thisMonth: number
  outstanding: number
  /** Last full month against the month before it, in percent; null when there is nothing to compare with. */
  growth: number | null
  growthMonth: string
  activePaid: number
  failedCount: number
  failedAmount: number
}

export interface RevenueData {
  summary: RevenueSummary
  records: RevenueRecord[]
  months: Array<{
    month: string
    label: string
    revenue: number
    charges: number
    refunds: number
    mrr: number
  }>
  byPlan: BreakdownItem[]
  byStatus: BreakdownItem[]
  byTenant: BreakdownItem[]
  byMethod: BreakdownItem[]
}

const sortDesc = (items: BreakdownItem[]) =>
  items.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))

function sumBy(records: readonly RevenueRecord[], key: (r: RevenueRecord) => string): BreakdownItem[] {
  const totals = new Map<string, number>()
  for (const record of records)
    totals.set(key(record), round2((totals.get(key(record)) ?? 0) + record.amount))
  return sortDesc([...totals.entries()].map(([label, value]) => ({ label, value })))
}

/** The monthly recurring revenue a month had: subscriptions that had started and not been cancelled by its end. */
export function mrrOfMonth(subscriptions: readonly Subscription[], month: string): number {
  if (month === CURRENT_MONTH) return monthlyRecurringRevenue(subscriptions)
  const monthEnd = `${month}-31T23:59:59Z`
  return round2(
    subscriptions
      .filter(
        (s) =>
          s.status !== 'TRIAL' &&
          s.startedAt <= monthEnd &&
          (!s.cancelledAt || s.cancelledAt.slice(0, 7) > month),
      )
      .reduce((sum, s) => sum + s.mrr, 0),
  )
}

/** Everything the Revenue Overview shows for one product, for the records in a date range. */
export function computeRevenue(input: {
  transactions: readonly Transaction[]
  invoices: readonly Invoice[]
  subscriptions: readonly Subscription[]
  plans: readonly Plan[]
  range: string
  allMonths: readonly string[]
}): RevenueData {
  const all = revenueRecords(input.transactions, input.invoices)
  const records = all.filter((r) => inDateRange(r.occurredAt, input.range))
  const collectedRecords = records.filter((r) => r.status === 'SUCCEEDED')
  const mrr = monthlyRecurringRevenue(input.subscriptions)

  const monthTotal = (month: string) => collected(all.filter((r) => monthOf(r.occurredAt) === month))
  const growthMonth = previousMonth(CURRENT_MONTH)
  const failed = records.filter((r) => r.type === 'CHARGE' && r.status === 'FAILED')

  const months = monthsInRange(input.range, input.allMonths).map((month) => {
    const inMonth = collectedRecords.filter((r) => monthOf(r.occurredAt) === month)
    const charges = round2(inMonth.filter((r) => r.type === 'CHARGE').reduce((sum, r) => sum + r.amount, 0))
    const refunds = round2(-inMonth.filter((r) => r.type === 'REFUND').reduce((sum, r) => sum + r.amount, 0))
    return {
      month,
      label: monthLabel(month),
      revenue: round2(charges - refunds),
      charges,
      refunds,
      mrr: mrrOfMonth(input.subscriptions, month),
    }
  })

  return {
    summary: {
      total: collected(records),
      mrr,
      arr: round2(mrr * 12),
      thisMonth: monthTotal(CURRENT_MONTH),
      outstanding: outstandingBalance(input.invoices),
      growth: percentChange(monthTotal(growthMonth), monthTotal(previousMonth(growthMonth))),
      growthMonth,
      activePaid: input.subscriptions.filter((s) => s.status === 'ACTIVE' && s.mrr > 0).length,
      failedCount: failed.length,
      failedAmount: round2(failed.reduce((sum, r) => sum + r.amount, 0)),
    },
    records,
    months,
    byPlan: sumBy(collectedRecords, (r) => planName(input.plans, r.planId)),
    byStatus: sortDesc(
      (['SUCCEEDED', 'PENDING', 'FAILED'] as const)
        .map((status) => ({
          label: humanize(status),
          value: round2(
            records
              .filter((r) => r.type === 'CHARGE' && r.status === status)
              .reduce((sum, r) => sum + r.amount, 0),
          ),
        }))
        .filter((item) => item.value > 0),
    ),
    byTenant: sumBy(collectedRecords, (r) => tenantName(r.tenantId)),
    byMethod: sumBy(collectedRecords, (r) => humanize(r.method)),
  }
}
