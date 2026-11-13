import { z } from 'zod'
import type { StatusTone } from '@/components/admin/status-badge'
import {
  GUIDELINE_CATEGORIES,
  LENDER_STATUSES,
  LENDER_TYPES,
  PARTNER_STATUSES,
  PARTNER_TYPES,
  SUBMISSION_OUTCOMES,
  type ActivityType,
  type FeeBasis,
  type FeeType,
  type GuidelineCategory,
  type Lender,
  type LenderStatus,
  type LenderSubmission,
  type LenderType,
  type OutboundOutcome,
  type PartnerStatus,
  type PartnerType,
  type PortalStatus,
  type ReferralFee,
  type ReferralFeeStatus,
  type ReferralPartner,
  type SubmissionOutcome,
} from '@/features/team-admin/partners/partner-types'
import type { CrmModule } from '@/lib/crm-module'

// --- Labels ----------------------------------------------------------------------------------------------------------

export const PARTNER_TYPE_LABEL: Record<PartnerType, string> = {
  MORTGAGE_BROKER: 'Mortgage broker',
  REFERRAL_PARTNER: 'Referral partner',
  REALTOR_PARTNER: 'Realtor partner',
}
export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  SUSPENDED: 'Suspended',
}
export const PARTNER_STATUS_TONE: Record<PartnerStatus, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  SUSPENDED: 'danger',
}
export const PORTAL_LABEL: Record<PortalStatus, string> = {
  ACTIVE: 'Active',
  REVOKED: 'Revoked',
  NOT_ACTIVATED: 'Not activated',
}
export const PORTAL_TONE: Record<PortalStatus, StatusTone> = {
  ACTIVE: 'success',
  REVOKED: 'danger',
  NOT_ACTIVATED: 'neutral',
}
export const FEE_STATUS_LABEL: Record<ReferralFeeStatus, string> = {
  PENDING: 'Pending',
  PAID: 'Paid',
  CANCELLED: 'Cancelled',
}
export const FEE_STATUS_TONE: Record<ReferralFeeStatus, StatusTone> = {
  PENDING: 'warning',
  PAID: 'success',
  CANCELLED: 'neutral',
}
export const OUTCOME_LABEL: Record<OutboundOutcome, string> = {
  PENDING: 'Waiting',
  ACCEPTED: 'Accepted',
  CLOSED: 'Closed',
  DECLINED: 'Declined',
}
export const OUTCOME_TONE: Record<OutboundOutcome, StatusTone> = {
  PENDING: 'warning',
  ACCEPTED: 'info',
  CLOSED: 'success',
  DECLINED: 'danger',
}
export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  LEAD_SUBMITTED: 'Lead submitted',
  STAGE_NOTIFICATION_SENT: 'Stage update sent',
  LOGIN: 'Signed in',
  STATUS_CHANGED: 'Status changed',
  PORTAL_ACCESS_REVOKED: 'Portal access changed',
  NOTE_ADDED: 'Note added',
  FEE_PAID: 'Fee paid',
}
export const LENDER_TYPE_LABEL: Record<LenderType, string> = {
  WHOLESALE: 'Wholesale',
  CORRESPONDENT: 'Correspondent',
  DIRECT: 'Direct',
  COMMERCIAL: 'Commercial',
  NON_QM: 'Non-QM',
}
export const LENDER_STATUS_LABEL: Record<LenderStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ON_HOLD: 'On hold',
}
export const LENDER_STATUS_TONE: Record<LenderStatus, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  ON_HOLD: 'warning',
}
export const GUIDELINE_LABEL: Record<GuidelineCategory, string> = {
  CREDIT: 'Credit',
  INCOME: 'Income',
  ASSETS: 'Assets',
  PROPERTY: 'Property',
  PROGRAM_OVERLAYS: 'Program overlays',
}
export const SUBMISSION_LABEL: Record<SubmissionOutcome, string> = {
  PENDING: 'Waiting',
  APPROVED: 'Approved',
  CONDITIONALLY_APPROVED: 'Conditionally approved',
  PRE_APPROVAL_ISSUED: 'Pre-approval issued',
  DECLINED: 'Declined',
  WITHDRAWN: 'Withdrawn',
}
export const SUBMISSION_TONE: Record<SubmissionOutcome, StatusTone> = {
  PENDING: 'warning',
  APPROVED: 'success',
  CONDITIONALLY_APPROVED: 'info',
  PRE_APPROVAL_ISSUED: 'success',
  DECLINED: 'danger',
  WITHDRAWN: 'neutral',
}
export const BROKER_COMP_LABEL: Record<string, string> = {
  LENDER_PAID: 'Lender paid',
  BORROWER_PAID: 'Borrower paid',
}

export const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n)

// --- Referral fees ---------------------------------------------------------------------------------------------------

/** The basis a percent is taken of: the loan amount in the Mortgage CRM, the gross commission in the Realtor CRM. */
export const percentBasisFor = (crm: CrmModule): FeeBasis =>
  crm === 'mortgage' ? 'PERCENT_OF_LOAN_AMOUNT' : 'PERCENT_OF_GROSS_COMMISSION'

export const basisFor = (crm: CrmModule, type: FeeType): FeeBasis =>
  type === 'FLAT' ? 'PER_CLOSING' : percentBasisFor(crm)

const BASIS_TEXT: Record<FeeBasis, string> = {
  PER_CLOSING: 'per closing',
  PERCENT_OF_LOAN_AMOUNT: 'of the loan amount',
  PERCENT_OF_GROSS_COMMISSION: 'of the gross commission',
}
/** What a partner is paid, in words: "0.25% of the loan amount", "$250 per closing", or "No fee". */
export function feeText(a: {
  referralFeeEnabled: boolean
  referralFeeType: FeeType | null
  referralFeeValue: number | null
  referralFeeBasis: FeeBasis | null
}): string {
  if (!a.referralFeeEnabled || !a.referralFeeType || a.referralFeeValue === null) return 'No fee'
  const basis =
    BASIS_TEXT[
      a.referralFeeBasis ?? (a.referralFeeType === 'FLAT' ? 'PER_CLOSING' : 'PERCENT_OF_LOAN_AMOUNT')
    ]
  return a.referralFeeType === 'FLAT'
    ? `${usd(a.referralFeeValue)} ${basis}`
    : `${a.referralFeeValue}% ${basis}`
}

/** The fee on a deal: the flat amount, or the percent of what the deal is worth, to the cent. Null when a percent has no basis. */
export function feeAmount(type: FeeType, value: number, basisAmount: number | null): number | null {
  if (type === 'FLAT') return Math.round(value * 100) / 100
  if (basisAmount === null) return null
  return Math.round(basisAmount * value) / 100
}

export interface PartnerDeal {
  kind: 'LOAN' | 'TRANSACTION'
  id: string
  /** The loan number, or the transaction id. */
  label: string
  client: string
  partnerId: string
  /** The loan amount (Mortgage) or the gross commission (Realtor). */
  basisAmount: number
  status: string
  closed: boolean
  closedAt: string | null
}

export const dealKey = (d: Pick<PartnerDeal, 'kind' | 'id'>) => `${d.kind}:${d.id}`
export const feeDealKey = (f: Pick<ReferralFee, 'loanId' | 'transactionId'>) =>
  f.loanId ? `LOAN:${f.loanId}` : `TRANSACTION:${f.transactionId}`

export interface DealFee {
  deal: PartnerDeal
  partner: ReferralPartner
  /** The fee the agreement gives, or null when it cannot be worked out. */
  amount: number | null
}

/** The deals that earn a fee: the partner has a fee agreement switched on and the deal has no fee that is not cancelled. */
export function dealsWithAgreement(
  deals: readonly PartnerDeal[],
  partners: readonly ReferralPartner[],
  fees: readonly ReferralFee[],
): { ready: DealFee[]; coming: DealFee[] } {
  const done = new Set(fees.filter((f) => f.status !== 'CANCELLED').map(feeDealKey))
  const rows: DealFee[] = []
  for (const deal of deals) {
    const partner = partners.find((p) => p.id === deal.partnerId)
    if (
      !partner ||
      !partner.referralFeeEnabled ||
      !partner.referralFeeType ||
      partner.referralFeeValue === null
    )
      continue
    if (done.has(dealKey(deal))) continue
    if (deal.status === 'CANCELLED' || deal.status === 'WITHDRAWN' || deal.status === 'DENIED') continue
    rows.push({
      deal,
      partner,
      amount: feeAmount(partner.referralFeeType, partner.referralFeeValue, deal.basisAmount),
    })
  }
  return { ready: rows.filter((r) => r.deal.closed), coming: rows.filter((r) => !r.deal.closed) }
}

export interface FeeTotals {
  pending: number
  paid: number
  cancelled: number
  pendingAmount: number
  paidAmount: number
}
export function feeTotals(fees: readonly Pick<ReferralFee, 'status' | 'amount'>[]): FeeTotals {
  const sum = (s: ReferralFeeStatus) => fees.filter((f) => f.status === s).reduce((n, f) => n + f.amount, 0)
  const count = (s: ReferralFeeStatus) => fees.filter((f) => f.status === s).length
  return {
    pending: count('PENDING'),
    paid: count('PAID'),
    cancelled: count('CANCELLED'),
    pendingAmount: Math.round(sum('PENDING') * 100) / 100,
    paidAmount: Math.round(sum('PAID') * 100) / 100,
  }
}

// --- Partners --------------------------------------------------------------------------------------------------------

export interface PartnerStats {
  leads: number
  converted: number
  /** Whole percent of the leads that converted, or null when none were sent. */
  conversion: number | null
  feesPaid: number
  feesPending: number
  outbound: number
}

export function partnerStats(
  partnerId: string,
  /** The leads the partner sent. */
  leads: ReadonlyArray<{ status: string }>,
  fees: readonly ReferralFee[],
  outbound: ReadonlyArray<{ partnerId: string }>,
): PartnerStats {
  const own = leads.filter((l) => l.status !== 'MERGED')
  const converted = own.filter((l) => l.status === 'CONVERTED').length
  const mine = fees.filter((f) => f.partnerId === partnerId)
  return {
    leads: own.length,
    converted,
    conversion: own.length === 0 ? null : Math.round((converted / own.length) * 100),
    feesPaid: feeTotals(mine).paidAmount,
    feesPending: feeTotals(mine).pendingAmount,
    outbound: outbound.filter((o) => o.partnerId === partnerId).length,
  }
}

const PHONE = /^[+0-9 ()\-.]{7,20}$/

export const partnerSchema = z
  .object({
    firstName: z.string().trim().min(1, 'Enter the first name').max(60, 'Use 60 characters or fewer'),
    lastName: z.string().trim().min(1, 'Enter the last name').max(60, 'Use 60 characters or fewer'),
    companyName: z.string().trim().max(120, 'Use 120 characters or fewer'),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    phone: z.string().trim().regex(PHONE, 'Enter a valid phone number'),
    licenseNumber: z.string().trim().max(40, 'Use 40 characters or fewer'),
    partnerType: z.enum(PARTNER_TYPES),
    status: z.enum(PARTNER_STATUSES),
    assignedUserId: z.string().min(1, 'Choose who gets the partner’s leads'),
    feeEnabled: z.boolean(),
    feeType: z.enum(['FLAT', 'PERCENTAGE']),
    feeValue: z.string().trim(),
    internalNotes: z.string().trim().max(1000, 'Use 1,000 characters or fewer'),
  })
  .superRefine((v, ctx) => {
    if (!v.feeEnabled) return
    const n = Number(v.feeValue)
    if (v.feeValue === '' || Number.isNaN(n) || n <= 0)
      ctx.addIssue({ code: 'custom', path: ['feeValue'], message: 'Enter the fee, more than 0' })
    else if (v.feeType === 'PERCENTAGE' && n > 100)
      ctx.addIssue({ code: 'custom', path: ['feeValue'], message: 'A percent cannot be more than 100' })
    else if (v.feeType === 'FLAT' && n > 100_000)
      ctx.addIssue({ code: 'custom', path: ['feeValue'], message: 'Use $100,000 or less' })
    else if (!/^\d+(\.\d{1,2})?$/.test(v.feeValue))
      ctx.addIssue({ code: 'custom', path: ['feeValue'], message: 'Use a number with up to two decimals' })
  })
export type PartnerInput = z.input<typeof partnerSchema>
export type PartnerValues = z.output<typeof partnerSchema>

export const emptyPartnerForm = (assignedUserId = ''): PartnerInput => ({
  firstName: '',
  lastName: '',
  companyName: '',
  email: '',
  phone: '',
  licenseNumber: '',
  partnerType: 'REFERRAL_PARTNER',
  status: 'ACTIVE',
  assignedUserId,
  feeEnabled: false,
  feeType: 'FLAT',
  feeValue: '',
  internalNotes: '',
})

export const partnerToForm = (p: ReferralPartner): PartnerInput => ({
  firstName: p.firstName,
  lastName: p.lastName,
  companyName: p.companyName ?? '',
  email: p.email,
  phone: p.phone,
  licenseNumber: p.licenseNumber ?? '',
  partnerType: p.partnerType,
  status: p.status,
  assignedUserId: p.assignedUserId,
  feeEnabled: p.referralFeeEnabled,
  feeType: p.referralFeeType ?? 'FLAT',
  feeValue: p.referralFeeValue === null ? '' : String(p.referralFeeValue),
  internalNotes: p.internalNotes ?? '',
})

/** True when another partner of the organization has this email, ignoring case. */
export const partnerEmailTaken = (
  partners: readonly Pick<ReferralPartner, 'id' | 'tenantId' | 'email'>[],
  tenantId: string,
  email: string,
  exceptId?: string,
) =>
  partners.some(
    (p) =>
      p.id !== exceptId && p.tenantId === tenantId && p.email.toLowerCase() === email.trim().toLowerCase(),
  )

export const agreementSchema = z
  .object({
    enabled: z.boolean(),
    type: z.enum(['FLAT', 'PERCENTAGE']),
    value: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    if (!v.enabled) return
    const n = Number(v.value)
    if (v.value === '' || Number.isNaN(n) || n <= 0)
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'Enter the fee, more than 0' })
    else if (v.type === 'PERCENTAGE' && n > 100)
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'A percent cannot be more than 100' })
    else if (v.type === 'FLAT' && n > 100_000)
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'Use $100,000 or less' })
    else if (!/^\d+(\.\d{1,2})?$/.test(v.value))
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'Use a number with up to two decimals' })
  })
export type AgreementInput = z.input<typeof agreementSchema>
export type AgreementValues = z.output<typeof agreementSchema>

export const payFeeSchema = z.object({
  reference: z.string().trim().min(1, 'Enter the payment reference').max(60, 'Use 60 characters or fewer'),
})

export const noteSchema = z.object({
  note: z.string().trim().min(1, 'Write the note').max(500, 'Use 500 characters or fewer'),
})

export const outboundSchema = z.object({
  leadId: z.string().min(1, 'Choose the lead'),
  partnerId: z.string().min(1, 'Choose the partner'),
  notes: z.string().trim().max(300, 'Use 300 characters or fewer'),
})

// --- Lenders ---------------------------------------------------------------------------------------------------------

const APPROVED: ReadonlySet<SubmissionOutcome> = new Set([
  'APPROVED',
  'CONDITIONALLY_APPROVED',
  'PRE_APPROVAL_ISSUED',
])
export const isApproval = (o: SubmissionOutcome) => APPROVED.has(o)

export interface LenderMetrics {
  submissions: number
  approvals: number
  /** Whole percent of the answered submissions that were approved, or null when none has been answered. */
  approvalRate: number | null
  /** Average days to an answer, or null when no answer has a time. */
  avgTurnaround: number | null
}

/**
 * How a lender has performed for the organization: the submissions, the approvals among the answered ones, and how long an
 * answer takes. The lender submission and success report of the documentation (5.2).
 */
export function lenderMetrics(
  lenderId: string,
  submissions: readonly Pick<LenderSubmission, 'lenderId' | 'outcome' | 'turnaroundDays'>[],
): LenderMetrics {
  const own = submissions.filter((s) => s.lenderId === lenderId)
  const answered = own.filter((s) => s.outcome !== 'PENDING')
  const approvals = own.filter((s) => isApproval(s.outcome)).length
  const times = own.map((s) => s.turnaroundDays).filter((d): d is number => d !== null)
  return {
    submissions: own.length,
    approvals,
    approvalRate: answered.length === 0 ? null : Math.round((approvals / answered.length) * 100),
    avgTurnaround:
      times.length === 0 ? null : Math.round((times.reduce((n, d) => n + d, 0) / times.length) * 10) / 10,
  }
}

/** Whole days from a submission to its answer. */
export const turnaroundDays = (submittedAt: string, respondedAt: string) =>
  Math.max(0, Math.floor((Date.parse(respondedAt) - Date.parse(submittedAt)) / 86_400_000))

/** "CO, tx, co" as `["CO", "TX"]`: upper case, once each, in the order given. Null when something is not a state code. */
export function parseStates(text: string): string[] | null {
  const parts = text
    .split(/[,\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
  if (parts.some((s) => !/^[A-Z]{2}$/.test(s))) return null
  return [...new Set(parts)]
}

export const lenderSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter the lender’s name').max(100, 'Use 100 characters or fewer'),
    lenderType: z.enum(LENDER_TYPES),
    status: z.enum(LENDER_STATUSES),
    states: z.string().trim(),
    nmlsId: z.string().trim().max(40, 'Use 40 characters or fewer'),
    website: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v),
        'Enter a web address starting with https://',
      ),
    relationScore: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v) && Number(v) <= 100, 'Use a whole number from 0 to 100'),
    brokerCompPlan: z.string().min(1, 'Choose the plan'),
    minUnitsPerQuarter: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v) && Number(v) <= 1000, 'Use a whole number, 0 or more'),
    notes: z.string().trim().max(500, 'Use 500 characters or fewer'),
  })
  .superRefine((v, ctx) => {
    if (v.states === '')
      ctx.addIssue({ code: 'custom', path: ['states'], message: 'Enter at least one state, such as CO' })
    else if (parseStates(v.states) === null)
      ctx.addIssue({
        code: 'custom',
        path: ['states'],
        message: 'Use two-letter state codes, such as CO, TX',
      })
  })
export type LenderInput = z.input<typeof lenderSchema>
export type LenderValues = z.output<typeof lenderSchema>

export const emptyLenderForm = (): LenderInput => ({
  name: '',
  lenderType: 'WHOLESALE',
  status: 'ACTIVE',
  states: '',
  nmlsId: '',
  website: '',
  relationScore: '70',
  brokerCompPlan: 'LENDER_PAID',
  minUnitsPerQuarter: '0',
  notes: '',
})

export const lenderToForm = (l: Lender): LenderInput => ({
  name: l.name,
  lenderType: l.lenderType,
  status: l.status,
  states: l.licensedStates.join(', '),
  nmlsId: l.nmlsId ?? '',
  website: l.website ?? '',
  relationScore: String(l.relationScore),
  brokerCompPlan: l.businessRequirements.brokerCompPlan,
  minUnitsPerQuarter: String(l.businessRequirements.minUnitsPerQuarter),
  notes: l.notes ?? '',
})

export const lenderNameTaken = (
  lenders: readonly Pick<Lender, 'id' | 'tenantId' | 'name'>[],
  tenantId: string,
  name: string,
  exceptId?: string,
) =>
  lenders.some(
    (l) =>
      l.id !== exceptId &&
      l.tenantId === tenantId &&
      l.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )

export const guidelineSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Use 120 characters or fewer'),
  category: z.enum(GUIDELINE_CATEGORIES),
  documentUrl: z
    .string()
    .trim()
    .regex(/^https?:\/\/[^\s.]+\.[^\s]+$/i, 'Enter a web address starting with https://'),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the date'),
  summary: z.string().trim().min(1, 'Summarize the guideline').max(500, 'Use 500 characters or fewer'),
})
export type GuidelineInput = z.input<typeof guidelineSchema>
export type GuidelineValues = z.output<typeof guidelineSchema>

export const contactSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter the name').max(80, 'Use 80 characters or fewer'),
  title: z.string().trim().min(1, 'Enter the title').max(80, 'Use 80 characters or fewer'),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  phone: z.string().trim().regex(PHONE, 'Enter a valid phone number'),
  territory: z.string().trim().max(80, 'Use 80 characters or fewer'),
  isPrimary: z.boolean(),
})
export type ContactInput = z.input<typeof contactSchema>
export type ContactValues = z.output<typeof contactSchema>

export const submissionSchema = z.object({
  loanId: z.string().min(1, 'Choose the loan file'),
  lenderId: z.string().min(1, 'Choose the lender'),
  notes: z.string().trim().max(300, 'Use 300 characters or fewer'),
})
export type SubmissionInput = z.input<typeof submissionSchema>

export const SUBMISSION_OUTCOME_LIST = SUBMISSION_OUTCOMES
