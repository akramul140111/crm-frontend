import { LEAD_STATUSES, type LeadStatus } from '@/features/team-admin/leads-crm/types'
import {
  dealKey,
  feeAmount,
  feeDealKey,
  type PartnerDeal,
} from '@/features/team-admin/partners/partner-model'
import type { ReferralFee, ReferralPartner } from '@/features/team-admin/partners/partner-types'

export interface StatusShare {
  status: LeadStatus
  count: number
  /** The count against the most common status, 0 to 1: the length of its bar. */
  share: number
}

/** How the leads a partner sent stand, by status, in the order of a lead's life. Merged duplicates and empty statuses are left out. */
export function leadStatusMix(leads: ReadonlyArray<{ status: string }>): StatusShare[] {
  const own = leads.filter((l) => l.status !== 'MERGED')
  const rows = LEAD_STATUSES.filter((s) => s !== 'MERGED')
    .map((status) => ({ status, count: own.filter((l) => l.status === status).length }))
    .filter((r) => r.count > 0)
  const biggest = Math.max(0, ...rows.map((r) => r.count))
  return rows.map((r) => ({ ...r, share: biggest === 0 ? 0 : r.count / biggest }))
}

export interface PartnerDealRow {
  deal: PartnerDeal
  /** The fee made for the deal: a pending or paid one, else a cancelled one, else null. */
  fee: ReferralFee | null
  /** What the partner's agreement would give on the deal when there is no live fee for it, or null when none is due. */
  expected: number | null
}

const DEAD_DEAL = new Set(['CANCELLED', 'WITHDRAWN', 'DENIED'])

/** The deals a partner sent, each with the fee made for it or the fee it is expected to earn. Closed deals first. */
export function partnerDealRows(
  partner: ReferralPartner,
  deals: readonly PartnerDeal[],
  fees: readonly ReferralFee[],
): PartnerDealRow[] {
  return deals
    .filter((d) => d.partnerId === partner.id)
    .map((deal) => {
      const own = fees.filter((f) => f.partnerId === partner.id && feeDealKey(f) === dealKey(deal))
      const fee = own.find((f) => f.status !== 'CANCELLED') ?? own[0] ?? null
      const earns =
        fee === null || fee.status === 'CANCELLED'
          ? partner.referralFeeEnabled &&
            partner.referralFeeType !== null &&
            partner.referralFeeValue !== null &&
            !DEAD_DEAL.has(deal.status)
          : false
      return {
        deal,
        fee,
        expected:
          earns && partner.referralFeeType !== null && partner.referralFeeValue !== null
            ? feeAmount(partner.referralFeeType, partner.referralFeeValue, deal.basisAmount)
            : null,
      }
    })
    .sort((a, b) => Number(b.deal.closed) - Number(a.deal.closed) || a.deal.label.localeCompare(b.deal.label))
}

/** The internal notes of a partner, one per line, empty lines left out. */
export const noteLines = (notes: string | null): string[] =>
  (notes ?? '')
    .split('\n')
    .map((n) => n.trim())
    .filter(Boolean)
