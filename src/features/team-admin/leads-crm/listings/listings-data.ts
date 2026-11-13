import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import { SAMPLE_RECORDS, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import { contacts } from '@/mocks/modules/lead-management'
import { transactionMilestones } from '@/mocks/modules/offers-transactions'
import { ALL_PHASES } from '@/features/team-admin/workflow/phases'

const DAY = 24 * 3600 * 1000

const addressIn = (data: RecordsData, propertyId: string | null) => {
  const a = data.properties.find((p) => p.id === propertyId)?.address
  return a ? `${a.street}, ${a.city}` : 'Unknown property'
}

const contactName = (contactId: string | undefined) =>
  contacts.find((c) => c.id === contactId)?.fullName ?? null

/**
 * Where a record sits in the Realtor workflow, by its status: the phase id the documents use, or null when it is out of the
 * line (an expired listing, a rejected offer, a cancelled deal).
 */
export const LISTING_PHASE: Record<string, string> = {
  COMING_SOON: 'LISTING_PERIOD',
  ACTIVE: 'LISTING_PERIOD',
  UNDER_CONTRACT: 'UNDER_CONTRACT',
  PENDING: 'UNDER_CONTRACT',
  SOLD: 'CLOSING',
}
export const OFFER_PHASE: Record<string, string> = {
  DRAFT: 'OFFER_NEGOTIATION',
  SUBMITTED: 'OFFER_NEGOTIATION',
  ACCEPTED: 'UNDER_CONTRACT',
}
export const DEAL_PHASE: Record<string, string> = { UNDER_CONTRACT: 'UNDER_CONTRACT', CLOSED: 'CLOSING' }

/** The number and name of a Realtor workflow phase, for showing it: "5. Under Contract". Null for a record out of the line. */
export function phaseLabel(phaseId: string | null): string | null {
  const phase = ALL_PHASES.find((p) => p.id === phaseId)
  return phase ? `${phase.number}. ${phase.name}` : null
}

export interface ListingRow {
  id: string
  /** The lead of the seller the listing is for, or null for a listing with no seller of ours (a listing found through the MLS feed, for example). */
  leadId: string | null
  address: string
  status: string
  /** Our own listing, or one found through the MLS feed. */
  side: string
  price: number
  agentUserId: string | null
  daysOnMarket: number
  views: number
  saves: number
  inquiries: number
  showings: number
  offers: number
  priceChanges: number
  soldPrice: number | null
  phaseId: string | null
}

export interface OfferRow {
  id: string
  /** The lead of our buyer who is making the offer, or null when the buyer is not ours. */
  buyerLeadId: string | null
  /** The lead of our seller whose listing the offer is on, or null when the listing has no seller of ours. */
  sellerLeadId: string | null
  address: string
  /** Who is buying, or the outside counterpart when the buyer is not one of ours. */
  buyer: string
  amount: number
  status: string
  agentUserId: string | null
  financing: string
  expiresAt: string | null
  respondedAt: string | null
  contingencies: string[]
  phaseId: string | null
}

export interface TransactionRow {
  id: string
  address: string
  side: string
  client: string
  price: number
  status: string
  agentUserId: string | null
  contractDate: string | null
  closingDate: string | null
  commission: number
  milestonesDone: number
  milestonesTotal: number
  overdueMilestones: number
  /** The lead the deal came from, so its phase can be checked against the lead's records. */
  leadId: string | null
  phaseId: string | null
}

/** The listings of one organization with how each is performing. */
export function listingRows(tenantId: string | null, data: RecordsData = SAMPLE_RECORDS): ListingRow[] {
  const sellerOf = (l: RecordsData['listings'][number]) =>
    data.sellers.find((s) => s.id === l.sellerId || s.listingId === l.id)
  return data.listings
    .filter((l) => l.tenantId === tenantId)
    .map((l) => ({
      id: l.id,
      leadId: sellerOf(l)?.leadId ?? null,
      address: addressIn(data, l.propertyId),
      status: l.status,
      side: l.listingSide,
      price: l.listPrice,
      agentUserId: l.listingAgentUserId,
      daysOnMarket: l.daysOnMarket,
      views: l.performance.portalViews,
      saves: l.performance.saves,
      inquiries: l.performance.inquiries,
      showings: l.performance.showings,
      offers: l.performance.offers,
      priceChanges: l.priceChanges.length,
      soldPrice: l.soldPrice ?? null,
      phaseId: LISTING_PHASE[l.status] ?? null,
    }))
}

export function offerRows(tenantId: string | null, data: RecordsData = SAMPLE_RECORDS): OfferRow[] {
  const { buyers, sellers } = data
  return data.offers
    .filter((o) => o.tenantId === tenantId)
    .map((o) => {
      const buyer = buyers.find((b) => b.id === o.buyerId)
      const listing = data.listings.find((l) => l.id === o.listingId)
      const seller = sellers.find(
        (s) => s.id === o.sellerId || (listing && (s.id === listing.sellerId || s.listingId === listing.id)),
      )
      return {
        id: o.id,
        buyerLeadId: buyer?.leadId ?? null,
        sellerLeadId: seller?.leadId ?? null,
        address: addressIn(data, o.propertyId),
        buyer: contactName(buyer?.contactId) ?? o.externalCounterpartyAgent ?? 'Outside buyer',
        amount: o.currentAmount,
        status: o.status,
        agentUserId: o.buyerAgentUserId ?? o.listingAgentUserId,
        financing: humanize(o.financingType),
        expiresAt: o.expiresAt,
        respondedAt: o.respondedAt,
        contingencies: o.contingencies.map((c) => humanize(c)),
        phaseId: OFFER_PHASE[o.status] ?? null,
      }
    })
}

export function transactionRows(
  tenantId: string | null,
  now = MOCK_NOW,
  data: RecordsData = SAMPLE_RECORDS,
): TransactionRow[] {
  const { buyers, sellers } = data
  return data.transactions
    .filter((t) => t.tenantId === tenantId)
    .map((t) => {
      const buyer = buyers.find((b) => b.id === t.buyerId)
      const seller = sellers.find((s) => s.id === t.sellerId)
      const milestones = transactionMilestones.filter((m) => m.transactionId === t.id)
      return {
        id: t.id,
        address: addressIn(data, t.propertyId),
        side: t.side,
        client: contactName(buyer?.contactId ?? seller?.contactId) ?? 'Client',
        price: t.salePrice,
        status: t.status,
        agentUserId: t.agentUserId,
        contractDate: t.contractDate,
        closingDate: t.actualClosingDate ?? t.scheduledClosingDate,
        commission: t.agentCommission ?? 0,
        milestonesDone: milestones.filter((m) => m.status === 'COMPLETED').length,
        milestonesTotal: milestones.length,
        leadId: t.leadId ?? null,
        phaseId: DEAL_PHASE[t.status] ?? null,
        overdueMilestones: milestones.filter(
          (m) => m.status === 'OVERDUE' || (m.status === 'PENDING' && Date.parse(m.dueDate) < now),
        ).length,
      }
    })
}

export interface ListingsSummary {
  activeListings: number
  listedValue: number
  offersWaiting: number
  underContract: number
  closedThisYear: number
  salesThisYear: number
}

/** The headline numbers for the Realtor CRM. */
export function summarizeListings(
  listings: readonly ListingRow[],
  offerList: readonly OfferRow[],
  deals: readonly TransactionRow[],
  now = MOCK_NOW,
): ListingsSummary {
  const year = new Date(now).getUTCFullYear()
  const active = listings.filter((l) => l.status === 'ACTIVE' || l.status === 'COMING_SOON')
  const closed = deals.filter(
    (d) => d.status === 'CLOSED' && d.closingDate && new Date(d.closingDate).getUTCFullYear() === year,
  )
  return {
    activeListings: active.length,
    listedValue: active.reduce((sum, l) => sum + l.price, 0),
    offersWaiting: offerList.filter((o) => o.status === 'SUBMITTED').length,
    underContract: deals.filter((d) => d.status === 'UNDER_CONTRACT').length,
    closedThisYear: closed.length,
    salesThisYear: closed.reduce((sum, d) => sum + d.price, 0),
  }
}

export const LISTING_STATUS_LABEL: Record<string, string> = {
  COMING_SOON: 'Coming soon',
  ACTIVE: 'Active',
  UNDER_CONTRACT: 'Under contract',
  PENDING: 'Pending',
  SOLD: 'Sold',
  EXPIRED: 'Expired',
}

export const listingStatusLabel = (s: string) => LISTING_STATUS_LABEL[s] ?? humanize(s)

/** How long until a date, in days (negative when it has passed). */
export const daysUntil = (iso: string | null, now = MOCK_NOW) =>
  iso ? Math.round((Date.parse(iso) - now) / DAY) : null
