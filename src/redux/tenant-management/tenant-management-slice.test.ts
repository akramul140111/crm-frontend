import { describe, expect, it } from 'vitest'
import type { Tenant } from '@/mocks/tenant-management/types'
import {
  applicationApproved,
  applicationNoteAdded,
  applicationRejected,
  applicationReviewStarted,
  makeInitialTenantManagementState,
  selectApplications,
  selectTenants,
  tenantAdded,
  tenantManagementReducer,
  tenantPlanChanged,
  tenantStatusChanged,
  tenantUpdated,
} from '@/redux/tenant-management/tenant-management-slice'

const AT = '2026-10-20T16:00:00Z'
const state = () => makeInitialTenantManagementState()
const wrap = (tenantManagement: ReturnType<typeof state>) => ({ tenantManagement })
const tenantFor = (crm: 'mortgage' | 'realtor', changes: Partial<Tenant> = {}): Tenant => ({
  ...state().byCrm[crm].tenants[0],
  id: `tenant_${crm[0]}_1`,
  crm,
  name: 'Brand New Company',
  slug: 'brandnew',
  status: 'TRIAL',
  ...changes,
})

describe('the tenant management slice', () => {
  it('starts with each CRM’s own tenants and applications, as copies', () => {
    const s = state()
    for (const crm of ['mortgage', 'realtor'] as const) {
      expect(selectTenants(wrap(s), crm).every((t) => t.crm === crm)).toBe(true)
      expect(selectApplications(wrap(s), crm).every((a) => a.crm === crm)).toBe(true)
    }
    expect(selectTenants(wrap(s), 'mortgage')).not.toBe(selectTenants(wrap(state()), 'mortgage'))
  })

  describe('tenants', () => {
    it('adds a tenant to its own CRM only', () => {
      const before = state()
      const s = tenantManagementReducer(before, tenantAdded(tenantFor('realtor')))
      expect(s.byCrm.realtor.tenants.at(-1)?.name).toBe('Brand New Company')
      expect(s.byCrm.mortgage).toEqual(before.byCrm.mortgage)
    })

    it('refuses a tenant whose id or name (in other letters) the CRM has', () => {
      const before = state()
      const existing = before.byCrm.mortgage.tenants[0]
      expect(
        tenantManagementReducer(before, tenantAdded(tenantFor('mortgage', { id: existing.id }))),
      ).toEqual(before)
      expect(
        tenantManagementReducer(
          before,
          tenantAdded(tenantFor('mortgage', { name: existing.name.toUpperCase() })),
        ),
      ).toEqual(before)
    })

    it('allows a name that only the other CRM has', () => {
      const before = state()
      const name = before.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')!.name
      const s = tenantManagementReducer(before, tenantAdded(tenantFor('realtor', { name })))
      expect(s.byCrm.realtor.tenants.some((t) => t.name === name)).toBe(true)
    })

    it('edits a tenant in its own CRM, and not through the other one', () => {
      const before = state()
      const s = tenantManagementReducer(
        before,
        tenantUpdated({ crm: 'mortgage', id: 'tenant_001', changes: { contactName: 'New Person' }, at: AT }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')).toMatchObject({
        contactName: 'New Person',
        updatedAt: AT,
      })
      const wrong = tenantManagementReducer(
        before,
        tenantUpdated({ crm: 'realtor', id: 'tenant_001', changes: { contactName: 'Hijack' }, at: AT }),
      )
      expect(wrong).toEqual(before)
    })

    it('refuses a rename to another tenant’s name', () => {
      const before = state()
      const other = before.byCrm.mortgage.tenants[1].name
      const s = tenantManagementReducer(
        before,
        tenantUpdated({ crm: 'mortgage', id: 'tenant_001', changes: { name: other.toLowerCase() }, at: AT }),
      )
      expect(s).toEqual(before)
    })

    it('does not touch the same account’s record in the other CRM', () => {
      const before = state()
      const s = tenantManagementReducer(
        before,
        tenantStatusChanged({
          crm: 'mortgage',
          id: 'tenant_004',
          status: 'SUSPENDED',
          reason: 'PAYMENT_FAILED',
          at: AT,
        }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_004')?.status).toBe('SUSPENDED')
      expect(s.byCrm.realtor.tenants.find((t) => t.id === 'tenant_004')?.status).toBe('ACTIVE')
    })

    it('suspends with a reason, and reactivating clears it', () => {
      let s = tenantManagementReducer(
        state(),
        tenantStatusChanged({
          crm: 'mortgage',
          id: 'tenant_001',
          status: 'SUSPENDED',
          reason: 'COMPLIANCE_REVIEW',
          at: AT,
        }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')).toMatchObject({
        status: 'SUSPENDED',
        suspendedAt: AT,
        suspensionReason: 'COMPLIANCE_REVIEW',
      })
      s = tenantManagementReducer(
        s,
        tenantStatusChanged({ crm: 'mortgage', id: 'tenant_001', status: 'ACTIVE', at: AT }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')).toMatchObject({
        status: 'ACTIVE',
        suspendedAt: null,
        suspensionReason: null,
      })
    })

    it('activates a trial, which ends the trial', () => {
      const s = tenantManagementReducer(
        state(),
        tenantStatusChanged({ crm: 'mortgage', id: 'tenant_010', status: 'ACTIVE', at: AT }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_010')).toMatchObject({
        status: 'ACTIVE',
        trialEndsAt: null,
      })
    })

    it('cancels a tenant, keeps its record, and can reactivate it', () => {
      let s = tenantManagementReducer(
        state(),
        tenantStatusChanged({ crm: 'mortgage', id: 'tenant_001', status: 'CANCELLED', at: AT }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')).toMatchObject({
        status: 'CANCELLED',
        cancelledAt: AT,
      })
      s = tenantManagementReducer(
        s,
        tenantStatusChanged({ crm: 'mortgage', id: 'tenant_001', status: 'ACTIVE', at: AT }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')).toMatchObject({
        status: 'ACTIVE',
        cancelledAt: null,
      })
    })

    it('does nothing when the status is the same, or the tenant is not in that CRM', () => {
      const before = state()
      expect(
        tenantManagementReducer(
          before,
          tenantStatusChanged({ crm: 'mortgage', id: 'tenant_001', status: 'ACTIVE', at: AT }),
        ),
      ).toEqual(before)
      expect(
        tenantManagementReducer(
          before,
          tenantStatusChanged({ crm: 'realtor', id: 'tenant_001', status: 'CANCELLED', at: AT }),
        ),
      ).toEqual(before)
    })

    it('changes the plan, the seats and the read-only features', () => {
      const s = tenantManagementReducer(
        state(),
        tenantPlanChanged({
          crm: 'mortgage',
          id: 'tenant_001',
          change: {
            planId: 'mortgage_plan_gold',
            seatLimit: 15,
            downgradedFromPlanId: 'mortgage_plan_platinum',
            readOnlyFeatures: ['E-signature'],
          },
          at: AT,
        }),
      )
      expect(s.byCrm.mortgage.tenants.find((t) => t.id === 'tenant_001')).toMatchObject({
        planId: 'mortgage_plan_gold',
        seatLimit: 15,
        downgradedFromPlanId: 'mortgage_plan_platinum',
        readOnlyFeatures: ['E-signature'],
      })
    })
  })

  describe('applications', () => {
    const pending = () => state().byCrm.mortgage.applications.find((a) => a.status === 'PENDING')!
    const review = () => state().byCrm.mortgage.applications.find((a) => a.status === 'UNDER_REVIEW')!

    it('starts a review of a pending application only', () => {
      const before = state()
      const app = pending()
      const s = tenantManagementReducer(
        before,
        applicationReviewStarted({ crm: 'mortgage', id: app.id, reviewerUserId: 'user_002', at: AT }),
      )
      expect(s.byCrm.mortgage.applications.find((a) => a.id === app.id)).toMatchObject({
        status: 'UNDER_REVIEW',
        reviewerUserId: 'user_002',
      })
      const again = tenantManagementReducer(
        s,
        applicationReviewStarted({ crm: 'mortgage', id: app.id, reviewerUserId: 'user_001', at: AT }),
      )
      expect(again.byCrm.mortgage.applications.find((a) => a.id === app.id)?.reviewerUserId).toBe('user_002')
      const decided = before.byCrm.mortgage.applications.find((a) => a.status === 'APPROVED')!
      expect(
        tenantManagementReducer(
          before,
          applicationReviewStarted({ crm: 'mortgage', id: decided.id, reviewerUserId: 'user_001', at: AT }),
        ),
      ).toEqual(before)
    })

    it('adds a note to an application of its own CRM', () => {
      const before = state()
      const app = pending()
      const note = { id: `${app.id}_note_1`, byUserId: 'user_001', at: AT, text: 'Call back on Monday.' }
      const s = tenantManagementReducer(before, applicationNoteAdded({ crm: 'mortgage', id: app.id, note }))
      expect(s.byCrm.mortgage.applications.find((a) => a.id === app.id)?.notes).toEqual([note])
      const wrong = tenantManagementReducer(
        before,
        applicationNoteAdded({ crm: 'realtor', id: app.id, note }),
      )
      expect(wrong).toEqual(before)
    })

    it('approves an application: it creates the tenant in the same CRM, in the same step', () => {
      const before = state()
      const app = review()
      const tenant = tenantFor('mortgage', { id: 'tenant_m_1', name: app.companyName, applicationId: app.id })
      const s = tenantManagementReducer(
        before,
        applicationApproved({ crm: 'mortgage', id: app.id, tenant, byUserId: 'user_001', at: AT }),
      )
      expect(s.byCrm.mortgage.applications.find((a) => a.id === app.id)).toMatchObject({
        status: 'APPROVED',
        tenantId: 'tenant_m_1',
        decidedAt: AT,
        decidedByUserId: 'user_001',
      })
      expect(s.byCrm.mortgage.tenants.at(-1)).toMatchObject({ id: 'tenant_m_1', crm: 'mortgage' })
      // Nothing reached the Realtor CRM.
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
    })

    it('never approves into the other CRM, and ignores a tenant of the wrong CRM', () => {
      const before = state()
      const app = pending()
      const wrongCrm = tenantFor('realtor', { id: 'tenant_r_1', name: app.companyName })
      expect(
        tenantManagementReducer(
          before,
          applicationApproved({
            crm: 'mortgage',
            id: app.id,
            tenant: wrongCrm,
            byUserId: 'user_001',
            at: AT,
          }),
        ),
      ).toEqual(before)
      const ok = tenantFor('mortgage', { id: 'tenant_m_1', name: app.companyName })
      expect(
        tenantManagementReducer(
          before,
          applicationApproved({ crm: 'realtor', id: app.id, tenant: ok, byUserId: 'user_001', at: AT }),
        ),
      ).toEqual(before)
    })

    it('does not approve a decided application, or one whose tenant name or id is taken', () => {
      const before = state()
      const approved = before.byCrm.mortgage.applications.find((a) => a.status === 'APPROVED')!
      const tenant = tenantFor('mortgage', { id: 'tenant_m_1', name: 'Another Name' })
      expect(
        tenantManagementReducer(
          before,
          applicationApproved({ crm: 'mortgage', id: approved.id, tenant, byUserId: 'user_001', at: AT }),
        ),
      ).toEqual(before)
      const app = pending()
      const taken = tenantFor('mortgage', { id: 'tenant_m_1', name: before.byCrm.mortgage.tenants[0].name })
      expect(
        tenantManagementReducer(
          before,
          applicationApproved({ crm: 'mortgage', id: app.id, tenant: taken, byUserId: 'user_001', at: AT }),
        ),
      ).toEqual(before)
      const sameId = tenantFor('mortgage', { id: before.byCrm.mortgage.tenants[0].id, name: 'Fresh Name' })
      expect(
        tenantManagementReducer(
          before,
          applicationApproved({ crm: 'mortgage', id: app.id, tenant: sameId, byUserId: 'user_001', at: AT }),
        ),
      ).toEqual(before)
    })

    it('rejects an open application with its reason, and creates no tenant', () => {
      const before = state()
      const app = pending()
      const s = tenantManagementReducer(
        before,
        applicationRejected({
          crm: 'mortgage',
          id: app.id,
          reason: 'Not a lender.',
          byUserId: 'user_002',
          at: AT,
        }),
      )
      expect(s.byCrm.mortgage.applications.find((a) => a.id === app.id)).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Not a lender.',
        decidedByUserId: 'user_002',
        reviewerUserId: 'user_002',
        tenantId: null,
      })
      expect(s.byCrm.mortgage.tenants).toHaveLength(before.byCrm.mortgage.tenants.length)
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
    })

    it('does not reject a decided application, or one through the other CRM', () => {
      const before = state()
      const rejected = before.byCrm.mortgage.applications.find((a) => a.status === 'REJECTED')!
      expect(
        tenantManagementReducer(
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
      const app = pending()
      expect(
        tenantManagementReducer(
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
})
