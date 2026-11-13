import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import { loanFactsOf, matchProduct } from '@/features/team-admin/partners/lender-matching'
import { basisFor, feeAmount, feeDealKey, turnaroundDays } from '@/features/team-admin/partners/partner-model'
import type {
  ActivityType,
  FeeType,
  GuidelineCategory,
  Lender,
  LenderContact,
  LenderGuideline,
  LenderProduct,
  LenderStatus,
  LenderSubmission,
  LenderType,
  LoanLenderAssignment,
  OutboundOutcome,
  OutboundReferral,
  PartnerActivity,
  PartnerStatus,
  PartnerType,
  PortalStatus,
  ReferralFee,
  ReferralPartner,
  SubmissionOutcome,
} from '@/features/team-admin/partners/partner-types'
import type { CrmModule } from '@/lib/crm-module'
import {
  outboundReferrals,
  partnerActivityLogs,
  referralFees,
  referralPartners,
} from '@/mocks/modules/broker-referral-partners'
import { mortgageLoans } from '@/mocks/modules/mortgage-crm'
import {
  lenderAeContacts,
  lenderGuidelines,
  lenderProducts,
  lenderSubmissions,
  lenders,
} from '@/mocks/modules/lender-management'

export interface PartnersState {
  partners: ReferralPartner[]
  fees: ReferralFee[]
  outbound: OutboundReferral[]
  activity: PartnerActivity[]
  lenders: Lender[]
  guidelines: LenderGuideline[]
  contacts: LenderContact[]
  products: LenderProduct[]
  submissions: LenderSubmission[]
  /** The lender and product each loan was given to. */
  assignments: LoanLenderAssignment[]
}

export const makeInitialPartnersState = (): PartnersState => ({
  partners: referralPartners.map((p) => ({
    ...p,
    partnerType: p.partnerType as PartnerType,
    status: p.status as PartnerStatus,
    referralFeeType: p.referralFeeType as FeeType | null,
    referralFeeBasis: p.referralFeeBasis as ReferralPartner['referralFeeBasis'],
    portalAccessStatus: p.portalAccessStatus as PortalStatus,
  })),
  fees: referralFees.map((f) => ({
    ...f,
    feeType: f.feeType as FeeType,
    status: f.status as ReferralFee['status'],
  })),
  outbound: outboundReferrals.map((o) => ({ ...o, outcome: o.outcome as OutboundOutcome })),
  activity: partnerActivityLogs.map((a) => ({ ...a, activityType: a.activityType as ActivityType })),
  lenders: lenders.map((l) => ({
    ...l,
    lenderType: l.lenderType as LenderType,
    status: l.status as LenderStatus,
    licensedStates: [...l.licensedStates],
    businessRequirements: { ...l.businessRequirements },
  })),
  guidelines: lenderGuidelines.map((g) => ({ ...g, category: g.category as GuidelineCategory })),
  contacts: lenderAeContacts.map((c) => ({ ...c })),
  products: lenderProducts.map((p) => ({
    ...p,
    eligibility: Object.fromEntries(
      Object.entries(p.eligibility).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]),
    ) as LenderProduct['eligibility'],
  })),
  submissions: lenderSubmissions.map((s) => ({ ...s, outcome: s.outcome as SubmissionOutcome })),
  assignments: mortgageLoans
    .filter((l) => l.assignedLenderId)
    .map((l) => ({
      tenantId: l.tenantId,
      loanId: l.id,
      lenderId: l.assignedLenderId as string,
      productId: l.assignedLenderProductId ?? null,
      assignedByUserId: null,
      assignedAt: null,
    })),
})

/** What the partner form can change. */
export interface PartnerFields {
  firstName: string
  lastName: string
  companyName: string | null
  email: string
  phone: string
  licenseNumber: string | null
  partnerType: PartnerType
  status: PartnerStatus
  assignedUserId: string
  agreement: { enabled: boolean; type: FeeType; value: number | null }
  internalNotes: string | null
}

/** What the lender form can change. */
export interface LenderFields {
  name: string
  lenderType: LenderType
  status: LenderStatus
  licensedStates: string[]
  nmlsId: string | null
  website: string | null
  relationScore: number
  brokerCompPlan: string
  minUnitsPerQuarter: number
  notes: string | null
}

const clean = (v: string | null | undefined) =>
  v === undefined || v === null || v.trim() === '' ? null : v.trim()
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * The referral partners, their fees and activity, the lenders and what is kept about them, and the submissions to lenders of
 * every organization. A change only reaches the organization it names. Nothing is sent, paid or submitted: it all stays in
 * the tab.
 */
export const partnersSlice = createSlice({
  name: 'teamAdminPartners',
  initialState: makeInitialPartnersState,
  reducers: {
    // ---- Referral partners ----
    /** Makes a referral partner, or changes one. A new partner has no portal access yet. Two partners cannot share an email. */
    partnerSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        crm: CrmModule
        fields: PartnerFields
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, crm, fields: f, byUserId, at } = action.payload
      const firstName = f.firstName.trim()
      const lastName = f.lastName.trim()
      const email = f.email.trim().toLowerCase()
      if (!firstName || !lastName || !email || !f.assignedUserId) return
      if (
        state.partners.some((p) => p.id !== id && p.tenantId === tenantId && p.email.toLowerCase() === email)
      )
        return
      const enabled = f.agreement.enabled && f.agreement.value !== null && f.agreement.value > 0
      const agreement = enabled
        ? {
            referralFeeEnabled: true,
            referralFeeType: f.agreement.type,
            referralFeeValue: f.agreement.value,
            referralFeeBasis: basisFor(crm, f.agreement.type),
          }
        : { referralFeeEnabled: false, referralFeeType: null, referralFeeValue: null, referralFeeBasis: null }
      const log = (partnerId: string, type: ActivityType, details: string) =>
        state.activity.push({
          id: nextId('partner_log', state.activity),
          tenantId,
          partnerId,
          activityType: type,
          leadId: null,
          actorUserId: byUserId,
          details,
          occurredAt: at,
        })
      const base = {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`,
        companyName: clean(f.companyName),
        email,
        phone: f.phone.trim(),
        licenseNumber: clean(f.licenseNumber),
        partnerType: f.partnerType,
        assignedUserId: f.assignedUserId,
        internalNotes: clean(f.internalNotes),
        ...agreement,
      }
      if (id) {
        const p = state.partners.find((x) => x.id === id && x.tenantId === tenantId)
        if (!p) return
        const wasStatus = p.status
        Object.assign(p, base, { status: f.status })
        if (wasStatus !== f.status) {
          log(p.id, 'STATUS_CHANGED', `Status ${wasStatus} → ${f.status}`)
          if (f.status === 'SUSPENDED' && p.portalAccessStatus === 'ACTIVE') {
            p.portalAccessStatus = 'REVOKED'
            log(p.id, 'PORTAL_ACCESS_REVOKED', 'Portal access revoked with the suspension')
          }
        }
        return
      }
      const made: ReferralPartner = {
        id: nextId('partner', state.partners),
        tenantId,
        ...base,
        status: f.status,
        portalAccessStatus: 'NOT_ACTIVATED',
        lastLoginAt: null,
        createdByUserId: byUserId,
        createdAt: at,
      } as ReferralPartner
      state.partners.push(made)
      log(made.id, 'STATUS_CHANGED', 'Partner account created')
    },
    /** Changes a partner's status. Suspending a partner revokes their portal access with it. */
    partnerStatusChanged: (
      state,
      action: PayloadAction<{
        id: string
        tenantId: string
        status: PartnerStatus
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, status, byUserId, at } = action.payload
      const p = state.partners.find((x) => x.id === id && x.tenantId === tenantId)
      if (!p || p.status === status) return
      const was = p.status
      p.status = status
      state.activity.push({
        id: nextId('partner_log', state.activity),
        tenantId,
        partnerId: id,
        activityType: 'STATUS_CHANGED',
        leadId: null,
        actorUserId: byUserId,
        details: `Status ${was} → ${status}`,
        occurredAt: at,
      })
      if (status === 'SUSPENDED' && p.portalAccessStatus === 'ACTIVE') {
        p.portalAccessStatus = 'REVOKED'
        state.activity.push({
          id: nextId('partner_log', state.activity),
          tenantId,
          partnerId: id,
          activityType: 'PORTAL_ACCESS_REVOKED',
          leadId: null,
          actorUserId: byUserId,
          details: 'Portal access revoked with the suspension',
          occurredAt: at,
        })
      }
    },
    /** Gives or takes away a partner's portal login. Only an active partner can be given access. */
    partnerPortalChanged: (
      state,
      action: PayloadAction<{
        id: string
        tenantId: string
        access: 'ACTIVE' | 'REVOKED'
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, access, byUserId, at } = action.payload
      const p = state.partners.find((x) => x.id === id && x.tenantId === tenantId)
      if (!p || p.portalAccessStatus === access) return
      if (access === 'ACTIVE' && p.status !== 'ACTIVE') return
      if (access === 'REVOKED' && p.portalAccessStatus !== 'ACTIVE') return
      p.portalAccessStatus = access
      state.activity.push({
        id: nextId('partner_log', state.activity),
        tenantId,
        partnerId: id,
        activityType: 'PORTAL_ACCESS_REVOKED',
        leadId: null,
        actorUserId: byUserId,
        details: access === 'ACTIVE' ? 'Portal access given' : 'Portal access revoked',
        occurredAt: at,
      })
    },
    /** Adds an internal note to a partner: it joins the notes and is written in the activity. */
    partnerNoteAdded: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; note: string; byUserId: string; at: string }>,
    ) => {
      const { id, tenantId, byUserId, at } = action.payload
      const note = action.payload.note.trim()
      const p = state.partners.find((x) => x.id === id && x.tenantId === tenantId)
      if (!p || !note) return
      p.internalNotes = p.internalNotes ? `${p.internalNotes}\n${note}` : note
      state.activity.push({
        id: nextId('partner_log', state.activity),
        tenantId,
        partnerId: id,
        activityType: 'NOTE_ADDED',
        leadId: null,
        actorUserId: byUserId,
        details: note,
        occurredAt: at,
      })
    },
    /** Sets the fee agreement of a partner. Fees already made keep the amount they were made with. */
    feeAgreementSaved: (
      state,
      action: PayloadAction<{
        partnerId: string
        tenantId: string
        crm: CrmModule
        enabled: boolean
        type: FeeType
        value: number | null
        byUserId: string
        at: string
      }>,
    ) => {
      const { partnerId, tenantId, crm, enabled, type, value, byUserId, at } = action.payload
      const p = state.partners.find((x) => x.id === partnerId && x.tenantId === tenantId)
      if (!p) return
      if (enabled && (value === null || !(value > 0))) return
      if (enabled && type === 'PERCENTAGE' && (value as number) > 100) return
      Object.assign(
        p,
        enabled
          ? {
              referralFeeEnabled: true,
              referralFeeType: type,
              referralFeeValue: value,
              referralFeeBasis: basisFor(crm, type),
            }
          : {
              referralFeeEnabled: false,
              referralFeeType: null,
              referralFeeValue: null,
              referralFeeBasis: null,
            },
      )
      state.activity.push({
        id: nextId('partner_log', state.activity),
        tenantId,
        partnerId,
        activityType: 'STATUS_CHANGED',
        leadId: null,
        actorUserId: byUserId,
        details: enabled
          ? `Fee agreement set: ${type === 'FLAT' ? `$${value}` : `${value}%`}`
          : 'Fee agreement switched off',
        occurredAt: at,
      })
    },

    // ---- Referral fees ----
    /**
     * Makes a fee for a closed deal. Only a partner with a fee agreement switched on earns one, and a deal has one fee that
     * is not cancelled.
     */
    feeTriggered: (
      state,
      action: PayloadAction<{
        tenantId: string
        partnerId: string
        dealKind: 'LOAN' | 'TRANSACTION'
        dealId: string
        basisAmount: number | null
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const partner = state.partners.find((x) => x.id === p.partnerId && x.tenantId === p.tenantId)
      if (
        !partner ||
        !partner.referralFeeEnabled ||
        !partner.referralFeeType ||
        partner.referralFeeValue === null
      )
        return
      const loanId = p.dealKind === 'LOAN' ? p.dealId : null
      const transactionId = p.dealKind === 'TRANSACTION' ? p.dealId : null
      const key = feeDealKey({ loanId, transactionId })
      if (
        state.fees.some((f) => f.tenantId === p.tenantId && f.status !== 'CANCELLED' && feeDealKey(f) === key)
      )
        return
      const amount = feeAmount(partner.referralFeeType, partner.referralFeeValue, p.basisAmount)
      if (amount === null) return
      state.fees.push({
        id: nextId('referral_fee', state.fees),
        tenantId: p.tenantId,
        partnerId: p.partnerId,
        loanId,
        transactionId,
        feeType: partner.referralFeeType,
        feeValue: partner.referralFeeValue,
        basisAmount: partner.referralFeeType === 'FLAT' ? null : p.basisAmount,
        amount,
        currency: 'USD',
        status: 'PENDING',
        triggeredByUserId: p.byUserId,
        triggeredAt: p.at,
        paidAt: null,
        paymentReference: null,
      })
    },
    /** Marks a pending fee paid, with the reference of the payment. */
    feePaid: (
      state,
      action: PayloadAction<{
        id: string
        tenantId: string
        reference: string
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, byUserId, at } = action.payload
      const reference = action.payload.reference.trim()
      const fee = state.fees.find((f) => f.id === id && f.tenantId === tenantId)
      if (!fee || fee.status !== 'PENDING' || !reference) return
      fee.status = 'PAID'
      fee.paidAt = at
      fee.paymentReference = reference
      state.activity.push({
        id: nextId('partner_log', state.activity),
        tenantId,
        partnerId: fee.partnerId,
        activityType: 'FEE_PAID',
        leadId: null,
        actorUserId: byUserId,
        details: `Fee of $${fee.amount} paid, reference ${reference}`,
        occurredAt: at,
      })
    },
    feeCancelled: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      const fee = state.fees.find((f) => f.id === action.payload.id && f.tenantId === action.payload.tenantId)
      if (fee && fee.status === 'PENDING') fee.status = 'CANCELLED'
    },

    // ---- Outbound referrals ----
    /** Sends a lead to a partner. Only an active partner takes referrals, and a lead is not sent twice while one waits. */
    outboundReferred: (
      state,
      action: PayloadAction<{
        tenantId: string
        leadId: string
        fromUserId: string
        partnerId: string
        notes: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const partner = state.partners.find((x) => x.id === p.partnerId && x.tenantId === p.tenantId)
      if (!partner || partner.status !== 'ACTIVE') return
      if (
        state.outbound.some(
          (o) =>
            o.tenantId === p.tenantId &&
            o.leadId === p.leadId &&
            o.partnerId === p.partnerId &&
            o.outcome === 'PENDING',
        )
      )
        return
      state.outbound.push({
        id: nextId('outbound_referral', state.outbound),
        tenantId: p.tenantId,
        leadId: p.leadId,
        fromUserId: p.fromUserId,
        partnerId: p.partnerId,
        referredAt: p.at,
        outcome: 'PENDING',
        outcomeAt: null,
        notes: clean(p.notes),
      })
    },
    outboundOutcomeSet: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; outcome: OutboundOutcome; at: string }>,
    ) => {
      const o = state.outbound.find(
        (x) => x.id === action.payload.id && x.tenantId === action.payload.tenantId,
      )
      if (!o || o.outcome === action.payload.outcome) return
      o.outcome = action.payload.outcome
      o.outcomeAt = action.payload.outcome === 'PENDING' ? null : action.payload.at
    },

    // ---- Lenders ----
    /** Makes a lender, or changes one. A lender's name is its own within an organization. */
    lenderSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        fields: LenderFields
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, fields: f, byUserId, at } = action.payload
      const name = f.name.trim()
      if (!name || f.licensedStates.length === 0) return
      if (state.lenders.some((l) => l.id !== id && l.tenantId === tenantId && same(l.name, name))) return
      if (!(f.relationScore >= 0 && f.relationScore <= 100)) return
      const values = {
        name,
        lenderType: f.lenderType,
        status: f.status,
        licensedStates: [...f.licensedStates],
        nmlsId: clean(f.nmlsId),
        website: clean(f.website),
        relationScore: Math.round(f.relationScore),
        businessRequirements: { brokerCompPlan: f.brokerCompPlan, minUnitsPerQuarter: f.minUnitsPerQuarter },
        notes: clean(f.notes),
        updatedByUserId: byUserId,
      }
      if (id) {
        const l = state.lenders.find((x) => x.id === id && x.tenantId === tenantId)
        if (l) Object.assign(l, values)
        return
      }
      state.lenders.push({ id: nextId('lender', state.lenders), tenantId, ...values, createdAt: at })
    },
    lenderStatusChanged: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; status: LenderStatus; byUserId: string }>,
    ) => {
      const l = state.lenders.find(
        (x) => x.id === action.payload.id && x.tenantId === action.payload.tenantId,
      )
      if (!l || l.status === action.payload.status) return
      l.status = action.payload.status
      l.updatedByUserId = action.payload.byUserId
    },
    guidelineSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        lenderId: string
        title: string
        category: GuidelineCategory
        documentUrl: string
        effectiveDate: string
        summary: string
        byUserId: string
      }>,
    ) => {
      const p = action.payload
      const title = p.title.trim()
      const summary = p.summary.trim()
      if (!state.lenders.some((l) => l.id === p.lenderId && l.tenantId === p.tenantId) || !title || !summary)
        return
      if (p.id) {
        const g = state.guidelines.find((x) => x.id === p.id && x.tenantId === p.tenantId)
        if (g)
          Object.assign(g, {
            title,
            category: p.category,
            documentUrl: p.documentUrl.trim(),
            effectiveDate: p.effectiveDate,
            summary,
            uploadedByUserId: p.byUserId,
          })
        return
      }
      state.guidelines.push({
        id: nextId('lender_guideline', state.guidelines),
        lenderId: p.lenderId,
        tenantId: p.tenantId,
        title,
        category: p.category,
        documentUrl: p.documentUrl.trim(),
        effectiveDate: p.effectiveDate,
        summary,
        uploadedByUserId: p.byUserId,
      })
    },
    guidelineDeleted: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      state.guidelines = state.guidelines.filter(
        (g) => !(g.id === action.payload.id && g.tenantId === action.payload.tenantId),
      )
    },
    /** Makes or changes an account executive. A lender has one primary contact: the first is primary, and choosing another moves it. */
    contactSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        lenderId: string
        fullName: string
        title: string
        email: string
        phone: string
        territory: string
        isPrimary: boolean
      }>,
    ) => {
      const p = action.payload
      const fullName = p.fullName.trim()
      if (!state.lenders.some((l) => l.id === p.lenderId && l.tenantId === p.tenantId) || !fullName) return
      const others = state.contacts.filter((c) => c.lenderId === p.lenderId && c.id !== p.id)
      const primary = p.isPrimary || others.length === 0 || !others.some((c) => c.isPrimary)
      if (primary) for (const c of others) c.isPrimary = false
      const values = {
        fullName,
        title: p.title.trim(),
        email: p.email.trim().toLowerCase(),
        phone: p.phone.trim(),
        territory: p.territory.trim(),
        isPrimary: primary,
      }
      if (p.id) {
        const c = state.contacts.find((x) => x.id === p.id && x.tenantId === p.tenantId)
        if (c) Object.assign(c, values)
        return
      }
      state.contacts.push({
        id: nextId('lender_ae', state.contacts),
        lenderId: p.lenderId,
        tenantId: p.tenantId,
        ...values,
      })
    },
    /** Deletes an account executive. If it was the primary one, the first of the others takes over. */
    contactDeleted: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      const c = state.contacts.find(
        (x) => x.id === action.payload.id && x.tenantId === action.payload.tenantId,
      )
      if (!c) return
      state.contacts = state.contacts.filter((x) => x.id !== c.id)
      if (c.isPrimary) {
        const next = state.contacts.find((x) => x.lenderId === c.lenderId)
        if (next) next.isPrimary = true
      }
    },
    productToggled: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      const p = state.products.find(
        (x) => x.id === action.payload.id && x.tenantId === action.payload.tenantId,
      )
      if (p) p.isActive = !p.isActive
    },

    // ---- Submissions ----
    /** Records a loan sent to a lender. Only an active lender takes submissions, and a loan is not sent twice while one waits. */
    submissionRecorded: (
      state,
      action: PayloadAction<{
        tenantId: string
        loanId: string
        lenderId: string
        byUserId: string
        notes: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const lender = state.lenders.find((l) => l.id === p.lenderId && l.tenantId === p.tenantId)
      if (!lender || lender.status !== 'ACTIVE') return
      if (
        state.submissions.some(
          (s) =>
            s.tenantId === p.tenantId &&
            s.loanId === p.loanId &&
            s.lenderId === p.lenderId &&
            s.outcome === 'PENDING',
        )
      )
        return
      state.submissions.push({
        id: nextId('lender_submission', state.submissions),
        tenantId: p.tenantId,
        loanId: p.loanId,
        lenderId: p.lenderId,
        submittedByUserId: p.byUserId,
        submittedAt: p.at,
        outcome: 'PENDING',
        respondedAt: null,
        turnaroundDays: null,
        notes: clean(p.notes),
      })
    },
    /** Records the lender's answer, with how many days it took. Putting a submission back to waiting clears the answer. */
    submissionOutcomeSet: (
      state,
      action: PayloadAction<{
        id: string
        tenantId: string
        outcome: SubmissionOutcome
        notes: string
        at: string
      }>,
    ) => {
      const s = state.submissions.find(
        (x) => x.id === action.payload.id && x.tenantId === action.payload.tenantId,
      )
      if (!s) return
      s.outcome = action.payload.outcome
      if (action.payload.outcome === 'PENDING') {
        s.respondedAt = null
        s.turnaroundDays = null
      } else {
        s.respondedAt = action.payload.at
        s.turnaroundDays = turnaroundDays(s.submittedAt, action.payload.at)
      }
      const notes = clean(action.payload.notes)
      if (notes !== null) s.notes = notes
    },
    // ---- Lender matching ----
    /**
     * Gives a loan to a lender's product. The loan must be one of the organization's, the lender and the product must be on
     * offer, and the loan must pass every rule of the product; a loan has one lender at a time, so this replaces the last.
     */
    lenderAssignedToLoan: (
      state,
      action: PayloadAction<{
        tenantId: string
        loanId: string
        lenderId: string
        productId: string
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const loan = mortgageLoans.find((l) => l.id === p.loanId && l.tenantId === p.tenantId)
      const lender = state.lenders.find((l) => l.id === p.lenderId && l.tenantId === p.tenantId)
      const product = state.products.find(
        (x) => x.id === p.productId && x.lenderId === p.lenderId && x.tenantId === p.tenantId,
      )
      if (!loan || !lender || !product) return
      if (!matchProduct(loanFactsOf(loan), product, lender).eligible) return
      const row = {
        tenantId: p.tenantId,
        loanId: p.loanId,
        lenderId: p.lenderId,
        productId: p.productId,
        assignedByUserId: p.byUserId,
        assignedAt: p.at,
      }
      const old = state.assignments.find((a) => a.tenantId === p.tenantId && a.loanId === p.loanId)
      if (old) Object.assign(old, row)
      else state.assignments.push(row)
    },
    /** Takes a loan off its lender. */
    lenderRemovedFromLoan: (state, action: PayloadAction<{ tenantId: string; loanId: string }>) => {
      state.assignments = state.assignments.filter(
        (a) => !(a.tenantId === action.payload.tenantId && a.loanId === action.payload.loanId),
      )
    },
  },
})

export const {
  partnerSaved,
  partnerStatusChanged,
  partnerPortalChanged,
  partnerNoteAdded,
  feeAgreementSaved,
  feeTriggered,
  feePaid,
  feeCancelled,
  outboundReferred,
  outboundOutcomeSet,
  lenderSaved,
  lenderStatusChanged,
  guidelineSaved,
  guidelineDeleted,
  contactSaved,
  contactDeleted,
  productToggled,
  submissionRecorded,
  submissionOutcomeSet,
  lenderAssignedToLoan,
  lenderRemovedFromLoan,
} = partnersSlice.actions
export const partnersReducer = partnersSlice.reducer

type WithPartners = { teamAdminPartners: PartnersState }
export const selectPartnersState = (state: WithPartners) => state.teamAdminPartners
