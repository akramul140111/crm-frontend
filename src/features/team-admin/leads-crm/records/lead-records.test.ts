import { describe, expect, it } from 'vitest'
import {
  NO_RECORDS,
  indexRecordsByLead,
  recordCounts,
  recordsOfLead,
  recordsText,
  type RecordLists,
} from '@/features/team-admin/leads-crm/records/lead-records'
import { loanFileRows } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import {
  listingRows,
  offerRows,
  transactionRows,
} from '@/features/team-admin/leads-crm/listings/listings-data'

const loan = (id: string, leadId: string | null) => ({ id, leadId }) as RecordLists['loans'][number]
const listing = (id: string, leadId: string | null) => ({ id, leadId }) as RecordLists['listings'][number]
const offer = (id: string, buyerLeadId: string | null, sellerLeadId: string | null) =>
  ({ id, buyerLeadId, sellerLeadId }) as RecordLists['offers'][number]
const deal = (id: string, leadId: string | null) => ({ id, leadId }) as RecordLists['transactions'][number]
const none: RecordLists = { loans: [], listings: [], offers: [], transactions: [] }

describe('indexRecordsByLead', () => {
  it('gives each record to the lead it carries, and counts them', () => {
    const map = indexRecordsByLead({
      loans: [loan('l1', 'lead_a')],
      listings: [listing('s1', 'lead_b')],
      offers: [],
      transactions: [deal('t1', 'lead_b')],
    })
    expect(map.get('lead_a')).toMatchObject({ total: 1 })
    expect(map.get('lead_a')?.loans.map((l) => l.id)).toEqual(['l1'])
    expect(map.get('lead_b')?.listings.map((l) => l.id)).toEqual(['s1'])
    expect(map.get('lead_b')?.transactions.map((t) => t.id)).toEqual(['t1'])
    expect(map.get('lead_b')?.total).toBe(2)
  })

  it('shows an offer to the buyer who makes it and to the seller whose listing it is on, as two different roles', () => {
    const map = indexRecordsByLead({ ...none, offers: [offer('o1', 'buyer_lead', 'seller_lead')] })
    expect(map.get('buyer_lead')?.offers).toEqual([
      { offer: expect.objectContaining({ id: 'o1' }), role: 'BUYER' },
    ])
    expect(map.get('seller_lead')?.offers).toEqual([
      { offer: expect.objectContaining({ id: 'o1' }), role: 'SELLER' },
    ])
  })

  it('counts an offer once when the buyer and the seller are the same lead', () => {
    const map = indexRecordsByLead({ ...none, offers: [offer('o1', 'same', 'same')] })
    expect(map.get('same')?.offers).toHaveLength(1)
    expect(map.get('same')?.total).toBe(1)
  })

  it('leaves a record that has no lead out of every lead’s list, and makes no one up', () => {
    const map = indexRecordsByLead({
      loans: [loan('l1', null)],
      listings: [listing('s1', null)],
      offers: [offer('o1', null, null)],
      transactions: [deal('t1', null)],
    })
    expect(map.size).toBe(0)
  })

  it('has nothing for no records', () => {
    expect(indexRecordsByLead(none).size).toBe(0)
  })
})

describe('recordsOfLead', () => {
  it('returns the shared empty value for a lead with none', () => {
    expect(recordsOfLead('lead_x', none)).toBe(NO_RECORDS)
    expect(NO_RECORDS.total).toBe(0)
  })
})

describe('recordCounts and recordsText', () => {
  const records = indexRecordsByLead({
    loans: [loan('l1', 'a'), loan('l2', 'a')],
    listings: [listing('s1', 'b')],
    offers: [offer('o1', 'b', null), offer('o2', 'b', null), offer('o3', 'b', null)],
    transactions: [deal('t1', 'b')],
  })

  it('names the loan file for the Mortgage CRM and leaves out the Realtor kinds', () => {
    expect(recordCounts(records.get('a')!, 'mortgage')).toEqual([
      { key: 'loan', label: 'Loan file', count: 2 },
    ])
    expect(recordsText(records.get('a')!, 'mortgage')).toBe('Loan file 2')
    expect(recordCounts(records.get('b')!, 'mortgage')).toEqual([])
  })

  it('names the listing, the offers and the deal for the Realtor CRM, leaving out what the lead has none of', () => {
    expect(recordsText(records.get('b')!, 'realtor')).toBe('Listing 1 · Offers 3 · Deal 1')
    expect(recordsText(records.get('a')!, 'realtor')).toBe('None')
    const onlyOffer = indexRecordsByLead({ ...none, offers: [offer('o', 'c', null)] }).get('c')!
    expect(recordsText(onlyOffer, 'realtor')).toBe('Offers 1')
  })

  it('says "None" for a lead with no records', () => {
    expect(recordsText(NO_RECORDS, 'mortgage')).toBe('None')
    expect(recordsText(NO_RECORDS, 'realtor')).toBe('None')
  })
})

describe('with the sample records', () => {
  const mortgage = {
    loans: loanFileRows('tenant_001'),
    listings: [],
    offers: [],
    transactions: [],
  } satisfies RecordLists
  const realtor: RecordLists = {
    loans: [],
    listings: listingRows('tenant_002'),
    offers: offerRows('tenant_002'),
    transactions: transactionRows('tenant_002'),
  }

  it('gives each Mortgage lead with a loan its one loan file, and none to the rest', () => {
    const map = indexRecordsByLead(mortgage)
    expect(map.get('lead_001')?.loans.map((l) => l.loanNumber)).toEqual(['BP-2026-0001'])
    for (const [, r] of map) expect(r.loans).toHaveLength(1)
    expect(map.size).toBe(7)
    expect(map.get('lead_008')).toBeUndefined()
  })

  it('links a seller’s listing, and the offers on it, to the seller’s lead', () => {
    const map = indexRecordsByLead(realtor)
    const seller = map.get('lead_027')!
    expect(seller.listings.map((l) => l.id)).toEqual(['listing_002'])
    expect(seller.offers.map((o) => o.offer.id).sort()).toEqual(['offer_011', 'offer_012'])
    expect(seller.offers.every((o) => o.role === 'SELLER')).toBe(true)
  })

  it('links a buyer’s offer and a deal to the lead, one deal per lead', () => {
    const map = indexRecordsByLead(realtor)
    const buyer = map.get('lead_025')!
    expect(buyer.offers.some((o) => o.offer.id === 'offer_013' && o.role === 'BUYER')).toBe(true)
    for (const [, r] of map) expect(r.transactions.length).toBeLessThanOrEqual(1)
  })

  it('leaves the listings with no seller of ours with no lead', () => {
    const lists = realtor.listings
    const without = lists.filter((l) => l.leadId === null).map((l) => l.id)
    expect(without).toEqual(
      expect.arrayContaining([
        'listing_005',
        'listing_006',
        'listing_007',
        'listing_008',
        'listing_009',
        'listing_010',
      ]),
    )
    const map = indexRecordsByLead(realtor)
    const given = [...map.values()].flatMap((r) => r.listings.map((l) => l.id))
    for (const id of without) expect(given).not.toContain(id)
  })

  it('leaves the leads with no profile with no records', () => {
    const map = indexRecordsByLead(realtor)
    for (const id of ['lead_029', 'lead_030', 'lead_032', 'lead_044']) expect(map.get(id)).toBeUndefined()
  })
})
