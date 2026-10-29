import { describe, expect, it } from 'vitest'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { users } from '@/mocks/modules/users-roles-permissions'
import { resellers } from '@/mocks/modules/white-label-reseller'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'
import { mortgageTenants } from '@/mocks/tenant-management/mortgage-tenants'
import { APPLICATION_STATUSES, TENANT_STATUSES } from '@/mocks/tenant-management/types'

const data = (crm: CrmModule) => initialCrmTenantData(crm)
const plansOf = (crm: CrmModule) => initialCrmCommercialData(crm).plans
const known = new Set(users.map((u) => u.id))
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

describe.each(CRM_MODULES)('the %s CRM tenant data', (crm) => {
  const { tenants, applications } = data(crm)
  const plans = plansOf(crm)

  it('has enough records to page, filter and sort', () => {
    expect(tenants.length).toBeGreaterThanOrEqual(10)
    expect(applications.length).toBeGreaterThanOrEqual(9)
  })

  it('has records of this CRM only, with unique ids and names', () => {
    expect(tenants.every((t) => t.crm === crm)).toBe(true)
    expect(applications.every((a) => a.crm === crm)).toBe(true)
    expect(new Set(tenants.map((t) => t.id)).size).toBe(tenants.length)
    expect(new Set(tenants.map((t) => t.name.toLowerCase())).size).toBe(tenants.length)
    expect(new Set(tenants.map((t) => t.slug)).size).toBe(tenants.length)
    expect(new Set(applications.map((a) => a.id)).size).toBe(applications.length)
  })

  it('has every tenant status and every application status', () => {
    for (const status of TENANT_STATUSES) {
      expect(
        tenants.some((t) => t.status === status),
        `tenant ${status}`,
      ).toBe(true)
    }
    for (const status of APPLICATION_STATUSES) {
      expect(
        applications.some((a) => a.status === status),
        `application ${status}`,
      ).toBe(true)
    }
  })

  it('puts every tenant and application on a plan of this CRM', () => {
    const ids = new Set(plans.map((p) => p.id))
    for (const t of tenants) expect(ids.has(t.planId), `${t.id} ${t.planId}`).toBe(true)
    for (const a of applications) expect(ids.has(a.requestedPlanId), `${a.id}`).toBe(true)
    expect(plans.every((p) => p.crm === crm)).toBe(true)
    for (const t of tenants) if (t.downgradedFromPlanId) expect(ids.has(t.downgradedFromPlanId)).toBe(true)
  })

  it('gives a partner’s custom package only to that partner’s tenants and referrals', () => {
    const byId = new Map(plans.map((p) => [p.id, p]))
    for (const t of tenants) {
      const plan = byId.get(t.planId)!
      if (plan.resellerId) expect(t.resellerId, t.id).toBe(plan.resellerId)
    }
    for (const a of applications) {
      const plan = byId.get(a.requestedPlanId)!
      if (plan.resellerId) expect(a.referredByResellerId, a.id).toBe(plan.resellerId)
    }
  })

  it('names partners that exist', () => {
    const ids = new Set(resellers.map((r) => r.id))
    for (const t of tenants) if (t.resellerId) expect(ids.has(t.resellerId)).toBe(true)
    for (const a of applications)
      if (a.referredByResellerId) expect(ids.has(a.referredByResellerId)).toBe(true)
  })

  it('keeps each status consistent with its dates and reasons', () => {
    for (const t of tenants) {
      expect(Boolean(t.suspendedAt), `${t.id} suspendedAt`).toBe(t.status === 'SUSPENDED')
      expect(Boolean(t.suspensionReason), `${t.id} reason`).toBe(t.status === 'SUSPENDED')
      expect(Boolean(t.cancelledAt), `${t.id} cancelledAt`).toBe(t.status === 'CANCELLED')
      expect(Boolean(t.trialEndsAt), `${t.id} trialEndsAt`).toBe(t.status === 'TRIAL')
    }
  })

  it('has seats that fit, users that exist as numbers, and valid contacts', () => {
    for (const t of tenants) {
      expect(t.activeUserCount).toBeLessThanOrEqual(t.seatLimit)
      expect(t.seatLimit).toBeGreaterThan(0)
      expect(t.contactName.length).toBeGreaterThan(0)
      expect(t.contactEmail).toMatch(EMAIL)
      expect(t.onboardingPercent).toBeGreaterThanOrEqual(0)
      expect(t.onboardingPercent).toBeLessThanOrEqual(100)
      expect(known.has(t.provisionedByUserId)).toBe(true)
    }
    for (const a of applications) expect(a.contactEmail).toMatch(EMAIL)
  })

  it('has only the business types of this product (a hybrid account keeps its own)', () => {
    const allowed =
      crm === 'mortgage' ? ['MORTGAGE_BROKER', 'DIRECT_LENDER', 'HYBRID'] : ['REALTOR_BROKERAGE', 'HYBRID']
    for (const record of [...tenants, ...applications]) expect(allowed).toContain(record.businessType)
  })

  it('links an approved application to a tenant of this CRM, and back', () => {
    const byId = new Map(tenants.map((t) => [t.id, t]))
    for (const a of applications.filter((x) => x.status === 'APPROVED')) {
      const tenant = byId.get(a.tenantId ?? '')
      expect(tenant, `${a.id} tenant`).toBeDefined()
      expect(tenant?.applicationId).toBe(a.id)
      expect(tenant?.name).toBe(a.companyName)
      expect(tenant?.planId).toBe(a.requestedPlanId)
      expect(tenant?.createdAt).toBe(a.decidedAt)
    }
    for (const t of tenants.filter((x) => x.applicationId)) {
      expect(applications.find((a) => a.id === t.applicationId)?.tenantId).toBe(t.id)
    }
  })

  it('has decisions only on decided applications, with a reviewer and a reason when rejected', () => {
    for (const a of applications) {
      const decided = a.status === 'APPROVED' || a.status === 'REJECTED'
      expect(Boolean(a.decidedAt), `${a.id} decidedAt`).toBe(decided)
      expect(Boolean(a.decidedByUserId), `${a.id} decidedBy`).toBe(decided)
      expect(Boolean(a.rejectionReason), `${a.id} reason`).toBe(a.status === 'REJECTED')
      expect(Boolean(a.tenantId), `${a.id} tenantId`).toBe(a.status === 'APPROVED')
      if (a.status !== 'PENDING') expect(known.has(a.reviewerUserId ?? ''), `${a.id} reviewer`).toBe(true)
      if (a.status === 'PENDING') expect(a.reviewerUserId).toBeNull()
      if (a.decidedAt) expect(Date.parse(a.decidedAt)).toBeGreaterThanOrEqual(Date.parse(a.submittedAt))
      for (const note of a.notes) expect(known.has(note.byUserId)).toBe(true)
    }
  })

  it('does not ask a company that is a tenant already, unless that application created it', () => {
    const names = new Map(tenants.map((t) => [t.name.toLowerCase(), t.applicationId]))
    for (const a of applications) {
      if (!names.has(a.companyName.toLowerCase())) continue
      expect(names.get(a.companyName.toLowerCase()), a.companyName).toBe(a.id)
    }
  })
})

describe('the two CRMs', () => {
  it('share no application, and only the hybrid account has a tenant record in both', () => {
    const m = data('mortgage')
    const r = data('realtor')
    const mortgageApps = new Set(m.applications.map((a) => a.id))
    expect(r.applications.some((a) => mortgageApps.has(a.id))).toBe(false)
    const shared = r.tenants.filter((t) => m.tenants.some((x) => x.id === t.id)).map((t) => t.id)
    expect(shared).toEqual(['tenant_004'])
    // The hybrid account is two separate records, one for each product.
    const a = m.tenants.find((t) => t.id === 'tenant_004')!
    const b = r.tenants.find((t) => t.id === 'tenant_004')!
    expect(a).not.toBe(b)
    expect(a.crm).toBe('mortgage')
    expect(b.crm).toBe('realtor')
    expect(a.businessType).toBe('HYBRID')
  })

  it('has mortgage businesses in the Mortgage CRM and realtor ones in the Realtor CRM', () => {
    const m = data('mortgage').tenants.filter((t) => t.businessType !== 'HYBRID')
    const r = data('realtor').tenants.filter((t) => t.businessType !== 'HYBRID')
    expect(m.every((t) => t.businessType === 'MORTGAGE_BROKER' || t.businessType === 'DIRECT_LENDER')).toBe(
      true,
    )
    expect(r.every((t) => t.businessType === 'REALTOR_BROKERAGE')).toBe(true)
  })

  it('has different tenants and numbers in each product', () => {
    const m = data('mortgage')
    const r = data('realtor')
    expect(m.tenants.length).not.toBe(r.tenants.length)
    expect(m.tenants.map((t) => t.name)).not.toContain('Keystone Realty Partners')
    expect(r.tenants.map((t) => t.name)).not.toContain('BluePeak Mortgage Group')
  })

  it('hands out copies, so one store never changes another’s records', () => {
    const a = data('mortgage')
    const b = data('mortgage')
    a.tenants[0].name = 'Changed'
    a.applications[0].notes.push({ id: 'x', byUserId: 'user_001', at: '2026-10-20T00:00:00Z', text: 'x' })
    expect(b.tenants[0].name).not.toBe('Changed')
    expect(b.applications[0].notes).not.toContainEqual(expect.objectContaining({ id: 'x' }))
    expect(mortgageTenants[0].name).not.toBe('Changed')
  })

  it('takes the generated tenants’ facts: status, plan and seats of tenant_006', () => {
    const t = data('mortgage').tenants.find((x) => x.id === 'tenant_006')!
    expect(t).toMatchObject({
      status: 'ACTIVE',
      planId: 'mortgage_plan_bronze',
      downgradedFromPlanId: 'mortgage_plan_gold',
      seatLimit: 5,
      contactName: 'Daniel Price',
      resellerId: 'reseller_002',
    })
    expect(t.readOnlyFeatures.length).toBeGreaterThan(0)
    const suspended = data('mortgage').tenants.find((x) => x.id === 'tenant_007')!
    expect(suspended.status).toBe('SUSPENDED')
    expect(suspended.suspensionReason).toBe('PAYMENT_FAILED_ADVANCE_CREDIT_EXHAUSTED')
  })
})
