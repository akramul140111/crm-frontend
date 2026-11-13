import { describe, expect, it } from 'vitest'
import { leadStatusMix, noteLines, partnerDealRows } from '@/features/team-admin/partners/partner-detail-data'
import type { PartnerDeal } from '@/features/team-admin/partners/partner-model'
import type { ReferralFee, ReferralPartner } from '@/features/team-admin/partners/partner-types'

const partner = (patch: Partial<ReferralPartner> = {}): ReferralPartner =>
  ({
    id: 'p1',
    referralFeeEnabled: true,
    referralFeeType: 'PERCENTAGE',
    referralFeeValue: 0.5,
    referralFeeBasis: 'PERCENT_OF_LOAN_AMOUNT',
    ...patch,
  }) as ReferralPartner
const deal = (id: string, patch: Partial<PartnerDeal> = {}): PartnerDeal => ({
  kind: 'LOAN',
  id,
  label: id.toUpperCase(),
  client: 'Client',
  partnerId: 'p1',
  basisAmount: 400_000,
  status: 'PROCESSING',
  closed: false,
  closedAt: null,
  ...patch,
})
const fee = (loanId: string, patch: Partial<ReferralFee> = {}): ReferralFee =>
  ({
    id: `fee_${loanId}`,
    partnerId: 'p1',
    loanId,
    transactionId: null,
    amount: 2000,
    status: 'PENDING',
    ...patch,
  }) as ReferralFee

describe('leadStatusMix', () => {
  it('counts the leads by status in the order of a lead’s life, leaving out merged and empty ones', () => {
    const mix = leadStatusMix([
      { status: 'CONVERTED' },
      { status: 'NEW' },
      { status: 'NEW' },
      { status: 'NEW' },
      { status: 'MERGED' },
      { status: 'DEAD' },
    ])
    expect(mix.map((m) => [m.status, m.count])).toEqual([
      ['NEW', 3],
      ['CONVERTED', 1],
      ['DEAD', 1],
    ])
  })

  it('sizes each bar against the most common status', () => {
    const mix = leadStatusMix([{ status: 'NEW' }, { status: 'NEW' }, { status: 'CONTACTED' }])
    expect(mix.map((m) => m.share)).toEqual([1, 0.5])
  })

  it('is empty for no leads, or only merged ones', () => {
    expect(leadStatusMix([])).toEqual([])
    expect(leadStatusMix([{ status: 'MERGED' }])).toEqual([])
  })
})

describe('partnerDealRows', () => {
  it('keeps only this partner’s deals, closed ones first', () => {
    const rows = partnerDealRows(
      partner(),
      [deal('b'), deal('a', { closed: true, status: 'CLOSED' }), deal('x', { partnerId: 'other' })],
      [],
    )
    expect(rows.map((r) => r.deal.id)).toEqual(['a', 'b'])
  })

  it('shows the fee made for a deal, and no expected amount beside it', () => {
    const [row] = partnerDealRows(partner(), [deal('a', { closed: true })], [fee('a', { status: 'PAID' })])
    expect(row.fee).toMatchObject({ status: 'PAID', amount: 2000 })
    expect(row.expected).toBeNull()
  })

  it('works out the fee a deal will earn from the agreement when none was made', () => {
    const [row] = partnerDealRows(partner(), [deal('a')], [])
    expect(row.fee).toBeNull()
    expect(row.expected).toBe(2000)
  })

  it('works the fee out again for a deal whose only fee was cancelled', () => {
    const [row] = partnerDealRows(partner(), [deal('a')], [fee('a', { status: 'CANCELLED' })])
    expect(row.fee?.status).toBe('CANCELLED')
    expect(row.expected).toBe(2000)
  })

  it('expects nothing for a partner without a fee agreement, or on a deal that fell through', () => {
    expect(partnerDealRows(partner({ referralFeeEnabled: false }), [deal('a')], [])[0].expected).toBeNull()
    expect(partnerDealRows(partner(), [deal('a', { status: 'WITHDRAWN' })], [])[0].expected).toBeNull()
    expect(partnerDealRows(partner({ referralFeeValue: null }), [deal('a')], [])[0].expected).toBeNull()
  })

  it('gives a flat fee whatever the deal is worth', () => {
    const flat = partner({ referralFeeType: 'FLAT', referralFeeValue: 250, referralFeeBasis: 'PER_CLOSING' })
    expect(partnerDealRows(flat, [deal('a', { basisAmount: 1 })], [])[0].expected).toBe(250)
  })

  it('returns nothing for no deals', () => {
    expect(partnerDealRows(partner(), [], [])).toEqual([])
  })
})

describe('noteLines', () => {
  it('splits the notes into lines and drops empty ones', () => {
    expect(noteLines('First\n\n  Second  \n')).toEqual(['First', 'Second'])
  })

  it('has no lines for no notes', () => {
    expect(noteLines(null)).toEqual([])
    expect(noteLines('')).toEqual([])
    expect(noteLines('  \n ')).toEqual([])
  })
})
