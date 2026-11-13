import { z } from 'zod'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import type { RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { Borrower, MortgageLoan } from '@/mocks/modules/mortgage-crm'
import type { Offer, Transaction } from '@/mocks/modules/offers-transactions'
import type { Property, PropertyListing } from '@/mocks/modules/property-management'
import type { Buyer, Seller } from '@/mocks/modules/realtor-crm'
import type { Pipeline } from '@/mocks/pipeline-builder/types'

// --- Who can make what ---------------------------------------------------------------------------------------------------

/** The permission each kind of record needs. A Team Admin holds none of these: it only reads loan files, listings, offers and deals. */
export const CREATE_PERMISSION = {
  loan: 'mortgage_loan:create',
  listing: 'listing:create',
  offer: 'offer:create',
  transaction: 'transaction:create',
} as const
export type CreateKind = keyof typeof CREATE_PERMISSION

/** The permission to answer an offer (accept it). */
export const ANSWER_OFFER_PERMISSION = 'offer:update'

/** Why a buyer cannot make an offer yet, and why a lead cannot have a deal yet: a step before it is missing, so the screen shows a button that waits. */
export const REASON_NO_OPEN_LISTING = 'No listing is open for offers.'
export const REASON_NEEDS_ACCEPTED_OFFER = 'A deal is made once an offer is accepted.'

/** A rule that says yes, or no with the reason, so the screen can say why a button is not there. */
export type Eligibility<T = object> = ({ ok: true } & T) | { ok: false; reason: string }

/** A lead that is dead or merged away takes no new record: it is out of the line. */
const endedReason = (lead: Pick<LeadRecord, 'status'>) =>
  lead.status === 'MERGED'
    ? 'This lead was merged into another lead, so nothing is made for it.'
    : lead.status === 'DEAD'
      ? 'This lead is dead, so nothing is made for it. Reopen it first.'
      : null

type LeadFor = Pick<LeadRecord, 'id' | 'tenantId' | 'vertical' | 'leadType' | 'status'>

export const buyerOf = (lead: Pick<LeadRecord, 'id' | 'tenantId'>, data: RecordsData) =>
  data.buyers.find((b) => b.tenantId === lead.tenantId && b.leadId === lead.id)
export const sellerOf = (lead: Pick<LeadRecord, 'id' | 'tenantId'>, data: RecordsData) =>
  data.sellers.find((s) => s.tenantId === lead.tenantId && s.leadId === lead.id)

/** The listing of a seller, by either link the records carry. */
export const listingOfSeller = (seller: Seller, data: RecordsData) =>
  data.listings.find((l) => l.sellerId === seller.id || l.id === seller.listingId)

/** The deal of a lead: a lead has at most one. */
export const transactionOfLead = (lead: Pick<LeadRecord, 'id' | 'tenantId'>, data: RecordsData) =>
  data.transactions.find((t) => t.tenantId === lead.tenantId && t.leadId === lead.id)

/** A Mortgage lead can have a loan file made for it when it has none (a lead has at most one loan). */
export function loanEligibility(lead: LeadFor, data: RecordsData): Eligibility {
  if (lead.vertical !== 'MORTGAGE') return { ok: false, reason: 'Loan files are made in the Mortgage CRM.' }
  const ended = endedReason(lead)
  if (ended) return { ok: false, reason: ended }
  if (data.loans.some((l) => l.tenantId === lead.tenantId && l.leadId === lead.id))
    return { ok: false, reason: 'This lead already has a loan file. A lead has at most one.' }
  return { ok: true }
}

/** A seller lead can have a listing made for it when its seller has none (a seller has one listing). */
export function listingEligibility(lead: LeadFor, data: RecordsData): Eligibility {
  if (lead.vertical !== 'REALTOR' || lead.leadType !== 'SELLER')
    return { ok: false, reason: 'A listing is made for a seller lead.' }
  const ended = endedReason(lead)
  if (ended) return { ok: false, reason: ended }
  const seller = sellerOf(lead, data)
  if (seller && listingOfSeller(seller, data))
    return { ok: false, reason: 'This seller already has a listing. A seller has one.' }
  return { ok: true }
}

/** The listings a buyer can make an offer on: the organization's, while they are open for offers. */
export const listingsOpenForOffers = (tenantId: string, data: RecordsData): PropertyListing[] =>
  data.listings.filter(
    (l) => l.tenantId === tenantId && (l.status === 'ACTIVE' || l.status === 'COMING_SOON'),
  )

/** A buyer lead can have an offer made for it when there is a listing open for offers. A buyer can make many offers. */
export function offerEligibility(
  lead: LeadFor,
  data: RecordsData,
): Eligibility<{ listings: PropertyListing[] }> {
  if (lead.vertical !== 'REALTOR' || lead.leadType !== 'BUYER')
    return { ok: false, reason: 'An offer is made for a buyer lead.' }
  const ended = endedReason(lead)
  if (ended) return { ok: false, reason: ended }
  const listings = listingsOpenForOffers(lead.tenantId, data)
  if (listings.length === 0) return { ok: false, reason: REASON_NO_OPEN_LISTING }
  return { ok: true, listings }
}

/** The accepted offers of a lead that have no deal yet: a buyer's own, or the ones on a seller's listing. */
export function acceptedOffersWithoutDeal(lead: LeadFor, data: RecordsData): Offer[] {
  const buyer = buyerOf(lead, data)
  const seller = sellerOf(lead, data)
  const listing = seller ? listingOfSeller(seller, data) : undefined
  return data.offers.filter(
    (o) =>
      o.tenantId === lead.tenantId &&
      o.status === 'ACCEPTED' &&
      ((buyer && o.buyerId === buyer.id) || (listing && o.listingId === listing.id)) &&
      !data.transactions.some((t) => t.offerId === o.id),
  )
}

/** A lead can have a deal made for it once an offer of its is accepted, and has no deal yet (a lead has at most one). */
export function transactionEligibility(lead: LeadFor, data: RecordsData): Eligibility<{ offers: Offer[] }> {
  if (lead.vertical !== 'REALTOR' || (lead.leadType !== 'BUYER' && lead.leadType !== 'SELLER'))
    return { ok: false, reason: 'A deal is made for a buyer or seller lead.' }
  const ended = endedReason(lead)
  if (ended) return { ok: false, reason: ended }
  if (transactionOfLead(lead, data))
    return { ok: false, reason: 'This lead already has a deal. A lead has at most one.' }
  const offers = acceptedOffersWithoutDeal(lead, data)
  if (offers.length === 0) return { ok: false, reason: REASON_NEEDS_ACCEPTED_OFFER }
  return { ok: true, offers }
}

/** An offer that has not been answered can be accepted. */
export const canAcceptOffer = (status: string) => status === 'DRAFT' || status === 'SUBMITTED'

// --- Form values ---------------------------------------------------------------------------------------------------------

const wholeDollars = (what: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, `Enter the ${what} in whole dollars`)
    .refine((v) => Number(v) > 0, `Enter the ${what}, more than zero`)
const optionalDollars = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{1,9}$/.test(v), 'Use whole dollars')
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use a date such as 2026-12-15')

export const LOAN_PURPOSES = ['PURCHASE', 'REFINANCE', 'HELOC'] as const
export const LOAN_TYPES = ['CONVENTIONAL', 'FHA', 'VA', 'HELOC', 'COMMERCIAL'] as const

/** The words for the loan choices: the abbreviations stay in capitals. */
export const LOAN_PURPOSE_LABEL: Record<(typeof LOAN_PURPOSES)[number], string> = {
  PURCHASE: 'Purchase',
  REFINANCE: 'Refinance',
  HELOC: 'HELOC',
}
export const LOAN_TYPE_LABEL: Record<(typeof LOAN_TYPES)[number], string> = {
  CONVENTIONAL: 'Conventional',
  FHA: 'FHA',
  VA: 'VA',
  HELOC: 'HELOC',
  COMMERCIAL: 'Commercial',
}

/** The loan program each loan type starts with, as the sample's loan files have them. */
export const PROGRAM_OF_TYPE: Record<(typeof LOAN_TYPES)[number], string> = {
  CONVENTIONAL: 'CONV_30_FIXED',
  FHA: 'FHA_30_FIXED',
  VA: 'VA_30_FIXED',
  HELOC: 'HELOC_20_VARIABLE',
  COMMERCIAL: 'COMMERCIAL_25_BALLOON',
}

export const loanSchema = z
  .object({
    loanPurpose: z.enum(LOAN_PURPOSES, { message: 'Choose the purpose' }),
    loanType: z.enum(LOAN_TYPES, { message: 'Choose the loan type' }),
    loanAmount: wholeDollars('loan amount'),
    loanOfficerId: z.string().min(1, 'Choose the loan officer'),
  })
  .superRefine((v, ctx) => {
    if (v.loanPurpose === 'HELOC' && v.loanType !== 'HELOC')
      ctx.addIssue({ code: 'custom', path: ['loanType'], message: 'A HELOC is a HELOC loan' })
    if (v.loanType === 'HELOC' && v.loanPurpose !== 'HELOC')
      ctx.addIssue({ code: 'custom', path: ['loanPurpose'], message: 'A HELOC loan has the HELOC purpose' })
  })
export type LoanInput = z.input<typeof loanSchema>
export type LoanValues = z.output<typeof loanSchema>

export const PROPERTY_TYPES = ['SINGLE_FAMILY', 'TOWNHOUSE', 'CONDO'] as const
export const LISTING_STATUSES = ['COMING_SOON', 'ACTIVE'] as const

export const listingSchema = z.object({
  street: z.string().trim().min(1, 'Enter the street').max(120, 'Use 120 characters or fewer'),
  city: z.string().trim().min(1, 'Enter the city').max(80, 'Use 80 characters or fewer'),
  state: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'Use a two-letter state such as CO'),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}$/, 'Use a five-digit ZIP code'),
  propertyType: z.enum(PROPERTY_TYPES, { message: 'Choose the property type' }),
  listPrice: wholeDollars('list price'),
  status: z.enum(LISTING_STATUSES, { message: 'Choose the status' }),
  listingAgentUserId: z.string().min(1, 'Choose the listing agent'),
})
export type ListingInput = z.input<typeof listingSchema>
export type ListingValues = z.output<typeof listingSchema>

export const FINANCING_TYPES = ['CONVENTIONAL', 'FHA', 'CASH'] as const
export const OFFER_STARTS = ['DRAFT', 'SUBMITTED'] as const

export const offerSchema = z.object({
  listingId: z.string().min(1, 'Choose the listing'),
  offerAmount: wholeDollars('offer'),
  financingType: z.enum(FINANCING_TYPES, { message: 'Choose how it is financed' }),
  earnestMoney: optionalDollars,
  expiresOn: optionalDate,
  status: z.enum(OFFER_STARTS, { message: 'Choose whether to save or submit it' }),
  buyerAgentUserId: z.string().min(1, 'Choose the buyer’s agent'),
})
export type OfferInput = z.input<typeof offerSchema>
export type OfferValues = z.output<typeof offerSchema>

export const transactionSchema = z.object({
  offerId: z.string().min(1, 'Choose the accepted offer'),
  scheduledClosingDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date such as 2026-12-15'),
  commissionRatePercent: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100),
      'Use a percent from 0 to 100, such as 2.5',
    ),
  agentUserId: z.string().min(1, 'Choose the agent'),
})
export type TransactionInput = z.input<typeof transactionSchema>
export type TransactionValues = z.output<typeof transactionSchema>

// --- The records -----------------------------------------------------------------------------------------------------------

/**
 * A record in the shape of the sample's, with every field empty: a list is empty, and anything else is null. The values the
 * form gave are set on top of it. A test keeps the fields in step with the sample records, so a new field cannot be missed.
 */
export function blank<T extends object>(template: T): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(template)) out[key] = Array.isArray(value) ? [] : null
  return out as T
}

const asRecord = <T>(value: object): T => value as unknown as T

export interface RecordTemplates {
  loan: MortgageLoan
  borrower: Borrower
  property: Property
  listing: PropertyListing
  offer: Offer
  transaction: Transaction
  buyer: Buyer
  seller: Seller
}

/** The pipeline a new loan file goes into: the organization's active one of the kind that fits the loan. */
export function pipelineForLoan(
  loanPurpose: (typeof LOAN_PURPOSES)[number],
  loanType: (typeof LOAN_TYPES)[number],
  pipelines: readonly Pipeline[],
  tenantId: string,
): Pipeline | undefined {
  const kind = loanType === 'COMMERCIAL' ? 'COMMERCIAL' : loanPurpose
  return pipelines.find((p) => p.tenantId === tenantId && p.status === 'ACTIVE' && p.pipelineType === kind)
}

/** The next loan number: the organization's own prefix and the year, then the next number in the sequence of all loan files. */
export function nextLoanNumber(tenantId: string, loans: readonly MortgageLoan[], year: number): string {
  const own = loans.find((l) => l.tenantId === tenantId)?.loanNumber
  const prefix = own ? own.split('-')[0] : 'LN'
  const highest = loans.reduce((max, l) => {
    const n = Number(l.loanNumber.split('-').pop())
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}-${year}-${String(highest + 1).padStart(4, '0')}`
}

export interface NewLoan {
  loan: MortgageLoan
  borrower: Borrower
}

/** A loan file for a lead: it starts at pre-qualification in the first stage of its pipeline, with the borrower the lead's contact. */
export function buildLoan(args: {
  lead: Pick<LeadRecord, 'id' | 'tenantId' | 'contactId' | 'contactName' | 'teamId'>
  values: LoanValues
  pipeline: Pipeline
  data: RecordsData
  templates: RecordTemplates
  year: number
  nowIso: string
}): NewLoan {
  const { lead, values, pipeline, data, templates, year, nowIso } = args
  const borrowerId = nextId('borrower', data.borrowers)
  const loanId = nextId('loan', data.loans)
  const borrower = {
    ...blank(templates.borrower),
    id: borrowerId,
    tenantId: lead.tenantId,
    loanId,
    contactId: lead.contactId,
    fullName: lead.contactName,
    borrowerType: 'PRIMARY',
    createdAt: nowIso,
  }
  const loan = {
    ...blank(templates.loan),
    id: loanId,
    tenantId: lead.tenantId,
    leadId: lead.id,
    contactId: lead.contactId,
    primaryBorrowerId: borrowerId,
    coBorrowerIds: [],
    loanNumber: nextLoanNumber(lead.tenantId, data.loans, year),
    loanOfficerId: values.loanOfficerId,
    teamId: lead.teamId,
    pipelineId: pipeline.id,
    pipelineStageId: pipeline.stages[0]?.id ?? null,
    currentMilestone: 'PRE_QUALIFICATION_PRE_APPROVAL',
    milestoneNumber: 2,
    status: 'PRE_QUALIFICATION',
    loanPurpose: values.loanPurpose,
    loanType: values.loanType,
    loanProgram: PROGRAM_OF_TYPE[values.loanType],
    loanAmount: Number(values.loanAmount),
    rateIsIllustrativeOnly: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  return { loan: asRecord<MortgageLoan>(loan), borrower: asRecord<Borrower>(borrower) }
}

export interface NewListing {
  listing: PropertyListing
  property: Property
  /** The seller made for a lead that had no seller record yet; absent when the lead already had one. */
  seller?: Seller
}

/** A listing for a seller lead, with its property, and the seller record when the lead had none yet. */
export function buildListing(args: {
  lead: Pick<LeadRecord, 'id' | 'tenantId' | 'contactId'>
  values: ListingValues
  data: RecordsData
  templates: RecordTemplates
  nowIso: string
}): NewListing {
  const { lead, values, data, templates, nowIso } = args
  const existing = sellerOf(lead, data)
  const propertyId = nextId('property', data.properties)
  const listingId = nextId('listing', data.listings)
  const sellerId = existing?.id ?? nextId('seller', data.sellers)
  const price = Number(values.listPrice)
  const property = {
    ...blank(templates.property),
    id: propertyId,
    tenantId: lead.tenantId,
    address: {
      street: values.street,
      city: values.city,
      state: values.state.toUpperCase(),
      zip: values.zip,
      country: 'US',
    },
    propertyType: values.propertyType,
    ownerSellerId: sellerId,
    source: 'AGENT_ENTERED',
    photos: [],
    createdAt: nowIso,
  }
  const listing = {
    ...blank(templates.listing),
    id: listingId,
    propertyId,
    tenantId: lead.tenantId,
    listingSide: 'OUR_LISTING',
    sellerId,
    listingAgentUserId: values.listingAgentUserId,
    listingType: 'SALE',
    status: values.status,
    listPrice: price,
    originalListPrice: price,
    priceChanges: [],
    listedAt: values.status === 'ACTIVE' ? nowIso : null,
    daysOnMarket: 0,
    performance: {
      portalViews: 0,
      syndicatedViewsReported: 0,
      saves: 0,
      inquiries: 0,
      showings: 0,
      offers: 0,
    },
    createdAt: nowIso,
  }
  const seller = existing
    ? undefined
    : asRecord<Seller>({
        ...blank(templates.seller),
        id: sellerId,
        tenantId: lead.tenantId,
        leadId: lead.id,
        contactId: lead.contactId,
        agentUserId: values.listingAgentUserId,
        propertyId,
        listingId,
        status: values.status === 'ACTIVE' ? 'ACTIVE_LISTING' : 'PRE_LISTING',
        targetPrice: price,
        createdAt: nowIso,
      })
  return { listing: asRecord<PropertyListing>(listing), property: asRecord<Property>(property), seller }
}

/** The "Under Contract" stage of the organization's buyer or seller pipeline, for a new deal; null when there is none. */
export function underContractStage(
  side: 'BUYER' | 'SELLER',
  pipelines: readonly Pipeline[],
  tenantId: string,
): string | null {
  const kind = side === 'SELLER' ? 'SELLER_LISTING' : 'BUYER'
  const pipeline = pipelines.find(
    (p) => p.tenantId === tenantId && p.status === 'ACTIVE' && p.pipelineType === kind,
  )
  return pipeline?.stages.find((s) => s.name === 'Under Contract')?.id ?? null
}

export interface NewOffer {
  offer: Offer
  /** The buyer record made for a lead that had none yet; absent when the lead already had one. */
  buyer?: Buyer
}

/** An offer by a buyer lead on a listing, with the buyer record when the lead had none yet. */
export function buildOffer(args: {
  lead: Pick<LeadRecord, 'id' | 'tenantId' | 'contactId' | 'temperature'>
  listing: PropertyListing
  values: OfferValues
  data: RecordsData
  templates: RecordTemplates
  nowIso: string
}): NewOffer {
  const { lead, listing, values, data, templates, nowIso } = args
  const existing = buyerOf(lead, data)
  const buyerId = existing?.id ?? nextId('buyer', data.buyers)
  const amount = Number(values.offerAmount)
  const offer = {
    ...blank(templates.offer),
    id: nextId('offer', data.offers),
    tenantId: lead.tenantId,
    propertyId: listing.propertyId,
    listingId: listing.id,
    buyerId,
    sellerId: listing.sellerId ?? null,
    buyerAgentUserId: values.buyerAgentUserId,
    listingAgentUserId: listing.listingAgentUserId ?? null,
    offerAmount: amount,
    currentAmount: amount,
    earnestMoney: values.earnestMoney === '' ? null : Number(values.earnestMoney),
    financingType: values.financingType,
    contingencies: [],
    expiresAt: values.expiresOn === '' ? null : `${values.expiresOn}T23:59:00Z`,
    currentVersion: 1,
    status: values.status,
    preparedByUserId: values.buyerAgentUserId,
    submittedAt: values.status === 'SUBMITTED' ? nowIso : null,
    createdAt: nowIso,
  }
  const buyer = existing
    ? undefined
    : asRecord<Buyer>({
        ...blank(templates.buyer),
        id: buyerId,
        tenantId: lead.tenantId,
        leadId: lead.id,
        contactId: lead.contactId,
        agentUserId: values.buyerAgentUserId,
        status: 'ACTIVE_SEARCH',
        preApprovalStatus: 'NOT_STARTED',
        temperature: lead.temperature,
        createdAt: nowIso,
      })
  return { offer: asRecord<Offer>(offer), buyer }
}

/** A deal for a lead, from an accepted offer: under contract, at the offer's price, on the side the lead is. */
export function buildTransaction(args: {
  lead: Pick<LeadRecord, 'id' | 'tenantId' | 'leadType'>
  offer: Offer
  values: TransactionValues
  data: RecordsData
  stageId: string | null
  templates: RecordTemplates
  today: string
  nowIso: string
}): Transaction {
  const { lead, offer, values, data, stageId, templates, today, nowIso } = args
  const seller = sellerOf(lead, data)
  const buyer = buyerOf(lead, data)
  const side = lead.leadType === 'SELLER' ? 'SELLER' : 'BUYER'
  const price = offer.acceptedAmount ?? offer.currentAmount
  const rate = values.commissionRatePercent === '' ? null : Number(values.commissionRatePercent)
  const transaction = {
    ...blank(templates.transaction),
    id: nextId('transaction', data.transactions),
    tenantId: lead.tenantId,
    side,
    leadId: lead.id,
    offerId: offer.id,
    propertyId: offer.propertyId,
    listingId: offer.listingId,
    buyerId: side === 'BUYER' ? (buyer?.id ?? offer.buyerId) : (offer.buyerId ?? null),
    sellerId: side === 'SELLER' ? (seller?.id ?? offer.sellerId) : null,
    agentUserId: values.agentUserId,
    stageId,
    salePrice: price,
    contractDate: today,
    scheduledClosingDate: values.scheduledClosingDate,
    status: 'UNDER_CONTRACT',
    financingType: offer.financingType,
    earnestMoney: offer.earnestMoney ?? null,
    commissionRatePercent: rate,
    // The commission is worked out only when a rate is given; the agent and brokerage split is not set here.
    grossCommission: rate === null ? null : Math.round((price * rate) / 100),
    agentSplitPercent: null,
    agentCommission: null,
    brokerageCommission: null,
    referralFeeAmount: 0,
    createdAt: nowIso,
  }
  return asRecord<Transaction>(transaction)
}
