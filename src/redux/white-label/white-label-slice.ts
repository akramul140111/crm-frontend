import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { TenantStatus } from '@/mocks/tenant-management/types'
import { initialCrmWhiteLabelData, type CrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import type { Partner, PartnerReviewNote, PartnerStatus, SubTenant } from '@/mocks/white-label/types'
import type { PlanChanges } from '@/redux/commercial/commercial-slice'

/**
 * Sample data of the White Label Partners pages, kept per CRM. Every action names the CRM, so a change can only
 * reach that product's partners, applications, sub-tenants, plans and revenue records. A sub-tenant can only be
 * added under a partner of the same CRM, on a plan of the same CRM that the partner may offer. Approving an
 * application creates its partner, and the partner's default plan package, in the same step and in the same CRM.
 * Everything is in memory for the tab: nothing is sent to a server and no payout is made.
 */
export interface WhiteLabelState {
  byCrm: Record<CrmModule, CrmWhiteLabelData>
}

export const makeInitialWhiteLabelState = (): WhiteLabelState => ({
  byCrm: { mortgage: initialCrmWhiteLabelData('mortgage'), realtor: initialCrmWhiteLabelData('realtor') },
})

interface Stamp {
  at: string
}

/** What the partner form can change. */
export type PartnerChanges = Partial<
  Pick<
    Partner,
    | 'name'
    | 'legalName'
    | 'contactName'
    | 'contactEmail'
    | 'contactPhone'
    | 'billingEmail'
    | 'supportEmail'
    | 'platformSharePercent'
    | 'maxSubTenants'
  >
>

/** What the sub-tenant form can change. */
export type SubTenantChanges = Partial<
  Pick<SubTenant, 'name' | 'contactName' | 'contactEmail' | 'contactPhone' | 'headquarters' | 'planId'>
>

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const OPEN = ['PENDING', 'UNDER_REVIEW']

/** Whether a partner may offer a plan: a platform tier of its CRM, or its own package. */
const mayOffer = (plans: readonly Plan[], partnerId: string, planId: string) =>
  plans.some((p) => p.id === planId && (p.resellerId === null || p.resellerId === partnerId))

/** Adds a partner and its default package to one CRM, unless the name or an id is taken there. */
function provision(data: CrmWhiteLabelData, partner: Partner, plan: Plan | null): boolean {
  if (data.partners.some((p) => p.id === partner.id || sameName(p.name, partner.name))) return false
  if (plan) {
    if (plan.crm !== partner.crm || plan.resellerId !== partner.id) return false
    if (data.plans.some((p) => p.id === plan.id)) return false
  }
  data.partners.push(partner)
  if (plan) data.plans.push(plan)
  return true
}

export const whiteLabelSlice = createSlice({
  name: 'whiteLabel',
  initialState: makeInitialWhiteLabelState,
  reducers: {
    // ---- Partners ----
    /** Provisions a partner of its own CRM with its default package. */
    partnerProvisioned: (state, action: PayloadAction<{ partner: Partner; plan: Plan | null }>) => {
      const { partner, plan } = action.payload
      provision(state.byCrm[partner.crm], partner, plan)
    },
    partnerUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: PartnerChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const partners = state.byCrm[crm].partners
      const partner = partners.find((p) => p.id === id)
      if (!partner) return
      if (changes.name && partners.some((p) => p.id !== id && sameName(p.name, changes.name as string)))
        return
      Object.assign(partner, changes, { updatedAt: at })
    },
    /** Activates a pending partner, suspends an active one (with a reason), or reactivates a suspended one. */
    partnerStatusChanged: (
      state,
      action: PayloadAction<
        { crm: CrmModule; id: string; status: PartnerStatus; reason?: string | null } & Stamp
      >,
    ) => {
      const { crm, id, status, reason, at } = action.payload
      const partner = state.byCrm[crm].partners.find((p) => p.id === id)
      if (!partner || partner.status === status) return
      partner.status = status
      partner.updatedAt = at
      if (status === 'SUSPENDED') {
        partner.suspendedAt = at
        partner.suspensionReason = reason ?? null
      } else {
        partner.suspendedAt = null
        partner.suspensionReason = null
        if (status === 'ACTIVE') {
          partner.gatewayStatus = 'CONNECTED'
          // The first activation is the day the partner went live; a reactivation keeps it.
          if (!partner.activatedAt) partner.activatedAt = at
        }
      }
    },

    // ---- Applications ----
    applicationReviewStarted: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; reviewerUserId: string } & Stamp>,
    ) => {
      const { crm, id, reviewerUserId, at } = action.payload
      const application = state.byCrm[crm].applications.find((a) => a.id === id)
      if (!application || application.status !== 'PENDING') return
      Object.assign(application, { status: 'UNDER_REVIEW', reviewerUserId, updatedAt: at })
    },
    applicationNoteAdded: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; note: PartnerReviewNote }>,
    ) => {
      const { crm, id, note } = action.payload
      const application = state.byCrm[crm].applications.find((a) => a.id === id)
      if (!application) return
      application.notes.push(note)
      application.updatedAt = note.at
    },
    /**
     * Approves an open application and creates its partner and the partner's default package in the same CRM.
     * Nothing happens when the application is not open, the partner or package is not of this CRM, or the CRM
     * already has a partner with that name.
     */
    applicationApproved: (
      state,
      action: PayloadAction<
        { crm: CrmModule; id: string; partner: Partner; plan: Plan; byUserId: string } & Stamp
      >,
    ) => {
      const { crm, id, partner, plan, byUserId, at } = action.payload
      const data = state.byCrm[crm]
      const application = data.applications.find((a) => a.id === id)
      if (!application || !OPEN.includes(application.status) || partner.crm !== crm) return
      if (!provision(data, partner, plan)) return
      Object.assign(application, {
        status: 'APPROVED',
        reviewerUserId: application.reviewerUserId ?? byUserId,
        decidedAt: at,
        decidedByUserId: byUserId,
        rejectionReason: null,
        partnerId: partner.id,
        updatedAt: at,
      })
    },
    applicationRejected: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; reason: string; byUserId: string } & Stamp>,
    ) => {
      const { crm, id, reason, byUserId, at } = action.payload
      const application = state.byCrm[crm].applications.find((a) => a.id === id)
      if (!application || !OPEN.includes(application.status)) return
      Object.assign(application, {
        status: 'REJECTED',
        reviewerUserId: application.reviewerUserId ?? byUserId,
        decidedAt: at,
        decidedByUserId: byUserId,
        rejectionReason: reason,
        updatedAt: at,
      })
    },

    // ---- Sub-tenants ----
    /**
     * Adds a sub-tenant under a partner of the same CRM. Nothing happens when the partner is not an active
     * partner of this CRM, is at its limit of sub-tenants, the plan is not one the partner may offer in this
     * CRM, or the CRM already has a sub-tenant with that name.
     */
    subTenantAdded: (state, action: PayloadAction<SubTenant>) => {
      const sub = action.payload
      const data = state.byCrm[sub.crm]
      const partner = data.partners.find((p) => p.id === sub.partnerId)
      if (!partner || partner.status !== 'ACTIVE') return
      if (data.subTenants.filter((s) => s.partnerId === partner.id).length >= partner.maxSubTenants) return
      if (!mayOffer(data.plans, partner.id, sub.planId)) return
      if (data.subTenants.some((s) => s.id === sub.id || sameName(s.name, sub.name))) return
      data.subTenants.push(sub)
    },
    subTenantUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: SubTenantChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const data = state.byCrm[crm]
      const sub = data.subTenants.find((s) => s.id === id)
      if (!sub) return
      if (
        changes.name &&
        data.subTenants.some((s) => s.id !== id && sameName(s.name, changes.name as string))
      ) {
        return
      }
      if (changes.planId && !mayOffer(data.plans, sub.partnerId, changes.planId)) return
      Object.assign(sub, changes, { updatedAt: at })
    },
    subTenantStatusChanged: (
      state,
      action: PayloadAction<
        { crm: CrmModule; id: string; status: TenantStatus; reason?: string | null } & Stamp
      >,
    ) => {
      const { crm, id, status, reason, at } = action.payload
      const sub = state.byCrm[crm].subTenants.find((s) => s.id === id)
      if (!sub || sub.status === status) return
      sub.status = status
      sub.updatedAt = at
      sub.suspendedAt = status === 'SUSPENDED' ? at : null
      sub.suspensionReason = status === 'SUSPENDED' ? (reason ?? null) : null
      sub.cancelledAt = status === 'CANCELLED' ? at : null
      if (status === 'ACTIVE') sub.trialEndsAt = null
    },

    // ---- Plans ----
    /** Adds a plan to its own CRM. A package must belong to a partner of the same CRM, and becomes that partner's package if it has none. */
    planAdded: (state, action: PayloadAction<Plan>) => {
      const plan = action.payload
      const data = state.byCrm[plan.crm]
      if (data.plans.some((p) => p.id === plan.id || sameName(p.name, plan.name))) return
      if (plan.resellerId) {
        const partner = data.partners.find((p) => p.id === plan.resellerId)
        if (!partner) return
        if (!partner.planId) partner.planId = plan.id
      }
      data.plans.push(plan)
    },
    planUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: PlanChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const plans = state.byCrm[crm].plans
      const plan = plans.find((p) => p.id === id)
      if (!plan) return
      if (changes.name && plans.some((p) => p.id !== id && sameName(p.name, changes.name as string))) return
      Object.assign(plan, changes, { updatedAt: at })
    },
    planStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: Plan['status'] } & Stamp>,
    ) => {
      const { crm, id, status, at } = action.payload
      const plan = state.byCrm[crm].plans.find((p) => p.id === id)
      if (plan) Object.assign(plan, { status, updatedAt: at })
    },

    // ---- Revenue ----
    /** Marks a held or failed share as settled. It records the settlement here only: no payout is made. */
    revenueSettled: (state, action: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at } = action.payload
      const record = state.byCrm[crm].revenue.find((r) => r.id === id)
      if (!record || record.payoutStatus === 'SETTLED') return
      Object.assign(record, { payoutStatus: 'SETTLED', settledAt: at })
    },
  },
})

export const {
  partnerProvisioned,
  partnerUpdated,
  partnerStatusChanged,
  applicationReviewStarted,
  applicationNoteAdded,
  applicationApproved,
  applicationRejected,
  subTenantAdded,
  subTenantUpdated,
  subTenantStatusChanged,
  planAdded,
  planUpdated,
  planStatusChanged,
  revenueSettled,
} = whiteLabelSlice.actions
export const whiteLabelReducer = whiteLabelSlice.reducer

type WithWhiteLabel = { whiteLabel: WhiteLabelState }
export const selectPartners = (state: WithWhiteLabel, crm: CrmModule) => state.whiteLabel.byCrm[crm].partners
export const selectPartnerApplications = (state: WithWhiteLabel, crm: CrmModule) =>
  state.whiteLabel.byCrm[crm].applications
export const selectSubTenants = (state: WithWhiteLabel, crm: CrmModule) =>
  state.whiteLabel.byCrm[crm].subTenants
export const selectPartnerPlans = (state: WithWhiteLabel, crm: CrmModule) => state.whiteLabel.byCrm[crm].plans
export const selectRevenue = (state: WithWhiteLabel, crm: CrmModule) => state.whiteLabel.byCrm[crm].revenue
