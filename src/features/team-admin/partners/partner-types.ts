export const PARTNER_TYPES = ['MORTGAGE_BROKER', 'REFERRAL_PARTNER', 'REALTOR_PARTNER'] as const
export type PartnerType = (typeof PARTNER_TYPES)[number]

export const PARTNER_STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'] as const
export type PartnerStatus = (typeof PARTNER_STATUSES)[number]

export const PORTAL_STATUSES = ['ACTIVE', 'REVOKED', 'NOT_ACTIVATED'] as const
export type PortalStatus = (typeof PORTAL_STATUSES)[number]

export type FeeType = 'FLAT' | 'PERCENTAGE'
/** What a fee is worked out from: one amount per closing, or a percent of the loan amount or of the gross commission. */
export type FeeBasis = 'PER_CLOSING' | 'PERCENT_OF_LOAN_AMOUNT' | 'PERCENT_OF_GROSS_COMMISSION'

export interface ReferralPartner {
  id: string
  tenantId: string
  firstName: string
  lastName: string
  fullName: string
  companyName: string | null
  email: string
  phone: string
  licenseNumber: string | null
  partnerType: PartnerType
  status: PartnerStatus
  /** The loan officer or agent who receives every lead the partner sends. */
  assignedUserId: string
  referralFeeEnabled: boolean
  referralFeeType: FeeType | null
  /** A flat amount in dollars, or a percent (0.25 is a quarter of a percent). */
  referralFeeValue: number | null
  referralFeeBasis: FeeBasis | null
  portalAccessStatus: PortalStatus
  internalNotes: string | null
  lastLoginAt: string | null
  createdByUserId: string
  createdAt: string
}

export type ReferralFeeStatus = 'PENDING' | 'PAID' | 'CANCELLED'

export interface ReferralFee {
  id: string
  tenantId: string
  partnerId: string
  /** The deal the fee was earned on: a loan (Mortgage) or a transaction (Realtor). */
  loanId: string | null
  transactionId: string | null
  feeType: FeeType
  feeValue: number
  /** The loan amount or gross commission a percent was taken of. Null for a flat fee. */
  basisAmount: number | null
  amount: number
  currency: string
  status: ReferralFeeStatus
  triggeredByUserId: string
  triggeredAt: string
  paidAt: string | null
  paymentReference: string | null
}

export const OUTBOUND_OUTCOMES = ['PENDING', 'ACCEPTED', 'CLOSED', 'DECLINED'] as const
export type OutboundOutcome = (typeof OUTBOUND_OUTCOMES)[number]

/** A borrower or buyer the team sent to a partner. */
export interface OutboundReferral {
  id: string
  tenantId: string
  leadId: string
  fromUserId: string
  partnerId: string
  referredAt: string
  outcome: OutboundOutcome
  outcomeAt: string | null
  notes: string | null
}

export type ActivityType =
  | 'LEAD_SUBMITTED'
  | 'STAGE_NOTIFICATION_SENT'
  | 'LOGIN'
  | 'STATUS_CHANGED'
  | 'PORTAL_ACCESS_REVOKED'
  | 'NOTE_ADDED'
  | 'FEE_PAID'

export interface PartnerActivity {
  id: string
  tenantId: string
  partnerId: string
  activityType: ActivityType
  leadId: string | null
  actorUserId: string | null
  details: string
  occurredAt: string
}

// --- Lenders ---------------------------------------------------------------------------------------------------------

export const LENDER_TYPES = ['WHOLESALE', 'CORRESPONDENT', 'DIRECT', 'COMMERCIAL', 'NON_QM'] as const
export type LenderType = (typeof LENDER_TYPES)[number]

export const LENDER_STATUSES = ['ACTIVE', 'INACTIVE', 'ON_HOLD'] as const
export type LenderStatus = (typeof LENDER_STATUSES)[number]

export interface Lender {
  id: string
  tenantId: string
  name: string
  lenderType: LenderType
  status: LenderStatus
  licensedStates: string[]
  nmlsId: string | null
  website: string | null
  /** How the team rates the relationship, 0 to 100. */
  relationScore: number
  businessRequirements: { brokerCompPlan: string; minUnitsPerQuarter: number }
  notes: string | null
  updatedByUserId: string
  createdAt: string
}

export const GUIDELINE_CATEGORIES = ['CREDIT', 'INCOME', 'ASSETS', 'PROPERTY', 'PROGRAM_OVERLAYS'] as const
export type GuidelineCategory = (typeof GUIDELINE_CATEGORIES)[number]

export interface LenderGuideline {
  id: string
  lenderId: string
  tenantId: string
  title: string
  category: GuidelineCategory
  documentUrl: string
  effectiveDate: string
  summary: string
  uploadedByUserId: string
}

export interface LenderContact {
  id: string
  lenderId: string
  tenantId: string
  fullName: string
  title: string
  email: string
  phone: string
  territory: string
  isPrimary: boolean
}

export interface LenderProduct {
  id: string
  lenderId: string
  tenantId: string
  name: string
  loanProgram: string
  eligibility: {
    loanTypes: string[]
    transactionTypes: string[]
    propertyTypes: string[]
    occupancyTypes: string[]
    states: string[]
    minCreditScore: number
    maxLtv: number
    maxDti: number
    minLoanAmount: number
    maxLoanAmount: number
  }
  isActive: boolean
}

/** The lender and product a loan was given to. Only a lender whose product the loan fits can be given a loan. */
export interface LoanLenderAssignment {
  tenantId: string
  loanId: string
  lenderId: string
  productId: string | null
  /** Null for the ones already in the sample data, which do not say who set them. */
  assignedByUserId: string | null
  assignedAt: string | null
}

export const SUBMISSION_OUTCOMES = [
  'PENDING',
  'APPROVED',
  'CONDITIONALLY_APPROVED',
  'PRE_APPROVAL_ISSUED',
  'DECLINED',
  'WITHDRAWN',
] as const
export type SubmissionOutcome = (typeof SUBMISSION_OUTCOMES)[number]

export interface LenderSubmission {
  id: string
  tenantId: string
  loanId: string
  lenderId: string
  submittedByUserId: string
  submittedAt: string
  outcome: SubmissionOutcome
  respondedAt: string | null
  /** Whole days from the submission to the answer. */
  turnaroundDays: number | null
  notes: string | null
}
