import { describe, expect, it } from 'vitest'
import {
  blank,
  buildListing,
  buildLoan,
  buildOffer,
  buildTransaction,
  type RecordTemplates,
} from '@/features/team-admin/leads-crm/records/create-records'
import {
  SAMPLE_RECORDS,
  emptyCreated,
  mergeRecords,
} from '@/features/team-admin/leads-crm/records/records-data'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'
import {
  listingCreated,
  loanCreated,
  makeInitialRecordsState,
  offerAccepted,
  offerCreated,
  recordsReducer,
  transactionCreated,
  type RecordsState,
} from '@/redux/team-admin/records-slice'

const D = SAMPLE_RECORDS
const NOW = '2026-10-20T16:00:00Z'
const leads = buildLeads()
const lead = (id: string) => leads.find((l) => l.id === id) as LeadRecord
const templates: RecordTemplates = {
  loan: D.loans[0],
  borrower: D.borrowers[0],
  property: D.properties[0],
  listing: D.listings[0],
  offer: D.offers[0],
  transaction: D.transactions[0],
  buyer: D.buyers[0],
  seller: D.sellers[0],
}
const run = (state: RecordsState, ...actions: Parameters<typeof recordsReducer>[1][]) =>
  actions.reduce((s, a) => recordsReducer(s, a), state)

const aLoan = (id = 'lead_008', amount = '300000') =>
  buildLoan({
    lead: lead(id),
    values: {
      loanPurpose: 'PURCHASE',
      loanType: 'CONVENTIONAL',
      loanAmount: amount,
      loanOfficerId: 'user_012',
    },
    pipeline: mortgagePipelines[0],
    data: D,
    templates,
    year: 2026,
    nowIso: NOW,
  })
const aListing = (id = 'lead_030') =>
  buildListing({
    lead: lead(id),
    values: {
      street: '1 Main St',
      city: 'Denver',
      state: 'CO',
      zip: '80202',
      propertyType: 'CONDO',
      listPrice: '400000',
      status: 'ACTIVE',
      listingAgentUserId: 'user_021',
    },
    data: D,
    templates,
    nowIso: NOW,
  })
const anOffer = (id = 'lead_029', data = D) =>
  buildOffer({
    lead: lead(id),
    listing: D.listings.find((l) => l.id === 'listing_002')!,
    values: {
      listingId: 'listing_002',
      offerAmount: '600000',
      financingType: 'CASH',
      earnestMoney: '',
      expiresOn: '',
      status: 'SUBMITTED',
      buyerAgentUserId: 'user_022',
    },
    data,
    templates,
    nowIso: NOW,
  })

describe('the records the sample starts with', () => {
  it('starts empty: nothing has been made in this tab', () => {
    expect(makeInitialRecordsState()).toEqual(emptyCreated())
  })
})

describe('a loan file is made', () => {
  it('is kept with its borrower, and appears with the sample loan files', () => {
    const s = run(makeInitialRecordsState(), loanCreated(aLoan()))
    expect(s.loans).toHaveLength(1)
    expect(s.borrowers).toHaveLength(1)
    const merged = mergeRecords(s)
    expect(merged.loans).toHaveLength(D.loans.length + 1)
    expect(merged.loans.at(-1)?.leadId).toBe('lead_008')
  })

  it('is refused for a lead that already has a loan file, in the sample or made in this tab', () => {
    expect(run(makeInitialRecordsState(), loanCreated(aLoan('lead_001'))).loans).toHaveLength(0)
    const once = run(makeInitialRecordsState(), loanCreated(aLoan('lead_008')))
    // the same lead again, as a screen that was not refreshed might send it
    const again = recordsReducer(once, loanCreated(aLoan('lead_008')))
    expect(again.loans).toHaveLength(1)
    expect(again.borrowers).toHaveLength(1)
  })
})

describe('a listing is made', () => {
  it('is kept with its property and its seller', () => {
    const made = aListing()
    const s = run(makeInitialRecordsState(), listingCreated(made))
    expect(s.listings).toHaveLength(1)
    expect(s.properties).toHaveLength(1)
    expect(s.sellers).toHaveLength(1)
    expect(s.sellers[0].listingId).toBe(s.listings[0].id)
  })

  it('is refused for a seller who already has a listing: a seller has one', () => {
    expect(run(makeInitialRecordsState(), listingCreated(aListing('lead_027'))).listings).toHaveLength(0)
    const once = run(makeInitialRecordsState(), listingCreated(aListing('lead_030')))
    const again = recordsReducer(
      once,
      listingCreated({
        ...aListing('lead_030'),
        seller: undefined,
        listing: { ...aListing().listing, sellerId: once.sellers[0].id } as never,
      }),
    )
    expect(again.listings).toHaveLength(1)
  })

  it('does not make a second seller record for a lead', () => {
    const once = run(makeInitialRecordsState(), listingCreated(aListing('lead_030')))
    const twice = recordsReducer(
      once,
      listingCreated({
        ...aListing('lead_030'),
        listing: { ...aListing().listing, id: 'listing_x', sellerId: 'seller_other' } as never,
      }),
    )
    expect(twice.sellers).toHaveLength(1)
    expect(twice.listings).toHaveLength(1)
  })
})

describe('an offer is made and answered', () => {
  it('is kept, with the buyer made for a lead that had none', () => {
    const s = run(makeInitialRecordsState(), offerCreated(anOffer()))
    expect(s.offers).toHaveLength(1)
    expect(s.buyers).toHaveLength(1)
    expect(s.buyers[0].leadId).toBe('lead_029')
  })

  it('keeps one buyer for a lead that makes two offers', () => {
    const first = run(makeInitialRecordsState(), offerCreated(anOffer()))
    const merged = mergeRecords(first)
    const second = offerCreated(anOffer('lead_029', merged))
    const s = recordsReducer(first, second)
    expect(s.offers).toHaveLength(2)
    expect(s.buyers).toHaveLength(1)
    expect(s.offers[1].buyerId).toBe(s.buyers[0].id)
  })

  it('accepts an offer that has not been answered, a sample one or one made here', () => {
    const s = run(
      makeInitialRecordsState(),
      offerCreated(anOffer()),
      offerAccepted({ offerId: 'offer_014', at: NOW }),
    )
    expect(s.answers.offer_014).toEqual({ status: 'ACCEPTED', respondedAt: NOW, acceptedAmount: 600000 })
    expect(mergeRecords(s).offers.find((o) => o.id === 'offer_014')?.status).toBe('ACCEPTED')
    const sample = run(makeInitialRecordsState(), offerAccepted({ offerId: 'offer_012', at: NOW }))
    expect(mergeRecords(sample).offers.find((o) => o.id === 'offer_012')).toMatchObject({
      status: 'ACCEPTED',
      respondedAt: NOW,
      acceptedAmount: 610000,
    })
    // the sample list itself is not changed
    expect(D.offers.find((o) => o.id === 'offer_012')?.status).toBe('SUBMITTED')
  })

  it('does not accept an offer twice, one that was rejected, or one that does not exist', () => {
    const accepted = run(makeInitialRecordsState(), offerAccepted({ offerId: 'offer_012', at: NOW }))
    expect(
      recordsReducer(accepted, offerAccepted({ offerId: 'offer_012', at: '2027-01-01T00:00:00Z' })).answers
        .offer_012.respondedAt,
    ).toBe(NOW)
    expect(run(makeInitialRecordsState(), offerAccepted({ offerId: 'offer_003', at: NOW })).answers).toEqual(
      {},
    )
    expect(run(makeInitialRecordsState(), offerAccepted({ offerId: 'offer_999', at: NOW })).answers).toEqual(
      {},
    )
  })
})

describe('a deal is made', () => {
  const accepted = () =>
    run(makeInitialRecordsState(), offerCreated(anOffer()), offerAccepted({ offerId: 'offer_014', at: NOW }))
  const deal = (s: RecordsState, leadId = 'lead_029', offerId = 'offer_014') =>
    buildTransaction({
      lead: lead(leadId),
      offer: mergeRecords(s).offers.find((o) => o.id === offerId)!,
      values: {
        offerId,
        scheduledClosingDate: '2026-12-15',
        commissionRatePercent: '',
        agentUserId: 'user_022',
      },
      data: mergeRecords(s),
      stageId: null,
      templates,
      today: '2026-10-20',
      nowIso: NOW,
    })

  it('is kept when the offer is accepted and has no deal', () => {
    const s = accepted()
    const next = recordsReducer(s, transactionCreated(deal(s)))
    expect(next.transactions).toHaveLength(1)
    expect(mergeRecords(next).transactions.at(-1)).toMatchObject({ leadId: 'lead_029', offerId: 'offer_014' })
  })

  it('is refused while the offer is not accepted', () => {
    const s = run(makeInitialRecordsState(), offerCreated(anOffer()))
    expect(recordsReducer(s, transactionCreated(deal(s))).transactions).toHaveLength(0)
  })

  it('is refused for a lead that already has a deal, or an offer that already has one: one deal each', () => {
    const s = accepted()
    const once = recordsReducer(s, transactionCreated(deal(s)))
    const sameLead = { ...deal(once), id: 'transaction_x' }
    expect(recordsReducer(once, transactionCreated(sameLead)).transactions).toHaveLength(1)
    const sameOffer = { ...deal(once), id: 'transaction_y', leadId: 'lead_999' }
    expect(recordsReducer(once, transactionCreated(sameOffer)).transactions).toHaveLength(1)
    // a lead that has a sample deal
    expect(
      recordsReducer(s, transactionCreated({ ...deal(s), leadId: 'lead_024' })).transactions,
    ).toHaveLength(0)
  })

  it('never changes the sample records', () => {
    const before = [D.loans.length, D.listings.length, D.offers.length, D.transactions.length]
    accepted()
    expect([D.loans.length, D.listings.length, D.offers.length, D.transactions.length]).toEqual(before)
  })
})

describe('mergeRecords', () => {
  it('returns the sample itself, with no work, while nothing was made', () => {
    expect(mergeRecords(emptyCreated())).toBe(SAMPLE_RECORDS)
  })

  it('puts what was made after the sample, and applies an answer without touching the sample offer', () => {
    const s = run(
      makeInitialRecordsState(),
      loanCreated(aLoan()),
      offerAccepted({ offerId: 'offer_012', at: NOW }),
    )
    const m = mergeRecords(s)
    expect(m.loans.slice(0, D.loans.length)).toEqual([...D.loans])
    expect(m.offers.find((o) => o.id === 'offer_012')?.status).toBe('ACCEPTED')
    expect(m.offers.find((o) => o.id === 'offer_011')).toEqual(D.offers.find((o) => o.id === 'offer_011'))
  })

  it('keeps a blank record the same shape as the sample', () => {
    expect(Object.keys(blank(D.offers[0])).sort()).toEqual(Object.keys(D.offers[0]).sort())
  })
})
