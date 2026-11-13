import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import {
  DEAL_PHASE,
  LISTING_PHASE,
  OFFER_PHASE,
} from '@/features/team-admin/leads-crm/listings/listings-data'
import { SAMPLE_RECORDS, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import { referralPartners } from '@/mocks/modules/broker-referral-partners'
import type { ReferralPartner } from '@/features/team-admin/partners/partner-types'
import { contacts } from '@/mocks/modules/lead-management'
import { counteroffers, financialEstimates, transactionMilestones } from '@/mocks/modules/offers-transactions'
import {
  propertyInquiries,
  propertyInteractions,
  propertyShowings,
  showingFeedback,
} from '@/mocks/modules/property-management'
import { openHouseEvents } from '@/mocks/modules/realtor-crm'

export type RecordKind = 'listings' | 'offers' | 'transactions'
export const RECORD_KINDS: readonly RecordKind[] = ['listings', 'offers', 'transactions']

const DAY = 24 * 3600 * 1000

export const daysBetween = (fromIso: string | null, toMs: number) =>
  fromIso ? Math.round((Date.parse(fromIso) - toMs) / DAY) : null

const contactName = (contactId: string | undefined | null) =>
  contacts.find((c) => c.id === contactId)?.fullName ?? null

/** The street and city of a property, or a word for a property that is not on record. */
export const propertyLine = (
  propertyId: string | null | undefined,
  properties: RecordsData['properties'] = SAMPLE_RECORDS.properties,
) => {
  const a = properties.find((p) => p.id === propertyId)?.address
  return a ? `${a.street}, ${a.city}` : 'Unknown property'
}

export type Property = RecordsData['properties'][number]

/** A person on a listing, offer or deal, with the lead they came from when there is one. */
export interface Party {
  name: string
  leadId: string | null
  /** What they are to the record: "Buyer", "Seller". */
  role: string
}

function buyerParty(
  buyerId: string | null | undefined,
  buyers: RecordsData['buyers'] = SAMPLE_RECORDS.buyers,
): Party | null {
  const b = buyers.find((x) => x.id === buyerId)
  if (!b) return null
  return { name: contactName(b.contactId) ?? 'Buyer', leadId: b.leadId ?? null, role: 'Buyer' }
}

function sellerParty(
  sellerId: string | null | undefined,
  sellers: RecordsData['sellers'] = SAMPLE_RECORDS.sellers,
): Party | null {
  const s = sellers.find((x) => x.id === sellerId)
  if (!s) return null
  return { name: contactName(s.contactId) ?? 'Seller', leadId: s.leadId ?? null, role: 'Seller' }
}

// ---------------------------------------------------------------------------------------------------------------------
// Listing

export interface ShowingRow {
  id: string
  start: string
  status: string
  requestedVia: string
  agentUserId: string | null
  visitor: string
  rating: number | null
  interest: string | null
  priceOpinion: string | null
  comments: string | null
}

export interface InquiryRow {
  id: string
  at: string
  channel: string
  message: string
  status: string
  who: string
  firstResponseMinutes: number | null
}

export interface ListingOfferRow {
  id: string
  buyer: string
  amount: number
  status: string
}

/** Everything the sample holds about one listing of an organization, or null when it is not theirs. */
export function listingDetail(id: string, tenantId: string | null, data: RecordsData = SAMPLE_RECORDS) {
  const { properties, listings: propertyListings, offers, transactions, buyers, sellers } = data
  const listing = propertyListings.find((l) => l.id === id && l.tenantId === tenantId)
  if (!listing) return null
  const property = properties.find((p) => p.id === listing.propertyId) ?? null
  const seller = sellerParty(listing.sellerId ?? sellers.find((s) => s.listingId === listing.id)?.id, sellers)
  const showings: ShowingRow[] = propertyShowings
    .filter((s) => s.listingId === listing.id && s.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.scheduledStart) - Date.parse(a.scheduledStart))
    .map((s) => {
      const feedback = showingFeedback.find((f) => f.showingId === s.id)
      return {
        id: s.id,
        start: s.scheduledStart,
        status: s.status,
        requestedVia: s.requestedVia,
        agentUserId: s.showingAgentUserId ?? null,
        visitor:
          buyerParty(s.buyerId, buyers)?.name ??
          contactName(s.contactId) ??
          s.externalBuyerAgentName ??
          'A visitor',
        rating: feedback?.rating ?? null,
        interest: feedback?.interestLevel ?? null,
        priceOpinion: feedback?.priceOpinion ?? null,
        comments: feedback?.comments ?? null,
      }
    })
  const inquiries: InquiryRow[] = propertyInquiries
    .filter((q) => q.listingId === listing.id && q.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((q) => ({
      id: q.id,
      at: q.createdAt,
      channel: q.channel,
      message: q.message,
      status: q.status,
      who: q.inquirerName ?? buyerParty(q.buyerId, buyers)?.name ?? contactName(q.contactId) ?? 'An inquirer',
      firstResponseMinutes: q.firstResponseMinutes ?? null,
    }))
  const interactions = new Map<string, number>()
  for (const i of propertyInteractions.filter(
    (x) => x.propertyId === listing.propertyId && x.tenantId === tenantId,
  )) {
    interactions.set(i.eventType, (interactions.get(i.eventType) ?? 0) + 1)
  }
  const listingOffers: ListingOfferRow[] = offers
    .filter((o) => o.listingId === listing.id && o.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((o) => ({
      id: o.id,
      buyer: buyerParty(o.buyerId, buyers)?.name ?? o.externalCounterpartyAgent ?? 'Outside buyer',
      amount: o.currentAmount,
      status: o.status,
    }))
  const openHouses = openHouseEvents
    .filter((e) => e.listingId === listing.id && e.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  const transaction = transactions.find((t) => t.listingId === listing.id && t.tenantId === tenantId) ?? null
  const originalPrice = listing.originalListPrice
  return {
    listing,
    property,
    seller,
    showings,
    inquiries,
    interactions: [...interactions.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([type, count]) => ({ type, label: humanize(type), count })),
    offers: listingOffers,
    openHouses,
    transaction,
    phaseId: LISTING_PHASE[listing.status] ?? null,
    /** How far the list price is from the first one, in percent: negative when it was cut. Null when it never moved. */
    priceMovePercent:
      originalPrice && listing.listPrice !== originalPrice
        ? Math.round(((listing.listPrice - originalPrice) / originalPrice) * 1000) / 10
        : null,
  }
}
export type ListingDetail = NonNullable<ReturnType<typeof listingDetail>>

// ---------------------------------------------------------------------------------------------------------------------
// Offer

export interface NegotiationStep {
  key: string
  version: number
  from: 'BUYER' | 'SELLER'
  amount: number
  status: string
  changedTerms: Array<{ label: string; value: string }>
  at: string
  respondedAt: string | null
}

const termValue = (value: unknown) =>
  typeof value === 'number' ? value.toLocaleString('en-US') : value === null ? 'None' : String(value)

/** Everything the sample holds about one offer of an organization, or null when it is not theirs. */
export function offerDetail(id: string, tenantId: string | null, data: RecordsData = SAMPLE_RECORDS) {
  const { properties, listings: propertyListings, offers, transactions, buyers, sellers } = data
  const offer = offers.find((o) => o.id === id && o.tenantId === tenantId)
  if (!offer) return null
  const property = properties.find((p) => p.id === offer.propertyId) ?? null
  const listing = propertyListings.find((l) => l.id === offer.listingId) ?? null
  const buyer = buyerParty(offer.buyerId, buyers)
  const seller = sellerParty(offer.sellerId, sellers)
  const counters = counteroffers
    .filter((c) => c.offerId === offer.id && c.tenantId === tenantId)
    .sort((a, b) => a.versionNumber - b.versionNumber)
  // The history starts with the offer as first made, then each counter in turn.
  const steps: NegotiationStep[] = [
    {
      key: `${offer.id}-v1`,
      version: 1,
      from: 'BUYER',
      amount: offer.offerAmount,
      status: counters.length === 0 ? offer.status : 'SUPERSEDED',
      changedTerms: [],
      at: offer.submittedAt ?? offer.createdAt,
      respondedAt: null,
    },
    ...counters.map((c) => ({
      key: c.id,
      version: c.versionNumber,
      from: c.fromParty as 'BUYER' | 'SELLER',
      amount: c.amount,
      status: c.status,
      changedTerms: Object.entries(c.changedTerms as Record<string, unknown>).map(([k, v]) => ({
        label: humanize(k.replace(/([A-Z])/g, '_$1')),
        value: termValue(v),
      })),
      at: c.createdAt,
      respondedAt: c.respondedAt,
    })),
  ]
  const transaction = transactions.find((t) => t.offerId === offer.id && t.tenantId === tenantId) ?? null
  const estimates = financialEstimates
    .filter(
      (e) => e.tenantId === tenantId && e.propertyId === offer.propertyId && e.buyerId === offer.buyerId,
    )
    .sort((a, b) => Date.parse(b.computedAt) - Date.parse(a.computedAt))
  return {
    offer,
    property,
    listing,
    buyer,
    seller,
    steps,
    transaction,
    estimates,
    phaseId: OFFER_PHASE[offer.status] ?? null,
    /** How far the offer moved from the first figure to the current one, in dollars. */
    moved: offer.currentAmount - offer.offerAmount,
  }
}
export type OfferDetail = NonNullable<ReturnType<typeof offerDetail>>

// ---------------------------------------------------------------------------------------------------------------------
// Transaction

export interface MilestoneRow {
  id: string
  type: string
  label: string
  dueDate: string
  status: string
  completedAt: string | null
  ownerUserId: string | null
  visibleToClient: boolean
  /** Whether it is overdue now: marked so, or still waiting past its date. */
  overdue: boolean
}

export interface CommissionLine {
  label: string
  amount: number
  /** Its share of the gross commission, in percent. */
  percent: number
}

/** What the gross commission splits into: the agent, the brokerage and a referral fee, each with its share. */
export function commissionLines(args: {
  grossCommission: number | null
  agentCommission: number | null
  brokerageCommission: number | null
  referralFeeAmount: number
}): CommissionLine[] {
  // A deal made here has no commission until one is set: there is nothing to split.
  if (args.grossCommission === null || args.agentCommission === null || args.brokerageCommission === null)
    return []
  const { grossCommission, agentCommission, brokerageCommission } = args
  const share = (amount: number) =>
    grossCommission === 0 ? 0 : Math.round((amount / grossCommission) * 1000) / 10
  return [
    { label: 'Agent', amount: agentCommission, percent: share(agentCommission) },
    { label: 'Brokerage', amount: brokerageCommission, percent: share(brokerageCommission) },
    ...(args.referralFeeAmount > 0
      ? [{ label: 'Referral fee', amount: args.referralFeeAmount, percent: share(args.referralFeeAmount) }]
      : []),
  ]
}

/** Everything the sample holds about one deal of an organization, or null when it is not theirs. */
/** Looks a deal up. `partners` are the live referral partners; left out, the sample's are read. */
export function transactionDetail(
  id: string,
  tenantId: string | null,
  now = MOCK_NOW,
  partners?: ReadonlyArray<Pick<ReferralPartner, 'id' | 'firstName' | 'lastName'>>,
  data: RecordsData = SAMPLE_RECORDS,
) {
  const { properties, listings: propertyListings, offers, transactions, buyers, sellers } = data
  const tx = transactions.find((t) => t.id === id && t.tenantId === tenantId)
  if (!tx) return null
  const property = properties.find((p) => p.id === tx.propertyId) ?? null
  const listing = propertyListings.find((l) => l.id === tx.listingId) ?? null
  const offer = offers.find((o) => o.id === tx.offerId) ?? null
  const buyer = buyerParty(tx.buyerId, buyers)
  const seller = sellerParty(tx.sellerId, sellers)
  const milestones: MilestoneRow[] = transactionMilestones
    .filter((m) => m.transactionId === tx.id && m.tenantId === tenantId)
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate))
    .map((m) => ({
      id: m.id,
      type: m.milestoneType,
      label: humanize(m.milestoneType),
      dueDate: m.dueDate,
      status: m.status,
      completedAt: m.completedAt,
      ownerUserId: m.ownerUserId ?? null,
      visibleToClient: m.visibleToClient,
      overdue: m.status === 'OVERDUE' || (m.status === 'PENDING' && Date.parse(m.dueDate) < now),
    }))
  const partner = (partners ?? referralPartners).find((p) => p.id === tx.referralPartnerId) ?? null
  return {
    tx,
    property,
    listing,
    offer,
    client: tx.side === 'SELLER' ? (seller ?? buyer) : (buyer ?? seller),
    milestones,
    done: milestones.filter((m) => m.status === 'COMPLETED').length,
    overdue: milestones.filter((m) => m.overdue).length,
    commission: commissionLines(tx),
    partnerName: partner ? `${partner.firstName} ${partner.lastName}` : null,
    phaseId: DEAL_PHASE[tx.status] ?? null,
    closing: tx.actualClosingDate ?? tx.scheduledClosingDate,
  }
}
export type TransactionDetail = NonNullable<ReturnType<typeof transactionDetail>>
