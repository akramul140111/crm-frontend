import { describe, expect, it } from 'vitest'
import {
  contactDeleted,
  contactSaved,
  feeAgreementSaved,
  feeCancelled,
  feePaid,
  feeTriggered,
  guidelineDeleted,
  guidelineSaved,
  lenderAssignedToLoan,
  lenderRemovedFromLoan,
  lenderSaved,
  lenderStatusChanged,
  makeInitialPartnersState,
  outboundOutcomeSet,
  outboundReferred,
  partnerNoteAdded,
  partnerPortalChanged,
  partnerSaved,
  partnerStatusChanged,
  partnersReducer,
  productToggled,
  submissionOutcomeSet,
  submissionRecorded,
  type LenderFields,
  type PartnerFields,
  type PartnersState,
} from '@/redux/team-admin/partners-slice'

const fresh = (): PartnersState => makeInitialPartnersState()
const run = (state: PartnersState, ...actions: Parameters<typeof partnersReducer>[1][]) =>
  actions.reduce((s, a) => partnersReducer(s, a), state)
const AT = '2026-10-20T17:00:00Z'
const T1 = 'tenant_001'
const partner = (s: PartnersState, id: string) => s.partners.find((p) => p.id === id)!
const lender = (s: PartnersState, id: string) => s.lenders.find((l) => l.id === id)!

const PARTNER: PartnerFields = {
  firstName: ' Ana ',
  lastName: 'Pérez',
  companyName: ' Pérez Realty ',
  email: 'Ana@Example.com',
  phone: '+1 303 555 0100',
  licenseNumber: null,
  partnerType: 'REFERRAL_PARTNER',
  status: 'ACTIVE',
  assignedUserId: 'user_012',
  agreement: { enabled: true, type: 'PERCENTAGE', value: 0.5 },
  internalNotes: null,
}
const savePartner = (
  over: Partial<Parameters<typeof partnerSaved>[0]> = {},
  fields: Partial<PartnerFields> = {},
) =>
  partnerSaved({
    id: null,
    tenantId: T1,
    crm: 'mortgage',
    fields: { ...PARTNER, ...fields },
    byUserId: 'user_010',
    at: AT,
    ...over,
  })

describe('the sample data', () => {
  it('starts as the sample has it, each store with its own copy', () => {
    const s = fresh()
    expect([s.partners.length, s.fees.length, s.outbound.length, s.activity.length]).toEqual([8, 4, 6, 30])
    expect([
      s.lenders.length,
      s.guidelines.length,
      s.contacts.length,
      s.products.length,
      s.submissions.length,
    ]).toEqual([11, 11, 11, 17, 7])
    run(s, productToggled({ id: 'lender_product_001', tenantId: T1 }))
    expect(fresh().products[0].isActive).toBe(true)
  })
})

describe('making and changing a partner', () => {
  it('makes a partner with no portal access, a fee agreement from the CRM’s basis, and a first line of activity', () => {
    const s = run(fresh(), savePartner())
    expect(s.partners.at(-1)).toMatchObject({
      id: 'partner_009',
      fullName: 'Ana Pérez',
      companyName: 'Pérez Realty',
      email: 'ana@example.com',
      status: 'ACTIVE',
      portalAccessStatus: 'NOT_ACTIVATED',
      referralFeeEnabled: true,
      referralFeeType: 'PERCENTAGE',
      referralFeeValue: 0.5,
      referralFeeBasis: 'PERCENT_OF_LOAN_AMOUNT',
      createdByUserId: 'user_010',
      lastLoginAt: null,
    })
    expect(s.activity.at(-1)).toMatchObject({
      partnerId: 'partner_009',
      activityType: 'STATUS_CHANGED',
      details: 'Partner account created',
    })
    expect(run(fresh(), savePartner({ crm: 'realtor' })).partners.at(-1)?.referralFeeBasis).toBe(
      'PERCENT_OF_GROSS_COMMISSION',
    )
    expect(
      run(fresh(), savePartner({}, { agreement: { enabled: true, type: 'FLAT', value: 200 } })).partners.at(
        -1,
      )?.referralFeeBasis,
    ).toBe('PER_CLOSING')
  })
  it('keeps no fee when the agreement is off or has no amount', () => {
    for (const agreement of [
      { enabled: false, type: 'FLAT' as const, value: 200 },
      { enabled: true, type: 'FLAT' as const, value: null },
      { enabled: true, type: 'FLAT' as const, value: 0 },
    ]) {
      expect(run(fresh(), savePartner({}, { agreement })).partners.at(-1)).toMatchObject({
        referralFeeEnabled: false,
        referralFeeType: null,
        referralFeeValue: null,
        referralFeeBasis: null,
      })
    }
  })
  it('refuses a partner with no name, no email, nobody to get the leads, or an email another partner has', () => {
    expect(run(fresh(), savePartner({}, { firstName: ' ' })).partners).toHaveLength(8)
    expect(run(fresh(), savePartner({}, { email: ' ' })).partners).toHaveLength(8)
    expect(run(fresh(), savePartner({}, { assignedUserId: '' })).partners).toHaveLength(8)
    expect(run(fresh(), savePartner({}, { email: 'NADIA.kerr@partners.example.com' })).partners).toHaveLength(
      8,
    )
    expect(
      run(fresh(), savePartner({ tenantId: 'tenant_002' }, { email: 'nadia.kerr@partners.example.com' }))
        .partners,
    ).toHaveLength(9)
  })
  it('changes a partner of the organization, and not another’s', () => {
    const s = run(
      fresh(),
      savePartner(
        { id: 'partner_001' },
        {
          phone: '+1 303 555 9999',
          status: 'ACTIVE',
          agreement: { enabled: false, type: 'FLAT', value: null },
        },
      ),
    )
    expect(partner(s, 'partner_001')).toMatchObject({ phone: '+1 303 555 9999', fullName: 'Ana Pérez' })
    expect(partner(run(fresh(), savePartner({ id: 'partner_005' })), 'partner_005').fullName).toBe(
      'Lena Fischer',
    )
    expect(run(fresh(), savePartner({ id: 'nope' })).partners).toHaveLength(8)
  })
  it('logs a status change made in the form, and revokes the portal of a partner who is suspended', () => {
    const s = run(
      fresh(),
      savePartner({ id: 'partner_002' }, { email: 'owen.blake@partners.example.com', status: 'SUSPENDED' }),
    )
    expect(partner(s, 'partner_002')).toMatchObject({ status: 'SUSPENDED', portalAccessStatus: 'REVOKED' })
    expect(s.activity.slice(-2).map((a) => a.activityType)).toEqual([
      'STATUS_CHANGED',
      'PORTAL_ACCESS_REVOKED',
    ])
  })
})

describe('status, portal access and notes', () => {
  it('changes a status once and logs it, and revokes the portal with a suspension', () => {
    const base = fresh()
    const off = run(
      base,
      partnerStatusChanged({
        id: 'partner_001',
        tenantId: T1,
        status: 'INACTIVE',
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(partner(off, 'partner_001').status).toBe('INACTIVE')
    expect(partner(off, 'partner_001').portalAccessStatus).toBe('ACTIVE')
    expect(off.activity.at(-1)?.details).toBe('Status ACTIVE → INACTIVE')
    expect(
      run(
        off,
        partnerStatusChanged({
          id: 'partner_001',
          tenantId: T1,
          status: 'INACTIVE',
          byUserId: 'user_010',
          at: AT,
        }),
      ).activity,
    ).toHaveLength(off.activity.length)
    const suspended = run(
      base,
      partnerStatusChanged({
        id: 'partner_001',
        tenantId: T1,
        status: 'SUSPENDED',
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(partner(suspended, 'partner_001').portalAccessStatus).toBe('REVOKED')
    expect(suspended.activity.at(-1)?.activityType).toBe('PORTAL_ACCESS_REVOKED')
    expect(
      partner(
        run(
          base,
          partnerStatusChanged({
            id: 'partner_005',
            tenantId: T1,
            status: 'INACTIVE',
            byUserId: 'u',
            at: AT,
          }),
        ),
        'partner_005',
      ).status,
    ).toBe('ACTIVE')
  })
  it('gives portal access to an active partner and revokes it, but never to a partner who is not active', () => {
    const given = run(
      fresh(),
      partnerPortalChanged({
        id: 'partner_008',
        tenantId: 'tenant_004',
        access: 'ACTIVE',
        byUserId: 'u',
        at: AT,
      }),
    )
    expect(partner(given, 'partner_008').portalAccessStatus).toBe('NOT_ACTIVATED')
    const revoked = run(
      fresh(),
      partnerPortalChanged({
        id: 'partner_001',
        tenantId: T1,
        access: 'REVOKED',
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(partner(revoked, 'partner_001').portalAccessStatus).toBe('REVOKED')
    expect(revoked.activity.at(-1)?.details).toBe('Portal access revoked')
    expect(
      partner(
        run(
          revoked,
          partnerPortalChanged({
            id: 'partner_001',
            tenantId: T1,
            access: 'ACTIVE',
            byUserId: 'user_010',
            at: AT,
          }),
        ),
        'partner_001',
      ).portalAccessStatus,
    ).toBe('ACTIVE')
    expect(
      partner(
        run(
          fresh(),
          partnerPortalChanged({ id: 'partner_004', tenantId: T1, access: 'ACTIVE', byUserId: 'u', at: AT }),
        ),
        'partner_004',
      ).portalAccessStatus,
    ).toBe('REVOKED')
    expect(
      run(
        fresh(),
        partnerPortalChanged({ id: 'partner_003', tenantId: T1, access: 'ACTIVE', byUserId: 'u', at: AT }),
      ).activity,
    ).toHaveLength(30)
  })
  it('adds a note to the partner’s notes and to its activity, and ignores an empty note', () => {
    const s = run(
      fresh(),
      partnerNoteAdded({
        id: 'partner_001',
        tenantId: T1,
        note: '  Call Fridays ',
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(partner(s, 'partner_001').internalNotes).toBe(
      'Prefers SMS updates on stage changes.\nCall Fridays',
    )
    expect(s.activity.at(-1)).toMatchObject({ activityType: 'NOTE_ADDED', details: 'Call Fridays' })
    const made = run(
      fresh(),
      savePartner(),
      partnerNoteAdded({ id: 'partner_009', tenantId: T1, note: 'First', byUserId: 'u', at: AT }),
    )
    expect(partner(made, 'partner_009').internalNotes).toBe('First')
    expect(
      run(fresh(), partnerNoteAdded({ id: 'partner_001', tenantId: T1, note: '  ', byUserId: 'u', at: AT }))
        .activity,
    ).toHaveLength(30)
    expect(
      run(
        fresh(),
        partnerNoteAdded({ id: 'partner_001', tenantId: 'tenant_002', note: 'x', byUserId: 'u', at: AT }),
      ).activity,
    ).toHaveLength(30)
  })
})

describe('fee agreements and fees', () => {
  const agree = (over: Partial<Parameters<typeof feeAgreementSaved>[0]> = {}) =>
    feeAgreementSaved({
      partnerId: 'partner_001',
      tenantId: T1,
      crm: 'mortgage',
      enabled: true,
      type: 'FLAT',
      value: 100,
      byUserId: 'user_010',
      at: AT,
      ...over,
    })
  it('sets and switches off an agreement, and logs it', () => {
    const s = run(fresh(), agree())
    expect(partner(s, 'partner_001')).toMatchObject({
      referralFeeEnabled: true,
      referralFeeType: 'FLAT',
      referralFeeValue: 100,
      referralFeeBasis: 'PER_CLOSING',
    })
    expect(s.activity.at(-1)?.details).toBe('Fee agreement set: $100')
    const off = run(s, agree({ enabled: false }))
    expect(partner(off, 'partner_001')).toMatchObject({
      referralFeeEnabled: false,
      referralFeeType: null,
      referralFeeValue: null,
      referralFeeBasis: null,
    })
    expect(off.activity.at(-1)?.details).toBe('Fee agreement switched off')
  })
  it('refuses an agreement with no amount, a percent over 100, or for another organization’s partner', () => {
    expect(partner(run(fresh(), agree({ value: null })), 'partner_001').referralFeeEnabled).toBe(false)
    expect(partner(run(fresh(), agree({ value: 0 })), 'partner_001').referralFeeEnabled).toBe(false)
    expect(
      partner(run(fresh(), agree({ type: 'PERCENTAGE', value: 101 })), 'partner_001').referralFeeEnabled,
    ).toBe(false)
    expect(partner(run(fresh(), agree({ partnerId: 'partner_005' })), 'partner_005').referralFeeValue).toBe(
      500,
    )
  })
  it('leaves fees already made as they were when the agreement changes', () => {
    expect(run(fresh(), agree({ partnerId: 'partner_002', type: 'FLAT', value: 1 })).fees[0].amount).toBe(770)
  })

  const trigger = (over: Partial<Parameters<typeof feeTriggered>[0]> = {}) =>
    feeTriggered({
      tenantId: T1,
      partnerId: 'partner_003',
      dealKind: 'LOAN',
      dealId: 'loan_099',
      basisAmount: 300000,
      byUserId: 'user_010',
      at: AT,
      ...over,
    })
  it('makes a pending fee from the partner’s agreement', () => {
    const flat = run(fresh(), trigger())
    expect(flat.fees.at(-1)).toMatchObject({
      id: 'referral_fee_005',
      status: 'PENDING',
      feeType: 'FLAT',
      feeValue: 250,
      basisAmount: null,
      amount: 250,
      loanId: 'loan_099',
      transactionId: null,
      paidAt: null,
    })
    const pct = run(fresh(), trigger({ partnerId: 'partner_002', dealId: 'loan_098' }))
    expect(pct.fees.at(-1)).toMatchObject({
      feeType: 'PERCENTAGE',
      feeValue: 0.25,
      basisAmount: 300000,
      amount: 750,
    })
    const tx = run(
      fresh(),
      trigger({
        tenantId: 'tenant_002',
        partnerId: 'partner_006',
        dealKind: 'TRANSACTION',
        dealId: 'transaction_099',
        basisAmount: 10000,
      }),
    )
    expect(tx.fees.at(-1)).toMatchObject({ transactionId: 'transaction_099', loanId: null, amount: 2500 })
  })
  it('refuses a fee for a partner with no agreement, a deal that already has one, or a percent with no basis', () => {
    expect(run(fresh(), trigger({ partnerId: 'partner_001' })).fees).toHaveLength(4)
    expect(run(fresh(), trigger({ partnerId: 'partner_004' })).fees).toHaveLength(4)
    expect(run(fresh(), trigger({ partnerId: 'partner_002', dealId: 'loan_005' })).fees).toHaveLength(4)
    expect(run(fresh(), trigger({ partnerId: 'partner_002', basisAmount: null })).fees).toHaveLength(4)
    expect(run(fresh(), trigger({ partnerId: 'partner_005' })).fees).toHaveLength(4)
    expect(run(fresh(), trigger(), trigger()).fees).toHaveLength(5)
  })
  it('makes a fee again for a deal whose fee was cancelled', () => {
    const s = run(fresh(), feeCancelled({ id: 'referral_fee_003', tenantId: 'tenant_002' }))
    expect(s.fees.find((f) => f.id === 'referral_fee_003')?.status).toBe('CANCELLED')
    const again = run(
      s,
      trigger({
        tenantId: 'tenant_002',
        partnerId: 'partner_005',
        dealKind: 'TRANSACTION',
        dealId: 'transaction_003',
        basisAmount: 9300,
      }),
    )
    expect(again.fees.at(-1)).toMatchObject({ status: 'PENDING', amount: 500 })
  })
  it('marks a pending fee paid, with its reference, and writes it in the partner’s activity', () => {
    const s = run(
      fresh(),
      feePaid({
        id: 'referral_fee_003',
        tenantId: 'tenant_002',
        reference: '  ACH-9  ',
        byUserId: 'user_020',
        at: AT,
      }),
    )
    expect(s.fees.find((f) => f.id === 'referral_fee_003')).toMatchObject({
      status: 'PAID',
      paidAt: AT,
      paymentReference: 'ACH-9',
    })
    expect(s.activity.at(-1)).toMatchObject({
      activityType: 'FEE_PAID',
      partnerId: 'partner_005',
      details: 'Fee of $500 paid, reference ACH-9',
    })
  })
  it('does not pay a fee twice, without a reference, or for another organization; and cancels only a pending fee', () => {
    const base = fresh()
    expect(
      run(base, feePaid({ id: 'referral_fee_001', tenantId: T1, reference: 'X', byUserId: 'u', at: AT }))
        .fees[0].paymentReference,
    ).toBe('MOCK-ACH-7700')
    expect(
      run(
        base,
        feePaid({ id: 'referral_fee_003', tenantId: 'tenant_002', reference: ' ', byUserId: 'u', at: AT }),
      ).fees[2].status,
    ).toBe('PENDING')
    expect(
      run(base, feePaid({ id: 'referral_fee_003', tenantId: T1, reference: 'X', byUserId: 'u', at: AT }))
        .fees[2].status,
    ).toBe('PENDING')
    expect(run(base, feeCancelled({ id: 'referral_fee_001', tenantId: T1 })).fees[0].status).toBe('PAID')
    expect(run(base, feeCancelled({ id: 'referral_fee_003', tenantId: T1 })).fees[2].status).toBe('PENDING')
  })
})

describe('outbound referrals', () => {
  const refer = (over: Partial<Parameters<typeof outboundReferred>[0]> = {}) =>
    outboundReferred({
      tenantId: T1,
      leadId: 'lead_020',
      fromUserId: 'user_012',
      partnerId: 'partner_001',
      notes: '  Hot lead  ',
      at: AT,
      ...over,
    })
  it('sends a lead to an active partner and waits for the answer', () => {
    const s = run(fresh(), refer())
    expect(s.outbound.at(-1)).toMatchObject({
      id: 'outbound_referral_007',
      outcome: 'PENDING',
      outcomeAt: null,
      notes: 'Hot lead',
      fromUserId: 'user_012',
    })
  })
  it('refuses a partner who is not active, another organization’s partner, or a lead already waiting with the partner', () => {
    expect(run(fresh(), refer({ partnerId: 'partner_004' })).outbound).toHaveLength(6)
    expect(run(fresh(), refer({ partnerId: 'partner_005' })).outbound).toHaveLength(6)
    expect(run(fresh(), refer(), refer()).outbound).toHaveLength(7)
    expect(run(fresh(), refer({ leadId: 'lead_007', partnerId: 'partner_002' })).outbound).toHaveLength(6)
    expect(run(fresh(), refer({ leadId: 'lead_011', partnerId: 'partner_001' })).outbound).toHaveLength(7)
  })
  it('records the answer with its date, and clears it when put back to waiting', () => {
    const s = run(
      fresh(),
      outboundOutcomeSet({ id: 'outbound_referral_001', tenantId: T1, outcome: 'ACCEPTED', at: AT }),
    )
    expect(s.outbound[0]).toMatchObject({ outcome: 'ACCEPTED', outcomeAt: AT })
    expect(
      run(s, outboundOutcomeSet({ id: 'outbound_referral_001', tenantId: T1, outcome: 'PENDING', at: AT }))
        .outbound[0],
    ).toMatchObject({ outcome: 'PENDING', outcomeAt: null })
    expect(
      run(
        s,
        outboundOutcomeSet({
          id: 'outbound_referral_001',
          tenantId: T1,
          outcome: 'ACCEPTED',
          at: '2027-01-01T00:00:00Z',
        }),
      ).outbound[0].outcomeAt,
    ).toBe(AT)
    expect(
      run(
        fresh(),
        outboundOutcomeSet({ id: 'outbound_referral_003', tenantId: T1, outcome: 'CLOSED', at: AT }),
      ).outbound[2].outcome,
    ).toBe('ACCEPTED')
  })
})

describe('lenders', () => {
  const FIELDS: LenderFields = {
    name: '  Acme Funding  ',
    lenderType: 'WHOLESALE',
    status: 'ACTIVE',
    licensedStates: ['CO', 'TX'],
    nmlsId: null,
    website: 'https://acme.example.com',
    relationScore: 72.4,
    brokerCompPlan: 'LENDER_PAID',
    minUnitsPerQuarter: 2,
    notes: ' ',
  }
  const save = (over: Partial<Parameters<typeof lenderSaved>[0]> = {}, fields: Partial<LenderFields> = {}) =>
    lenderSaved({
      id: null,
      tenantId: T1,
      fields: { ...FIELDS, ...fields },
      byUserId: 'user_010',
      at: AT,
      ...over,
    })
  it('makes a lender, rounding the score and trimming', () => {
    expect(run(fresh(), save()).lenders.at(-1)).toMatchObject({
      id: 'lender_012',
      name: 'Acme Funding',
      relationScore: 72,
      notes: null,
      businessRequirements: { brokerCompPlan: 'LENDER_PAID', minUnitsPerQuarter: 2 },
      updatedByUserId: 'user_010',
      createdAt: AT,
    })
  })
  it('refuses a lender with no name, no states, a score out of range, or a name the organization already uses', () => {
    expect(run(fresh(), save({}, { name: ' ' })).lenders).toHaveLength(11)
    expect(run(fresh(), save({}, { licensedStates: [] })).lenders).toHaveLength(11)
    expect(run(fresh(), save({}, { relationScore: 101 })).lenders).toHaveLength(11)
    expect(run(fresh(), save({}, { relationScore: -1 })).lenders).toHaveLength(11)
    expect(run(fresh(), save({}, { name: 'evergreen wholesale lending' })).lenders).toHaveLength(11)
    expect(
      run(fresh(), save({ tenantId: 'tenant_006' }, { name: 'Evergreen Wholesale Lending' })).lenders,
    ).toHaveLength(12)
  })
  it('changes a lender of the organization, and not another’s', () => {
    expect(
      lender(
        run(fresh(), save({ id: 'lender_001' }, { name: 'Evergreen Wholesale Lending', relationScore: 95 })),
        'lender_001',
      ).relationScore,
    ).toBe(95)
    expect(lender(run(fresh(), save({ id: 'lender_007' })), 'lender_007').name).toBe('Lakefront Wholesale')
  })
  it('changes the status of its own lender only', () => {
    expect(
      lender(
        run(
          fresh(),
          lenderStatusChanged({ id: 'lender_001', tenantId: T1, status: 'ON_HOLD', byUserId: 'user_010' }),
        ),
        'lender_001',
      ),
    ).toMatchObject({ status: 'ON_HOLD', updatedByUserId: 'user_010' })
    expect(
      lender(
        run(
          fresh(),
          lenderStatusChanged({ id: 'lender_007', tenantId: T1, status: 'ON_HOLD', byUserId: 'u' }),
        ),
        'lender_007',
      ).status,
    ).toBe('ACTIVE')
  })
  it('switches a product on and off, for the organization’s own lender only', () => {
    const off = run(fresh(), productToggled({ id: 'lender_product_001', tenantId: T1 }))
    expect(off.products[0].isActive).toBe(false)
    expect(run(off, productToggled({ id: 'lender_product_001', tenantId: T1 })).products[0].isActive).toBe(
      true,
    )
    expect(
      run(fresh(), productToggled({ id: 'lender_product_001', tenantId: 'tenant_002' })).products[0].isActive,
    ).toBe(true)
  })
})

describe('guidelines and account executives', () => {
  const guide = (over: Partial<Parameters<typeof guidelineSaved>[0]> = {}) =>
    guidelineSaved({
      id: null,
      tenantId: T1,
      lenderId: 'lender_001',
      title: ' Credit v2 ',
      category: 'CREDIT',
      documentUrl: 'https://files.example.com/x.pdf',
      effectiveDate: '2026-10-01',
      summary: ' Overlays ',
      byUserId: 'user_010',
      ...over,
    })
  it('adds, changes and deletes a guideline', () => {
    const s = run(fresh(), guide())
    expect(s.guidelines.at(-1)).toMatchObject({
      id: 'lender_guideline_012',
      title: 'Credit v2',
      summary: 'Overlays',
      lenderId: 'lender_001',
    })
    const edited = run(s, guide({ id: 'lender_guideline_012', title: 'Credit v3' }))
    expect(edited.guidelines.at(-1)?.title).toBe('Credit v3')
    expect(edited.guidelines).toHaveLength(12)
    expect(
      run(edited, guidelineDeleted({ id: 'lender_guideline_012', tenantId: T1 })).guidelines,
    ).toHaveLength(11)
  })
  it('refuses a guideline with no title or summary, or for a lender that is not the organization’s', () => {
    expect(run(fresh(), guide({ title: ' ' })).guidelines).toHaveLength(11)
    expect(run(fresh(), guide({ summary: ' ' })).guidelines).toHaveLength(11)
    expect(run(fresh(), guide({ lenderId: 'lender_007' })).guidelines).toHaveLength(11)
    expect(
      run(fresh(), guidelineDeleted({ id: 'lender_guideline_001', tenantId: 'tenant_002' })).guidelines,
    ).toHaveLength(11)
  })

  const contact = (over: Partial<Parameters<typeof contactSaved>[0]> = {}) =>
    contactSaved({
      id: null,
      tenantId: T1,
      lenderId: 'lender_001',
      fullName: ' Sam Roe ',
      title: 'AE',
      email: 'SAM@x.example.com',
      phone: '+1 720 555 0101',
      territory: 'CO',
      isPrimary: false,
      ...over,
    })
  it('adds a contact, who is not primary while another is', () => {
    const s = run(fresh(), contact())
    expect(s.contacts.at(-1)).toMatchObject({
      id: 'lender_ae_012',
      fullName: 'Sam Roe',
      email: 'sam@x.example.com',
      isPrimary: false,
    })
    expect(s.contacts.find((c) => c.id === 'lender_ae_001')?.isPrimary).toBe(true)
  })
  it('moves the primary contact when another is made primary, and makes the first one primary', () => {
    const moved = run(fresh(), contact({ isPrimary: true }))
    expect(moved.contacts.at(-1)?.isPrimary).toBe(true)
    expect(moved.contacts.find((c) => c.id === 'lender_ae_001')?.isPrimary).toBe(false)
    const without = run(fresh(), contactDeleted({ id: 'lender_ae_001', tenantId: T1 }), contact())
    expect(without.contacts.at(-1)?.isPrimary).toBe(true)
  })
  it('gives the primary place to the next contact when the primary one is deleted', () => {
    const s = run(fresh(), contact(), contactDeleted({ id: 'lender_ae_001', tenantId: T1 }))
    expect(s.contacts.filter((c) => c.lenderId === 'lender_001')).toHaveLength(1)
    expect(s.contacts.at(-1)?.isPrimary).toBe(true)
    expect(
      run(fresh(), contactDeleted({ id: 'lender_ae_001', tenantId: 'tenant_002' })).contacts,
    ).toHaveLength(11)
  })
  it('changes a contact and refuses one with no name', () => {
    expect(run(fresh(), contact({ id: 'lender_ae_001', fullName: 'Jamie L.' })).contacts[0].fullName).toBe(
      'Jamie L.',
    )
    expect(run(fresh(), contact({ fullName: ' ' })).contacts).toHaveLength(11)
  })
})

describe('submissions', () => {
  const send = (over: Partial<Parameters<typeof submissionRecorded>[0]> = {}) =>
    submissionRecorded({
      tenantId: T1,
      loanId: 'loan_001',
      lenderId: 'lender_001',
      byUserId: 'user_014',
      notes: ' Rush ',
      at: AT,
      ...over,
    })
  it('records a loan sent to an active lender, waiting for an answer', () => {
    expect(run(fresh(), send()).submissions.at(-1)).toMatchObject({
      id: 'lender_submission_008',
      outcome: 'PENDING',
      respondedAt: null,
      turnaroundDays: null,
      notes: 'Rush',
      submittedByUserId: 'user_014',
    })
  })
  it('refuses a lender that is not active, another organization’s lender, or a loan already waiting there', () => {
    expect(run(fresh(), send({ lenderId: 'lender_006' })).submissions).toHaveLength(7)
    expect(run(fresh(), send({ lenderId: 'lender_007' })).submissions).toHaveLength(7)
    expect(run(fresh(), send({ loanId: 'loan_001', lenderId: 'lender_002' })).submissions).toHaveLength(7)
    expect(run(fresh(), send(), send()).submissions).toHaveLength(8)
    expect(run(fresh(), send({ loanId: 'loan_005', lenderId: 'lender_002' })).submissions).toHaveLength(8)
  })
  it('records the answer with the days it took, and clears them when put back to waiting', () => {
    const s = run(
      fresh(),
      submissionOutcomeSet({
        id: 'lender_submission_001',
        tenantId: T1,
        outcome: 'APPROVED',
        notes: ' Clean ',
        at: '2026-10-09T19:00:00Z',
      }),
    )
    expect(s.submissions[0]).toMatchObject({
      outcome: 'APPROVED',
      respondedAt: '2026-10-09T19:00:00Z',
      turnaroundDays: 7,
      notes: 'Clean',
    })
    const back = run(
      s,
      submissionOutcomeSet({
        id: 'lender_submission_001',
        tenantId: T1,
        outcome: 'PENDING',
        notes: '',
        at: AT,
      }),
    )
    expect(back.submissions[0]).toMatchObject({
      outcome: 'PENDING',
      respondedAt: null,
      turnaroundDays: null,
      notes: 'Clean',
    })
    expect(
      run(
        fresh(),
        submissionOutcomeSet({
          id: 'lender_submission_006',
          tenantId: T1,
          outcome: 'DECLINED',
          notes: '',
          at: AT,
        }),
      ).submissions[5].outcome,
    ).toBe('PENDING')
  })
})

describe('lender matching', () => {
  // loan_004 is a HELOC for $80,000 that only Meridian's HELOC Flex fits; loan_001 is a conventional purchase.
  const assign = (loanId: string, lenderId: string, productId: string, tenantId = T1) =>
    lenderAssignedToLoan({ tenantId, loanId, lenderId, productId, byUserId: 'user_010', at: AT })
  const of = (s: PartnersState, loanId: string) => s.assignments.find((a) => a.loanId === loanId)

  it('starts with the lenders already given to the sample loans', () => {
    const s = fresh()
    expect(of(s, 'loan_001')).toMatchObject({
      lenderId: 'lender_002',
      productId: 'lender_product_003',
      assignedAt: null,
    })
    expect(of(s, 'loan_004')).toBeUndefined()
  })

  it('gives a loan to a lender whose product it fits, and records who and when', () => {
    const s = run(fresh(), assign('loan_004', 'lender_002', 'lender_product_004'))
    expect(of(s, 'loan_004')).toEqual({
      tenantId: T1,
      loanId: 'loan_004',
      lenderId: 'lender_002',
      productId: 'lender_product_004',
      assignedByUserId: 'user_010',
      assignedAt: AT,
    })
  })

  it('replaces the lender a loan had, so a loan has one lender', () => {
    const s = run(fresh(), assign('loan_001', 'lender_003', 'lender_product_005'))
    expect(s.assignments.filter((a) => a.loanId === 'loan_001')).toHaveLength(1)
    expect(of(s, 'loan_001')).toMatchObject({ lenderId: 'lender_003', productId: 'lender_product_005' })
  })

  it('refuses a product the loan does not fit', () => {
    const before = fresh()
    // FHA product for a HELOC loan
    expect(run(before, assign('loan_004', 'lender_001', 'lender_product_002'))).toEqual(before)
  })

  it('refuses a lender that is on hold, even when the loan fits its product', () => {
    const held = run(
      fresh(),
      lenderStatusChanged({ id: 'lender_002', tenantId: T1, status: 'ON_HOLD', byUserId: 'user_010' }),
    )
    expect(of(run(held, assign('loan_004', 'lender_002', 'lender_product_004')), 'loan_004')).toBeUndefined()
  })

  it('refuses a product that is switched off', () => {
    const off = run(fresh(), productToggled({ id: 'lender_product_004', tenantId: T1 }))
    expect(of(run(off, assign('loan_004', 'lender_002', 'lender_product_004')), 'loan_004')).toBeUndefined()
  })

  it('refuses a product that belongs to another lender, an unknown loan and another organization', () => {
    const before = fresh()
    expect(run(before, assign('loan_004', 'lender_001', 'lender_product_004'))).toEqual(before)
    expect(run(before, assign('loan_nope', 'lender_002', 'lender_product_004'))).toEqual(before)
    expect(run(before, assign('loan_004', 'lender_002', 'lender_product_004', 'tenant_004'))).toEqual(before)
  })

  it('takes a loan off its lender, and does nothing for a loan that has none', () => {
    const s = run(fresh(), lenderRemovedFromLoan({ tenantId: T1, loanId: 'loan_001' }))
    expect(of(s, 'loan_001')).toBeUndefined()
    expect(run(s, lenderRemovedFromLoan({ tenantId: T1, loanId: 'loan_001' })).assignments).toEqual(
      s.assignments,
    )
  })

  it('does not take a loan off its lender for another organization', () => {
    const s = run(fresh(), lenderRemovedFromLoan({ tenantId: 'tenant_004', loanId: 'loan_001' }))
    expect(of(s, 'loan_001')).toBeDefined()
  })
})
