import { describe, expect, it } from 'vitest'
import {
  acceptedOffersWithoutDeal,
  blank,
  buildListing,
  buildLoan,
  buildOffer,
  buildTransaction,
  canAcceptOffer,
  listingEligibility,
  listingSchema,
  listingsOpenForOffers,
  loanEligibility,
  loanSchema,
  nextLoanNumber,
  offerEligibility,
  offerSchema,
  pipelineForLoan,
  transactionEligibility,
  transactionSchema,
  underContractStage,
  type RecordTemplates,
} from '@/features/team-admin/leads-crm/records/create-records'
import {
  SAMPLE_RECORDS,
  emptyCreated,
  mergeRecords,
  type RecordsData,
} from '@/features/team-admin/leads-crm/records/records-data'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'
import { realtorPipelines } from '@/mocks/pipeline-builder/realtor-pipelines'

const leads = buildLeads()
const lead = (id: string) => leads.find((l) => l.id === id) as LeadRecord
const D = SAMPLE_RECORDS
const NOW = '2026-10-20T16:00:00Z'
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
const pipelines = [...mortgagePipelines, ...realtorPipelines]

describe('blank', () => {
  it('keeps every field of the sample record, so a new record has all of them', () => {
    for (const [name, template] of Object.entries(templates)) {
      expect(Object.keys(blank(template)).sort(), name).toEqual(Object.keys(template).sort())
    }
  })

  it('empties a list and nulls everything else', () => {
    const b = blank(templates.loan) as Record<string, unknown>
    expect(b.coBorrowerIds).toEqual([])
    expect(b.loanAmount).toBeNull()
    expect(b.id).toBeNull()
  })
})

describe('who may have a loan file made', () => {
  it('lets a Mortgage lead with none have one', () => {
    expect(loanEligibility(lead('lead_008'), D)).toEqual({ ok: true })
    expect(loanEligibility(lead('lead_009'), D).ok).toBe(true)
  })

  it('refuses a lead that already has one, because a lead has at most one', () => {
    const r = loanEligibility(lead('lead_001'), D)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toMatch(/at most one/)
  })

  it('refuses a dead lead and a merged lead, and says why', () => {
    const dead = loanEligibility(lead('lead_011'), D)
    expect(!dead.ok && dead.reason).toMatch(/dead/)
    const merged = loanEligibility(lead('lead_012'), D)
    expect(!merged.ok && merged.reason).toMatch(/merged/)
  })

  it('refuses a Realtor lead: loan files are made in the Mortgage CRM', () => {
    expect(loanEligibility(lead('lead_029'), D).ok).toBe(false)
  })
})

describe('who may have a listing made', () => {
  it('lets a seller lead with no seller record yet have one', () => {
    expect(listingEligibility(lead('lead_030'), D)).toEqual({ ok: true })
  })

  it('refuses a seller that already has a listing, because a seller has one', () => {
    const r = listingEligibility(lead('lead_027'), D)
    expect(!r.ok && r.reason).toMatch(/already has a listing/)
  })

  it('refuses a buyer lead, a renter lead and a Mortgage lead', () => {
    for (const id of ['lead_029', 'lead_044', 'lead_008'])
      expect(listingEligibility(lead(id), D).ok, id).toBe(false)
  })
})

describe('who may have an offer made', () => {
  it('lets a buyer lead make an offer when a listing is open for offers, and offers the open ones', () => {
    const r = offerEligibility(lead('lead_029'), D)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.listings.length).toBeGreaterThan(0)
      expect(r.listings.every((l) => l.status === 'ACTIVE' || l.status === 'COMING_SOON')).toBe(true)
      expect(r.listings.every((l) => l.tenantId === 'tenant_002')).toBe(true)
    }
  })

  it('lets a buyer who already has offers make another: offers are many', () => {
    expect(offerEligibility(lead('lead_025'), D).ok).toBe(true)
  })

  it('refuses when no listing is open for offers', () => {
    const none: RecordsData = { ...D, listings: D.listings.filter((l) => l.status === 'SOLD') }
    const r = offerEligibility(lead('lead_029'), none)
    expect(!r.ok && r.reason).toBe('No listing is open for offers.')
  })

  it('refuses a seller lead, a renter lead and a dead buyer', () => {
    for (const id of ['lead_027', 'lead_044', 'lead_032'])
      expect(offerEligibility(lead(id), D).ok, id).toBe(false)
  })

  it('lists open listings of the organization only', () => {
    expect(listingsOpenForOffers('tenant_002', D).map((l) => l.id)).toEqual(
      expect.arrayContaining(['listing_002', 'listing_004']),
    )
    expect(listingsOpenForOffers('tenant_001', D)).toEqual([])
  })
})

describe('who may have a deal made', () => {
  it('refuses a lead that has no accepted offer, and says a deal is made once an offer is accepted', () => {
    const r = transactionEligibility(lead('lead_029'), D)
    expect(!r.ok && r.reason).toBe('A deal is made once an offer is accepted.')
  })

  it('refuses a lead that already has a deal, because a lead has at most one', () => {
    const r = transactionEligibility(lead('lead_024'), D)
    expect(!r.ok && r.reason).toMatch(/at most one/)
  })

  it('refuses a renter lead', () => {
    expect(transactionEligibility(lead('lead_044'), D).ok).toBe(false)
  })

  it('has no accepted offer without a deal in the sample, since every accepted offer has one', () => {
    for (const l of leads.filter((x) => x.vertical === 'REALTOR'))
      expect(acceptedOffersWithoutDeal(l, D), l.id).toEqual([])
  })

  it('allows a deal once the buyer’s offer is accepted, and not before', () => {
    const made = buildOffer({
      lead: lead('lead_029'),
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
      data: D,
      templates,
      nowIso: NOW,
    })
    const created = { ...emptyCreated(), offers: [made.offer], buyers: made.buyer ? [made.buyer] : [] }
    expect(transactionEligibility(lead('lead_029'), mergeRecords(created)).ok).toBe(false)
    const accepted = mergeRecords({
      ...created,
      answers: { [made.offer.id]: { status: 'ACCEPTED', respondedAt: NOW, acceptedAmount: 600000 } },
    })
    const r = transactionEligibility(lead('lead_029'), accepted)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.offers.map((o) => o.id)).toEqual([made.offer.id])
  })

  it('allows an offer to be accepted only while it has not been answered', () => {
    expect(canAcceptOffer('DRAFT')).toBe(true)
    expect(canAcceptOffer('SUBMITTED')).toBe(true)
    for (const s of ['ACCEPTED', 'REJECTED', 'WITHDRAWN']) expect(canAcceptOffer(s), s).toBe(false)
  })
})

describe('the loan file that is made', () => {
  const values = {
    loanPurpose: 'PURCHASE',
    loanType: 'FHA',
    loanAmount: '350000',
    loanOfficerId: 'user_012',
  } as const
  const made = buildLoan({
    lead: lead('lead_008'),
    values,
    pipeline: mortgagePipelines.find((p) => p.id === 'pipeline_005')!,
    data: D,
    templates,
    year: 2026,
    nowIso: NOW,
  })

  it('is tied to the lead, with the lead’s contact as the borrower', () => {
    expect(made.loan).toMatchObject({
      id: 'loan_015',
      tenantId: 'tenant_001',
      leadId: 'lead_008',
      contactId: lead('lead_008').contactId,
      primaryBorrowerId: made.borrower.id,
      loanOfficerId: 'user_012',
    })
    expect(made.borrower).toMatchObject({
      id: 'borrower_015',
      loanId: 'loan_015',
      fullName: 'Jasmine Wright',
      borrowerType: 'PRIMARY',
    })
  })

  it('starts at pre-qualification in the first stage of its pipeline, with the figures it was given', () => {
    expect(made.loan).toMatchObject({
      status: 'PRE_QUALIFICATION',
      milestoneNumber: 2,
      pipelineId: 'pipeline_005',
      pipelineStageId: mortgagePipelines.find((p) => p.id === 'pipeline_005')!.stages[0].id,
      loanPurpose: 'PURCHASE',
      loanType: 'FHA',
      loanProgram: 'FHA_30_FIXED',
      loanAmount: 350000,
    })
  })

  it('invents nothing else: the rate, credit and the rest are empty', () => {
    expect(made.loan.interestRatePercent).toBeNull()
    expect(made.loan.qualifyingCreditScore).toBeNull()
    expect(made.loan.coBorrowerIds).toEqual([])
    expect(made.loan.closedAt).toBeNull()
  })

  it('numbers the file after the organization’s own prefix and the next number of all loan files', () => {
    expect(made.loan.loanNumber).toBe('BP-2026-0015')
    expect(nextLoanNumber('tenant_003', D.loans, 2026)).toBe('RB-2026-0015')
    expect(nextLoanNumber('tenant_002', D.loans, 2026)).toBe('LN-2026-0015')
    expect(nextLoanNumber('tenant_001', [], 2027)).toBe('LN-2027-0001')
  })

  it('goes into the active pipeline of its kind, and none when there is none', () => {
    expect(pipelineForLoan('PURCHASE', 'CONVENTIONAL', pipelines, 'tenant_001')?.id).toBe('pipeline_005')
    expect(pipelineForLoan('REFINANCE', 'FHA', pipelines, 'tenant_001')?.id).toBe('pipeline_006')
    expect(pipelineForLoan('HELOC', 'HELOC', pipelines, 'tenant_001')?.id).toBe('pipeline_007')
    expect(pipelineForLoan('PURCHASE', 'COMMERCIAL', pipelines, 'tenant_001')?.id).toBe('pipeline_008')
    expect(pipelineForLoan('PURCHASE', 'FHA', pipelines, 'tenant_002')).toBeUndefined()
  })
})

describe('the listing that is made', () => {
  const values = {
    street: '12 Aspen Way',
    city: 'Denver',
    state: 'co',
    zip: '80202',
    propertyType: 'TOWNHOUSE',
    listPrice: '500000',
    status: 'ACTIVE',
    listingAgentUserId: 'user_021',
  } as const

  it('makes the property, the listing and, for a lead with no seller record, the seller', () => {
    const made = buildListing({ lead: lead('lead_030'), values, data: D, templates, nowIso: NOW })
    expect(made.property).toMatchObject({
      id: 'property_016',
      address: { street: '12 Aspen Way', city: 'Denver', state: 'CO', zip: '80202', country: 'US' },
      ownerSellerId: made.seller?.id,
    })
    expect(made.listing).toMatchObject({
      id: 'listing_016',
      propertyId: 'property_016',
      sellerId: made.seller?.id,
      listingSide: 'OUR_LISTING',
      status: 'ACTIVE',
      listPrice: 500000,
      originalListPrice: 500000,
      daysOnMarket: 0,
      listedAt: NOW,
    })
    expect(made.listing.performance).toEqual({
      portalViews: 0,
      syndicatedViewsReported: 0,
      saves: 0,
      inquiries: 0,
      showings: 0,
      offers: 0,
    })
    expect(made.seller).toMatchObject({
      id: 'seller_007',
      leadId: 'lead_030',
      listingId: 'listing_016',
      propertyId: 'property_016',
      status: 'ACTIVE_LISTING',
    })
  })

  it('is not yet listed when it is coming soon, and the seller is pre-listing', () => {
    const made = buildListing({
      lead: lead('lead_030'),
      values: { ...values, status: 'COMING_SOON' },
      data: D,
      templates,
      nowIso: NOW,
    })
    expect(made.listing.listedAt).toBeNull()
    expect(made.seller?.status).toBe('PRE_LISTING')
  })

  it('does not make a second seller for a lead that has one', () => {
    const made = buildListing({ lead: lead('lead_027'), values, data: D, templates, nowIso: NOW })
    expect(made.seller).toBeUndefined()
    expect(made.listing.sellerId).toBe('seller_002')
  })
})

describe('the offer that is made', () => {
  const listing = D.listings.find((l) => l.id === 'listing_002')!
  const values = {
    listingId: 'listing_002',
    offerAmount: '600000',
    financingType: 'CONVENTIONAL',
    earnestMoney: '6000',
    expiresOn: '2026-11-01',
    status: 'DRAFT',
    buyerAgentUserId: 'user_022',
  } as const

  it('is the buyer’s, on the listing and its property and seller, and makes the buyer when the lead has none', () => {
    const made = buildOffer({ lead: lead('lead_029'), listing, values, data: D, templates, nowIso: NOW })
    expect(made.offer).toMatchObject({
      id: 'offer_014',
      tenantId: 'tenant_002',
      propertyId: listing.propertyId,
      listingId: 'listing_002',
      buyerId: made.buyer?.id,
      sellerId: 'seller_002',
      offerAmount: 600000,
      currentAmount: 600000,
      earnestMoney: 6000,
      financingType: 'CONVENTIONAL',
      status: 'DRAFT',
      submittedAt: null,
      expiresAt: '2026-11-01T23:59:00Z',
      acceptedAmount: null,
    })
    expect(made.buyer).toMatchObject({ id: 'buyer_009', leadId: 'lead_029', status: 'ACTIVE_SEARCH' })
  })

  it('is stamped as submitted when it is submitted', () => {
    const made = buildOffer({
      lead: lead('lead_029'),
      listing,
      values: { ...values, status: 'SUBMITTED' },
      data: D,
      templates,
      nowIso: NOW,
    })
    expect(made.offer.submittedAt).toBe(NOW)
  })

  it('uses the buyer the lead already has, and leaves the optional figures empty', () => {
    const made = buildOffer({
      lead: lead('lead_025'),
      listing,
      values: { ...values, earnestMoney: '', expiresOn: '' },
      data: D,
      templates,
      nowIso: NOW,
    })
    expect(made.buyer).toBeUndefined()
    expect(made.offer.buyerId).toBe('buyer_002')
    expect(made.offer.earnestMoney).toBeNull()
    expect(made.offer.expiresAt).toBeNull()
  })
})

describe('the deal that is made', () => {
  const buyerOffer = {
    ...D.offers.find((o) => o.id === 'offer_013')!,
    status: 'ACCEPTED',
    acceptedAmount: 400000,
  }
  const base = { offer: buyerOffer as never, data: D, templates, today: '2026-10-20', nowIso: NOW }

  it('is under contract at the accepted price, on the buyer’s side, tied to the lead and the offer', () => {
    const tx = buildTransaction({
      ...base,
      lead: lead('lead_025'),
      values: {
        offerId: 'offer_013',
        scheduledClosingDate: '2026-12-15',
        commissionRatePercent: '2.5',
        agentUserId: 'user_022',
      },
      stageId: 'stage_114',
    })
    expect(tx).toMatchObject({
      id: 'transaction_007',
      side: 'BUYER',
      leadId: 'lead_025',
      offerId: 'offer_013',
      listingId: buyerOffer.listingId,
      buyerId: 'buyer_002',
      salePrice: 400000,
      contractDate: '2026-10-20',
      scheduledClosingDate: '2026-12-15',
      status: 'UNDER_CONTRACT',
      commissionRatePercent: 2.5,
      grossCommission: 10000,
      stageId: 'stage_114',
      actualClosingDate: null,
    })
  })

  it('is on the seller’s side for a seller lead, with the seller', () => {
    const tx = buildTransaction({
      ...base,
      lead: lead('lead_027'),
      values: {
        offerId: 'offer_013',
        scheduledClosingDate: '2026-12-15',
        commissionRatePercent: '',
        agentUserId: 'user_021',
      },
      stageId: null,
    })
    expect(tx.side).toBe('SELLER')
    expect(tx.sellerId).toBe('seller_002')
    // no rate was given, so no commission is made up
    expect(tx.grossCommission).toBeNull()
    expect(tx.agentCommission).toBeNull()
    expect(tx.brokerageCommission).toBeNull()
    expect(tx.agentSplitPercent).toBeNull()
    expect(tx.earnestMoney).toBe(4520)
    expect(tx.commissionRatePercent).toBeNull()
    expect(tx.stageId).toBeNull()
  })

  it('finds the Under Contract stage of the buyer or seller pipeline, and none when there is no such pipeline', () => {
    expect(underContractStage('BUYER', pipelines, 'tenant_002')).toBe('stage_114')
    expect(underContractStage('SELLER', pipelines, 'tenant_002')).not.toBeNull()
    expect(underContractStage('BUYER', pipelines, 'tenant_001')).toBeNull()
  })
})

describe('the forms', () => {
  const loan = {
    loanPurpose: 'PURCHASE',
    loanType: 'CONVENTIONAL',
    loanAmount: '300000',
    loanOfficerId: 'user_012',
  }

  it('accepts a good loan and refuses a missing or odd amount', () => {
    expect(loanSchema.safeParse(loan).success).toBe(true)
    for (const bad of ['', '0', '12.5', '-5', '1e6', 'abc', '1234567890']) {
      expect(loanSchema.safeParse({ ...loan, loanAmount: bad }).success, bad).toBe(false)
    }
  })

  it('keeps the HELOC purpose and loan type together', () => {
    expect(loanSchema.safeParse({ ...loan, loanPurpose: 'HELOC' }).success).toBe(false)
    expect(loanSchema.safeParse({ ...loan, loanType: 'HELOC' }).success).toBe(false)
    expect(loanSchema.safeParse({ ...loan, loanPurpose: 'HELOC', loanType: 'HELOC' }).success).toBe(true)
  })

  it('needs the purpose, the type and the officer', () => {
    expect(loanSchema.safeParse({ ...loan, loanPurpose: '' }).success).toBe(false)
    expect(loanSchema.safeParse({ ...loan, loanType: '' }).success).toBe(false)
    expect(loanSchema.safeParse({ ...loan, loanOfficerId: '' }).success).toBe(false)
  })

  const listing = {
    street: '1 Main St',
    city: 'Denver',
    state: 'CO',
    zip: '80202',
    propertyType: 'CONDO',
    listPrice: '400000',
    status: 'ACTIVE',
    listingAgentUserId: 'user_021',
  }
  it('checks the listing address, price and status', () => {
    expect(listingSchema.safeParse(listing).success).toBe(true)
    for (const bad of [
      { street: '' },
      { city: ' ' },
      { state: 'COL' },
      { state: '1A' },
      { zip: '8020' },
      { zip: 'abcde' },
      { listPrice: '0' },
      { status: 'SOLD' },
      { propertyType: 'CASTLE' },
    ]) {
      expect(listingSchema.safeParse({ ...listing, ...bad }).success, JSON.stringify(bad)).toBe(false)
    }
  })

  const offer = {
    listingId: 'listing_002',
    offerAmount: '500000',
    financingType: 'CASH',
    earnestMoney: '',
    expiresOn: '',
    status: 'DRAFT',
    buyerAgentUserId: 'user_022',
  }
  it('checks the offer, with the earnest money and the expiry optional', () => {
    expect(offerSchema.safeParse(offer).success).toBe(true)
    expect(offerSchema.safeParse({ ...offer, earnestMoney: '5000', expiresOn: '2026-12-01' }).success).toBe(
      true,
    )
    for (const bad of [
      { listingId: '' },
      { offerAmount: '' },
      { offerAmount: '0' },
      { financingType: 'BARTER' },
      { earnestMoney: '-1' },
      { expiresOn: '12/01/2026' },
      { status: 'ACCEPTED' },
    ]) {
      expect(offerSchema.safeParse({ ...offer, ...bad }).success, JSON.stringify(bad)).toBe(false)
    }
  })

  const deal = {
    offerId: 'offer_014',
    scheduledClosingDate: '2026-12-15',
    commissionRatePercent: '',
    agentUserId: 'user_022',
  }
  it('checks the deal, with the commission rate optional', () => {
    expect(transactionSchema.safeParse(deal).success).toBe(true)
    expect(transactionSchema.safeParse({ ...deal, commissionRatePercent: '2.5' }).success).toBe(true)
    for (const bad of [
      { offerId: '' },
      { scheduledClosingDate: '' },
      { scheduledClosingDate: 'soon' },
      { commissionRatePercent: '101' },
      { commissionRatePercent: '2.555' },
      { commissionRatePercent: '-1' },
      { agentUserId: '' },
    ]) {
      expect(transactionSchema.safeParse({ ...deal, ...bad }).success, JSON.stringify(bad)).toBe(false)
    }
  })
})
