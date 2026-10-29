import { describe, expect, it } from 'vitest'
import {
  APPLICATION_ACTIONS,
  approvalCheck,
  nextNoteId,
  noteSchema,
  rejectSchema,
  summarizeApplications,
} from '@/features/super-admin/tenant-management/applications/applications'
import {
  CRM_BUSINESS_TYPES,
  businessTypeOptions,
  suspensionLabel,
} from '@/features/super-admin/tenant-management/shared/labels'
import {
  DIRECT,
  TENANT_ACTIONS,
  buildTenant,
  editToChanges,
  emptyTenantForm,
  nextTenantId,
  planChange,
  planOptionsFor,
  slugify,
  summarizeTenants,
  tenantCreateSchema,
  tenantEditSchema,
  tenantFromApplication,
  tenantNameTaken,
  tenantToForm,
  uniqueSlug,
  type TenantCreateInput,
} from '@/features/super-admin/tenant-management/tenants/tenants'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'

const mortgage = initialCrmTenantData('mortgage')
const realtor = initialCrmTenantData('realtor')
const mortgagePlans = initialCrmCommercialData('mortgage').plans
const realtorPlans = initialCrmCommercialData('realtor').plans
const plan = (plans: typeof mortgagePlans, id: string) => plans.find((p) => p.id === id)!
const AT = '2026-10-20T16:00:00Z'

const valid: TenantCreateInput = {
  ...emptyTenantForm('mortgage'),
  name: 'New Company',
  contactName: 'Pat Doe',
  contactEmail: 'pat@newcompany.example.com',
  contactPhone: '+1-303-555-0100',
  city: 'Denver',
  state: 'co',
  planId: 'mortgage_plan_gold',
}
const errorsOf = (input: Partial<Record<keyof TenantCreateInput, unknown>>) => {
  const result = tenantCreateSchema.safeParse({ ...valid, ...input })
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]))
}

describe('summaries', () => {
  it('count tenants by status, and add up to the total', () => {
    const s = summarizeTenants(mortgage.tenants)
    expect(s).toEqual({ total: 11, active: 6, trial: 2, suspended: 2, cancelled: 1 })
    expect(s.active + s.trial + s.suspended + s.cancelled).toBe(s.total)
    expect(summarizeTenants([])).toEqual({ total: 0, active: 0, trial: 0, suspended: 0, cancelled: 0 })
  })

  it('count applications by status, and add up to the total', () => {
    const s = summarizeApplications(realtor.applications)
    expect(s).toEqual({ total: 9, pending: 3, underReview: 1, approved: 3, rejected: 2 })
    expect(s.pending + s.underReview + s.approved + s.rejected).toBe(s.total)
  })
})

describe('what can be done in each status', () => {
  it('lets an active tenant be suspended, cancelled or moved to another plan, but not activated', () => {
    expect(TENANT_ACTIONS.ACTIVE).toEqual({ suspend: true, activate: false, cancel: true, changePlan: true })
  })
  it('lets a trial be activated, suspended, cancelled or moved', () => {
    expect(TENANT_ACTIONS.TRIAL).toEqual({ suspend: true, activate: true, cancel: true, changePlan: true })
  })
  it('lets a suspended tenant be reactivated or cancelled, and a cancelled one be reactivated', () => {
    expect(TENANT_ACTIONS.SUSPENDED).toEqual({
      suspend: false,
      activate: true,
      cancel: true,
      changePlan: false,
    })
    expect(TENANT_ACTIONS.CANCELLED).toEqual({
      suspend: false,
      activate: true,
      cancel: false,
      changePlan: false,
    })
  })
  it('lets only an open application be reviewed or decided', () => {
    expect(APPLICATION_ACTIONS.PENDING).toEqual({ startReview: true, decide: true })
    expect(APPLICATION_ACTIONS.UNDER_REVIEW).toEqual({ startReview: false, decide: true })
    expect(APPLICATION_ACTIONS.APPROVED).toEqual({ startReview: false, decide: false })
    expect(APPLICATION_ACTIONS.REJECTED).toEqual({ startReview: false, decide: false })
  })
})

describe('plan options', () => {
  it('offers a direct tenant the active platform plans only', () => {
    const names = planOptionsFor(mortgagePlans, null).map((p) => p.name)
    expect(names).toEqual(expect.arrayContaining(['Bronze', 'Gold', 'Platinum', 'Enterprise']))
    expect(names.some((n) => /custom package/.test(n))).toBe(false)
    expect(names).not.toContain('Legacy Starter')
  })

  it('offers a partner’s custom package to that partner’s tenants only', () => {
    expect(planOptionsFor(mortgagePlans, 'reseller_001').map((p) => p.name)).toContain(
      'Summit Gold Plus (custom package)',
    )
    expect(planOptionsFor(mortgagePlans, 'reseller_001').map((p) => p.name)).not.toContain(
      'HarborView Starter (custom package)',
    )
    expect(planOptionsFor(mortgagePlans, 'reseller_002').map((p) => p.name)).toContain(
      'HarborView Starter (custom package)',
    )
  })

  it('offers each CRM its own plans, never the other’s', () => {
    for (const p of planOptionsFor(realtorPlans, null)) expect(p.id.startsWith('realtor_')).toBe(true)
    for (const p of planOptionsFor(mortgagePlans, null)) expect(p.id.startsWith('mortgage_')).toBe(true)
  })
})

describe('names, short names and ids', () => {
  it('turns a name into letters and digits', () => {
    expect(slugify('Willow & Pine Real Estate')).toBe('willowpinerealestate')
    expect(slugify('  ')).toBe('')
  })

  it('keeps a short name unique among the CRM’s tenants', () => {
    expect(uniqueSlug('Ironwood Lending Partners', [])).toBe('ironwoodlendingpartners')
    expect(uniqueSlug('BluePeak', mortgage.tenants)).toBe('bluepeak2')
    expect(uniqueSlug('!!!', [])).toBe('tenant')
  })

  it('counts tenant ids on per product, ignoring the generated ones', () => {
    expect(nextTenantId('mortgage', ['tenant_001', 'tenant_013'])).toBe('tenant_m_1')
    expect(nextTenantId('mortgage', ['tenant_m_1', 'tenant_m_4', 'tenant_r_9'])).toBe('tenant_m_5')
    expect(nextTenantId('realtor', ['tenant_m_9'])).toBe('tenant_r_1')
  })

  it('finds a taken name in other letters, except the tenant’s own', () => {
    expect(tenantNameTaken(mortgage.tenants, '  bluepeak mortgage GROUP ')).toBe(true)
    expect(tenantNameTaken(mortgage.tenants, 'BluePeak Mortgage Group', 'tenant_001')).toBe(false)
    expect(tenantNameTaken(realtor.tenants, 'BluePeak Mortgage Group')).toBe(false)
  })
})

describe('tenantCreateSchema', () => {
  it('accepts a complete tenant, and upper-cases the state', () => {
    const result = tenantCreateSchema.safeParse(valid)
    expect(result.success).toBe(true)
    expect(result.success && result.data.state).toBe('CO')
  })

  it.each([
    ['no company', { name: ' ' }, 'name', 'Enter the company name'],
    ['a long company name', { name: 'x'.repeat(81) }, 'name', 'Use 80 characters or fewer'],
    ['no contact', { contactName: '' }, 'contactName', 'Enter the contact person'],
    [
      'an email without @',
      { contactEmail: 'pat.example.com' },
      'contactEmail',
      'Enter a valid email address',
    ],
    ['no email', { contactEmail: '' }, 'contactEmail', 'Enter a valid email address'],
    [
      'a phone with letters',
      { contactPhone: 'call me' },
      'contactPhone',
      'Enter a phone number such as +1-303-555-0100',
    ],
    ['no city', { city: '' }, 'city', 'Enter the city'],
    ['a state of three letters', { state: 'COL' }, 'state', 'Use the two-letter state, such as CO'],
    ['a state with a digit', { state: 'C1' }, 'state', 'Use the two-letter state, such as CO'],
    ['no plan', { planId: '' }, 'planId', 'Choose a plan'],
    ['an unknown business type', { businessType: 'BANK' }, 'businessType', ''],
    ['a status that cannot be chosen', { status: 'SUSPENDED' }, 'status', ''],
  ])('rejects %s', (_name, change, field, message) => {
    const errors = errorsOf(change)
    expect(errors).toHaveProperty(field)
    if (message) expect(errors[field as keyof typeof errors]).toBe(message)
  })

  it('accepts no phone number, and a number written in other ways', () => {
    expect(errorsOf({ contactPhone: '' })).toEqual({})
    expect(errorsOf({ contactPhone: '(303) 555-0100' })).toEqual({})
    expect(errorsOf({ contactPhone: '+1 303 555 0100' })).toEqual({})
  })

  it('has an edit form without the plan, partner and status', () => {
    const { planId, resellerId, status, ...edit } = valid
    void planId
    void resellerId
    void status
    expect(tenantEditSchema.safeParse(edit).success).toBe(true)
  })
})

describe('tenant records from forms', () => {
  const values = tenantCreateSchema.parse(valid)

  it('builds a trial of the plan’s trial days, with the plan’s seats, and a wizard that has not started', () => {
    const tenant = buildTenant({
      crm: 'mortgage',
      values: { ...values, status: 'TRIAL' },
      plan: plan(mortgagePlans, 'mortgage_plan_gold'),
      existing: mortgage.tenants,
      actorUserId: 'user_001',
      at: AT,
    })
    expect(tenant).toMatchObject({
      id: 'tenant_m_1',
      crm: 'mortgage',
      name: 'New Company',
      slug: 'newcompany',
      primaryDomain: 'newcompany.example.com',
      planId: 'mortgage_plan_gold',
      status: 'TRIAL',
      seatLimit: 15,
      activeUserCount: 0,
      onboardingStatus: 'NOT_STARTED',
      resellerId: null,
      headquarters: { city: 'Denver', state: 'CO' },
      provisionedByUserId: 'user_001',
      createdAt: AT,
    })
    expect(tenant.trialEndsAt).toBe('2026-11-03T16:00:00.000Z')
  })

  it('builds an active tenant with no trial, and keeps the partner', () => {
    const tenant = buildTenant({
      crm: 'mortgage',
      values: {
        ...values,
        status: 'ACTIVE',
        resellerId: 'reseller_001',
        planId: 'mortgage_plan_summit_gold_plus',
      },
      plan: plan(mortgagePlans, 'mortgage_plan_summit_gold_plus'),
      existing: mortgage.tenants,
      actorUserId: 'user_004',
      at: AT,
    })
    expect(tenant).toMatchObject({ status: 'ACTIVE', trialEndsAt: null, resellerId: 'reseller_001' })
  })

  it('builds a tenant of the Realtor CRM with a realtor id', () => {
    const tenant = buildTenant({
      crm: 'realtor',
      values: { ...values, businessType: 'REALTOR_BROKERAGE', resellerId: DIRECT },
      plan: plan(realtorPlans, 'realtor_plan_gold'),
      existing: realtor.tenants,
      actorUserId: 'user_001',
      at: AT,
    })
    expect(tenant).toMatchObject({ id: 'tenant_r_1', crm: 'realtor', planId: 'realtor_plan_gold' })
  })

  it('edits only the contact, place and name, and keeps the short name unless the name changed', () => {
    const current = mortgage.tenants.find((t) => t.id === 'tenant_001')!
    const same = editToChanges(tenantEditSchema.parse(tenantToForm(current)), mortgage.tenants, current)
    expect(same.slug).toBe(current.slug)
    expect(same.primaryDomain).toBe(current.primaryDomain)
    const renamed = editToChanges(
      tenantEditSchema.parse({ ...tenantToForm(current), name: 'BluePeak Capital' }),
      mortgage.tenants,
      current,
    )
    expect(renamed).toMatchObject({
      name: 'BluePeak Capital',
      slug: 'bluepeakcapital',
      primaryDomain: 'bluepeakcapital.example.com',
    })
  })
})

describe('tenantFromApplication', () => {
  it('makes a trial tenant of the application’s own CRM, on the plan asked for, linked back', () => {
    const app = mortgage.applications.find((a) => a.status === 'PENDING')!
    const tenant = tenantFromApplication({
      application: app,
      plan: plan(mortgagePlans, app.requestedPlanId),
      existing: mortgage.tenants,
      actorUserId: 'user_001',
      at: AT,
    })
    expect(tenant).toMatchObject({
      crm: 'mortgage',
      name: app.companyName,
      contactName: app.contactName,
      contactEmail: app.contactEmail,
      planId: app.requestedPlanId,
      status: 'TRIAL',
      applicationId: app.id,
      resellerId: app.referredByResellerId,
      provisionedByUserId: 'user_001',
    })
    expect(tenant.id.startsWith('tenant_m_')).toBe(true)
  })

  it('keeps the partner that referred the applicant', () => {
    const app = mortgage.applications.find((a) => a.status === 'PENDING' && a.referredByResellerId)!
    const tenant = tenantFromApplication({
      application: app,
      plan: plan(mortgagePlans, app.requestedPlanId),
      existing: mortgage.tenants,
      actorUserId: 'user_001',
      at: AT,
    })
    expect(tenant.resellerId).toBe('reseller_002')
  })
})

describe('planChange', () => {
  const platinum = mortgage.tenants.find((t) => t.id === 'tenant_001')!
  const gold = plan(mortgagePlans, 'mortgage_plan_gold')

  it('moves to a cheaper plan as a downgrade: seats change, and features the new plan lacks become read-only', () => {
    const result = planChange(platinum, plan(mortgagePlans, platinum.planId), gold)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.downgrade).toBe(true)
    expect(result.change).toMatchObject({
      planId: 'mortgage_plan_gold',
      seatLimit: 15,
      downgradedFromPlanId: 'mortgage_plan_platinum',
    })
    const lost = plan(mortgagePlans, platinum.planId).features.filter((f) => !gold.features.includes(f))
    expect(result.change.readOnlyFeatures).toEqual(lost)
    expect(lost.length).toBeGreaterThan(0)
  })

  it('refuses a plan with fewer seats than the tenant has users', () => {
    const crowded = { ...platinum, activeUserCount: 20 }
    const result = planChange(crowded, plan(mortgagePlans, crowded.planId), gold)
    expect(result).toEqual({ ok: false, error: 'Gold allows 15 users and the tenant has 20' })
  })

  it('allows a plan whose seats exactly fit', () => {
    const exact = { ...platinum, activeUserCount: 15 }
    expect(planChange(exact, plan(mortgagePlans, exact.planId), gold).ok).toBe(true)
  })

  it('moves to a dearer plan as an upgrade, and clears an earlier downgrade', () => {
    const downgraded = mortgage.tenants.find((t) => t.id === 'tenant_006')!
    expect(downgraded.readOnlyFeatures.length).toBeGreaterThan(0)
    const result = planChange(downgraded, plan(mortgagePlans, downgraded.planId), gold)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.downgrade).toBe(false)
    expect(result.change).toMatchObject({ downgradedFromPlanId: null, readOnlyFeatures: [], seatLimit: 15 })
  })

  it('refuses the plan the tenant is on already', () => {
    expect(
      planChange(platinum, plan(mortgagePlans, platinum.planId), plan(mortgagePlans, platinum.planId)),
    ).toEqual({
      ok: false,
      error: 'The tenant is on this plan already',
    })
  })
})

describe('approvalCheck', () => {
  it('allows an application for an active plan of the CRM and a company that is not a tenant yet', () => {
    const app = mortgage.applications.find((a) => a.status === 'PENDING')!
    const check = approvalCheck(app, mortgage.tenants, mortgagePlans)
    expect(check.ok).toBe(true)
    expect(check.ok && check.plan.id).toBe(app.requestedPlanId)
  })

  it('refuses a company that is a tenant of this CRM already, in other letters', () => {
    const app = {
      ...mortgage.applications.find((a) => a.status === 'PENDING')!,
      companyName: 'BLUEPEAK mortgage group',
    }
    expect(approvalCheck(app, mortgage.tenants, mortgagePlans)).toEqual({
      ok: false,
      error: 'A tenant called BLUEPEAK mortgage group already exists in this product.',
    })
  })

  it('allows a company that is a tenant of the other CRM only', () => {
    const app = {
      ...realtor.applications.find((a) => a.status === 'PENDING')!,
      companyName: 'BluePeak Mortgage Group',
    }
    expect(approvalCheck(app, realtor.tenants, realtorPlans).ok).toBe(true)
  })

  it('refuses a plan of the other CRM, an unknown plan, an inactive plan, and another partner’s package', () => {
    const app = mortgage.applications.find((a) => a.status === 'PENDING')!
    for (const requestedPlanId of [
      'realtor_plan_gold',
      'nope',
      'mortgage_plan_legacy_starter',
      'mortgage_plan_summit_gold_plus',
    ]) {
      expect(
        approvalCheck({ ...app, requestedPlanId }, mortgage.tenants, mortgagePlans).ok,
        requestedPlanId,
      ).toBe(false)
    }
  })

  it('allows a partner’s package for a referral by that partner', () => {
    const app = {
      ...mortgage.applications.find((a) => a.status === 'PENDING')!,
      requestedPlanId: 'mortgage_plan_summit_gold_plus',
      referredByResellerId: 'reseller_001',
    }
    expect(approvalCheck(app, mortgage.tenants, mortgagePlans).ok).toBe(true)
  })
})

describe('application forms', () => {
  it('wants a reason of at least 10 characters when rejecting', () => {
    expect(rejectSchema.safeParse({ reason: 'too short' }).success).toBe(false)
    expect(rejectSchema.safeParse({ reason: '          ' }).success).toBe(false)
    expect(rejectSchema.safeParse({ reason: 'Licence not found.' }).success).toBe(true)
    expect(rejectSchema.safeParse({ reason: 'x'.repeat(301) }).success).toBe(false)
  })

  it('wants a note of at least 3 characters', () => {
    expect(noteSchema.safeParse({ text: 'ok' }).success).toBe(false)
    expect(noteSchema.safeParse({ text: 'Call back.' }).success).toBe(true)
    expect(noteSchema.safeParse({ text: 'x'.repeat(501) }).success).toBe(false)
  })

  it('counts note ids on', () => {
    const app = mortgage.applications.find((a) => a.id === 'app_m_007')!
    expect(nextNoteId(app)).toBe('app_m_007_note_2')
    expect(nextNoteId({ ...app, notes: [] })).toBe('app_m_007_note_1')
  })
})

describe('labels', () => {
  it('offers each CRM its own business types, and keeps a hybrid’s own', () => {
    expect(CRM_BUSINESS_TYPES.mortgage).not.toContain('REALTOR_BROKERAGE')
    expect(CRM_BUSINESS_TYPES.realtor).not.toContain('MORTGAGE_BROKER')
    expect(businessTypeOptions('mortgage').map((o) => o.value)).toEqual(['MORTGAGE_BROKER', 'DIRECT_LENDER'])
    expect(businessTypeOptions('realtor').map((o) => o.value)).toEqual(['REALTOR_BROKERAGE'])
    expect(businessTypeOptions('mortgage', 'HYBRID').map((o) => o.value)).toContain('HYBRID')
  })

  it('names a suspension reason, including a generated code', () => {
    expect(suspensionLabel('PAYMENT_FAILED')).toBe('Payment failed')
    expect(suspensionLabel('PAYMENT_FAILED_ADVANCE_CREDIT_EXHAUSTED')).toBe(
      'Payment failed advance credit exhausted',
    )
    expect(suspensionLabel(null)).toBe('None')
  })
})
