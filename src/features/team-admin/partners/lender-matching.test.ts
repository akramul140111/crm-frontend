import { describe, expect, it } from 'vitest'
import {
  loanFactsOf,
  matchLenders,
  matchProduct,
  type LoanFacts,
  type LoanForMatching,
} from '@/features/team-admin/partners/lender-matching'
import type { Lender, LenderProduct } from '@/features/team-admin/partners/partner-types'

const facts: LoanFacts = {
  loanType: 'CONVENTIONAL',
  transactionType: 'PURCHASE',
  propertyType: 'SINGLE_FAMILY',
  occupancy: 'PRIMARY_RESIDENCE',
  state: 'CO',
  creditScore: 728,
  ltv: 80,
  cltv: 80,
  dti: 30,
  loanAmount: 360_000,
}

const lender = (patch: Partial<Lender> = {}): Lender => ({
  id: 'lender_a',
  tenantId: 't1',
  name: 'Alpha Lending',
  lenderType: 'WHOLESALE',
  status: 'ACTIVE',
  licensedStates: ['CO'],
  nmlsId: null,
  website: null,
  relationScore: 80,
  businessRequirements: { brokerCompPlan: 'LENDER_PAID', minUnitsPerQuarter: 0 },
  notes: null,
  updatedByUserId: 'u',
  createdAt: '2026-01-01T00:00:00Z',
  ...patch,
})

const product = (
  patch: Partial<LenderProduct> = {},
  rules: Partial<LenderProduct['eligibility']> = {},
): LenderProduct => ({
  id: 'prod_a',
  lenderId: 'lender_a',
  tenantId: 't1',
  name: 'Conventional 30',
  loanProgram: 'CONV_30_FIXED',
  isActive: true,
  eligibility: {
    loanTypes: ['CONVENTIONAL'],
    transactionTypes: ['PURCHASE', 'REFINANCE'],
    propertyTypes: ['SINGLE_FAMILY', 'CONDO'],
    occupancyTypes: ['PRIMARY_RESIDENCE'],
    states: ['CO', 'TX'],
    minCreditScore: 680,
    maxLtv: 95,
    maxDti: 45,
    minLoanAmount: 50_000,
    maxLoanAmount: 800_000,
    ...rules,
  },
  ...patch,
})

const codes = (m: ReturnType<typeof matchProduct>) => m.failed.map((c) => c.code)

describe('matching a loan against one product', () => {
  it('is eligible when every rule passes', () => {
    const m = matchProduct(facts, product(), lender())
    expect(m.eligible).toBe(true)
    expect(m.failed).toEqual([])
    expect(m.checks).toHaveLength(11)
  })

  it.each<[string, Partial<LenderProduct['eligibility']>]>([
    ['LOAN_TYPE', { loanTypes: ['FHA'] }],
    ['TRANSACTION_TYPE', { transactionTypes: ['REFINANCE'] }],
    ['PROPERTY_TYPE', { propertyTypes: ['CONDO'] }],
    ['OCCUPANCY', { occupancyTypes: ['INVESTMENT'] }],
    ['STATE', { states: ['TX'] }],
    ['CREDIT_SCORE', { minCreditScore: 729 }],
    ['LTV', { maxLtv: 79.9 }],
    ['DTI', { maxDti: 29.9 }],
    ['LOAN_AMOUNT', { maxLoanAmount: 359_999 }],
    ['LOAN_AMOUNT', { minLoanAmount: 360_001 }],
  ])('fails on %s alone', (code, rules) => {
    const m = matchProduct(facts, product({}, rules), lender())
    expect(m.eligible).toBe(false)
    expect(codes(m)).toEqual([code])
  })

  it('passes at the exact limits', () => {
    const m = matchProduct(
      facts,
      product(
        {},
        { minCreditScore: 728, maxLtv: 80, maxDti: 30, minLoanAmount: 360_000, maxLoanAmount: 360_000 },
      ),
      lender(),
    )
    expect(m.eligible).toBe(true)
  })

  it('reports every rule that fails, not only the first', () => {
    const m = matchProduct(
      facts,
      product({}, { loanTypes: ['VA'], states: ['GA'], minCreditScore: 800 }),
      lender(),
    )
    expect(codes(m)).toEqual(['LOAN_TYPE', 'STATE', 'CREDIT_SCORE'])
  })

  it('says in words what was compared', () => {
    const m = matchProduct(facts, product({}, { minCreditScore: 800 }), lender())
    expect(m.failed[0].detail).toBe('728 (minimum 800)')
  })

  it('holds a HELOC to the combined loan to value', () => {
    const heloc = product({}, { loanTypes: ['HELOC'], maxLtv: 85 })
    ;(heloc.eligibility as { ltvAppliesTo?: string }).ltvAppliesTo = 'CLTV'
    const loan = { ...facts, loanType: 'HELOC', ltv: 13, cltv: 90, transactionType: 'PURCHASE' }
    const m = matchProduct(loan, heloc, lender())
    expect(codes(m)).toEqual(['LTV'])
    expect(m.failed[0].detail).toBe('CLTV 90% (maximum 85%)')
    expect(matchProduct({ ...loan, cltv: 60 }, heloc, lender()).eligible).toBe(true)
  })

  it('is not eligible while the lender is on hold or inactive', () => {
    expect(codes(matchProduct(facts, product(), lender({ status: 'ON_HOLD' })))).toEqual([
      'LENDER_NOT_ACTIVE',
    ])
    expect(codes(matchProduct(facts, product(), lender({ status: 'INACTIVE' })))).toEqual([
      'LENDER_NOT_ACTIVE',
    ])
  })

  it('is not eligible while the product is switched off', () => {
    expect(codes(matchProduct(facts, product({ isActive: false }), lender()))).toEqual(['PRODUCT_NOT_ACTIVE'])
  })
})

describe('the facts of a loan file', () => {
  it('reads what the rules need from the loan', () => {
    const loan: LoanForMatching = {
      loanType: 'FHA',
      loanPurpose: 'REFINANCE',
      propertyType: 'CONDO',
      occupancy: 'SECOND_HOME',
      subjectPropertyAddress: { state: 'TX' },
      qualifyingCreditScore: 700,
      ltv: 90,
      cltv: 92,
      backEndDti: 41.5,
      loanAmount: 200_000,
    }
    expect(loanFactsOf(loan)).toEqual({
      loanType: 'FHA',
      transactionType: 'REFINANCE',
      propertyType: 'CONDO',
      occupancy: 'SECOND_HOME',
      state: 'TX',
      creditScore: 700,
      ltv: 90,
      cltv: 92,
      dti: 41.5,
      loanAmount: 200_000,
    })
  })
})

describe('matching a loan against all the lenders', () => {
  const lenders = [
    lender({ id: 'lender_a', name: 'Alpha', relationScore: 70 }),
    lender({ id: 'lender_b', name: 'Beta', relationScore: 90 }),
    lender({ id: 'lender_c', name: 'Gamma', relationScore: 99, status: 'ON_HOLD' }),
    lender({ id: 'lender_x', tenantId: 't2', name: 'Other organization', relationScore: 100 }),
  ]
  const products = [
    product({ id: 'p_a', lenderId: 'lender_a', name: 'A product' }),
    product({ id: 'p_b', lenderId: 'lender_b', name: 'B product' }),
    product({ id: 'p_b2', lenderId: 'lender_b', name: 'B jumbo' }, { loanTypes: ['JUMBO'] }),
    product({ id: 'p_c', lenderId: 'lender_c', name: 'C product' }),
    product({ id: 'p_x', lenderId: 'lender_x', tenantId: 't1', name: 'X product' }),
    product({ id: 'p_gone', lenderId: 'lender_missing', name: 'Orphan' }),
  ]

  it('puts the fitting products first, the lender rated highest first', () => {
    const out = matchLenders(facts, lenders, products)
    expect(out.map((m) => m.product.id).slice(0, 2)).toEqual(['p_b', 'p_a'])
    expect(out.slice(0, 2).every((m) => m.eligible)).toBe(true)
    expect(out.slice(2).every((m) => !m.eligible)).toBe(true)
  })

  it('puts the products that fail the fewest rules first among the others', () => {
    const out = matchLenders(facts, lenders, products)
    expect(out.slice(2).map((m) => m.product.id)).toEqual(['p_b2', 'p_c'])
  })

  it('leaves out a product whose lender is missing or belongs to another organization', () => {
    const ids = matchLenders(facts, lenders, products).map((m) => m.product.id)
    expect(ids).not.toContain('p_gone')
    expect(ids).not.toContain('p_x')
  })

  it('returns nothing when there are no lenders or no products', () => {
    expect(matchLenders(facts, [], products)).toEqual([])
    expect(matchLenders(facts, lenders, [])).toEqual([])
  })

  it('breaks a tie by name', () => {
    const out = matchLenders(
      facts,
      [
        lender({ id: 'lender_a', name: 'Zed', relationScore: 50 }),
        lender({ id: 'lender_b', name: 'Amy', relationScore: 50 }),
      ],
      [product({ id: 'p1', lenderId: 'lender_a' }), product({ id: 'p2', lenderId: 'lender_b' })],
    )
    expect(out.map((m) => m.lender.name)).toEqual(['Amy', 'Zed'])
  })
})
