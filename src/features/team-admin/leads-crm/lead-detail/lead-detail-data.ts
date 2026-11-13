import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { SAMPLE_RECORDS, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import {
  aiChannelDecisions,
  aiConversionPredictions,
  aiDrafts,
  aiSuggestions,
} from '@/mocks/modules/ai-features'
import type {
  OutboundReferral,
  ReferralFee,
  ReferralPartner,
} from '@/features/team-admin/partners/partner-types'
import { makeInitialPartnersState } from '@/redux/team-admin/partners-slice'
import { appointments, communications, emailLogs, smsLogs } from '@/mocks/modules/communication'
import { consentRecords, dncEntries } from '@/mocks/modules/compliance'
import { leadScores, leads as sampleLeads, contacts } from '@/mocks/modules/lead-management'
import { lenderMatches, lenderProducts, lenders } from '@/mocks/modules/lender-management'
import {
  checklistItems,
  documentExtractions,
  loanConditions,
  loanDocuments,
  processingChecklists,
} from '@/mocks/modules/loan-processing'
import {
  coBorrowers,
  loanMilestones,
  loanScenarios,
  retentionSchedules,
  type MortgageLoan,
} from '@/mocks/modules/mortgage-crm'
import { transactionMilestones } from '@/mocks/modules/offers-transactions'
import { propertyInquiries, propertyShowings, savedProperties } from '@/mocks/modules/property-management'
import { coClients, vendorReferrals, vendors } from '@/mocks/modules/realtor-crm'
import {
  amlKycChecks,
  ausFindings,
  financialAssessments,
  fraudReports,
  ofacScreenings,
  verificationReports,
} from '@/mocks/modules/underwriting'
import { tasks } from '@/mocks/modules/task-management'

type Address = { street: string; city: string; state?: string; zip?: string } | null | undefined

/** One line for an address: "3920 Silverleaf Court, Lone Tree". Null when there is none. */
export const addressLine = (address: Address) => (address ? `${address.street}, ${address.city}` : null)

/** Newest first; a record with no date (a document still being asked for) goes last. */
const newestFirst =
  <T>(get: (item: T) => string | null | undefined) =>
  (a: T, b: T) => {
    const time = (item: T) => Date.parse(get(item) ?? '') || Number.NEGATIVE_INFINITY
    const ta = time(a)
    const tb = time(b)
    return ta === tb ? 0 : tb > ta ? 1 : -1
  }

export const CHANNELS = ['CALL', 'SMS', 'EMAIL'] as const
export type Channel = (typeof CHANNELS)[number]

/** Whether the team may reach the contact on a channel right now, and if not, why. */
export interface ChannelState {
  allowed: boolean
  reason: string | null
}

/**
 * Whether each channel may be used. Calls and texts need a working number, no do-not-call entry and permission on record
 * that has not run out; email needs an address that has not bounced and permission on record.
 */
export function channelStates(
  lead: Pick<LeadRecord, 'id' | 'tenantId' | 'contactId' | 'email' | 'phone' | 'phoneValid' | 'emailBounced'>,
  now = MOCK_NOW,
): Record<Channel, ChannelState> {
  const contact = contacts.find((c) => c.id === lead.contactId)
  const onDnc =
    (contact?.dncStatus ?? 'NONE') !== 'NONE' ||
    dncEntries.some((d) => d.contactId === lead.contactId && d.status === 'ACTIVE')
  const consent = (channel: Channel) => {
    const latest = consentRecords
      .filter((c) => c.tenantId === lead.tenantId && c.contactId === lead.contactId && c.channel === channel)
      .sort(newestFirst((c) => c.capturedAt))[0]
    return Boolean(
      latest && latest.status === 'GRANTED' && (!latest.validUntil || Date.parse(latest.validUntil) > now),
    )
  }
  const phoneProblem = !lead.phone
    ? 'No phone number'
    : !lead.phoneValid
      ? 'The phone number is invalid'
      : null
  const phone = (channel: 'CALL' | 'SMS', verb: string): ChannelState => {
    const reason =
      phoneProblem ??
      (onDnc ? 'On the do-not-call list' : !consent(channel) ? `No valid permission to ${verb}` : null)
    return { allowed: reason === null, reason }
  }
  const emailReason = !lead.email
    ? 'No email address'
    : lead.emailBounced
      ? 'The email address bounced'
      : !consent('EMAIL')
        ? 'No valid permission to email'
        : null
  return {
    CALL: phone('CALL', 'call'),
    SMS: phone('SMS', 'text'),
    EMAIL: { allowed: emailReason === null, reason: emailReason },
  }
}

/** What the team is advised to do next, from the AI suggestions, the channel decision and the drafts for the lead. */
export interface Recommendation {
  id: string
  /** The kind of action: call, email, follow up, request documents, or just a note. */
  kind: 'CALL' | 'EMAIL' | 'FOLLOW_UP' | 'DOCS' | 'OTHER'
  text: string
  /** Where it came from, for the small label under it. */
  source: string
}

function recommendationsFor(leadId: string): Recommendation[] {
  const out: Recommendation[] = []
  for (const s of aiSuggestions.filter((x) => x.entityType === 'LEAD' && x.entityId === leadId)) {
    const text = s.suggestion
    const kind = /call/i.test(text)
      ? 'CALL'
      : /email/i.test(text)
        ? 'EMAIL'
        : /doc/i.test(text)
          ? 'DOCS'
          : /follow/i.test(text)
            ? 'FOLLOW_UP'
            : 'OTHER'
    out.push({ id: s.id, kind, text, source: 'Next best action' })
  }
  for (const d of aiChannelDecisions.filter((x) => x.leadId === leadId)) {
    const channel = d.recommendedChannel
    out.push({
      id: d.id,
      kind: channel === 'CALL' ? 'CALL' : channel === 'EMAIL' ? 'EMAIL' : 'OTHER',
      text: `Reach out by ${channel.toLowerCase()}. ${d.reason}`,
      source: 'Best channel',
    })
  }
  for (const d of aiDrafts.filter((x) => x.leadId === leadId)) {
    out.push({
      id: d.id,
      kind: d.channel === 'EMAIL' ? 'EMAIL' : d.channel === 'CALL' ? 'CALL' : 'FOLLOW_UP',
      text: `Draft ${d.channel.toLowerCase()} waiting for review: "${d.body}"`,
      source: 'AI draft',
    })
  }
  return out
}

/** A call, email or text with the lead, with what was said when the sample data has it. */
export interface Interaction {
  id: string
  channel: string
  direction: string
  occurredAt: string
  detail: string | null
  userId: string | null
}

function interactionsFor(lead: Pick<LeadRecord, 'id' | 'tenantId'>): Interaction[] {
  return communications
    .filter((c) => c.tenantId === lead.tenantId && c.leadId === lead.id)
    .map((c) => ({
      id: c.id,
      channel: c.channel,
      direction: c.direction,
      occurredAt: c.occurredAt,
      detail:
        c.aiSummary ??
        emailLogs.find((e) => e.communicationId === c.id)?.subject ??
        smsLogs.find((s) => s.communicationId === c.id)?.body ??
        c.subjectOrPreview ??
        null,
      userId: c.userId ?? null,
    }))
    .sort(newestFirst((c) => c.occurredAt))
}

const userOpen = new Set(['NEW', 'PENDING', 'IN_PROGRESS', 'OVERDUE'])

/** The money side of a lead's loan, in the words of the loan file. */
function mortgageFor(
  lead: Pick<LeadRecord, 'id' | 'tenantId'>,
  fees?: readonly ReferralFee[],
  data: RecordsData = SAMPLE_RECORDS,
) {
  const loan = data.loans.find((l) => l.tenantId === lead.tenantId && l.leadId === lead.id)
  return loan ? mortgageOfLoan(loan, fees, data) : null
}

/** Everything the sample holds about one loan file: the borrowers, conditions, documents, checks, lenders and milestones. */
/** `fees` are the live referral fees; left out, the sample's are read. */
export function mortgageOfLoan(
  loan: MortgageLoan,
  fees?: readonly ReferralFee[],
  data: RecordsData = SAMPLE_RECORDS,
) {
  const { borrowers } = data
  const allFees = fees ?? samplePartnerData().fees
  const docs = loanDocuments.filter((d) => d.loanId === loan.id)
  const checklist = processingChecklists.find((c) => c.loanId === loan.id) ?? null
  const items = checklistItems.filter((i) => i.loanId === loan.id)
  return {
    loan,
    lender: lenders.find((l) => l.id === loan.assignedLenderId) ?? null,
    borrower: borrowers.find((b) => b.id === loan.primaryBorrowerId) ?? null,
    coBorrowers: coBorrowers.filter((c) => c.loanId === loan.id),
    scenarios: loanScenarios
      .filter((s) => s.loanId === loan.id)
      .sort((a, b) => Number(b.isSelected) - Number(a.isSelected)),
    conditions: loanConditions.filter((c) => c.loanId === loan.id),
    documents: docs
      .map((d) => ({
        id: d.id,
        title: d.title,
        type: d.documentType,
        status: d.status,
        uploadedAt: d.uploadedAt,
        extraction: documentExtractions.find((x) => x.documentId === d.id) ?? null,
      }))
      .sort(newestFirst((d) => d.uploadedAt)),
    checklist: {
      total: checklist?.totalItems ?? items.length,
      completed: checklist?.completedItems ?? items.filter((i) => i.status === 'RECEIVED').length,
      percent: checklist?.percentComplete ?? 0,
      nextStep: checklist?.borrowerGuidedNextStep ?? null,
      pending: items.filter((i) => i.status !== 'RECEIVED' && i.status !== 'WAIVED'),
    },
    verifications: verificationReports.filter((v) => v.loanId === loan.id),
    kyc: amlKycChecks.filter((c) => c.loanId === loan.id),
    ofac: ofacScreenings.filter((c) => c.loanId === loan.id),
    fraud: fraudReports.filter((c) => c.loanId === loan.id),
    aus: ausFindings.filter((a) => a.loanId === loan.id),
    assessment: financialAssessments.find((a) => a.loanId === loan.id) ?? null,
    matches: lenderMatches
      .filter((m) => m.loanId === loan.id)
      .sort((a, b) => a.rank - b.rank)
      .map((m) => ({
        id: m.id,
        lenderId: m.lenderId,
        productId: m.lenderProductId,
        lender: lenders.find((l) => l.id === m.lenderId)?.name ?? 'Unknown lender',
        program: lenderProducts.find((p) => p.id === m.lenderProductId)?.name ?? null,
        score: m.matchScore,
        eligible: m.isEligible,
        status: m.status,
        failedRules: m.failedRules,
      })),
    retention: retentionSchedules.filter((r) => r.loanId === loan.id),
    milestones: loanMilestones
      .filter((m) => m.loanId === loan.id)
      .sort((a, b) => a.milestoneNumber - b.milestoneNumber),
    fees: allFees.filter((f) => f.loanId === loan.id),
  }
}

/** The buying or selling side of a Realtor lead: the client's profile, properties, offers and deal. */
function realtorFor(lead: Pick<LeadRecord, 'id' | 'tenantId'>, data: RecordsData = SAMPLE_RECORDS) {
  const { buyers, sellers, offers, transactions, properties, listings: propertyListings } = data
  const buyer = buyers.find((b) => b.tenantId === lead.tenantId && b.leadId === lead.id) ?? null
  const seller = sellers.find((s) => s.tenantId === lead.tenantId && s.leadId === lead.id) ?? null
  if (!buyer && !seller) return null
  const listingIds = seller
    ? propertyListings.filter((l) => l.sellerId === seller.id || l.id === seller.listingId).map((l) => l.id)
    : []
  const myOffers = offers.filter(
    (o) =>
      o.tenantId === lead.tenantId &&
      ((buyer && o.buyerId === buyer.id) || (o.listingId && listingIds.includes(o.listingId))),
  )
  const transaction =
    transactions.find(
      (t) =>
        t.tenantId === lead.tenantId &&
        (t.leadId === lead.id || (buyer && t.buyerId === buyer.id) || (seller && t.sellerId === seller.id)),
    ) ?? null
  const addressOf = (propertyId: string | null | undefined) =>
    addressLine(properties.find((p) => p.id === propertyId)?.address) ?? 'Unknown property'
  return {
    buyer,
    seller,
    coClients: coClients.filter(
      (c) => (buyer && c.buyerId === buyer.id) || (seller && c.sellerId === seller.id),
    ),
    saved: buyer
      ? savedProperties
          .filter((s) => s.buyerId === buyer.id)
          .map((s) => ({
            id: s.id,
            address: addressOf(s.propertyId),
            savedAt: s.savedAt,
            note: s.note ?? null,
          }))
      : [],
    showings: propertyShowings
      .filter((s) => s.leadId === lead.id || (buyer && s.buyerId === buyer.id))
      .map((s) => ({ id: s.id, address: addressOf(s.propertyId), start: s.scheduledStart, status: s.status }))
      .sort(newestFirst((s) => s.start)),
    inquiries: propertyInquiries
      .filter((i) => i.leadId === lead.id || (buyer && i.buyerId === buyer.id))
      .map((i) => ({
        id: i.id,
        address: addressOf(i.propertyId),
        message: i.message ?? null,
        status: i.status,
        createdAt: i.createdAt,
      })),
    offers: myOffers.map((o) => ({
      id: o.id,
      address: addressOf(o.propertyId),
      amount: o.currentAmount,
      status: o.status,
      financing: o.financingType,
      expiresAt: o.expiresAt,
    })),
    transaction,
    milestones: transaction
      ? transactionMilestones
          .filter((m) => m.transactionId === transaction.id)
          .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate))
      : [],
    property: seller ? (properties.find((p) => p.id === seller.propertyId) ?? null) : null,
    listing: seller ? (propertyListings.find((l) => l.id === seller.listingId) ?? null) : null,
    vendorReferrals: vendorReferrals
      .filter((v) => (buyer && v.buyerId === buyer.id) || (seller && v.sellerId === seller.id))
      .map((v) => ({
        id: v.id,
        vendor: vendors.find((x) => x.id === v.vendorId)?.name ?? 'Vendor',
        category: vendors.find((x) => x.id === v.vendorId)?.category ?? null,
        status: v.status,
        bookedFor: v.bookedFor ?? null,
      })),
    addressOf,
  }
}

/** The fields of a task that the lead's page reads. */
export interface LeadTask {
  id: string
  tenantId: string
  title: string
  status: string
  dueAt: string | null
  dueDate: string | null
  assignedUserId: string | null
  relatedEntityId: string | null
}

/**
 * What changes while the app runs and is shown on a lead's page: the tasks, and the partners, fees and referrals. Anything
 * left out is read from the sample, so the page can also be worked out without the stores.
 */
export interface LeadDetailLive {
  tasks?: readonly LeadTask[]
  partners?: readonly ReferralPartner[]
  fees?: readonly ReferralFee[]
  outbound?: readonly OutboundReferral[]
  /** The loan files, listings, offers and transactions, with the ones created in this tab. */
  records?: RecordsData
}

let sampleStores: ReturnType<typeof makeInitialPartnersState> | null = null
/** The partners, fees and referrals as the sample has them, made once. */
const samplePartnerData = () => (sampleStores ??= makeInitialPartnersState())

/** Everything the lead's own page shows about it, gathered from the sample records and, where given, the live stores. */
export function computeLeadDetail(lead: LeadRecord, now = MOCK_NOW, live: LeadDetailLive = {}) {
  const partners = live.partners ?? samplePartnerData().partners
  const fees = live.fees ?? samplePartnerData().fees
  const outbound = live.outbound ?? samplePartnerData().outbound
  const liveTasks: readonly LeadTask[] = live.tasks ?? tasks
  const raw = sampleLeads.find((l) => l.id === lead.id)
  const contact = contacts.find((c) => c.id === lead.contactId) ?? null
  const records = live.records ?? SAMPLE_RECORDS
  const mortgage = lead.vertical === 'MORTGAGE' ? mortgageFor(lead, fees, records) : null
  const realtor = lead.vertical === 'REALTOR' ? realtorFor(lead, records) : null
  const partner = partners.find((p) => p.id === raw?.referralPartnerId) ?? null
  const relatedIds = new Set<string>([lead.id])
  if (mortgage) {
    relatedIds.add(mortgage.loan.id)
    for (const c of mortgage.conditions) relatedIds.add(c.id)
  }
  if (realtor?.buyer) relatedIds.add(realtor.buyer.id)
  if (realtor?.transaction) relatedIds.add(realtor.transaction.id)
  return {
    contact,
    coContacts: (raw?.coContactIds ?? [])
      .map((id) => contacts.find((c) => c.id === id)?.fullName)
      .filter((n): n is string => Boolean(n)),
    campaignId: raw?.campaignId ?? null,
    convertedAt: raw?.convertedAt ?? null,
    channels: channelStates(lead, now),
    score: leadScores.find((s) => s.leadId === lead.id) ?? null,
    prediction: aiConversionPredictions.find((p) => p.leadId === lead.id) ?? null,
    recommendations: recommendationsFor(lead.id),
    interactions: interactionsFor(lead),
    tasks: liveTasks
      .filter((t) => t.tenantId === lead.tenantId && t.relatedEntityId && relatedIds.has(t.relatedEntityId))
      .sort((a, b) => Date.parse(a.dueAt ?? '') - Date.parse(b.dueAt ?? '')),
    appointments: appointments
      .filter((a) => a.tenantId === lead.tenantId && a.leadId === lead.id)
      .sort(newestFirst((a) => a.scheduledStart)),
    referral: {
      partner,
      outbound: outbound.filter((r) => r.tenantId === lead.tenantId && r.leadId === lead.id),
    },
    mortgage,
    realtor,
  }
}

export type LeadDetail = ReturnType<typeof computeLeadDetail>

/** Open tasks first, then the rest. */
export const isOpenTask = (status: string) => userOpen.has(status)
