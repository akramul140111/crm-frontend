import { monthLabel, round2 } from '@/features/super-admin/commercial/shared/format'
import type { BreakdownItem } from '@/features/super-admin/commercial/shared/commercial-charts'
import type { Partner, RevenueRecord } from '@/mocks/white-label/types'

/**
 * The figures of a set of revenue records. Every record is a payment split in two: `partnerAmount` goes to the
 * partner and `platformAmount` is the platform's application fee, so `total = partnerShare + commission`.
 *
 * - `total`: the gross, everything the sub-tenants paid.
 * - `partnerShare`: the partners' share of it. `paid` and `pending` are the parts of it that are settled and held.
 * - `commission`: the platform's share of it, the application fee it earns on every payment.
 * - `platformRevenue`: the part of the commission that is collected, from settled payments.
 */
export interface RevenueSummary {
  total: number
  partnerShare: number
  commission: number
  platformRevenue: number
  paid: number
  pending: number
  failed: number
  records: number
  pendingCount: number
  failedCount: number
}

const sum = (records: readonly RevenueRecord[], pick: (r: RevenueRecord) => number) =>
  round2(records.reduce((total, r) => total + pick(r), 0))

export function summarizeRevenue(records: readonly RevenueRecord[]): RevenueSummary {
  const settled = records.filter((r) => r.payoutStatus === 'SETTLED')
  const pending = records.filter((r) => r.payoutStatus === 'PENDING')
  const failed = records.filter((r) => r.payoutStatus === 'FAILED')
  return {
    total: sum(records, (r) => r.grossAmount),
    partnerShare: sum(records, (r) => r.partnerAmount),
    commission: sum(records, (r) => r.platformAmount),
    platformRevenue: sum(settled, (r) => r.platformAmount),
    paid: sum(settled, (r) => r.partnerAmount),
    pending: sum(pending, (r) => r.partnerAmount),
    failed: sum(failed, (r) => r.partnerAmount),
    records: records.length,
    pendingCount: pending.length,
    failedCount: failed.length,
  }
}

/** The records of one partner. */
export const recordsOf = (records: readonly RevenueRecord[], partnerId: string) =>
  records.filter((r) => r.partnerId === partnerId)

export type MonthlyRevenue = {
  month: string
  label: string
  total: number
  partner: number
  platform: number
}

/** Gross, partner share and platform share for each billing period that has a record, oldest first. */
export function monthlyRevenue(records: readonly RevenueRecord[]): MonthlyRevenue[] {
  const months = [...new Set(records.map((r) => r.billingPeriod))].sort()
  return months.map((month) => {
    const rows = records.filter((r) => r.billingPeriod === month)
    return {
      month,
      label: monthLabel(month),
      total: sum(rows, (r) => r.grossAmount),
      partner: sum(rows, (r) => r.partnerAmount),
      platform: sum(rows, (r) => r.platformAmount),
    }
  })
}

/** Gross revenue by partner, largest first. */
export function revenueByPartner(
  records: readonly RevenueRecord[],
  partners: readonly Partner[],
): BreakdownItem[] {
  const totals = new Map<string, number>()
  for (const r of records) totals.set(r.partnerId, (totals.get(r.partnerId) ?? 0) + r.grossAmount)
  return [...totals.entries()]
    .map(([id, value]) => ({ label: partners.find((p) => p.id === id)?.name ?? id, value: round2(value) }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
}
