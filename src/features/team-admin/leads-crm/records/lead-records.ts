import type { LoanFileRow } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import type {
  ListingRow,
  OfferRow,
  TransactionRow,
} from '@/features/team-admin/leads-crm/listings/listings-data'
import type { CrmModule } from '@/lib/crm-module'

/** The rows of the Loan Files and Listings & Transactions pages, which is what a lead's records are picked from. */
export interface RecordLists {
  loans: readonly LoanFileRow[]
  listings: readonly ListingRow[]
  offers: readonly OfferRow[]
  transactions: readonly TransactionRow[]
}

/** What a person is to an offer: the buyer who makes it, or the seller whose listing it is on. */
export type OfferRole = 'BUYER' | 'SELLER'

/** Everything that was made for one lead. A lead of the Mortgage CRM can have loan files only; a lead of the Realtor CRM the rest. */
export interface LeadRecords {
  loans: LoanFileRow[]
  listings: ListingRow[]
  offers: Array<{ offer: OfferRow; role: OfferRole }>
  transactions: TransactionRow[]
  /** How many records there are in all. */
  total: number
}

export const NO_RECORDS: LeadRecords = { loans: [], listings: [], offers: [], transactions: [], total: 0 }

const build = (
  loans: LoanFileRow[],
  listings: ListingRow[],
  offers: LeadRecords['offers'],
  transactions: TransactionRow[],
): LeadRecords => ({
  loans,
  listings,
  offers,
  transactions,
  total: loans.length + listings.length + offers.length + transactions.length,
})

/**
 * The records of every lead, by lead id, worked out from the links the records really have: a loan file and a deal carry the
 * lead; a listing is the listing of a seller, and an offer is made by a buyer or is on a seller's listing, and each of those
 * carries the lead. A record with no lead is in nobody's list: nothing is guessed.
 */
export function indexRecordsByLead(lists: RecordLists): Map<string, LeadRecords> {
  const byLead = new Map<string, LeadRecords>()
  const of = (leadId: string) => {
    let entry = byLead.get(leadId)
    if (!entry) {
      entry = build([], [], [], [])
      byLead.set(leadId, entry)
    }
    return entry
  }
  const bump = (entry: LeadRecords) => {
    entry.total += 1
  }
  for (const loan of lists.loans)
    if (loan.leadId) {
      const e = of(loan.leadId)
      e.loans.push(loan)
      bump(e)
    }
  for (const listing of lists.listings)
    if (listing.leadId) {
      const e = of(listing.leadId)
      e.listings.push(listing)
      bump(e)
    }
  for (const offer of lists.offers) {
    // An offer shows for the buyer who makes it and for the seller whose listing it is on: two different leads.
    if (offer.buyerLeadId) {
      const e = of(offer.buyerLeadId)
      e.offers.push({ offer, role: 'BUYER' })
      bump(e)
    }
    if (offer.sellerLeadId && offer.sellerLeadId !== offer.buyerLeadId) {
      const e = of(offer.sellerLeadId)
      e.offers.push({ offer, role: 'SELLER' })
      bump(e)
    }
  }
  for (const tx of lists.transactions)
    if (tx.leadId) {
      const e = of(tx.leadId)
      e.transactions.push(tx)
      bump(e)
    }
  return byLead
}

/** The records of one lead. */
export const recordsOfLead = (leadId: string, lists: RecordLists): LeadRecords =>
  indexRecordsByLead(lists).get(leadId) ?? NO_RECORDS

/** One part of the summary of a lead's records: what it is and how many. */
export interface RecordCount {
  key: 'loan' | 'listing' | 'offer' | 'transaction'
  label: string
  count: number
}

/**
 * The counts to show for a lead, in the order of the work, leaving out the kinds the lead has none of. The Mortgage CRM
 * has loan files only; the Realtor CRM has listings, offers and deals. An empty list means "none".
 */
export function recordCounts(records: LeadRecords, crm: CrmModule): RecordCount[] {
  const parts: RecordCount[] =
    crm === 'mortgage'
      ? [{ key: 'loan', label: 'Loan file', count: records.loans.length }]
      : [
          { key: 'listing', label: 'Listing', count: records.listings.length },
          { key: 'offer', label: 'Offers', count: records.offers.length },
          { key: 'transaction', label: 'Deal', count: records.transactions.length },
        ]
  return parts.filter((p) => p.count > 0)
}

/** The counts in one line, for a spreadsheet: "Listing 1 · Offers 3 · Deal 1", or "None". */
export function recordsText(records: LeadRecords, crm: CrmModule): string {
  const parts = recordCounts(records, crm)
  return parts.length === 0 ? 'None' : parts.map((p) => `${p.label} ${p.count}`).join(' · ')
}
