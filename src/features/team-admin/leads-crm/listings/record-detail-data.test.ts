import { describe, expect, it } from 'vitest'
import {
  commissionLines,
  daysBetween,
  listingDetail,
  offerDetail,
  propertyLine,
  transactionDetail,
} from '@/features/team-admin/leads-crm/listings/record-detail-data'

const T = 'tenant_002'

describe('the detail of a listing', () => {
  it('gathers the property, the seller, the showings with their feedback, the inquiries and the offers', () => {
    const d = listingDetail('listing_001', T)!
    expect(d.property?.address.street).toBe('1842 Larkspur Lane')
    expect(d.seller?.name).toBe('Thomas Whitaker')
    expect(d.showings).toHaveLength(2)
    expect(d.showings.filter((s) => s.rating !== null)).toHaveLength(2)
    expect(d.inquiries).toHaveLength(1)
    expect(d.offers.map((o) => o.id).sort()).toEqual(['offer_002', 'offer_003', 'offer_004'])
    expect(d.transaction?.id).toBe('transaction_002')
    expect(d.phaseId).toBe('UNDER_CONTRACT')
  })

  it('counts the interest in the property by what people did, the most common first', () => {
    const d = listingDetail('listing_002', T)!
    expect(d.interactions.map((i) => [i.label, i.count])).toEqual([
      ['Map view', 3],
      ['View', 2],
      ['Favorite', 1],
    ])
  })

  it('lists the showings and inquiries newest first', () => {
    const d = listingDetail('listing_002', T)!
    const showings = d.showings.map((s) => Date.parse(s.start))
    expect(showings).toEqual([...showings].sort((a, b) => b - a))
    const inquiries = d.inquiries.map((q) => Date.parse(q.at))
    expect(inquiries).toEqual([...inquiries].sort((a, b) => b - a))
    expect(d.openHouses).toHaveLength(2)
  })

  it('says how far the price moved from the first one, and not at all when it never moved', () => {
    expect(listingDetail('listing_007', T)?.priceMovePercent).toBe(-2.1)
    expect(listingDetail('listing_001', T)?.priceMovePercent).toBeNull()
  })

  it('names an outside buyer by the agent who wrote the offer', () => {
    const d = listingDetail('listing_001', T)!
    expect(d.offers.find((o) => o.id === 'offer_002')?.buyer).toContain('Marco Ruiz')
    expect(d.offers.find((o) => o.id === 'offer_003')?.buyer).toBe('Elena Petrova')
  })

  it('has no seller for a listing found through the MLS feed, and no deal for one that has none', () => {
    const feed = listingDetail('listing_005', T)!
    expect(feed.seller).toBeNull()
    expect(listingDetail('listing_002', T)?.transaction).toBeNull()
  })

  it('is null for a listing of another organization or one that does not exist', () => {
    expect(listingDetail('listing_011', T)).toBeNull()
    expect(listingDetail('listing_nope', T)).toBeNull()
    expect(listingDetail('listing_001', null)).toBeNull()
  })
})

describe('the detail of an offer', () => {
  it('starts the negotiation with the offer as first made, then each counter in turn', () => {
    const d = offerDetail('offer_001', T)!
    expect(d.steps.map((s) => [s.version, s.from, s.amount, s.status])).toEqual([
      [1, 'BUYER', 410000, 'SUPERSEDED'],
      [2, 'SELLER', 432000, 'SUPERSEDED'],
      [3, 'BUYER', 428000, 'ACCEPTED'],
    ])
    expect(d.moved).toBe(18000)
  })

  it('words the terms a counter changed', () => {
    const d = offerDetail('offer_001', T)!
    expect(d.steps[1].changedTerms).toEqual([
      { label: 'Closing date', value: '2026-11-15' },
      { label: 'Seller credit', value: '0' },
    ])
    expect(d.steps[2].changedTerms).toEqual([{ label: 'Inspection period days', value: '7' }])
  })

  it('gives an offer with no counter a single step that carries its own status', () => {
    const d = offerDetail('offer_003', T)!
    expect(d.steps).toHaveLength(1)
    expect(d.steps[0]).toMatchObject({ amount: 475000, status: 'REJECTED' })
    expect(d.moved).toBe(0)
  })

  it('finds the buyer or the seller, the deal it became and the payment estimates for the buyer', () => {
    const accepted = offerDetail('offer_001', T)!
    expect(accepted.buyer?.name).toBe('James Harper')
    expect(accepted.transaction?.id).toBe('transaction_001')
    expect(accepted.estimates).toHaveLength(2)
    const ours = offerDetail('offer_002', T)!
    expect(ours.buyer).toBeNull()
    expect(ours.seller?.name).toBe('Thomas Whitaker')
  })

  it('puts a draft or submitted offer in the negotiation phase and a rejected one out of the line', () => {
    expect(offerDetail('offer_010', T)?.phaseId).toBe('OFFER_NEGOTIATION')
    expect(offerDetail('offer_012', T)?.phaseId).toBe('OFFER_NEGOTIATION')
    expect(offerDetail('offer_003', T)?.phaseId).toBeNull()
    expect(offerDetail('offer_001', T)?.phaseId).toBe('UNDER_CONTRACT')
  })

  it('is null for an offer of another organization or one that does not exist', () => {
    expect(offerDetail('offer_008', T)).toBeNull()
    expect(offerDetail('offer_nope', T)).toBeNull()
  })
})

describe('the detail of a deal', () => {
  it('orders the milestones by their date and counts the ones done', () => {
    const d = transactionDetail('transaction_001', T)!
    expect(d.milestones).toHaveLength(7)
    const dates = d.milestones.map((m) => Date.parse(m.dueDate))
    expect(dates).toEqual([...dates].sort((a, b) => a - b))
    expect(d.done).toBe(3)
    expect(d.milestones[0]).toMatchObject({ label: 'Contract signed', status: 'COMPLETED' })
  })

  it('counts a milestone as overdue when it waits past its date, and not before', () => {
    const early = transactionDetail('transaction_001', T, Date.parse('2026-09-01T00:00:00Z'))!
    expect(early.overdue).toBe(0)
    const late = transactionDetail('transaction_001', T, Date.parse('2027-06-01T00:00:00Z'))!
    expect(late.overdue).toBe(
      late.milestones.filter(
        (m) => m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && m.status !== 'FAILED',
      ).length,
    )
    expect(late.overdue).toBeGreaterThan(0)
  })

  it('gives the client by the side of the deal, and the closing date as it stands', () => {
    const d = transactionDetail('transaction_002', T)!
    expect(d.tx.side).toBe('SELLER')
    expect(d.client?.name).toBe('Thomas Whitaker')
    expect(d.closing).toBe('2026-11-20')
    expect(transactionDetail('transaction_003', T)?.closing).toBe('2026-08-21')
  })

  it('splits the commission into the agent, the brokerage and a referral fee when there is one', () => {
    expect(transactionDetail('transaction_001', T)?.commission).toEqual([
      { label: 'Agent', amount: 7490, percent: 70 },
      { label: 'Brokerage', amount: 3210, percent: 30 },
    ])
    const referred = transactionDetail('transaction_003', T)!
    expect(referred.commission.map((c) => c.label)).toEqual(['Agent', 'Brokerage', 'Referral fee'])
    expect(referred.partnerName).toBe('Lena Fischer')
  })

  it('links the deal to its offer and its listing', () => {
    const d = transactionDetail('transaction_001', T)!
    expect(d.offer?.id).toBe('offer_001')
    expect(d.listing?.id).toBe('listing_005')
  })

  it('is null for a deal of another organization or one that does not exist', () => {
    expect(transactionDetail('transaction_005', T)).toBeNull()
    expect(transactionDetail('transaction_nope', T)).toBeNull()
  })
})

describe('the helpers', () => {
  it('shares a commission out, and gives no share of nothing', () => {
    expect(
      commissionLines({
        grossCommission: 1000,
        agentCommission: 700,
        brokerageCommission: 300,
        referralFeeAmount: 0,
      }),
    ).toEqual([
      { label: 'Agent', amount: 700, percent: 70 },
      { label: 'Brokerage', amount: 300, percent: 30 },
    ])
    expect(
      commissionLines({
        grossCommission: 0,
        agentCommission: 0,
        brokerageCommission: 0,
        referralFeeAmount: 0,
      }).every((l) => l.percent === 0),
    ).toBe(true)
  })

  it('has no lines to split for a deal whose commission is not set', () => {
    expect(
      commissionLines({
        grossCommission: null,
        agentCommission: null,
        brokerageCommission: null,
        referralFeeAmount: 0,
      }),
    ).toEqual([])
  })

  it('counts the days between a date and now, signed, and nothing for no date', () => {
    const now = Date.parse('2026-10-20T00:00:00Z')
    expect(daysBetween('2026-10-25T00:00:00Z', now)).toBe(5)
    expect(daysBetween('2026-10-15T00:00:00Z', now)).toBe(-5)
    expect(daysBetween(null, now)).toBeNull()
  })

  it('writes the street and city of a property, or says it is unknown', () => {
    expect(propertyLine('property_001')).toBe('1842 Larkspur Lane, Aurora')
    expect(propertyLine('property_nope')).toBe('Unknown property')
    expect(propertyLine(null)).toBe('Unknown property')
  })
})

describe('the partner of a deal, live', () => {
  it('names the partner from the partners it is given', () => {
    const sample = transactionDetail('transaction_003', T)!
    expect(sample.partnerName).not.toBeNull()
    const renamed = transactionDetail('transaction_003', T, undefined, [
      { id: 'partner_005', firstName: 'Lena', lastName: 'Renamed' },
    ])!
    expect(renamed.partnerName).toBe('Lena Renamed')
  })

  it('shows no partner when the partners it is given do not include theirs', () => {
    expect(transactionDetail('transaction_003', T, undefined, [])!.partnerName).toBeNull()
  })

  it('shows no partner for a deal that did not come from one', () => {
    expect(transactionDetail('transaction_001', T)!.partnerName).toBeNull()
  })
})
