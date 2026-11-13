import { createSlice, current, type PayloadAction } from '@reduxjs/toolkit'
import type { NewListing, NewLoan, NewOffer } from '@/features/team-admin/leads-crm/records/create-records'
import {
  emptyCreated,
  mergeRecords,
  type CreatedRecords,
} from '@/features/team-admin/leads-crm/records/records-data'
import type { MortgageLoan } from '@/mocks/modules/mortgage-crm'
import type { Transaction } from '@/mocks/modules/offers-transactions'

/**
 * The loan files, listings, offers and transactions made from a lead in this browser tab, with the buyer, seller, borrower
 * and property records they need. They are added to the sample data by the screens; nothing is sent to a server.
 *
 * Each action checks the one-to-one rules again, so a duplicate is refused here even if a screen offered it: a lead has at
 * most one loan file and one deal, a seller has one listing, and a deal is made only from an accepted offer that has none.
 */
export type RecordsState = CreatedRecords

export const makeInitialRecordsState = (): RecordsState => emptyCreated()

export const recordsSlice = createSlice({
  name: 'teamAdminRecords',
  initialState: makeInitialRecordsState,
  reducers: {
    /** A loan file for a lead, with its borrower. Refused when the lead already has a loan file. */
    loanCreated: (state, action: PayloadAction<NewLoan>) => {
      const { loan, borrower } = action.payload
      const all = mergeRecords(current(state))
      if (all.loans.some((l) => l.tenantId === loan.tenantId && l.leadId === loan.leadId)) return
      state.loans.push(loan)
      state.borrowers.push(borrower)
    },
    /** A listing for a seller, with its property and, for a lead that had none, the seller. Refused when the seller has a listing. */
    listingCreated: (state, action: PayloadAction<NewListing>) => {
      const { listing, property, seller } = action.payload
      const all = mergeRecords(current(state))
      if (all.listings.some((l) => l.sellerId === listing.sellerId)) return
      if (seller && all.sellers.some((s) => s.tenantId === seller.tenantId && s.leadId === seller.leadId))
        return
      state.properties.push(property)
      state.listings.push(listing)
      if (seller) state.sellers.push(seller)
    },
    /** An offer by a buyer on a listing, with, for a lead that had none, the buyer. */
    offerCreated: (state, action: PayloadAction<NewOffer>) => {
      const { offer, buyer } = action.payload
      const all = mergeRecords(current(state))
      if (buyer && all.buyers.some((b) => b.tenantId === buyer.tenantId && b.leadId === buyer.leadId)) return
      state.offers.push(offer)
      if (buyer) state.buyers.push(buyer)
    },
    /** An offer is accepted. Only an offer that has not been answered can be. */
    offerAccepted: (state, action: PayloadAction<{ offerId: string; at: string }>) => {
      const { offerId, at } = action.payload
      const offer = mergeRecords(current(state)).offers.find((o) => o.id === offerId)
      if (!offer || (offer.status !== 'DRAFT' && offer.status !== 'SUBMITTED')) return
      state.answers[offerId] = { status: 'ACCEPTED', respondedAt: at, acceptedAmount: offer.currentAmount }
    },
    /** Changes fields of a loan file. Refused for a file that does not exist; the lead, borrower and number of a file never change. */
    loanUpdated: (
      state,
      action: PayloadAction<{ loanId: string; changes: Partial<Record<keyof MortgageLoan, unknown>> }>,
    ) => {
      const { loanId, changes } = action.payload
      if (!mergeRecords(current(state)).loans.some((l) => l.id === loanId)) return
      const kept = { ...changes }
      for (const key of ['id', 'tenantId', 'leadId', 'contactId', 'primaryBorrowerId', 'loanNumber'] as const)
        delete kept[key]
      state.loanEdits[loanId] = { ...state.loanEdits[loanId], ...kept }
    },
    /** A deal from an accepted offer. Refused when the lead has a deal, or the offer already has one, or the offer is not accepted. */
    transactionCreated: (state, action: PayloadAction<Transaction>) => {
      const tx = action.payload
      const all = mergeRecords(current(state))
      const offer = all.offers.find((o) => o.id === tx.offerId)
      if (!offer || offer.status !== 'ACCEPTED') return
      if (all.transactions.some((t) => t.leadId === tx.leadId || t.offerId === tx.offerId)) return
      state.transactions.push(tx)
    },
  },
})

export const { loanCreated, loanUpdated, listingCreated, offerCreated, offerAccepted, transactionCreated } =
  recordsSlice.actions
export const recordsReducer = recordsSlice.reducer

type WithRecords = { teamAdminRecords: RecordsState }
export const selectRecordsState = (state: WithRecords) => state.teamAdminRecords
