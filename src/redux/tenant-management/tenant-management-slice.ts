import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmTenantData, type CrmTenantData } from '@/mocks/tenant-management/by-crm'
import type { ReviewNote, Tenant, TenantApplication, TenantStatus } from '@/mocks/tenant-management/types'

/**
 * Sample data of the Tenants pages, kept per CRM. Every action names the CRM, so a change can only reach that
 * product's tenants and applications. Approving an application creates its tenant in the same CRM, in the same
 * step, so the two can never disagree. Everything is in memory for the tab: nothing is sent to a server.
 */
export interface TenantManagementState {
  byCrm: Record<CrmModule, CrmTenantData>
}

export const makeInitialTenantManagementState = (): TenantManagementState => ({
  byCrm: { mortgage: initialCrmTenantData('mortgage'), realtor: initialCrmTenantData('realtor') },
})

interface Stamp {
  at: string
}

/** What the tenant form can change. */
export type TenantChanges = Partial<
  Pick<
    Tenant,
    | 'name'
    | 'slug'
    | 'contactName'
    | 'contactEmail'
    | 'contactPhone'
    | 'businessType'
    | 'headquarters'
    | 'timezone'
    | 'primaryDomain'
  >
>

/** What moving a tenant to another plan changes. */
export interface PlanChange {
  planId: string
  seatLimit: number
  downgradedFromPlanId: string | null
  readOnlyFeatures: string[]
}

/** The statuses an application can still be decided from. */
const OPEN = ['PENDING', 'UNDER_REVIEW'] as const
const isOpen = (application: TenantApplication) => (OPEN as readonly string[]).includes(application.status)

export const tenantManagementSlice = createSlice({
  name: 'tenantManagement',
  initialState: makeInitialTenantManagementState,
  reducers: {
    // ---- Tenants ----
    /** Adds a tenant to its own CRM, unless its id or name is taken there. */
    tenantAdded: (state, action: PayloadAction<Tenant>) => {
      const tenant = action.payload
      const { tenants } = state.byCrm[tenant.crm]
      if (tenants.some((t) => t.id === tenant.id || t.name.toLowerCase() === tenant.name.toLowerCase()))
        return
      tenants.push(tenant)
    },
    tenantUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: TenantChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const tenants = state.byCrm[crm].tenants
      const tenant = tenants.find((t) => t.id === id)
      if (!tenant) return
      if (
        changes.name &&
        tenants.some((t) => t.id !== id && t.name.toLowerCase() === changes.name?.toLowerCase())
      ) {
        return
      }
      Object.assign(tenant, changes, { updatedAt: at })
    },
    /**
     * Changes the status of a tenant: suspend (with a reason), cancel, or back to active. Moving to active
     * clears the suspension and the trial; a cancelled tenant keeps its record.
     */
    tenantStatusChanged: (
      state,
      action: PayloadAction<
        { crm: CrmModule; id: string; status: TenantStatus; reason?: string | null } & Stamp
      >,
    ) => {
      const { crm, id, status, reason, at } = action.payload
      const tenant = state.byCrm[crm].tenants.find((t) => t.id === id)
      if (!tenant || tenant.status === status) return
      tenant.status = status
      tenant.updatedAt = at
      if (status === 'SUSPENDED') {
        tenant.suspendedAt = at
        tenant.suspensionReason = reason ?? null
      } else {
        tenant.suspendedAt = null
        tenant.suspensionReason = null
      }
      if (status === 'CANCELLED') tenant.cancelledAt = at
      else tenant.cancelledAt = null
      if (status === 'ACTIVE') tenant.trialEndsAt = null
    },
    tenantPlanChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; change: PlanChange } & Stamp>,
    ) => {
      const { crm, id, change, at } = action.payload
      const tenant = state.byCrm[crm].tenants.find((t) => t.id === id)
      if (tenant) Object.assign(tenant, change, { updatedAt: at })
    },

    // ---- Applications ----
    /** Assigns a reviewer and moves a pending application under review. */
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
      action: PayloadAction<{ crm: CrmModule; id: string; note: ReviewNote }>,
    ) => {
      const { crm, id, note } = action.payload
      const application = state.byCrm[crm].applications.find((a) => a.id === id)
      if (!application) return
      application.notes.push(note)
      application.updatedAt = note.at
    },
    /**
     * Approves an open application and creates its tenant in the same CRM. Nothing happens when the
     * application is not open, the tenant is not of this CRM, or the CRM already has a tenant with that name.
     */
    applicationApproved: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; tenant: Tenant; byUserId: string } & Stamp>,
    ) => {
      const { crm, id, tenant, byUserId, at } = action.payload
      const data = state.byCrm[crm]
      const application = data.applications.find((a) => a.id === id)
      if (!application || !isOpen(application) || tenant.crm !== crm) return
      if (
        data.tenants.some((t) => t.id === tenant.id || t.name.toLowerCase() === tenant.name.toLowerCase())
      ) {
        return
      }
      data.tenants.push(tenant)
      Object.assign(application, {
        status: 'APPROVED',
        reviewerUserId: application.reviewerUserId ?? byUserId,
        decidedAt: at,
        decidedByUserId: byUserId,
        rejectionReason: null,
        tenantId: tenant.id,
        updatedAt: at,
      })
    },
    applicationRejected: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; reason: string; byUserId: string } & Stamp>,
    ) => {
      const { crm, id, reason, byUserId, at } = action.payload
      const application = state.byCrm[crm].applications.find((a) => a.id === id)
      if (!application || !isOpen(application)) return
      Object.assign(application, {
        status: 'REJECTED',
        reviewerUserId: application.reviewerUserId ?? byUserId,
        decidedAt: at,
        decidedByUserId: byUserId,
        rejectionReason: reason,
        updatedAt: at,
      })
    },
  },
})

export const {
  tenantAdded,
  tenantUpdated,
  tenantStatusChanged,
  tenantPlanChanged,
  applicationReviewStarted,
  applicationNoteAdded,
  applicationApproved,
  applicationRejected,
} = tenantManagementSlice.actions
export const tenantManagementReducer = tenantManagementSlice.reducer

type WithTenantManagement = { tenantManagement: TenantManagementState }
export const selectTenants = (state: WithTenantManagement, crm: CrmModule) =>
  state.tenantManagement.byCrm[crm].tenants
export const selectApplications = (state: WithTenantManagement, crm: CrmModule) =>
  state.tenantManagement.byCrm[crm].applications
