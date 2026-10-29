import {
  CURRENT_MONTH,
  monthLabel,
  monthOf,
  percentChange,
  previousMonth,
  round2,
} from '@/features/super-admin/commercial/shared/format'
import type { BreakdownItem } from '@/features/super-admin/commercial/shared/commercial-charts'
import { monthsInRange, collected, revenueRecords } from '@/features/super-admin/commercial/revenue/revenue'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import type { CostCategory, CostRecord, Gateway, Invoice, Transaction } from '@/mocks/commercial/types'

/** The name of a cost category for a person: "AWS", "Third-party integration", "AI usage"... */
export function costCategoryLabel(category: CostCategory): string {
  if (category === 'AWS') return 'AWS'
  if (category === 'THIRD_PARTY') return 'Third-party integration'
  return humanize(category)
}

const PROVIDER_NAME = { STRIPE: 'Stripe', CHARGEBEE: 'Chargebee', MANUAL: 'Manual payments' } as const

/**
 * The payment processing fees of a product: what the gateways kept from succeeded charges, one record per
 * gateway provider and month. They are worked out from the transactions, so they always match the
 * Transaction Ledger and move with it.
 */
export function paymentProcessingCosts(
  crm: CrmModule,
  transactions: readonly Transaction[],
  gateways: readonly Gateway[],
): CostRecord[] {
  const totals = new Map<string, number>()
  for (const t of transactions) {
    if (t.type !== 'CHARGE' || t.status !== 'SUCCEEDED' || t.fee <= 0) continue
    const provider = gateways.find((g) => g.id === t.gatewayId)?.provider ?? 'STRIPE'
    const key = `${monthOf(t.occurredAt)}|${provider}`
    totals.set(key, round2((totals.get(key) ?? 0) + t.fee))
  }
  return [...totals.entries()]
    .map(([key, amount]) => {
      const [period, provider] = key.split('|') as [string, keyof typeof PROVIDER_NAME]
      const current = period === CURRENT_MONTH
      const [year, month] = period.split('-').map(Number)
      return {
        id: `cost_${crm[0]}_${period}_fees_${provider.toLowerCase()}`,
        crm,
        category: 'PAYMENT_PROCESSING' as const,
        description: `${PROVIDER_NAME[provider]} processing fees`,
        provider: PROVIDER_NAME[provider],
        amount,
        currency: 'USD' as const,
        period,
        status: current ? ('ACCRUED' as const) : ('POSTED' as const),
        recordedAt: new Date(Date.UTC(year, current ? month - 1 : month, current ? 20 : 3, 9))
          .toISOString()
          .replace('.000Z', 'Z'),
        tenantId: null,
      }
    })
    .sort((a, b) => a.period.localeCompare(b.period) || a.provider.localeCompare(b.provider))
}

export interface CostSummary {
  total: number
  monthly: number
  infrastructure: number
  ai: number
  processing: number
  support: number
  /** Last full month against the month before it, in percent. */
  growth: number | null
  growthMonth: string
  /** Revenue collected in the range less the costs of the range, or null when there was no revenue. */
  netRevenue: number | null
  margin: number | null
}

export interface CostData {
  summary: CostSummary
  records: CostRecord[]
  months: Array<{ month: string; label: string; costs: number; revenue: number }>
  byCategory: BreakdownItem[]
  byProvider: BreakdownItem[]
}

const sum = (records: readonly CostRecord[], pick: (r: CostRecord) => boolean = () => true) =>
  round2(records.filter(pick).reduce((total, r) => total + r.amount, 0))

const rank = (totals: Map<string, number>): BreakdownItem[] =>
  [...totals.entries()]
    .map(([label, value]) => ({ label, value: round2(value) }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))

/** Everything the Cost Overview shows for one product, for the costs of the months in a date range. */
export function computeCosts(input: {
  costs: readonly CostRecord[]
  transactions: readonly Transaction[]
  invoices: readonly Invoice[]
  range: string
  allMonths: readonly string[]
}): CostData {
  const months = monthsInRange(input.range, input.allMonths)
  const records = input.costs.filter((c) => months.includes(c.period))
  const revenue = revenueRecords(input.transactions, input.invoices)
  const revenueOf = (month: string) => collected(revenue.filter((r) => monthOf(r.occurredAt) === month))
  const monthCost = (month: string) => sum(input.costs, (c) => c.period === month)
  const growthMonth = previousMonth(CURRENT_MONTH)

  const total = sum(records)
  const revenueInRange = round2(months.reduce((t, month) => t + revenueOf(month), 0))
  const byCategory = new Map<string, number>()
  const byProvider = new Map<string, number>()
  for (const r of records) {
    byCategory.set(
      costCategoryLabel(r.category),
      (byCategory.get(costCategoryLabel(r.category)) ?? 0) + r.amount,
    )
    byProvider.set(r.provider, (byProvider.get(r.provider) ?? 0) + r.amount)
  }
  const inCategory = (category: CostCategory) => sum(records, (r) => r.category === category)

  return {
    summary: {
      total,
      monthly: monthCost(CURRENT_MONTH),
      infrastructure: inCategory('INFRASTRUCTURE'),
      ai: inCategory('AI_USAGE'),
      processing: inCategory('PAYMENT_PROCESSING'),
      support: inCategory('SUPPORT_OPERATIONS'),
      growth: percentChange(monthCost(growthMonth), monthCost(previousMonth(growthMonth))),
      growthMonth,
      netRevenue: revenueInRange > 0 ? round2(revenueInRange - total) : null,
      margin: revenueInRange > 0 ? ((revenueInRange - total) / revenueInRange) * 100 : null,
    },
    records,
    months: months.map((month) => ({
      month,
      label: monthLabel(month),
      costs: monthCost(month),
      revenue: revenueOf(month),
    })),
    byCategory: rank(byCategory),
    byProvider: rank(byProvider),
  }
}
