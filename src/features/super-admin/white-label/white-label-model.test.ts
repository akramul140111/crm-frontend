import { describe, expect, it } from 'vitest'
import {
  approval,
  summarizeApplications,
  APPLICATION_ACTIONS,
  rejectSchema,
  noteSchema,
} from '@/features/super-admin/white-label/applications/applications'
import {
  PARTNER_ACTIONS,
  buildPartner,
  defaultPackage,
  emptyPartnerForm,
  partnerCreateSchema,
  partnerEditSchema,
  partnerNameTaken,
  provisionPartner,
  summarizePartners,
  type PartnerCreateInput,
} from '@/features/super-admin/white-label/partners/partners'
import {
  partnersUsing,
  planKind,
  subTenantsOn,
  summarizePlans,
  partnerPlanSchema,
  NO_PARTNER,
} from '@/features/super-admin/white-label/plans/plans'
import {
  monthlyRevenue,
  recordsOf,
  revenueByPartner,
  summarizeRevenue,
} from '@/features/super-admin/white-label/revenue/revenue'
import {
  nextNoteId,
  nextPartnerId,
  nextSubTenantId,
  partnerName,
  planName,
  platformTiers,
  plansForPartner,
  sameName,
  slugify,
} from '@/features/super-admin/white-label/shared/records'
import { suspensionLabel } from '@/features/super-admin/white-label/shared/labels'
import {
  SUB_TENANT_ACTIONS,
  addCheck,
  buildSubTenant,
  partnersWithRoom,
  subTenantCreateSchema,
  subTenantNameTaken,
  summarizeSubTenants,
} from '@/features/super-admin/white-label/sub-tenants/sub-tenants'
import { emptyPlanForm } from '@/features/super-admin/commercial/plans/plans'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'

const mortgage = initialCrmWhiteLabelData('mortgage')
const realtor = initialCrmWhiteLabelData('realtor')
const AT = '2026-10-20T16:00:00Z'
const cents = (n: number) => Math.round(n * 100)

const valid: PartnerCreateInput = {
  ...emptyPartnerForm,
  name: 'Fresh Partner',
  legalName: 'Fresh Partner LLC',
  contactName: 'Pat Doe',
  contactEmail: 'pat@freshpartner.example.com',
  contactPhone: '+1-303-555-0100',
  billingEmail: 'billing@freshpartner.example.com',
  supportEmail: 'support@freshpartner.example.com',
  tierPlanId: 'mortgage_plan_gold',
}
const errorsOf = (input: Partial<Record<keyof PartnerCreateInput, unknown>>) => {
  const result = partnerCreateSchema.safeParse({ ...valid, ...input })
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]))
}

describe('summaries', () => {
  it('count partners by status and add up to the total', () => {
    expect(summarizePartners(mortgage.partners)).toEqual({ total: 6, active: 4, pending: 1, suspended: 1 })
    expect(summarizePartners(realtor.partners)).toEqual({ total: 6, active: 4, pending: 1, suspended: 1 })
    expect(summarizePartners([])).toEqual({ total: 0, active: 0, pending: 0, suspended: 0 })
  })

  it('count applications by status and add up to the total', () => {
    const s = summarizeApplications(mortgage.applications)
    expect(s).toEqual({ total: 9, pending: 2, underReview: 2, approved: 3, rejected: 2 })
    expect(s.pending + s.underReview + s.approved + s.rejected).toBe(s.total)
    expect(summarizeApplications(realtor.applications)).toEqual({
      total: 7,
      pending: 2,
      underReview: 1,
      approved: 3,
      rejected: 1,
    })
  })

  it('count sub-tenants by status and add up to the total', () => {
    const s = summarizeSubTenants(mortgage.subTenants)
    expect(s.active + s.trial + s.suspended + s.cancelled).toBe(s.total)
    expect(s.total).toBe(mortgage.subTenants.length)
    expect(summarizeSubTenants(realtor.subTenants).total).toBe(realtor.subTenants.length)
  })

  it('count plans: active, inactive, and the ones that are a partner’s package', () => {
    const s = summarizePlans(mortgage.plans)
    expect(s.active + s.inactive).toBe(s.total)
    expect(s.assigned).toBe(mortgage.plans.filter((p) => p.resellerId).length)
    expect(s.assigned).toBeGreaterThanOrEqual(mortgage.partners.filter((p) => p.planId).length)
  })
})

describe('what can be done in each status', () => {
  it('lets a pending partner be activated, an active one suspended, and a suspended one reactivated', () => {
    expect(PARTNER_ACTIONS.PENDING).toEqual({ activate: true, suspend: false, reactivate: false })
    expect(PARTNER_ACTIONS.ACTIVE).toEqual({ activate: false, suspend: true, reactivate: false })
    expect(PARTNER_ACTIONS.SUSPENDED).toEqual({ activate: false, suspend: false, reactivate: true })
  })
  it('lets only an open application be reviewed or decided', () => {
    expect(APPLICATION_ACTIONS.PENDING).toEqual({ startReview: true, decide: true })
    expect(APPLICATION_ACTIONS.UNDER_REVIEW).toEqual({ startReview: false, decide: true })
    expect(APPLICATION_ACTIONS.APPROVED.decide).toBe(false)
    expect(APPLICATION_ACTIONS.REJECTED.decide).toBe(false)
  })
  it('lets a sub-tenant be suspended, cancelled or brought back like a tenant', () => {
    expect(SUB_TENANT_ACTIONS.ACTIVE).toEqual({ activate: false, suspend: true, cancel: true })
    expect(SUB_TENANT_ACTIONS.TRIAL).toEqual({ activate: true, suspend: true, cancel: true })
    expect(SUB_TENANT_ACTIONS.SUSPENDED).toEqual({ activate: true, suspend: false, cancel: true })
    expect(SUB_TENANT_ACTIONS.CANCELLED).toEqual({ activate: true, suspend: false, cancel: false })
  })
})

describe('shared helpers', () => {
  it('counts ids on per product and kind', () => {
    expect(nextPartnerId('mortgage', ['reseller_001', 'partner_m_4'])).toBe('partner_m_5')
    expect(nextPartnerId('realtor', ['partner_m_9'])).toBe('partner_r_1')
    expect(nextSubTenantId('mortgage', ['tenant_004', 'sub_m_10', 'sub_r_30'])).toBe('sub_m_11')
    expect(nextNoteId('wapp_m_001', ['wapp_m_001_note_1', 'wapp_m_001_note_3'])).toBe('wapp_m_001_note_4')
    expect(nextNoteId('wapp_m_001', [])).toBe('wapp_m_001_note_1')
  })

  it('names things, and falls back to the id', () => {
    expect(slugify('Cornerstone Broker Network')).toBe('cornerstonebrokernetwork')
    expect(sameName(' Atlas ', 'atlas')).toBe(true)
    expect(partnerName(mortgage.partners, 'reseller_001')).toBe('Summit Lending Tech Partners')
    expect(partnerName(mortgage.partners, null)).toBe('The platform')
    expect(partnerName(mortgage.partners, 'gone')).toBe('gone')
    expect(planName(mortgage.plans, 'mortgage_plan_gold')).toBe('Gold')
    expect(planName(mortgage.plans, null)).toBe('None')
  })

  it('offers a partner the platform tiers and its own package, never another partner’s or the other CRM’s', () => {
    const names = plansForPartner(mortgage.plans, 'partner_m_1').map((p) => p.name)
    expect(names).toContain('Gold')
    expect(names).toContain('Cornerstone Standard (custom package)')
    expect(names).not.toContain('Atlas Starter (custom package)')
    expect(names).not.toContain('Legacy Starter')
    expect(plansForPartner(mortgage.plans, 'partner_m_1').every((p) => p.id.startsWith('mortgage_'))).toBe(
      true,
    )
    expect(platformTiers(mortgage.plans).every((p) => p.resellerId === null && p.status === 'ACTIVE')).toBe(
      true,
    )
  })

  it('names a suspension reason', () => {
    expect(suspensionLabel('PAYMENT_FAILED')).toBe('Payment failed')
    expect(suspensionLabel('Unpaid platform application fees for 60+ days (mock scenario)')).toContain(
      'Unpaid',
    )
    expect(suspensionLabel(null)).toBe('None')
  })
})

describe('partner forms', () => {
  it('accepts a complete partner', () => {
    expect(partnerCreateSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['no name', { name: ' ' }, 'name', 'Enter the partner name'],
    ['no company', { legalName: '' }, 'legalName', 'Enter the company name'],
    ['no contact', { contactName: '' }, 'contactName', 'Enter the contact person'],
    ['a bad email', { contactEmail: 'nope' }, 'contactEmail', 'Enter a valid email address'],
    ['a bad billing email', { billingEmail: 'nope' }, 'billingEmail', 'Enter a valid billing email address'],
    ['a bad support email', { supportEmail: '' }, 'supportEmail', 'Enter a valid support email address'],
    [
      'a phone with letters',
      { contactPhone: 'call me' },
      'contactPhone',
      'Enter a phone number such as +1-303-555-0100',
    ],
    [
      'a share of 0',
      { platformSharePercent: '0' },
      'platformSharePercent',
      'The platform share must be at least 1%',
    ],
    [
      'a share over 60',
      { platformSharePercent: '61' },
      'platformSharePercent',
      'The platform share cannot be more than 60%',
    ],
    [
      'a share that is not a number',
      { platformSharePercent: 'many' },
      'platformSharePercent',
      'Enter the share as a number',
    ],
    ['a limit of 0', { maxSubTenants: '0' }, 'maxSubTenants', 'Allow at least 1 sub-tenant'],
    ['a fractional limit', { maxSubTenants: '2.5' }, 'maxSubTenants', 'Use a whole number'],
    ['a huge limit', { maxSubTenants: '501' }, 'maxSubTenants', 'Use 500 or fewer'],
    ['no plan', { tierPlanId: '' }, 'tierPlanId', 'Choose a platform plan'],
  ])('rejects %s', (_name, change, field, message) => {
    const errors = errorsOf(change)
    expect(errors).toHaveProperty(field)
    expect(errors[field as keyof typeof errors]).toBe(message)
  })

  it('accepts the edges: 1 and 60 percent, a limit of 1 and of 500, a share with decimals, no phone', () => {
    expect(errorsOf({ platformSharePercent: '1' })).toEqual({})
    expect(errorsOf({ platformSharePercent: '60' })).toEqual({})
    expect(errorsOf({ platformSharePercent: '17.5' })).toEqual({})
    expect(errorsOf({ maxSubTenants: '1' })).toEqual({})
    expect(errorsOf({ maxSubTenants: '500' })).toEqual({})
    expect(errorsOf({ contactPhone: '' })).toEqual({})
  })

  it('has an edit form without the tier', () => {
    const { tierPlanId, ...edit } = valid
    void tierPlanId
    expect(partnerEditSchema.safeParse(edit).success).toBe(true)
  })

  it('finds a taken partner name in other letters, except the partner’s own', () => {
    expect(partnerNameTaken(mortgage.partners, '  atlas LENDER services ')).toBe(true)
    expect(partnerNameTaken(mortgage.partners, 'Atlas Lender Services', 'partner_m_2')).toBe(false)
    expect(partnerNameTaken(realtor.partners, 'Atlas Lender Services')).toBe(false)
  })

  it('builds a pending partner with a default package copied from the platform tier, at the tier’s price', () => {
    const tier = mortgage.plans.find((p) => p.id === 'mortgage_plan_gold')!
    const { partner, plan } = provisionPartner({
      crm: 'mortgage',
      values: partnerCreateSchema.parse(valid),
      tier,
      existing: mortgage.partners,
      existingPlanIds: mortgage.plans.map((p) => p.id),
      actorUserId: 'user_001',
      at: AT,
    })
    expect(partner).toMatchObject({
      id: 'partner_m_5',
      crm: 'mortgage',
      name: 'Fresh Partner',
      status: 'PENDING',
      platformSharePercent: 20,
      gatewayStatus: 'DISCONNECTED',
      planId: plan.id,
      provisionedByUserId: 'user_001',
      createdAt: AT,
    })
    expect(plan).toMatchObject({
      id: 'mortgage_plan_freshpartner_default',
      crm: 'mortgage',
      resellerId: 'partner_m_5',
      priceMonthly: tier.priceMonthly,
      priceAnnual: tier.priceAnnual,
      status: 'ACTIVE',
      trialDays: 30,
    })
    expect(plan.limits).toEqual(tier.limits)
    expect(plan.features).toEqual(tier.features)
    expect(plan.limits).not.toBe(tier.limits)
  })

  it('gives a package an id nobody has', () => {
    const tier = mortgage.plans.find((p) => p.id === 'mortgage_plan_gold')!
    const partner = buildPartner({
      crm: 'mortgage',
      values: partnerCreateSchema.parse(valid),
      existing: mortgage.partners,
      actorUserId: 'user_001',
      at: AT,
    })
    const plan = defaultPackage('mortgage', partner, tier, ['mortgage_plan_freshpartner_default'], AT)
    expect(plan.id).toBe('mortgage_plan_freshpartner_default2')
  })
})

describe('approval', () => {
  const pending = mortgage.applications.find((a) => a.status === 'PENDING')!
  const input = (application = pending) => ({
    application,
    partners: mortgage.partners,
    plans: mortgage.plans,
    actorUserId: 'user_001',
    at: AT,
  })

  it('makes a pending partner of the application’s CRM with a default package from the tier asked for', () => {
    const result = approval(input())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.partner).toMatchObject({
      crm: 'mortgage',
      name: pending.companyName,
      contactName: pending.applicantName,
      contactEmail: pending.email,
      status: 'PENDING',
      applicationId: pending.id,
      platformSharePercent: 20,
      maxSubTenants: pending.expectedSubTenants,
      planId: result.plan.id,
    })
    expect(result.plan).toMatchObject({ crm: 'mortgage', resellerId: result.partner.id, status: 'ACTIVE' })
    const tier = mortgage.plans.find((p) => p.id === pending.requestedPlanId)!
    expect(result.plan.priceMonthly).toBe(tier.priceMonthly)
  })

  it('refuses a company that is a partner of this CRM already, in other letters', () => {
    const app = { ...pending, companyName: 'ATLAS lender services' }
    expect(approval(input(app))).toEqual({
      ok: false,
      error: 'A partner called ATLAS lender services already exists in this product.',
    })
  })

  it('allows a company that is a partner of the other CRM only', () => {
    const app = {
      ...realtor.applications.find((a) => a.status === 'PENDING')!,
      companyName: 'Cornerstone Broker Network',
    }
    expect(
      approval({
        application: app,
        partners: realtor.partners,
        plans: realtor.plans,
        actorUserId: 'user_001',
        at: AT,
      }).ok,
    ).toBe(true)
  })

  it('refuses a tier of the other CRM, an unknown one, a partner’s package and a retired plan', () => {
    for (const requestedPlanId of [
      'realtor_plan_gold',
      'nope',
      'mortgage_plan_atlas_starter',
      'mortgage_plan_legacy_starter',
    ]) {
      expect(approval(input({ ...pending, requestedPlanId })).ok, requestedPlanId).toBe(false)
    }
  })

  it('wants a reason of at least 10 characters to reject, and a note of at least 3', () => {
    expect(rejectSchema.safeParse({ reason: 'too short' }).success).toBe(false)
    expect(rejectSchema.safeParse({ reason: 'A referral business.' }).success).toBe(true)
    expect(noteSchema.safeParse({ text: 'ok' }).success).toBe(false)
    expect(noteSchema.safeParse({ text: 'Call back.' }).success).toBe(true)
  })
})

describe('sub-tenant rules', () => {
  const values = (changes = {}) => ({
    name: 'Newcomer Lending',
    partnerId: 'reseller_001',
    planId: 'mortgage_plan_gold',
    ...changes,
  })
  const check = (changes = {}, plans = mortgage.plans, subs = mortgage.subTenants) =>
    addCheck(values(changes), mortgage.partners, subs, plans)

  it('accepts an active partner with room, a plan it may offer, and a free name', () => {
    const result = check()
    expect(result.ok).toBe(true)
    expect(result.ok && result.partner.id).toBe('reseller_001')
    expect(result.ok && result.plan.id).toBe('mortgage_plan_gold')
  })

  it('accepts the partner’s own package', () => {
    expect(check({ planId: 'mortgage_plan_summit_gold_plus' }).ok).toBe(true)
  })

  it('refuses a partner that is not of this CRM, pending, suspended or full', () => {
    expect(check({ partnerId: 'partner_r_1' })).toMatchObject({ ok: false, field: 'partnerId' })
    expect(check({ partnerId: 'partner_m_3' })).toMatchObject({
      ok: false,
      field: 'partnerId',
      error: 'Pacific Loan Technologies is not active, so it cannot have new sub-tenants',
    })
    expect(check({ partnerId: 'partner_m_4' })).toMatchObject({ ok: false, field: 'partnerId' })
    const used = mortgage.subTenants.filter((s) => s.partnerId === 'partner_m_2').length
    const tight = mortgage.partners.map((p) => (p.id === 'partner_m_2' ? { ...p, maxSubTenants: used } : p))
    expect(
      addCheck(values({ partnerId: 'partner_m_2' }), tight, mortgage.subTenants, mortgage.plans),
    ).toEqual({
      ok: false,
      field: 'partnerId',
      error: `Atlas Lender Services is at its limit of ${used} sub-tenants`,
    })
  })

  it('refuses another partner’s package, a plan of the other CRM, an unknown plan and a retired one', () => {
    for (const planId of [
      'mortgage_plan_atlas_starter',
      'realtor_plan_gold',
      'nope',
      'mortgage_plan_legacy_starter',
    ]) {
      expect(check({ planId }), planId).toMatchObject({ ok: false, field: 'planId' })
    }
  })

  it('refuses a name another sub-tenant of this CRM has, but not one only the other CRM has', () => {
    expect(check({ name: ' granite BAY lending ' })).toMatchObject({ ok: false, field: 'name' })
    expect(subTenantNameTaken(mortgage.subTenants, 'Granite Bay Lending', 'sub_m_1')).toBe(false)
    expect(subTenantNameTaken(realtor.subTenants, 'Granite Bay Lending')).toBe(false)
  })

  it('lists only the partners that are active and below their limit', () => {
    const ids = partnersWithRoom(mortgage.partners, mortgage.subTenants).map((p) => p.id)
    expect(ids).toEqual(
      expect.arrayContaining(['reseller_001', 'reseller_002', 'partner_m_1', 'partner_m_2']),
    )
    expect(ids).not.toContain('partner_m_3')
    expect(ids).not.toContain('partner_m_4')
  })

  it('builds a trial of the plan’s trial days, or an active sub-tenant with no trial', () => {
    const plan = mortgage.plans.find((p) => p.id === 'mortgage_plan_gold')!
    const parsed = subTenantCreateSchema.parse({
      name: 'Newcomer Lending',
      contactName: 'Pat Doe',
      contactEmail: 'pat@newcomer.example.com',
      contactPhone: '',
      city: 'Denver',
      state: 'co',
      planId: plan.id,
      partnerId: 'reseller_001',
      status: 'TRIAL',
    })
    const trial = buildSubTenant({
      crm: 'mortgage',
      values: parsed,
      plan,
      existing: mortgage.subTenants,
      at: AT,
    })
    expect(trial).toMatchObject({
      id: 'sub_m_11',
      crm: 'mortgage',
      partnerId: 'reseller_001',
      status: 'TRIAL',
      headquarters: { city: 'Denver', state: 'CO' },
      activeUserCount: 0,
    })
    expect(trial.trialEndsAt).toBe('2026-11-03T16:00:00.000Z')
    const active = buildSubTenant({
      crm: 'mortgage',
      values: { ...parsed, status: 'ACTIVE' },
      plan,
      existing: mortgage.subTenants,
      at: AT,
    })
    expect(active.trialEndsAt).toBeNull()
  })
})

describe('plans', () => {
  it('says which partners use a plan: the owner, and every partner that has a sub-tenant on it', () => {
    const gold = mortgage.plans.find((p) => p.id === 'mortgage_plan_gold')!
    const users = partnersUsing(gold, mortgage.partners, mortgage.subTenants).map((p) => p.id)
    expect(users).toEqual(expect.arrayContaining(['reseller_001', 'partner_m_1']))
    const own = mortgage.plans.find((p) => p.id === 'mortgage_plan_cornerstone_standard')!
    expect(partnersUsing(own, mortgage.partners, mortgage.subTenants).map((p) => p.id)).toEqual([
      'partner_m_1',
    ])
    const unused = mortgage.plans.find((p) => p.id === 'mortgage_plan_legacy_starter')!
    expect(partnersUsing(unused, mortgage.partners, mortgage.subTenants)).toEqual([])
    expect(subTenantsOn(mortgage.subTenants, own.id).length).toBeGreaterThan(0)
    expect(subTenantsOn(mortgage.subTenants, unused.id)).toEqual([])
  })

  it('keeps the other CRM’s partners out of a plan’s users', () => {
    const gold = realtor.plans.find((p) => p.id === 'realtor_plan_gold')!
    const users = partnersUsing(gold, realtor.partners, realtor.subTenants)
    expect(users.every((p) => p.crm === 'realtor')).toBe(true)
    expect(users.map((p) => p.id)).not.toContain('partner_m_1')
  })

  it('tells a platform plan from a package', () => {
    expect(planKind(mortgage.plans.find((p) => p.id === 'mortgage_plan_gold')!)).toBe('TIER')
    expect(planKind(mortgage.plans.find((p) => p.id === 'mortgage_plan_atlas_starter')!)).toBe('PACKAGE')
  })

  it('has a plan form with the partner, checked like the Commercial Management plan form', () => {
    expect(
      partnerPlanSchema.safeParse({
        ...emptyPlanForm,
        name: 'Tier',
        description: 'A tier',
        features: ['x'],
        resellerId: NO_PARTNER,
      }).success,
    ).toBe(true)
    expect(
      partnerPlanSchema.safeParse({
        ...emptyPlanForm,
        name: '',
        description: 'A tier',
        features: ['x'],
        resellerId: NO_PARTNER,
      }).success,
    ).toBe(false)
    expect(
      partnerPlanSchema.safeParse({
        ...emptyPlanForm,
        name: 'Tier',
        description: 'A tier',
        features: ['x'],
        priceMonthly: -1,
        resellerId: NO_PARTNER,
      }).success,
    ).toBe(false)
  })
})

describe('revenue', () => {
  const all = mortgage.revenue

  it('adds up: the gross is the partners’ share plus the platform’s commission, to the cent', () => {
    for (const data of [mortgage, realtor]) {
      const s = summarizeRevenue(data.revenue)
      expect(cents(s.total)).toBe(cents(s.partnerShare) + cents(s.commission))
      expect(cents(s.partnerShare)).toBe(cents(s.paid) + cents(s.pending) + cents(s.failed))
      expect(s.platformRevenue).toBeLessThanOrEqual(s.commission)
      expect(s.records).toBe(data.revenue.length)
    }
  })

  it('has a platform revenue that is the commission of the settled records only, and nothing for no records', () => {
    const settled = all.filter((r) => r.payoutStatus === 'SETTLED')
    expect(summarizeRevenue(all).platformRevenue).toBeCloseTo(
      settled.reduce((s, r) => s + r.platformAmount, 0),
      2,
    )
    expect(summarizeRevenue([])).toMatchObject({
      total: 0,
      partnerShare: 0,
      commission: 0,
      platformRevenue: 0,
      paid: 0,
      pending: 0,
      failed: 0,
      records: 0,
    })
  })

  it('counts the pending and failed records, and keeps the Realtor CRM’s figures apart', () => {
    const s = summarizeRevenue(all)
    expect(s.pendingCount).toBe(all.filter((r) => r.payoutStatus === 'PENDING').length)
    expect(s.failedCount).toBe(all.filter((r) => r.payoutStatus === 'FAILED').length)
    expect(summarizeRevenue(realtor.revenue).total).not.toBe(s.total)
  })

  it('has one partner’s figures that add up with the others’ to the total', () => {
    const parts = mortgage.partners.map((p) => summarizeRevenue(recordsOf(all, p.id)).total)
    expect(cents(parts.reduce((a, b) => a + b, 0))).toBe(cents(summarizeRevenue(all).total))
  })

  it('has months that add up to the total, oldest first', () => {
    const months = monthlyRevenue(all)
    expect(months.map((m) => m.month)).toEqual([...months.map((m) => m.month)].sort())
    expect(cents(months.reduce((s, m) => s + m.total, 0))).toBe(cents(summarizeRevenue(all).total))
    for (const m of months) expect(cents(m.total)).toBe(cents(m.partner) + cents(m.platform))
    expect(monthlyRevenue([])).toEqual([])
  })

  it('ranks the partners by gross, largest first, with names', () => {
    const items = revenueByPartner(all, mortgage.partners)
    expect(items.map((i) => i.value)).toEqual([...items.map((i) => i.value)].sort((a, b) => b - a))
    expect(items.every((i) => mortgage.partners.some((p) => p.name === i.label))).toBe(true)
  })
})
