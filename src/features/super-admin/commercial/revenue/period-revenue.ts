import { monthOf, percentChange, round2 } from '@/features/super-admin/commercial/shared/format'
import {
  currentWindow,
  periodBuckets,
  previousWindow,
  type RevenuePeriod,
} from '@/features/super-admin/commercial/revenue/periods'
import {
  mrrOfMonth,
  revenueRecords,
  type RevenueRecord,
} from '@/features/super-admin/commercial/revenue/revenue'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData, revenueStreamsFor } from '@/mocks/commercial/by-crm'
import type { Invoice, RevenueStream, Subscription, Transaction } from '@/mocks/commercial/types'

/** The revenue of one period, split by where it came from. `total` is the five sources added up. */
export type Figures = {
  /** Subscription charges less refunds, and the payments tenants made on top of their subscription. */
  tenant: number
  /** Fees from white-label partners. */
  wlp: number
  addOn: number
  optional: number
  aiCredit: number
  total: number
  /** Failed charges and failed payments of any source. A count, and the amount that did not come in. */
  failedCount: number
  failedAmount: number
}

export const SOURCE_KEYS = ['tenant', 'wlp', 'addOn', 'optional', 'aiCredit'] as const
export type SourceKey = (typeof SOURCE_KEYS)[number]

export const SOURCE_LABEL: Record<SourceKey, string> = {
  tenant: 'Tenant Revenue',
  wlp: 'White Label Partner Revenue',
  addOn: 'Add-ons Revenue',
  optional: 'Optional Modules Revenue',
  aiCredit: 'AI Credit Revenue',
}

const STREAM_KEY: Record<Exclude<RevenueStream['category'], 'TENANT_PAYMENT'>, SourceKey> = {
  WHITE_LABEL_PARTNER: 'wlp',
  ADD_ON: 'addOn',
  OPTIONAL_MODULE: 'optional',
  AI_CREDIT: 'aiCredit',
}

const EMPTY: Figures = {
  tenant: 0,
  wlp: 0,
  addOn: 0,
  optional: 0,
  aiCredit: 0,
  total: 0,
  failedCount: 0,
  failedAmount: 0,
}

const within = (iso: string, start: number, end: number) => {
  const at = Date.parse(iso)
  return at >= start && at <= end
}

/** The revenue and failed payments between two moments (both included), from the charges and the other entries. */
export function figuresIn(
  records: readonly RevenueRecord[],
  streams: readonly RevenueStream[],
  start: number,
  end: number,
): Figures {
  const f = { ...EMPTY }
  for (const r of records) {
    if (!within(r.occurredAt, start, end)) continue
    if (r.status === 'SUCCEEDED') f.tenant += r.amount
    else if (r.status === 'FAILED' && r.type === 'CHARGE') {
      f.failedCount += 1
      f.failedAmount += r.amount
    }
  }
  for (const s of streams) {
    if (!within(s.occurredAt, start, end)) continue
    if (s.status === 'FAILED') {
      f.failedCount += 1
      f.failedAmount += s.amount
      continue
    }
    const key = s.category === 'TENANT_PAYMENT' ? 'tenant' : STREAM_KEY[s.category]
    f[key] += s.amount
  }
  for (const key of SOURCE_KEYS) f[key] = round2(f[key])
  f.failedAmount = round2(f.failedAmount)
  f.total = round2(SOURCE_KEYS.reduce((sum, key) => sum + f[key], 0))
  return f
}

/**
 * The year before this one, up to today's date. The sample data starts in November 2025, so it holds nothing
 * for that span; these are defined mock values instead (a fixed share of this year's figures, a different one
 * for each source and CRM), so the Yearly view has a previous year to compare with. They are fixed once, from
 * the starting data, and do not move when a payment is marked as paid.
 */
const BASELINE_SHARE: Record<CrmModule, Record<SourceKey, number>> = {
  mortgage: { tenant: 0.62, wlp: 0.55, addOn: 0.8, optional: 1.12, aiCredit: 0.35 },
  realtor: { tenant: 0.7, wlp: 0.9, addOn: 1.2, optional: 0.6, aiCredit: 0.5 },
}

function priorYearBaseline(crm: CrmModule): Figures {
  const data = initialCrmCommercialData(crm)
  const year = currentWindow('YEARLY')
  const now = figuresIn(
    revenueRecords(data.transactions, data.invoices),
    revenueStreamsFor(crm),
    year.start,
    year.end,
  )
  const f = { ...EMPTY }
  for (const key of SOURCE_KEYS) f[key] = round2(now[key] * BASELINE_SHARE[crm][key])
  f.total = round2(SOURCE_KEYS.reduce((sum, key) => sum + f[key], 0))
  f.failedCount = Math.round(now.failedCount * 0.8)
  f.failedAmount = round2(now.failedAmount * 0.7)
  return f
}

export const PRIOR_YEAR_BASELINE: Record<CrmModule, Figures> = {
  mortgage: priorYearBaseline('mortgage'),
  realtor: priorYearBaseline('realtor'),
}

export type PeriodSlice = Figures & {
  key: string
  label: string
  /** Subscription revenue only, as the page's existing charts show it: the charges less the refunds. */
  revenue: number
  charges: number
  refunds: number
  mrr: number
}

export interface PeriodRevenue {
  period: RevenuePeriod
  label: string
  previousLabel: string
  current: Figures
  previous: Figures
  /** The growth of the total against the previous equivalent period, or null when that had no revenue. */
  growth: number | null
  /** One slice per chart bucket (day, week, month, or year to date). */
  slices: PeriodSlice[]
}

/** Everything the period cards, the source table and the period charts need, for one CRM and one period. */
export function computePeriodRevenue(input: {
  crm: CrmModule
  transactions: readonly Transaction[]
  invoices: readonly Invoice[]
  subscriptions: readonly Subscription[]
  period: RevenuePeriod
  now?: number
}): PeriodRevenue {
  const { crm, period, now = MOCK_NOW } = input
  const records = revenueRecords(input.transactions, input.invoices)
  const streams = revenueStreamsFor(crm)
  const current = currentWindow(period, now)
  const previousW = previousWindow(period, now)
  // The Yearly view compares with the mock baseline; the others compare with real records.
  const previous =
    period === 'YEARLY'
      ? PRIOR_YEAR_BASELINE[crm]
      : figuresIn(records, streams, previousW.start, previousW.end)
  const figures = figuresIn(records, streams, current.start, current.end)

  const buckets = periodBuckets(period, now)
  const slices = buckets.map((bucket, index): PeriodSlice => {
    const useBaseline = period === 'YEARLY' && index === 0
    const f = useBaseline ? PRIOR_YEAR_BASELINE[crm] : figuresIn(records, streams, bucket.start, bucket.end)
    const inBucket = records.filter(
      (r) => r.status === 'SUCCEEDED' && within(r.occurredAt, bucket.start, bucket.end),
    )
    const charges = round2(inBucket.filter((r) => r.type === 'CHARGE').reduce((sum, r) => sum + r.amount, 0))
    const refunds = round2(-inBucket.filter((r) => r.type === 'REFUND').reduce((sum, r) => sum + r.amount, 0))
    const month = monthOf(new Date(bucket.end).toISOString())
    return {
      ...f,
      key: bucket.key,
      label: bucket.label,
      revenue: round2(charges - refunds),
      charges,
      refunds,
      mrr: mrrOfMonth(input.subscriptions, month),
    }
  })

  return {
    period,
    label: current.label,
    previousLabel: previousW.label,
    current: figures,
    previous,
    growth: percentChange(figures.total, previous.total),
    slices,
  }
}
