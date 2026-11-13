import { describe, expect, it } from 'vitest'
import {
  assignedLoans,
  eligibilityText,
  outcomeMix,
  productCounts,
  rankText,
} from '@/features/team-admin/partners/lender-detail-data'
import type { LenderProduct, LoanLenderAssignment } from '@/features/team-admin/partners/partner-types'

const product = (id: string, patch: Partial<LenderProduct> = {}): LenderProduct =>
  ({
    id,
    name: id,
    isActive: true,
    eligibility: {
      loanTypes: [],
      transactionTypes: [],
      propertyTypes: [],
      occupancyTypes: [],
      states: ['CO', 'TX'],
      minCreditScore: 620,
      maxLtv: 95,
      maxDti: 45,
      minLoanAmount: 100_000,
      maxLoanAmount: 750_000,
    },
    ...patch,
  }) as LenderProduct
const assignment = (loanId: string, patch: Partial<LoanLenderAssignment> = {}): LoanLenderAssignment => ({
  tenantId: 't1',
  loanId,
  lenderId: 'l1',
  productId: 'p1',
  assignedByUserId: 'u1',
  assignedAt: '2026-10-01T10:00:00Z',
  ...patch,
})

describe('outcomeMix', () => {
  it('counts the answers in the order of the answers, leaving out the ones nobody got', () => {
    const mix = outcomeMix([
      { outcome: 'DECLINED' },
      { outcome: 'APPROVED' },
      { outcome: 'APPROVED' },
      { outcome: 'PENDING' },
    ])
    expect(mix.map((m) => [m.outcome, m.count])).toEqual([
      ['PENDING', 1],
      ['APPROVED', 2],
      ['DECLINED', 1],
    ])
  })

  it('sizes each bar against the most common answer', () => {
    expect(
      outcomeMix([{ outcome: 'APPROVED' }, { outcome: 'APPROVED' }, { outcome: 'DECLINED' }]).map(
        (m) => m.share,
      ),
    ).toEqual([1, 0.5])
  })

  it('is empty for no submissions', () => {
    expect(outcomeMix([])).toEqual([])
  })
})

describe('productCounts', () => {
  it('counts the products and the ones that are on', () => {
    expect(productCounts([{ isActive: true }, { isActive: false }, { isActive: true }])).toEqual({
      total: 3,
      active: 2,
    })
  })

  it('is zero for no products', () => {
    expect(productCounts([])).toEqual({ total: 0, active: 0 })
  })
})

describe('assignedLoans', () => {
  const products = [product('p1'), product('p2')]

  it('keeps this organization’s loans given to this lender, newest first, the undated last', () => {
    const rows = assignedLoans(
      [
        assignment('a', { assignedAt: '2026-09-01T00:00:00Z' }),
        assignment('b', { assignedAt: '2026-10-05T00:00:00Z' }),
        assignment('c', { assignedAt: null, assignedByUserId: null }),
        assignment('d', { lenderId: 'other' }),
        assignment('e', { tenantId: 't2' }),
      ],
      't1',
      'l1',
      products,
    )
    expect(rows.map((r) => r.assignment.loanId)).toEqual(['b', 'a', 'c'])
  })

  it('names the product, or none when the product is gone or was not chosen', () => {
    const rows = assignedLoans(
      [assignment('a'), assignment('b', { productId: 'gone' }), assignment('c', { productId: null })],
      't1',
      'l1',
      products,
    )
    expect(rows.map((r) => r.product?.id ?? null)).toEqual(['p1', null, null])
  })

  it('returns nothing for no assignments', () => {
    expect(assignedLoans([], 't1', 'l1', products)).toEqual([])
  })
})

describe('rankText and eligibilityText', () => {
  it('writes a rank as #1, and a dash when there is none', () => {
    expect(rankText({ PURCHASE: 1, REFINANCE: 3 }, 'REFINANCE')).toBe('#3')
    expect(rankText({ PURCHASE: 1 }, 'REFINANCE')).toBe('—')
    expect(rankText(undefined, 'PURCHASE')).toBe('—')
  })

  it('writes what a loan must meet in one line', () => {
    expect(eligibilityText(product('p'))).toBe(
      'Credit 620+ · LTV up to 95% · DTI up to 45% · $100,000.00 to $750,000.00 · CO, TX',
    )
  })
})
