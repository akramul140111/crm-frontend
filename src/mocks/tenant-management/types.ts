import type { CrmModule } from '@/lib/crm-module'

/**
 * The tenant statuses of the generated data (`03-tenant-management/tenants.json`, features PDF 1.2 Tier A:
 * activation, suspension, cancellation). There is no "Pending" or "Inactive" tenant status in the
 * documentation: a tenant that has not paid yet is on a trial, and one that has left is cancelled.
 */
export const TENANT_STATUSES = ['ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'] as const
export type TenantStatus = (typeof TENANT_STATUSES)[number]

/** How the account is set up: a mortgage broker or direct lender, a realtor brokerage, or both products. */
export const BUSINESS_TYPES = ['MORTGAGE_BROKER', 'DIRECT_LENDER', 'REALTOR_BROKERAGE', 'HYBRID'] as const
export type BusinessType = (typeof BUSINESS_TYPES)[number]

/** Where the setup wizard stands (`tenant-onboarding.json`, features PDF 1.8). */
export type OnboardingStatus = 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED' | 'BLOCKED'

/**
 * A tenant of one CRM product. An account that has both products (a hybrid) has one record in each CRM, and
 * the two are kept apart: a change in one CRM never reaches the other.
 */
export interface Tenant {
  id: string
  crm: CrmModule
  /** The company or organization name. */
  name: string
  slug: string
  contactName: string
  contactEmail: string
  contactPhone: string
  businessType: BusinessType
  /** The id of a plan of the same CRM (`commercial` plans). */
  planId: string
  /** The white-label partner the tenant was provisioned under, or null for a direct tenant. */
  resellerId: string | null
  status: TenantStatus
  headquarters: { city: string; state: string }
  timezone: string
  primaryDomain: string
  seatLimit: number
  activeUserCount: number
  activeModules: number
  onboardingStatus: OnboardingStatus
  onboardingPercent: number
  trialEndsAt: string | null
  suspendedAt: string | null
  suspensionReason: string | null
  cancelledAt: string | null
  /** The plan the tenant was moved down from, when it was downgraded. */
  downgradedFromPlanId: string | null
  /** Features that became read-only after a downgrade. */
  readOnlyFeatures: string[]
  /** The application the tenant was created from, if it came from one. */
  applicationId: string | null
  provisionedByUserId: string
  createdAt: string
  lastActivityAt: string | null
  updatedAt: string
}

/**
 * The statuses of a tenant application. The generated data and the features PDF (1.8 Onboarding & Tenant
 * Provisioning Flow) do not define an application workflow, so this is a minimal one: submitted (pending),
 * picked up by a reviewer (under review), then approved or rejected.
 */
export const APPLICATION_STATUSES = ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]

export interface ReviewNote {
  id: string
  byUserId: string
  at: string
  text: string
}

/** A request to become a tenant of one CRM product. */
export interface TenantApplication {
  id: string
  crm: CrmModule
  companyName: string
  contactName: string
  contactEmail: string
  contactPhone: string
  businessType: BusinessType
  /** The id of a plan of the same CRM. */
  requestedPlanId: string
  /** The white-label partner that sent the applicant, if any. */
  referredByResellerId: string | null
  headquarters: { city: string; state: string }
  /** How many users the applicant expects to have. */
  expectedUsers: number
  message: string
  submittedAt: string
  status: ApplicationStatus
  reviewerUserId: string | null
  notes: ReviewNote[]
  decidedAt: string | null
  decidedByUserId: string | null
  rejectionReason: string | null
  /** The tenant that approval created, in the same CRM. */
  tenantId: string | null
  updatedAt: string
}
