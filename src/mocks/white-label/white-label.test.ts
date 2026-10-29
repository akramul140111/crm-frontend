import { describe, expect, it } from 'vitest'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import { mortgagePartners } from '@/mocks/white-label/partners'
import { REVENUE_MONTHS, splitPayment } from '@/mocks/white-label/revenue'
import {
  PARTNER_APPLICATION_STATUSES,
  PARTNER_STATUSES,
  PAYOUT_STATUSES,
  REVENUE_SOURCES,
} from '@/mocks/white-label/types'
import { TENANT_STATUSES } from '@/mocks/tenant-management/types'
import { users } from '@/mocks/modules/users-roles-permissions'
import { resellers } from '@/mocks/modules/white-label-reseller'

const data = (crm: CrmModule) => initialCrmWhiteLabelData(crm)
const known = new Set(users.map((u) => u.id))
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const cents = (n: number) => Math.round(n * 100)

describe.each(CRM_MODULES)('the %s CRM white-label data', (crm) => {
  const { partners, applications, subTenants, plans, revenue } = data(crm)

  it('has enough records to page, filter and sort', () => {
    expect(partners.length).toBeGreaterThanOrEqual(6)
    expect(applications.length).toBeGreaterThanOrEqual(7)
    expect(subTenants.length).toBeGreaterThanOrEqual(14)
    expect(plans.length).toBeGreaterThanOrEqual(10)
    expect(revenue.length).toBeGreaterThanOrEqual(40)
  })

  it('has records of this CRM only, with unique ids', () => {
    for (const rows of [partners, applications, subTenants, plans, revenue]) {
      expect(rows.every((r) => r.crm === crm)).toBe(true)
      expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
    }
    expect(new Set(partners.map((p) => p.name.toLowerCase())).size).toBe(partners.length)
    expect(new Set(subTenants.map((s) => s.name.toLowerCase())).size).toBe(subTenants.length)
  })

  it('has every status of every kind of record', () => {
    for (const status of PARTNER_STATUSES)
      expect(
        partners.some((p) => p.status === status),
        status,
      ).toBe(true)
    for (const status of PARTNER_APPLICATION_STATUSES) {
      expect(
        applications.some((a) => a.status === status),
        status,
      ).toBe(true)
    }
    for (const status of TENANT_STATUSES)
      expect(
        subTenants.some((s) => s.status === status),
        status,
      ).toBe(true)
    for (const status of PAYOUT_STATUSES)
      expect(
        revenue.some((r) => r.payoutStatus === status),
        status,
      ).toBe(true)
    for (const source of REVENUE_SOURCES)
      expect(
        revenue.some((r) => r.source === source),
        source,
      ).toBe(true)
    expect(plans.some((p) => p.status === 'INACTIVE')).toBe(true)
  })

  it('has valid partners: contacts, shares, limits and the documented generated facts', () => {
    for (const p of partners) {
      expect(p.contactEmail).toMatch(EMAIL)
      expect(p.billingEmail).toMatch(EMAIL)
      expect(p.platformSharePercent).toBeGreaterThan(0)
      expect(p.platformSharePercent).toBeLessThan(100)
      expect(p.maxSubTenants).toBeGreaterThan(0)
      expect(known.has(p.provisionedByUserId)).toBe(true)
      expect(Boolean(p.suspendedAt), p.id).toBe(p.status === 'SUSPENDED')
      expect(Boolean(p.suspensionReason), p.id).toBe(p.status === 'SUSPENDED')
    }
    for (const source of resellers) {
      const record = partners.find((p) => p.id === source.id)
      if (record) {
        expect(record.platformSharePercent).toBe(source.platformRevenueSharePercent)
        expect(record.status).toBe(source.status)
        expect(record.maxSubTenants).toBe(source.maxSubTenants)
      }
    }
  })

  it('gives every partner a plan package of its own CRM that it owns, or none', () => {
    const byId = new Map(plans.map((p) => [p.id, p]))
    for (const partner of partners) {
      if (!partner.planId) continue
      const plan = byId.get(partner.planId)
      expect(plan, `${partner.id} ${partner.planId}`).toBeDefined()
      expect(plan?.crm).toBe(crm)
      expect(plan?.resellerId).toBe(partner.id)
    }
    // Every partner package belongs to a partner of this CRM.
    const ids = new Set(partners.map((p) => p.id))
    for (const plan of plans.filter((p) => p.resellerId))
      expect(ids.has(plan.resellerId as string)).toBe(true)
  })

  it('has sub-tenants of a partner of the same CRM, on a plan of the same CRM that the partner may offer', () => {
    const partnerIds = new Set(partners.map((p) => p.id))
    const byId = new Map(plans.map((p) => [p.id, p]))
    for (const s of subTenants) {
      expect(partnerIds.has(s.partnerId), `${s.id} ${s.partnerId}`).toBe(true)
      const plan = byId.get(s.planId)
      expect(plan, `${s.id} ${s.planId}`).toBeDefined()
      expect(plan?.crm).toBe(crm)
      expect(plan?.resellerId === null || plan?.resellerId === s.partnerId, `${s.id} plan owner`).toBe(true)
      expect(s.contactEmail).toMatch(EMAIL)
      expect(Boolean(s.suspendedAt), s.id).toBe(s.status === 'SUSPENDED')
      expect(Boolean(s.cancelledAt), s.id).toBe(s.status === 'CANCELLED')
      expect(Boolean(s.trialEndsAt), s.id).toBe(s.status === 'TRIAL')
    }
  })

  it('keeps every partner within its limit of sub-tenants', () => {
    for (const p of partners) {
      expect(subTenants.filter((s) => s.partnerId === p.id).length, p.id).toBeLessThanOrEqual(p.maxSubTenants)
    }
  })

  it('has a pending partner with no sub-tenants yet', () => {
    for (const p of partners.filter((x) => x.status === 'PENDING')) {
      expect(subTenants.some((s) => s.partnerId === p.id)).toBe(false)
    }
  })

  it('links an approved application to a partner of this CRM, and back', () => {
    const byId = new Map(partners.map((p) => [p.id, p]))
    for (const a of applications.filter((x) => x.status === 'APPROVED')) {
      const partner = byId.get(a.partnerId ?? '')
      expect(partner, a.id).toBeDefined()
      expect(partner?.applicationId).toBe(a.id)
      expect(partner?.name).toBe(a.companyName)
      expect(partner?.createdAt).toBe(a.decidedAt)
      // The default package is a copy of the platform tier that was asked for.
      const tier = plans.find((p) => p.id === a.requestedPlanId)
      expect(tier?.resellerId).toBeNull()
      expect(tier?.crm).toBe(crm)
    }
    for (const p of partners.filter((x) => x.applicationId)) {
      expect(applications.find((a) => a.id === p.applicationId)?.partnerId).toBe(p.id)
    }
  })

  it('has decisions only on decided applications, with a reviewer and a reason when rejected', () => {
    for (const a of applications) {
      const decided = a.status === 'APPROVED' || a.status === 'REJECTED'
      expect(Boolean(a.decidedAt), a.id).toBe(decided)
      expect(Boolean(a.rejectionReason), a.id).toBe(a.status === 'REJECTED')
      expect(Boolean(a.partnerId), a.id).toBe(a.status === 'APPROVED')
      if (a.status === 'PENDING') expect(a.reviewerUserId).toBeNull()
      else expect(known.has(a.reviewerUserId ?? ''), a.id).toBe(true)
      expect(a.email).toMatch(EMAIL)
    }
  })

  it('has revenue records of a partner and sub-tenant of the same CRM that belong together', () => {
    const subs = new Map(subTenants.map((s) => [s.id, s]))
    const partnerIds = new Set(partners.map((p) => p.id))
    for (const r of revenue) {
      expect(partnerIds.has(r.partnerId), r.id).toBe(true)
      expect(subs.get(r.subTenantId)?.partnerId, r.id).toBe(r.partnerId)
    }
  })

  it('splits every payment exactly: the platform’s share and the partner’s share add up to the gross', () => {
    for (const r of revenue) {
      expect(cents(r.platformAmount) + cents(r.partnerAmount), r.id).toBe(cents(r.grossAmount))
      expect(r.platformAmount).toBe(splitPayment(r.grossAmount, r.platformSharePercent).platformAmount)
      expect(r.grossAmount).toBeGreaterThan(0)
      expect(partners.find((p) => p.id === r.partnerId)?.platformSharePercent).toBe(r.platformSharePercent)
    }
  })

  it('has payments in the months of the sample, none after today, none for a trial or before the sub-tenant existed', () => {
    const subs = new Map(subTenants.map((s) => [s.id, s]))
    for (const r of revenue) {
      expect(REVENUE_MONTHS as readonly string[]).toContain(r.billingPeriod)
      expect(r.occurredAt.slice(0, 7)).toBe(r.billingPeriod)
      expect(Date.parse(r.occurredAt)).toBeLessThanOrEqual(Date.parse('2026-10-20T16:00:00Z'))
      const sub = subs.get(r.subTenantId)!
      expect(sub.status).not.toBe('TRIAL')
      expect(Date.parse(r.occurredAt)).toBeGreaterThanOrEqual(Date.parse(sub.createdAt))
      if (sub.cancelledAt) expect(Date.parse(r.occurredAt)).toBeLessThan(Date.parse(sub.cancelledAt))
    }
  })

  it('has settled records with a settlement date, and the others without', () => {
    for (const r of revenue) expect(Boolean(r.settledAt), r.id).toBe(r.payoutStatus === 'SETTLED')
  })

  it('holds the share of a suspended partner’s later payments, and fails a suspended sub-tenant’s', () => {
    const suspended = partners.filter((p) => p.status === 'SUSPENDED' && p.suspendedAt)
    for (const p of suspended) {
      for (const r of revenue.filter((x) => x.partnerId === p.id && x.payoutStatus === 'PENDING')) {
        expect(Date.parse(r.occurredAt)).toBeGreaterThanOrEqual(Date.parse(p.suspendedAt as string))
      }
    }
    for (const r of revenue.filter((x) => x.payoutStatus === 'FAILED')) {
      const sub = subTenants.find((s) => s.id === r.subTenantId)!
      expect(sub.status).toBe('SUSPENDED')
    }
  })
})

describe('the two CRMs', () => {
  it('share no sub-tenant, application, revenue record or plan, and only the generated partners have the same ids', () => {
    const m = data('mortgage')
    const r = data('realtor')
    for (const key of ['applications', 'subTenants', 'plans', 'revenue'] as const) {
      const ids = new Set(m[key].map((x) => x.id))
      const shared = r[key].filter((x) => ids.has(x.id)).map((x) => x.id)
      if (key === 'subTenants') expect(shared).toEqual(['tenant_004'])
      else if (key === 'plans') expect(shared).toEqual([])
      else expect(shared).toEqual([])
    }
    const partnerIds = new Set(m.partners.map((p) => p.id))
    expect(
      r.partners
        .filter((p) => partnerIds.has(p.id))
        .map((p) => p.id)
        .sort(),
    ).toEqual(['reseller_001', 'reseller_002'])
  })

  it('has product-specific partners and plans', () => {
    const m = data('mortgage')
    const r = data('realtor')
    expect(m.partners.map((p) => p.name)).toContain('Cornerstone Broker Network')
    expect(m.partners.map((p) => p.name)).not.toContain('Homestead CRM Partners')
    expect(r.partners.map((p) => p.name)).toContain('Homestead CRM Partners')
    expect(r.partners.map((p) => p.name)).not.toContain('Cornerstone Broker Network')
    expect(m.plans.every((p) => p.id.startsWith('mortgage_'))).toBe(true)
    expect(r.plans.every((p) => p.id.startsWith('realtor_'))).toBe(true)
  })

  it('has different totals in each CRM', () => {
    const total = (crm: CrmModule) => data(crm).revenue.reduce((s, r) => s + r.grossAmount, 0)
    expect(total('mortgage')).not.toBe(total('realtor'))
  })

  it('hands out copies, so one store never changes another’s records', () => {
    const a = data('mortgage')
    const b = data('mortgage')
    a.partners[0].name = 'Changed'
    a.revenue[0].grossAmount = 1
    a.plans[0].name = 'Changed'
    expect(b.partners[0].name).not.toBe('Changed')
    expect(b.revenue[0].grossAmount).not.toBe(1)
    expect(b.plans[0].name).not.toBe('Changed')
    expect(mortgagePartners[0].name).not.toBe('Changed')
  })

  it('is deterministic: the same records every time', () => {
    expect(data('mortgage').revenue).toEqual(data('mortgage').revenue)
  })

  it('splits a payment: 20 percent of 349 is 69.80, and the partner keeps 279.20', () => {
    expect(splitPayment(349, 20)).toEqual({ platformAmount: 69.8, partnerAmount: 279.2 })
    expect(splitPayment(57.72, 25)).toEqual({ platformAmount: 14.43, partnerAmount: 43.29 })
    expect(splitPayment(0, 20)).toEqual({ platformAmount: 0, partnerAmount: 0 })
  })
})
