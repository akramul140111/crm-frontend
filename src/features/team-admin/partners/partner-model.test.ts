import { describe, expect, it } from 'vitest'
import {
  agreementSchema,
  basisFor,
  contactSchema,
  dealKey,
  dealsWithAgreement,
  emptyLenderForm,
  emptyPartnerForm,
  feeAmount,
  feeDealKey,
  feeText,
  feeTotals,
  guidelineSchema,
  isApproval,
  lenderMetrics,
  lenderNameTaken,
  lenderSchema,
  noteSchema,
  outboundSchema,
  parseStates,
  partnerEmailTaken,
  partnerSchema,
  partnerStats,
  payFeeSchema,
  percentBasisFor,
  submissionSchema,
  turnaroundDays,
  usd,
  type PartnerDeal,
  type PartnerInput,
} from '@/features/team-admin/partners/partner-model'
import { makeInitialPartnersState } from '@/redux/team-admin/partners-slice'

const state = makeInitialPartnersState()
const partners = state.partners.filter((p) => p.tenantId === 'tenant_001')
const fees = state.fees.filter((f) => f.tenantId === 'tenant_001')
const issues = (r: {
  success: boolean
  error?: { issues: Array<{ path: PropertyKey[]; message: string }> }
}) => (r.success ? [] : (r.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`))

describe('money and fees', () => {
  it('writes dollars', () => {
    expect(usd(770)).toBe('$770.00')
    expect(usd(1234.5)).toBe('$1,234.50')
    expect(usd(0)).toBe('$0.00')
  })
  it('takes a percent of the loan amount in the Mortgage CRM and of the gross commission in the Realtor CRM', () => {
    expect(percentBasisFor('mortgage')).toBe('PERCENT_OF_LOAN_AMOUNT')
    expect(percentBasisFor('realtor')).toBe('PERCENT_OF_GROSS_COMMISSION')
    expect(basisFor('mortgage', 'FLAT')).toBe('PER_CLOSING')
    expect(basisFor('realtor', 'PERCENTAGE')).toBe('PERCENT_OF_GROSS_COMMISSION')
  })
  it('works out a fee: the flat amount, or the percent of what the deal is worth to the cent', () => {
    expect(feeAmount('FLAT', 250, null)).toBe(250)
    expect(feeAmount('FLAT', 250.456, 100)).toBe(250.46)
    expect(feeAmount('PERCENTAGE', 0.25, 308000)).toBe(770)
    expect(feeAmount('PERCENTAGE', 25, 12800)).toBe(3200)
    expect(feeAmount('PERCENTAGE', 0.333, 100000)).toBe(333)
    expect(feeAmount('PERCENTAGE', 25, null)).toBeNull()
  })
  it('says what a partner is paid in words', () => {
    expect(feeText(partners.find((p) => p.id === 'partner_002')!)).toBe('0.25% of the loan amount')
    expect(feeText(partners.find((p) => p.id === 'partner_003')!)).toBe('$250.00 per closing')
    expect(feeText(partners.find((p) => p.id === 'partner_001')!)).toBe('No fee')
    expect(feeText(state.partners.find((p) => p.id === 'partner_006')!)).toBe('25% of the gross commission')
    expect(
      feeText({
        referralFeeEnabled: true,
        referralFeeType: 'FLAT',
        referralFeeValue: null,
        referralFeeBasis: null,
      }),
    ).toBe('No fee')
  })
  it('adds up the pending and paid fees, leaving out cancelled ones', () => {
    const all = [
      { status: 'PENDING', amount: 100.1 },
      { status: 'PENDING', amount: 50.2 },
      { status: 'PAID', amount: 770 },
      { status: 'CANCELLED', amount: 999 },
    ] as const
    expect(feeTotals(all)).toEqual({
      pending: 2,
      paid: 1,
      cancelled: 1,
      pendingAmount: 150.3,
      paidAmount: 770,
    })
    expect(feeTotals([])).toEqual({ pending: 0, paid: 0, cancelled: 0, pendingAmount: 0, paidAmount: 0 })
  })
})

describe('deals that earn a fee', () => {
  const deal = (over: Partial<PartnerDeal>): PartnerDeal => ({
    kind: 'LOAN',
    id: 'loan_x',
    label: 'BP-1',
    client: 'Ana',
    partnerId: 'partner_003',
    basisAmount: 300000,
    status: 'CLOSED',
    closed: true,
    closedAt: '2026-09-01T00:00:00Z',
    ...over,
  })
  it('lists a closed deal of a paid partner that has no fee, with what it earns', () => {
    const { ready, coming } = dealsWithAgreement([deal({})], partners, [])
    expect(ready).toHaveLength(1)
    expect(coming).toHaveLength(0)
    expect(ready[0]).toMatchObject({ amount: 250 })
    expect(ready[0].partner.id).toBe('partner_003')
  })
  it('lists an open deal as coming, worked out from the agreement', () => {
    const { ready, coming } = dealsWithAgreement(
      [deal({ partnerId: 'partner_002', closed: false, status: 'UNDERWRITING' })],
      partners,
      [],
    )
    expect(ready).toHaveLength(0)
    expect(coming[0].amount).toBe(750)
  })
  it('leaves out a partner with no agreement, a deal that has a fee, and a deal that stopped', () => {
    expect(dealsWithAgreement([deal({ partnerId: 'partner_001' })], partners, []).ready).toHaveLength(0)
    expect(dealsWithAgreement([deal({ partnerId: 'partner_004' })], partners, []).ready).toHaveLength(0)
    expect(dealsWithAgreement([deal({ partnerId: 'partner_999' })], partners, []).ready).toHaveLength(0)
    expect(
      dealsWithAgreement([deal({ id: 'loan_005', partnerId: 'partner_002' })], partners, fees).ready,
    ).toHaveLength(0)
    expect(
      dealsWithAgreement([deal({ status: 'WITHDRAWN', closed: false })], partners, []).coming,
    ).toHaveLength(0)
    expect(dealsWithAgreement([deal({ status: 'DENIED', closed: false })], partners, []).coming).toHaveLength(
      0,
    )
  })
  it('lists a deal again once its fee was cancelled', () => {
    const cancelled = [{ ...fees[0], status: 'CANCELLED' as const }]
    expect(
      dealsWithAgreement([deal({ id: 'loan_005', partnerId: 'partner_002' })], partners, cancelled).ready,
    ).toHaveLength(1)
  })
  it('names a deal by its kind and id, the same way for a fee', () => {
    expect(dealKey({ kind: 'LOAN', id: 'loan_005' })).toBe('LOAN:loan_005')
    expect(feeDealKey({ loanId: 'loan_005', transactionId: null })).toBe('LOAN:loan_005')
    expect(feeDealKey({ loanId: null, transactionId: 'transaction_003' })).toBe('TRANSACTION:transaction_003')
  })
})

describe('partners', () => {
  it('counts the leads a partner sent, how many converted, the fees and the referrals out', () => {
    const stats = partnerStats(
      'partner_002',
      [{ status: 'CONVERTED' }, { status: 'NEW' }, { status: 'MERGED' }, { status: 'CONVERTED' }],
      fees,
      state.outbound,
    )
    expect(stats).toEqual({
      leads: 3,
      converted: 2,
      conversion: 67,
      feesPaid: 770,
      feesPending: 0,
      outbound: 1,
    })
    expect(partnerStats('partner_002', [], [], [])).toMatchObject({ leads: 0, conversion: null, feesPaid: 0 })
  })
  it('finds another partner with the same email, ignoring case and space, and skips the one being changed', () => {
    expect(partnerEmailTaken(partners, 'tenant_001', '  NADIA.KERR@partners.example.com ')).toBe(true)
    expect(partnerEmailTaken(partners, 'tenant_001', 'nadia.kerr@partners.example.com', 'partner_001')).toBe(
      false,
    )
    expect(partnerEmailTaken(partners, 'tenant_002', 'nadia.kerr@partners.example.com')).toBe(false)
  })

  const form = (over: Partial<PartnerInput> = {}): PartnerInput => ({
    ...emptyPartnerForm('user_012'),
    firstName: 'Ana',
    lastName: 'Pérez',
    email: 'Ana@Example.com',
    phone: '+1 303 555 0100',
    ...over,
  })
  it('accepts a complete partner, with the email made lower case', () => {
    expect(issues(partnerSchema.safeParse(form()))).toEqual([])
    expect(partnerSchema.parse(form()).email).toBe('ana@example.com')
  })
  it('needs a name, an email, a phone and someone to get the leads', () => {
    expect(issues(partnerSchema.safeParse(form({ firstName: ' ' })))).toContain(
      'firstName: Enter the first name',
    )
    expect(issues(partnerSchema.safeParse(form({ lastName: '' })))).toContain('lastName: Enter the last name')
    expect(issues(partnerSchema.safeParse(form({ email: 'nope' })))).toContain('email: Enter a valid email')
    expect(issues(partnerSchema.safeParse(form({ phone: 'abc' })))).toContain(
      'phone: Enter a valid phone number',
    )
    expect(issues(partnerSchema.safeParse(form({ assignedUserId: '' })))).toContain(
      'assignedUserId: Choose who gets the partner’s leads',
    )
  })
  it('needs a fee when the fee is switched on, within range', () => {
    const on = (over: Partial<PartnerInput>) =>
      issues(partnerSchema.safeParse(form({ feeEnabled: true, ...over })))
    expect(on({ feeValue: '' })).toContain('feeValue: Enter the fee, more than 0')
    expect(on({ feeValue: '0' })).toContain('feeValue: Enter the fee, more than 0')
    expect(on({ feeValue: 'abc' })).toContain('feeValue: Enter the fee, more than 0')
    expect(on({ feeType: 'PERCENTAGE', feeValue: '101' })).toContain(
      'feeValue: A percent cannot be more than 100',
    )
    expect(on({ feeType: 'FLAT', feeValue: '100001' })).toContain('feeValue: Use $100,000 or less')
    expect(on({ feeValue: '12.345' })).toContain('feeValue: Use a number with up to two decimals')
    expect(on({ feeType: 'PERCENTAGE', feeValue: '0.25' })).toEqual([])
    expect(on({ feeType: 'FLAT', feeValue: '250' })).toEqual([])
    expect(issues(partnerSchema.safeParse(form({ feeEnabled: false, feeValue: 'junk' })))).toEqual([])
  })
  it('checks a fee agreement the same way', () => {
    expect(issues(agreementSchema.safeParse({ enabled: true, type: 'FLAT', value: '' }))).toContain(
      'value: Enter the fee, more than 0',
    )
    expect(issues(agreementSchema.safeParse({ enabled: true, type: 'PERCENTAGE', value: '150' }))).toContain(
      'value: A percent cannot be more than 100',
    )
    expect(issues(agreementSchema.safeParse({ enabled: false, type: 'FLAT', value: '' }))).toEqual([])
    expect(issues(agreementSchema.safeParse({ enabled: true, type: 'FLAT', value: '99.99' }))).toEqual([])
  })
  it('checks the small forms: a payment reference, a note, a referral', () => {
    expect(issues(payFeeSchema.safeParse({ reference: ' ' }))).toContain(
      'reference: Enter the payment reference',
    )
    expect(issues(payFeeSchema.safeParse({ reference: 'ACH-1' }))).toEqual([])
    expect(issues(noteSchema.safeParse({ note: '' }))).toContain('note: Write the note')
    expect(issues(outboundSchema.safeParse({ leadId: '', partnerId: '', notes: '' }))).toEqual(
      expect.arrayContaining(['leadId: Choose the lead', 'partnerId: Choose the partner']),
    )
  })
})

describe('lenders', () => {
  const subs = state.submissions.filter((s) => s.tenantId === 'tenant_001')
  it('counts approvals among the answered submissions and the days an answer takes', () => {
    expect(lenderMetrics('lender_001', subs)).toEqual({
      submissions: 1,
      approvals: 1,
      approvalRate: 100,
      avgTurnaround: 12,
    })
    expect(lenderMetrics('lender_002', subs)).toEqual({
      submissions: 2,
      approvals: 0,
      approvalRate: 0,
      avgTurnaround: 2,
    })
    expect(lenderMetrics('lender_005', subs)).toEqual({
      submissions: 0,
      approvals: 0,
      approvalRate: null,
      avgTurnaround: null,
    })
  })
  it('has no rate while every submission is waiting, and averages the days of several answers', () => {
    expect(lenderMetrics('l', [{ lenderId: 'l', outcome: 'PENDING', turnaroundDays: null }])).toMatchObject({
      approvalRate: null,
      avgTurnaround: null,
    })
    expect(
      lenderMetrics('l', [
        { lenderId: 'l', outcome: 'APPROVED', turnaroundDays: 5 },
        { lenderId: 'l', outcome: 'DECLINED', turnaroundDays: 8 },
        { lenderId: 'l', outcome: 'PRE_APPROVAL_ISSUED', turnaroundDays: 2 },
        { lenderId: 'other', outcome: 'APPROVED', turnaroundDays: 40 },
      ]),
    ).toEqual({ submissions: 3, approvals: 2, approvalRate: 67, avgTurnaround: 5 })
  })
  it('counts approved, conditionally approved and pre-approval as approvals', () => {
    expect(
      ['APPROVED', 'CONDITIONALLY_APPROVED', 'PRE_APPROVAL_ISSUED'].every((o) => isApproval(o as never)),
    ).toBe(true)
    expect(['PENDING', 'DECLINED', 'WITHDRAWN'].some((o) => isApproval(o as never))).toBe(false)
  })
  it('counts whole days to an answer', () => {
    expect(turnaroundDays('2026-09-12T16:00:00Z', '2026-09-24T19:00:00Z')).toBe(12)
    expect(turnaroundDays('2026-10-15T16:00:00Z', '2026-10-16T19:00:00Z')).toBe(1)
    expect(turnaroundDays('2026-10-15T16:00:00Z', '2026-10-15T20:00:00Z')).toBe(0)
    expect(turnaroundDays('2026-10-15T16:00:00Z', '2026-10-14T20:00:00Z')).toBe(0)
  })
  it('reads state codes: upper case, once each, and nothing else', () => {
    expect(parseStates('CO, tx  co,GA')).toEqual(['CO', 'TX', 'GA'])
    expect(parseStates('')).toEqual([])
    expect(parseStates('Colorado')).toBeNull()
    expect(parseStates('CO, T')).toBeNull()
    expect(parseStates('CO, 12')).toBeNull()
  })
  it('finds a lender with the same name in the organization, and skips the one being changed', () => {
    const ls = state.lenders
    expect(lenderNameTaken(ls, 'tenant_001', '  evergreen wholesale LENDING ')).toBe(true)
    expect(lenderNameTaken(ls, 'tenant_001', 'Evergreen Wholesale Lending', 'lender_001')).toBe(false)
    expect(lenderNameTaken(ls, 'tenant_006', 'Evergreen Wholesale Lending')).toBe(false)
  })

  const lender = (over: Record<string, string> = {}) => ({
    ...emptyLenderForm(),
    name: 'Acme',
    states: 'CO, TX',
    ...over,
  })
  it('accepts a complete lender', () => {
    expect(issues(lenderSchema.safeParse(lender()))).toEqual([])
    expect(issues(lenderSchema.safeParse(lender({ website: 'https://acme.example.com' })))).toEqual([])
  })
  it('needs a name, states in code form, a web address that is one, and numbers in range', () => {
    expect(issues(lenderSchema.safeParse(lender({ name: ' ' })))).toContain('name: Enter the lender’s name')
    expect(issues(lenderSchema.safeParse(lender({ states: '' })))).toContain(
      'states: Enter at least one state, such as CO',
    )
    expect(issues(lenderSchema.safeParse(lender({ states: 'Colorado' })))).toContain(
      'states: Use two-letter state codes, such as CO, TX',
    )
    expect(issues(lenderSchema.safeParse(lender({ website: 'acme' })))).toContain(
      'website: Enter a web address starting with https://',
    )
    expect(issues(lenderSchema.safeParse(lender({ relationScore: '101' })))).toContain(
      'relationScore: Use a whole number from 0 to 100',
    )
    expect(issues(lenderSchema.safeParse(lender({ relationScore: '8.5' })))).toContain(
      'relationScore: Use a whole number from 0 to 100',
    )
    expect(issues(lenderSchema.safeParse(lender({ minUnitsPerQuarter: '-1' })))).toContain(
      'minUnitsPerQuarter: Use a whole number, 0 or more',
    )
  })
  it('checks a guideline, an account executive and a submission', () => {
    const g = {
      title: 'Credit',
      category: 'CREDIT',
      documentUrl: 'https://files.example.com/a.pdf',
      effectiveDate: '2026-01-01',
      summary: 'Overlays',
    }
    expect(issues(guidelineSchema.safeParse(g))).toEqual([])
    expect(issues(guidelineSchema.safeParse({ ...g, documentUrl: 'file.pdf' }))).toContain(
      'documentUrl: Enter a web address starting with https://',
    )
    expect(issues(guidelineSchema.safeParse({ ...g, summary: ' ' }))).toContain(
      'summary: Summarize the guideline',
    )
    expect(issues(guidelineSchema.safeParse({ ...g, effectiveDate: '1/1/26' }))).toContain(
      'effectiveDate: Choose the date',
    )
    const c = {
      fullName: 'Jamie',
      title: 'AE',
      email: 'jamie@example.com',
      phone: '+1-720-555-0100',
      territory: '',
      isPrimary: false,
    }
    expect(issues(contactSchema.safeParse(c))).toEqual([])
    expect(issues(contactSchema.safeParse({ ...c, email: 'x' }))).toContain('email: Enter a valid email')
    expect(issues(submissionSchema.safeParse({ loanId: '', lenderId: '', notes: '' }))).toEqual(
      expect.arrayContaining(['loanId: Choose the loan file', 'lenderId: Choose the lender']),
    )
  })
})
