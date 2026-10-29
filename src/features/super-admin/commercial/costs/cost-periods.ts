import { costCategoryLabel, paymentProcessingCosts } from '@/features/super-admin/commercial/costs/costs'
import { collected, revenueRecords } from '@/features/super-admin/commercial/revenue/revenue'
import {
  currentWindow,
  periodBuckets,
  previousWindow,
  type PeriodWindow,
  type RevenuePeriod,
} from '@/features/super-admin/commercial/revenue/periods'
import type { BreakdownItem } from '@/features/super-admin/commercial/shared/commercial-charts'
import { monthOf, percentChange, round2 } from '@/features/super-admin/commercial/shared/format'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { initialGateways } from '@/mocks/commercial/gateways'
import type { CostRecord, Invoice, Transaction } from '@/mocks/commercial/types'

/** The Cost Overview has no weekly view: costs are booked by month, and by day only when added by hand. */
export const COST_PERIODS = ['DAILY', 'MONTHLY', 'YEARLY'] as const satisfies readonly RevenuePeriod[]
export type CostPeriod = (typeof COST_PERIODS)[number]

/** What the cost cards show for one stretch of time. `total` is every category; the others are the ones with a card. */
export interface CostFigures {
  total: number
  aws: number
  thirdParty: number
  infrastructure: number
  ai: number
  processing: number
  support: number
}

const KEYS = ['total', 'aws', 'thirdParty', 'infrastructure', 'ai', 'processing', 'support'] as const

const CATEGORY_KEY: Partial<Record<CostRecord['category'], Exclude<keyof CostFigures, 'total'>>> = {
  AWS: 'aws',
  THIRD_PARTY: 'thirdParty',
  INFRASTRUCTURE: 'infrastructure',
  AI_USAGE: 'ai',
  PAYMENT_PROCESSING: 'processing',
  SUPPORT_OPERATIONS: 'support',
}

const EMPTY: CostFigures = {
  total: 0,
  aws: 0,
  thirdParty: 0,
  infrastructure: 0,
  ai: 0,
  processing: 0,
  support: 0,
}

/** A small, fixed ripple (85% to 115%) so the days of a month are not all the same, whatever the record. */
const dayWeight = (seed: number, day: number) => 0.85 + ((seed + day * 3) % 7) * 0.05
const seedOf = (id: string) => [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0)

/** The days of a record's month that carry cost: all of them, or for the current month the days up to the sample moment. */
function activeDays(period: string, now: number): number {
  const [year, month] = period.split('-').map(Number)
  const inMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return period === monthOf(new Date(now).toISOString())
    ? Math.min(inMonth, new Date(now).getUTCDate())
    : inMonth
}

/**
 * The part of a cost that falls between two moments (both included). A cost added by hand falls on its day.
 * A monthly line is spread over the days of its month with a fixed ripple, so the days add up to the month
 * exactly and the Daily, Monthly and Yearly views always agree.
 */
export function costIn(record: CostRecord, start: number, end: number, now = MOCK_NOW): number {
  if (record.incurredOn) {
    const day = Date.parse(`${record.incurredOn}T00:00:00Z`)
    return day >= start && day <= end ? record.amount : 0
  }
  const [year, month] = record.period.split('-').map(Number)
  const seed = seedOf(record.id)
  let all = 0
  let inside = 0
  for (let day = 1; day <= activeDays(record.period, now); day += 1) {
    const weight = dayWeight(seed, day)
    all += weight
    const at = Date.UTC(year, month - 1, day)
    if (at >= start && at <= end) inside += weight
  }
  return all === 0 ? 0 : (record.amount * inside) / all
}

/** The costs between two moments, in total and for the categories that have a card. */
export function costFiguresIn(
  costs: readonly CostRecord[],
  start: number,
  end: number,
  now = MOCK_NOW,
): CostFigures {
  const f = { ...EMPTY }
  for (const record of costs) {
    const part = costIn(record, start, end, now)
    if (part === 0) continue
    f.total += part
    const key = CATEGORY_KEY[record.category]
    if (key) f[key] += part
  }
  for (const key of KEYS) f[key] = round2(f[key])
  return f
}

/**
 * The year before this one. The sample costs start in November 2025, so the sample holds nothing for it; these
 * are defined mock values instead (a fixed share of this year's figures, lower than this year's because costs
 * grow), so the Yearly view has a last year to compare with. They come from the starting data only and do not
 * move when a cost is added.
 */
const PRIOR_YEAR_SHARE: Record<keyof CostFigures, number> = {
  total: 0.74,
  aws: 0.7,
  thirdParty: 0.82,
  infrastructure: 0.78,
  ai: 0.45,
  processing: 0.68,
  support: 0.9,
}
/** The revenue of the year before, as a share of this year's, for the Yearly chart of costs against revenue. */
const PRIOR_YEAR_REVENUE_SHARE = 0.7

const startingCosts = (crm: CrmModule) => {
  const d = initialCrmCommercialData(crm)
  return [...d.costs, ...paymentProcessingCosts(crm, d.transactions, initialGateways)]
}

function priorYearBaseline(crm: CrmModule): { costs: CostFigures; revenue: number } {
  const year = currentWindow('YEARLY')
  const now = costFiguresIn(startingCosts(crm), year.start, year.end)
  const d = initialCrmCommercialData(crm)
  const revenue = collected(
    revenueRecords(d.transactions, d.invoices).filter((r) => {
      const at = Date.parse(r.occurredAt)
      return at >= year.start && at <= year.end
    }),
  )
  const costs = { ...EMPTY }
  for (const key of KEYS) costs[key] = round2(now[key] * PRIOR_YEAR_SHARE[key])
  return { costs, revenue: round2(revenue * PRIOR_YEAR_REVENUE_SHARE) }
}

export const COST_PRIOR_YEAR: Record<CrmModule, { costs: CostFigures; revenue: number }> = {
  mortgage: priorYearBaseline('mortgage'),
  realtor: priorYearBaseline('realtor'),
}

export type CostSlice = {
  key: string
  label: string
  costs: number
  revenue: number
}

export interface CostPeriodData {
  period: CostPeriod
  label: string
  previousLabel: string
  current: CostFigures
  previous: CostFigures
  /** The change of the total from the previous period, or null when that had no cost. */
  growth: number | null
  /** Revenue collected in the period, and what is left of it after the costs. Null when nothing was collected. */
  revenue: number
  netRevenue: number | null
  margin: number | null
  /** One slice per chart bucket (14 days, or last year and this year). The Monthly view uses the page's own months. */
  slices: CostSlice[]
  byCategory: BreakdownItem[]
  byProvider: BreakdownItem[]
}

/**
 * The previous period as a whole. Unlike revenue, a cost is booked for the whole month (the current month's
 * line is what has built up so far), so it is compared with the whole of the month before, not a part of it.
 */
function previousWholeWindow(period: RevenuePeriod, now: number): PeriodWindow {
  const previous = previousWindow(period, now)
  return { ...previous, end: currentWindow(period, now).start - 1 }
}

const within = (iso: string, start: number, end: number) => {
  const at = Date.parse(iso)
  return at >= start && at <= end
}

/** Everything the cost cards and the period charts need, for one CRM and one period. */
export function computeCostPeriod(input: {
  crm: CrmModule
  costs: readonly CostRecord[]
  transactions: readonly Transaction[]
  invoices: readonly Invoice[]
  period: CostPeriod
  now?: number
}): CostPeriodData {
  const { crm, costs, period, now = MOCK_NOW } = input
  const records = revenueRecords(input.transactions, input.invoices)
  const current = currentWindow(period, now)
  const previousW = previousWholeWindow(period, now)
  const figures = costFiguresIn(costs, current.start, current.end, now)
  const previous =
    period === 'YEARLY'
      ? COST_PRIOR_YEAR[crm].costs
      : costFiguresIn(costs, previousW.start, previousW.end, now)

  const revenueIn = (start: number, end: number) =>
    collected(records.filter((r) => within(r.occurredAt, start, end)))
  const revenue = revenueIn(current.start, current.end)

  const slices = periodBuckets(period, now).map((bucket, index): CostSlice => {
    const prior = period === 'YEARLY' && index === 0
    return {
      key: bucket.key,
      label: bucket.label,
      costs: prior
        ? COST_PRIOR_YEAR[crm].costs.total
        : costFiguresIn(costs, bucket.start, bucket.end, now).total,
      revenue: prior ? COST_PRIOR_YEAR[crm].revenue : revenueIn(bucket.start, bucket.end),
    }
  })

  const byCategory = new Map<string, number>()
  const byProvider = new Map<string, number>()
  for (const record of costs) {
    const part = costIn(record, current.start, current.end, now)
    if (part === 0) continue
    byCategory.set(record.category, (byCategory.get(record.category) ?? 0) + part)
    byProvider.set(record.provider, (byProvider.get(record.provider) ?? 0) + part)
  }
  const rank = (totals: Map<string, number>, name: (key: string) => string): BreakdownItem[] =>
    [...totals.entries()]
      .map(([key, value]) => ({ label: name(key), value: round2(value) }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))

  return {
    period,
    label: current.label,
    previousLabel: previousW.label,
    current: figures,
    previous,
    growth: percentChange(figures.total, previous.total),
    revenue,
    netRevenue: revenue > 0 ? round2(revenue - figures.total) : null,
    margin: revenue > 0 ? ((revenue - figures.total) / revenue) * 100 : null,
    slices,
    byCategory: rank(byCategory, (key) => costCategoryLabel(key as CostRecord['category'])),
    byProvider: rank(byProvider, (key) => key),
  }
}
