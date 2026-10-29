/**
 * The revenue records of each CRM's white-label ecosystem: the payments the sub-tenants made from July to
 * October 2026, each split between the platform and the partner at the partner's platform share (features PDF 1.2
 * Tier B: the platform's application fee is deducted at transaction time). They are built from the same partners,
 * sub-tenants and plans as the other pages, one CRM at a time, so a record only ever names a partner and a
 * sub-tenant of its own CRM, and the amounts add up exactly. A payment is for a subscription (the plan's monthly
 * price), and some sub-tenants also bought an add-on or a credit package. No real payment is behind any of it.
 */
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type {
  Partner,
  PayoutStatus,
  RevenueRecord,
  RevenueSource,
  SubTenant,
} from '@/mocks/white-label/types'

export const REVENUE_MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10'] as const

const round2 = (value: number) => Math.round(value * 100) / 100

/** The platform's share and the partner's share of a payment, which always add up to the payment. */
export function splitPayment(grossAmount: number, platformSharePercent: number) {
  const platformAmount = round2((grossAmount * platformSharePercent) / 100)
  return { platformAmount, partnerAmount: round2(grossAmount - platformAmount) }
}

type Draft = Omit<RevenueRecord, 'id'>

export function buildRevenue(
  crm: CrmModule,
  partners: readonly Partner[],
  subTenants: readonly SubTenant[],
  plans: readonly Plan[],
): RevenueRecord[] {
  const drafts: Draft[] = []
  subTenants.forEach((sub, index) => {
    const partner = partners.find((p) => p.id === sub.partnerId)
    const plan = plans.find((p) => p.id === sub.planId)
    if (!partner || !plan || sub.status === 'TRIAL') return
    const add = (month: string, day: number, source: RevenueSource, description: string, gross: number) => {
      const [year, m] = month.split('-').map(Number)
      const occurred = Date.UTC(year, m - 1, day, 7)
      if (occurred > MOCK_NOW || occurred < Date.parse(sub.createdAt)) return
      if (sub.cancelledAt && occurred >= Date.parse(sub.cancelledAt)) return
      // A sub-tenant that was suspended could not pay: the first payment after the suspension failed, and
      // nothing was collected after it.
      let status: PayoutStatus = 'SETTLED'
      if (sub.suspendedAt && occurred >= Date.parse(sub.suspendedAt)) {
        if (drafts.some((d) => d.subTenantId === sub.id && d.payoutStatus === 'FAILED')) return
        status = 'FAILED'
      } else if (
        partner.status === 'SUSPENDED' &&
        partner.suspendedAt &&
        occurred >= Date.parse(partner.suspendedAt)
      ) {
        // The partner is suspended: its share is held.
        status = 'PENDING'
      }
      const { platformAmount, partnerAmount } = splitPayment(gross, partner.platformSharePercent)
      drafts.push({
        crm,
        partnerId: partner.id,
        subTenantId: sub.id,
        source,
        description,
        billingPeriod: month,
        grossAmount: gross,
        platformSharePercent: partner.platformSharePercent,
        platformAmount,
        partnerAmount,
        payoutStatus: status,
        occurredAt: new Date(occurred).toISOString().replace('.000Z', 'Z'),
        settledAt: status === 'SETTLED' ? new Date(occurred).toISOString().replace('.000Z', 'Z') : null,
      })
    }
    REVENUE_MONTHS.forEach((month, monthIndex) => {
      add(
        month,
        1 + ((index * 3 + monthIndex * 2) % 24),
        'SUBSCRIPTION',
        `${plan.name}, monthly`,
        plan.priceMonthly,
      )
    })
    if (index % 3 === 0) add('2026-09', 3 + (index % 20), 'ADD_ON', 'E-signature add-on', 49)
    if (index % 4 === 1)
      add('2026-10', 2 + (index % 15), 'CREDIT_PACKAGE', 'Credit package, 1,000 SMS credits', 60)
  })
  return drafts
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.subTenantId.localeCompare(b.subTenantId))
    .map((draft, index) => ({ id: `rev_${crm[0]}_${String(index + 1).padStart(3, '0')}`, ...draft }))
}
