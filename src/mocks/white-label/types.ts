import type { CrmModule } from '@/lib/crm-module'
import type { TenantStatus } from '@/mocks/tenant-management/types'

/**
 * The statuses of a white-label partner (reseller) in the generated data (`02-white-label-reseller/resellers.json`,
 * features PDF 1.2 Tier A: provision and suspend partners). There is no "Inactive" partner status in the
 * documentation: a partner that is not live is pending (not activated yet) or suspended.
 */
export const PARTNER_STATUSES = ['ACTIVE', 'PENDING', 'SUSPENDED'] as const
export type PartnerStatus = (typeof PARTNER_STATUSES)[number]

/** How a partner's own payment gateway stands (`reseller-payment-gateways.json`). */
export type GatewayStatus = 'CONNECTED' | 'DISCONNECTED' | 'RESTRICTED'

/**
 * A white-label partner of one CRM product. An account that works in both products (the generated partners
 * `reseller_001` and `reseller_002`) has one record in each CRM, and the two are kept apart: a change in one
 * CRM never reaches the other.
 */
export interface Partner {
  id: string
  crm: CrmModule
  name: string
  legalName: string
  contactName: string
  contactEmail: string
  contactPhone: string
  billingEmail: string
  supportEmail: string
  status: PartnerStatus
  /**
   * The share of each payment the platform keeps as its application fee, deducted at transaction time
   * (features PDF 1.2 Tier B). The partner keeps the rest.
   */
  platformSharePercent: number
  /** The most sub-tenants the partner may have. */
  maxSubTenants: number
  /** The id of the partner's own plan package (a plan of the same CRM), or null when it has none. */
  planId: string | null
  gatewayStatus: GatewayStatus
  /** The application the partner was created from, if it came from one. */
  applicationId: string | null
  provisionedByUserId: string
  createdAt: string
  /** When the partner went live, or null while it is pending. Set when a pending partner is activated. */
  activatedAt?: string | null
  suspendedAt: string | null
  suspensionReason: string | null
  updatedAt: string
}

/**
 * A sub-tenant: a customer account a partner created. It has the tenant statuses of the generated data. It
 * belongs to one partner of the same CRM, and is on a plan of the same CRM: a platform tier or its partner's
 * own package.
 */
export interface SubTenant {
  id: string
  crm: CrmModule
  partnerId: string
  name: string
  contactName: string
  contactEmail: string
  contactPhone: string
  planId: string
  status: TenantStatus
  headquarters: { city: string; state: string }
  activeUserCount: number
  trialEndsAt: string | null
  suspendedAt: string | null
  suspensionReason: string | null
  cancelledAt: string | null
  createdAt: string
  lastActivityAt: string | null
  updatedAt: string
}

/**
 * The statuses of a partner application. Neither the PDF nor the generated data defines an application
 * workflow, so this is a minimal one: pending, under review once a reviewer picks it up, then approved or
 * rejected. An approved applicant becomes a pending partner.
 */
export const PARTNER_APPLICATION_STATUSES = ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'] as const
export type PartnerApplicationStatus = (typeof PARTNER_APPLICATION_STATUSES)[number]

export interface PartnerReviewNote {
  id: string
  byUserId: string
  at: string
  text: string
}

export interface PartnerApplication {
  id: string
  crm: CrmModule
  applicantName: string
  companyName: string
  email: string
  phone: string
  /** The platform tier of the same CRM the partner's default package is made from. */
  requestedPlanId: string
  expectedSubTenants: number
  message: string
  submittedAt: string
  status: PartnerApplicationStatus
  reviewerUserId: string | null
  notes: PartnerReviewNote[]
  decidedAt: string | null
  decidedByUserId: string | null
  rejectionReason: string | null
  /** The partner that approval created, in the same CRM. */
  partnerId: string | null
  updatedAt: string
}

/** What a payment was for. */
export const REVENUE_SOURCES = ['SUBSCRIPTION', 'ADD_ON', 'CREDIT_PACKAGE'] as const
export type RevenueSource = (typeof REVENUE_SOURCES)[number]

/**
 * How the partner's share of a payment stands. The platform's fee is deducted at transaction time, so a normal
 * record is settled. A share is held (pending) while its partner is suspended or its gateway is restricted, and
 * failed when the payment could not be collected.
 */
export const PAYOUT_STATUSES = ['SETTLED', 'PENDING', 'FAILED'] as const
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number]

/**
 * One payment a sub-tenant made, split between the platform and its partner. `grossAmount` is what the
 * sub-tenant paid; it is exactly `platformAmount` plus `partnerAmount`.
 */
export interface RevenueRecord {
  id: string
  crm: CrmModule
  partnerId: string
  subTenantId: string
  source: RevenueSource
  description: string
  /** The month the payment is for, as "YYYY-MM". */
  billingPeriod: string
  grossAmount: number
  /** The partner's platform share at the time of the payment. */
  platformSharePercent: number
  platformAmount: number
  partnerAmount: number
  payoutStatus: PayoutStatus
  occurredAt: string
  settledAt: string | null
}
