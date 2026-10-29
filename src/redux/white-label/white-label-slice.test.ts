import { describe, expect, it } from 'vitest'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner, SubTenant } from '@/mocks/white-label/types'
import {
  applicationApproved,
  applicationNoteAdded,
  applicationRejected,
  applicationReviewStarted,
  makeInitialWhiteLabelState,
  partnerProvisioned,
  partnerStatusChanged,
  partnerUpdated,
  planAdded,
  planStatusChanged,
  planUpdated,
  revenueSettled,
  selectPartnerApplications,
  selectPartnerPlans,
  selectPartners,
  selectRevenue,
  selectSubTenants,
  subTenantAdded,
  subTenantStatusChanged,
  subTenantUpdated,
  whiteLabelReducer,
} from '@/redux/white-label/white-label-slice'

const AT = '2026-10-20T16:00:00Z'
const state = () => makeInitialWhiteLabelState()
const wrap = (whiteLabel: ReturnType<typeof state>) => ({ whiteLabel })
const reduce = whiteLabelReducer

const partnerFor = (crm: 'mortgage' | 'realtor', changes: Partial<Partner> = {}): Partner => ({
  ...state().byCrm[crm].partners[0],
  id: `partner_${crm[0]}_9`,
  crm,
  name: 'Brand New Partner',
  status: 'PENDING',
  planId: null,
  applicationId: null,
  ...changes,
})
const packageFor = (partner: Partner, changes: Partial<Plan> = {}): Plan => {
  const tier = state().byCrm[partner.crm].plans.find((p) => p.resellerId === null)!
  return {
    ...tier,
    id: `${partner.crm}_plan_brandnew_default`,
    name: 'Brand New Default (custom package)',
    resellerId: partner.id,
    ...changes,
  }
}
const subFor = (crm: 'mortgage' | 'realtor', changes: Partial<SubTenant> = {}): SubTenant => ({
  ...state().byCrm[crm].subTenants[0],
  id: `sub_${crm[0]}_99`,
  name: 'Brand New Sub-tenant',
  status: 'TRIAL',
  ...changes,
})
const find = <T extends { id: string }>(rows: readonly T[], id: string) => rows.find((r) => r.id === id)!

describe('the white-label slice', () => {
  it('starts with each CRM’s own records, as copies', () => {
    const s = state()
    for (const crm of ['mortgage', 'realtor'] as const) {
      for (const rows of [
        selectPartners(wrap(s), crm),
        selectPartnerApplications(wrap(s), crm),
        selectSubTenants(wrap(s), crm),
        selectPartnerPlans(wrap(s), crm),
        selectRevenue(wrap(s), crm),
      ]) {
        expect(rows.every((r) => r.crm === crm)).toBe(true)
      }
    }
    expect(selectPartners(wrap(s), 'mortgage')).not.toBe(selectPartners(wrap(state()), 'mortgage'))
  })

  describe('partners', () => {
    it('provisions a partner with its default package, in its own CRM only', () => {
      const before = state()
      const partner = partnerFor('realtor')
      const plan = packageFor(partner)
      const s = reduce(before, partnerProvisioned({ partner, plan }))
      expect(s.byCrm.realtor.partners.at(-1)?.name).toBe('Brand New Partner')
      expect(s.byCrm.realtor.plans.at(-1)?.id).toBe(plan.id)
      expect(s.byCrm.mortgage).toEqual(before.byCrm.mortgage)
    })

    it('refuses a partner whose name (in other letters) or id the CRM has, or a package of another owner or CRM', () => {
      const before = state()
      const existing = before.byCrm.mortgage.partners[0]
      const dup = partnerFor('mortgage', { name: existing.name.toUpperCase() })
      expect(reduce(before, partnerProvisioned({ partner: dup, plan: packageFor(dup) }))).toEqual(before)
      const sameId = partnerFor('mortgage', { id: existing.id, name: 'Other Name' })
      expect(reduce(before, partnerProvisioned({ partner: sameId, plan: null }))).toEqual(before)
      const partner = partnerFor('mortgage')
      const wrongOwner = packageFor(partner, { resellerId: 'partner_m_1' })
      expect(reduce(before, partnerProvisioned({ partner, plan: wrongOwner }))).toEqual(before)
      const wrongCrm = packageFor(partner, { crm: 'realtor' })
      expect(reduce(before, partnerProvisioned({ partner, plan: wrongCrm }))).toEqual(before)
    })

    it('allows a name that only the other CRM has', () => {
      const before = state()
      const mortgageName = before.byCrm.mortgage.partners.find((p) => p.id === 'partner_m_1')!.name
      const s = reduce(
        before,
        partnerProvisioned({ partner: partnerFor('realtor', { name: mortgageName }), plan: null }),
      )
      expect(s.byCrm.realtor.partners.some((p) => p.name === mortgageName)).toBe(true)
    })

    it('edits a partner in its own CRM, and not through the other one', () => {
      const before = state()
      const s = reduce(
        before,
        partnerUpdated({
          crm: 'mortgage',
          id: 'reseller_001',
          changes: { platformSharePercent: 22 },
          at: AT,
        }),
      )
      expect(find(s.byCrm.mortgage.partners, 'reseller_001')).toMatchObject({
        platformSharePercent: 22,
        updatedAt: AT,
      })
      // The same account's record in the other CRM is a separate one.
      expect(find(s.byCrm.realtor.partners, 'reseller_001').platformSharePercent).toBe(20)
      expect(
        reduce(
          before,
          partnerUpdated({ crm: 'realtor', id: 'partner_m_1', changes: { maxSubTenants: 1 }, at: AT }),
        ),
      ).toEqual(before)
    })

    it('refuses a rename to another partner’s name', () => {
      const before = state()
      const other = before.byCrm.mortgage.partners[1].name
      expect(
        reduce(
          before,
          partnerUpdated({
            crm: 'mortgage',
            id: 'reseller_001',
            changes: { name: other.toLowerCase() },
            at: AT,
          }),
        ),
      ).toEqual(before)
    })

    it('suspends with a reason, reactivates, and activates a pending partner', () => {
      let s = reduce(
        state(),
        partnerStatusChanged({
          crm: 'mortgage',
          id: 'reseller_001',
          status: 'SUSPENDED',
          reason: 'PAYMENT_FAILED',
          at: AT,
        }),
      )
      expect(find(s.byCrm.mortgage.partners, 'reseller_001')).toMatchObject({
        status: 'SUSPENDED',
        suspendedAt: AT,
        suspensionReason: 'PAYMENT_FAILED',
      })
      expect(find(s.byCrm.realtor.partners, 'reseller_001').status).toBe('ACTIVE')
      s = reduce(s, partnerStatusChanged({ crm: 'mortgage', id: 'reseller_001', status: 'ACTIVE', at: AT }))
      expect(find(s.byCrm.mortgage.partners, 'reseller_001')).toMatchObject({
        status: 'ACTIVE',
        suspendedAt: null,
        suspensionReason: null,
      })
      s = reduce(s, partnerStatusChanged({ crm: 'mortgage', id: 'partner_m_3', status: 'ACTIVE', at: AT }))
      expect(find(s.byCrm.mortgage.partners, 'partner_m_3')).toMatchObject({
        status: 'ACTIVE',
        gatewayStatus: 'CONNECTED',
      })
    })

    it('does nothing when the status is the same or the partner is not in that CRM', () => {
      const before = state()
      expect(
        reduce(
          before,
          partnerStatusChanged({ crm: 'mortgage', id: 'reseller_001', status: 'ACTIVE', at: AT }),
        ),
      ).toEqual(before)
      expect(
        reduce(
          before,
          partnerStatusChanged({ crm: 'realtor', id: 'partner_m_1', status: 'SUSPENDED', at: AT }),
        ),
      ).toEqual(before)
    })
  })

  describe('applications', () => {
    const pending = (crm: 'mortgage' | 'realtor' = 'mortgage') =>
      state().byCrm[crm].applications.find((a) => a.status === 'PENDING')!
    const review = () => state().byCrm.mortgage.applications.find((a) => a.status === 'UNDER_REVIEW')!

    it('starts a review of a pending application only, and adds notes', () => {
      const before = state()
      const app = pending()
      let s = reduce(
        before,
        applicationReviewStarted({ crm: 'mortgage', id: app.id, reviewerUserId: 'user_002', at: AT }),
      )
      expect(find(s.byCrm.mortgage.applications, app.id)).toMatchObject({
        status: 'UNDER_REVIEW',
        reviewerUserId: 'user_002',
      })
      s = reduce(
        s,
        applicationReviewStarted({ crm: 'mortgage', id: app.id, reviewerUserId: 'user_001', at: AT }),
      )
      expect(find(s.byCrm.mortgage.applications, app.id).reviewerUserId).toBe('user_002')
      const note = { id: `${app.id}_note_1`, byUserId: 'user_001', at: AT, text: 'Call back.' }
      s = reduce(s, applicationNoteAdded({ crm: 'mortgage', id: app.id, note }))
      expect(find(s.byCrm.mortgage.applications, app.id).notes).toEqual([note])
      expect(reduce(before, applicationNoteAdded({ crm: 'realtor', id: app.id, note }))).toEqual(before)
    })

    it('approves an application: it creates the partner and its package in the same CRM, in one step', () => {
      const before = state()
      const app = review()
      const partner = partnerFor('mortgage', { name: app.companyName, applicationId: app.id })
      const plan = packageFor(partner)
      const s = reduce(
        before,
        applicationApproved({ crm: 'mortgage', id: app.id, partner, plan, byUserId: 'user_001', at: AT }),
      )
      expect(find(s.byCrm.mortgage.applications, app.id)).toMatchObject({
        status: 'APPROVED',
        partnerId: partner.id,
        decidedAt: AT,
        decidedByUserId: 'user_001',
      })
      expect(s.byCrm.mortgage.partners.at(-1)).toMatchObject({ id: partner.id, crm: 'mortgage' })
      expect(s.byCrm.mortgage.plans.at(-1)).toMatchObject({ id: plan.id, resellerId: partner.id })
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
    })

    it('never approves into the other CRM, or a decided application, or a taken name', () => {
      const before = state()
      const app = pending()
      const wrongCrm = partnerFor('realtor', { name: app.companyName })
      expect(
        reduce(
          before,
          applicationApproved({
            crm: 'mortgage',
            id: app.id,
            partner: wrongCrm,
            plan: packageFor(wrongCrm),
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
      const ok = partnerFor('mortgage', { name: app.companyName })
      expect(
        reduce(
          before,
          applicationApproved({
            crm: 'realtor',
            id: app.id,
            partner: ok,
            plan: packageFor(ok),
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
      const approved = before.byCrm.mortgage.applications.find((a) => a.status === 'APPROVED')!
      expect(
        reduce(
          before,
          applicationApproved({
            crm: 'mortgage',
            id: approved.id,
            partner: ok,
            plan: packageFor(ok),
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
      const taken = partnerFor('mortgage', { name: before.byCrm.mortgage.partners[0].name })
      expect(
        reduce(
          before,
          applicationApproved({
            crm: 'mortgage',
            id: app.id,
            partner: taken,
            plan: packageFor(taken),
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
    })

    it('rejects an open application with its reason and creates no partner, and not a decided one', () => {
      const before = state()
      const app = pending()
      const s = reduce(
        before,
        applicationRejected({
          crm: 'mortgage',
          id: app.id,
          reason: 'Not a reseller.',
          byUserId: 'user_002',
          at: AT,
        }),
      )
      expect(find(s.byCrm.mortgage.applications, app.id)).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Not a reseller.',
        partnerId: null,
      })
      expect(s.byCrm.mortgage.partners).toHaveLength(before.byCrm.mortgage.partners.length)
      const rejected = before.byCrm.mortgage.applications.find((a) => a.status === 'REJECTED')!
      expect(
        reduce(
          before,
          applicationRejected({
            crm: 'mortgage',
            id: rejected.id,
            reason: 'Again, please.',
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
      expect(
        reduce(
          before,
          applicationRejected({
            crm: 'realtor',
            id: app.id,
            reason: 'Wrong product.',
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
    })
  })

  describe('sub-tenants', () => {
    it('adds a sub-tenant under an active partner of the same CRM, on a plan it may offer', () => {
      const before = state()
      const s = reduce(
        before,
        subTenantAdded(subFor('mortgage', { partnerId: 'reseller_001', planId: 'mortgage_plan_gold' })),
      )
      expect(s.byCrm.mortgage.subTenants.at(-1)?.name).toBe('Brand New Sub-tenant')
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
      const own = reduce(
        before,
        subTenantAdded(
          subFor('mortgage', { partnerId: 'reseller_001', planId: 'mortgage_plan_summit_gold_plus' }),
        ),
      )
      expect(own.byCrm.mortgage.subTenants).toHaveLength(before.byCrm.mortgage.subTenants.length + 1)
    })

    it('refuses a partner of the other CRM, an inactive or full partner, and a plan the partner may not offer', () => {
      const before = state()
      // A Mortgage partner id on a Realtor sub-tenant (partner_m_1 does not exist in the Realtor CRM).
      expect(
        reduce(
          before,
          subTenantAdded(subFor('realtor', { partnerId: 'partner_m_1', planId: 'realtor_plan_gold' })),
        ),
      ).toEqual(before)
      // Pending and suspended partners.
      expect(
        reduce(
          before,
          subTenantAdded(subFor('mortgage', { partnerId: 'partner_m_3', planId: 'mortgage_plan_gold' })),
        ),
      ).toEqual(before)
      expect(
        reduce(
          before,
          subTenantAdded(subFor('mortgage', { partnerId: 'partner_m_4', planId: 'mortgage_plan_gold' })),
        ),
      ).toEqual(before)
      // Another partner's package, and a plan of the other CRM.
      expect(
        reduce(
          before,
          subTenantAdded(
            subFor('mortgage', { partnerId: 'reseller_001', planId: 'mortgage_plan_atlas_starter' }),
          ),
        ),
      ).toEqual(before)
      expect(
        reduce(
          before,
          subTenantAdded(subFor('mortgage', { partnerId: 'reseller_001', planId: 'realtor_plan_gold' })),
        ),
      ).toEqual(before)
      // A partner at its limit.
      let full = reduce(
        before,
        partnerUpdated({ crm: 'mortgage', id: 'partner_m_2', changes: { maxSubTenants: 2 }, at: AT }),
      )
      full = reduce(
        full,
        subTenantAdded(subFor('mortgage', { partnerId: 'partner_m_2', planId: 'mortgage_plan_gold' })),
      )
      expect(full.byCrm.mortgage.subTenants).toHaveLength(before.byCrm.mortgage.subTenants.length)
    })

    it('refuses a name another sub-tenant of the CRM has, but allows one only the other CRM has', () => {
      const before = state()
      const existing = before.byCrm.mortgage.subTenants[0]
      expect(
        reduce(
          before,
          subTenantAdded(
            subFor('mortgage', {
              partnerId: 'reseller_001',
              planId: 'mortgage_plan_gold',
              name: existing.name.toUpperCase(),
            }),
          ),
        ),
      ).toEqual(before)
      const s = reduce(
        before,
        subTenantAdded(
          subFor('realtor', { partnerId: 'reseller_001', planId: 'realtor_plan_gold', name: existing.name }),
        ),
      )
      expect(s.byCrm.realtor.subTenants.some((x) => x.name === existing.name)).toBe(true)
    })

    it('edits a sub-tenant, and refuses a plan its partner may not offer', () => {
      const before = state()
      const s = reduce(
        before,
        subTenantUpdated({
          crm: 'mortgage',
          id: 'sub_m_1',
          changes: { contactName: 'New Person', planId: 'mortgage_plan_gold' },
          at: AT,
        }),
      )
      expect(find(s.byCrm.mortgage.subTenants, 'sub_m_1')).toMatchObject({
        contactName: 'New Person',
        planId: 'mortgage_plan_gold',
      })
      expect(
        reduce(
          before,
          subTenantUpdated({
            crm: 'mortgage',
            id: 'sub_m_1',
            changes: { planId: 'mortgage_plan_atlas_starter' },
            at: AT,
          }),
        ),
      ).toEqual(before)
      expect(
        reduce(
          before,
          subTenantUpdated({ crm: 'realtor', id: 'sub_m_1', changes: { contactName: 'Hijack' }, at: AT }),
        ),
      ).toEqual(before)
    })

    it('suspends with a reason, reactivates, activates a trial and cancels', () => {
      let s = reduce(
        state(),
        subTenantStatusChanged({
          crm: 'mortgage',
          id: 'sub_m_1',
          status: 'SUSPENDED',
          reason: 'PAYMENT_FAILED',
          at: AT,
        }),
      )
      expect(find(s.byCrm.mortgage.subTenants, 'sub_m_1')).toMatchObject({
        status: 'SUSPENDED',
        suspendedAt: AT,
        suspensionReason: 'PAYMENT_FAILED',
      })
      s = reduce(s, subTenantStatusChanged({ crm: 'mortgage', id: 'sub_m_1', status: 'ACTIVE', at: AT }))
      expect(find(s.byCrm.mortgage.subTenants, 'sub_m_1')).toMatchObject({
        status: 'ACTIVE',
        suspendedAt: null,
      })
      s = reduce(s, subTenantStatusChanged({ crm: 'mortgage', id: 'sub_m_2', status: 'ACTIVE', at: AT }))
      expect(find(s.byCrm.mortgage.subTenants, 'sub_m_2')).toMatchObject({
        status: 'ACTIVE',
        trialEndsAt: null,
      })
      s = reduce(s, subTenantStatusChanged({ crm: 'mortgage', id: 'sub_m_3', status: 'CANCELLED', at: AT }))
      expect(find(s.byCrm.mortgage.subTenants, 'sub_m_3')).toMatchObject({
        status: 'CANCELLED',
        cancelledAt: AT,
      })
    })

    it('does not touch the same account’s sub-tenant record in the other CRM', () => {
      const s = reduce(
        state(),
        subTenantStatusChanged({
          crm: 'mortgage',
          id: 'tenant_004',
          status: 'SUSPENDED',
          reason: 'PAYMENT_FAILED',
          at: AT,
        }),
      )
      expect(find(s.byCrm.mortgage.subTenants, 'tenant_004').status).toBe('SUSPENDED')
      expect(find(s.byCrm.realtor.subTenants, 'tenant_004').status).toBe('ACTIVE')
    })
  })

  describe('plans', () => {
    it('adds a plan to its own CRM only, and a package becomes its partner’s package when it has none', () => {
      const before = state()
      const tier = before.byCrm.realtor.plans.find((p) => p.resellerId === null)!
      const s = reduce(before, planAdded({ ...tier, id: 'realtor_plan_new', name: 'New Tier' }))
      expect(s.byCrm.realtor.plans.at(-1)?.id).toBe('realtor_plan_new')
      expect(s.byCrm.mortgage).toEqual(before.byCrm.mortgage)
      // Prairie (reseller_003) has no package in the Realtor CRM.
      expect(find(before.byCrm.realtor.partners, 'reseller_003').planId).toBeNull()
      const pkg = reduce(
        before,
        planAdded({
          ...tier,
          id: 'realtor_plan_prairie',
          name: 'Prairie Package',
          resellerId: 'reseller_003',
        }),
      )
      expect(find(pkg.byCrm.realtor.partners, 'reseller_003').planId).toBe('realtor_plan_prairie')
    })

    it('refuses a package of a partner the CRM does not have, and a taken name or id', () => {
      const before = state()
      const tier = before.byCrm.realtor.plans.find((p) => p.resellerId === null)!
      expect(
        reduce(before, planAdded({ ...tier, id: 'realtor_plan_x', name: 'X', resellerId: 'partner_m_1' })),
      ).toEqual(before)
      expect(
        reduce(before, planAdded({ ...tier, id: 'realtor_plan_x', name: tier.name.toUpperCase() })),
      ).toEqual(before)
      expect(reduce(before, planAdded({ ...tier, name: 'Another Name' }))).toEqual(before)
    })

    it('edits and switches a plan, in its own CRM only', () => {
      const before = state()
      const id = 'mortgage_plan_cornerstone_standard'
      let s = reduce(before, planUpdated({ crm: 'mortgage', id, changes: { priceMonthly: 399 }, at: AT }))
      expect(find(s.byCrm.mortgage.plans, id)).toMatchObject({ priceMonthly: 399, updatedAt: AT })
      s = reduce(s, planStatusChanged({ crm: 'mortgage', id, status: 'INACTIVE', at: AT }))
      expect(find(s.byCrm.mortgage.plans, id).status).toBe('INACTIVE')
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
      expect(
        reduce(before, planUpdated({ crm: 'realtor', id, changes: { priceMonthly: 1 }, at: AT })),
      ).toEqual(before)
    })
  })

  describe('revenue', () => {
    it('marks a held or failed record as settled, in its own CRM only', () => {
      const before = state()
      const held = before.byCrm.mortgage.revenue.find((r) => r.payoutStatus === 'PENDING')!
      const s = reduce(before, revenueSettled({ crm: 'mortgage', id: held.id, at: AT }))
      expect(find(s.byCrm.mortgage.revenue, held.id)).toMatchObject({
        payoutStatus: 'SETTLED',
        settledAt: AT,
      })
      expect(reduce(before, revenueSettled({ crm: 'realtor', id: held.id, at: AT }))).toEqual(before)
      const settled = before.byCrm.mortgage.revenue.find((r) => r.payoutStatus === 'SETTLED')!
      expect(reduce(before, revenueSettled({ crm: 'mortgage', id: settled.id, at: AT }))).toEqual(before)
    })

    it('does not change a record’s amounts when it is settled', () => {
      const before = state()
      const failed = before.byCrm.mortgage.revenue.find((r) => r.payoutStatus === 'FAILED')!
      const s = reduce(before, revenueSettled({ crm: 'mortgage', id: failed.id, at: AT }))
      const after = find(s.byCrm.mortgage.revenue, failed.id)
      expect([after.grossAmount, after.platformAmount, after.partnerAmount]).toEqual([
        failed.grossAmount,
        failed.platformAmount,
        failed.partnerAmount,
      ])
    })
  })
})
