import type { Offer, Transaction } from '@/mocks/modules/offers-transactions'
import { offers, transactions } from '@/mocks/modules/offers-transactions'
import { borrowers, mortgageLoans, type Borrower, type MortgageLoan } from '@/mocks/modules/mortgage-crm'
import {
  properties,
  propertyListings,
  type Property,
  type PropertyListing,
} from '@/mocks/modules/property-management'
import { buyers, sellers, type Buyer, type Seller } from '@/mocks/modules/realtor-crm'

/**
 * The records that hang off a lead: loan files and their borrowers in the Mortgage CRM; sellers, buyers, properties,
 * listings, offers and transactions in the Realtor CRM. This is the shape the screens read. By default it is the sample
 * data; once someone creates a record from a lead, the screens are given the sample plus what was created in this tab.
 */
export interface RecordsData {
  loans: readonly MortgageLoan[]
  borrowers: readonly Borrower[]
  properties: readonly Property[]
  listings: readonly PropertyListing[]
  offers: readonly Offer[]
  transactions: readonly Transaction[]
  buyers: readonly Buyer[]
  sellers: readonly Seller[]
}

/** The records as the sample data has them. */
export const SAMPLE_RECORDS: RecordsData = {
  loans: mortgageLoans,
  borrowers,
  properties,
  listings: propertyListings,
  offers,
  transactions,
  buyers,
  sellers,
}

/** An offer's answer, recorded in this tab. It applies to a sample offer as well as to one made here. */
export interface OfferAnswer {
  status: 'ACCEPTED'
  respondedAt: string
  acceptedAmount: number
}

/** What was created in this browser tab, on top of the sample data. Nothing is sent anywhere. */
export interface CreatedRecords {
  loans: MortgageLoan[]
  borrowers: Borrower[]
  properties: Property[]
  listings: PropertyListing[]
  offers: Offer[]
  transactions: Transaction[]
  buyers: Buyer[]
  sellers: Seller[]
  /** Offers that were answered in this tab, by offer id. */
  answers: Record<string, OfferAnswer>
  /** The fields of loan files that were changed in this tab, by loan id. They apply to a sample file as well as to one made here. */
  loanEdits: Record<string, Partial<Record<keyof MortgageLoan, unknown>>>
}

export const emptyCreated = (): CreatedRecords => ({
  loans: [],
  borrowers: [],
  properties: [],
  listings: [],
  offers: [],
  transactions: [],
  buyers: [],
  sellers: [],
  answers: {},
  loanEdits: {},
})

/** The sample records and the ones created in this tab, with the offers' answers applied. */
export function mergeRecords(created: CreatedRecords): RecordsData {
  const nothing =
    created.loans.length +
      created.borrowers.length +
      created.properties.length +
      created.listings.length +
      created.offers.length +
      created.transactions.length +
      created.buyers.length +
      created.sellers.length ===
      0 &&
    Object.keys(created.answers).length === 0 &&
    Object.keys(created.loanEdits).length === 0
  if (nothing) return SAMPLE_RECORDS
  const answered = (o: Offer): Offer => {
    const answer = created.answers[o.id]
    // The sample's offers are typed by the values they happen to hold, so the answer is applied through a cast.
    return answer
      ? ({
          ...o,
          status: answer.status,
          respondedAt: answer.respondedAt,
          acceptedAmount: answer.acceptedAmount,
        } as Offer)
      : o
  }
  const edited = (l: MortgageLoan): MortgageLoan => {
    const changes = created.loanEdits[l.id]
    return changes ? ({ ...l, ...changes } as MortgageLoan) : l
  }
  return {
    loans: [...mortgageLoans, ...created.loans].map(edited),
    borrowers: [...borrowers, ...created.borrowers],
    properties: [...properties, ...created.properties],
    listings: [...propertyListings, ...created.listings],
    offers: [...offers, ...created.offers].map(answered),
    transactions: [...transactions, ...created.transactions],
    buyers: [...buyers, ...created.buyers],
    sellers: [...sellers, ...created.sellers],
  }
}
