import { z } from 'zod'
import {
  buildPartner,
  defaultPackage,
  partnerNameTaken,
} from '@/features/super-admin/white-label/partners/partners'
import { platformTiers } from '@/features/super-admin/white-label/shared/records'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner, PartnerApplication, PartnerApplicationStatus } from '@/mocks/white-label/types'

export interface ApplicationSummary {
  total: number
  pending: number
  underReview: number
  approved: number
  rejected: number
}

export function summarizeApplications(applications: readonly PartnerApplication[]): ApplicationSummary {
  const count = (status: PartnerApplicationStatus) => applications.filter((a) => a.status === status).length
  return {
    total: applications.length,
    pending: count('PENDING'),
    underReview: count('UNDER_REVIEW'),
    approved: count('APPROVED'),
    rejected: count('REJECTED'),
  }
}

/** What can be done to an application in each status. An approved or rejected application is final. */
export const APPLICATION_ACTIONS: Record<
  PartnerApplicationStatus,
  { startReview: boolean; decide: boolean }
> = {
  PENDING: { startReview: true, decide: true },
  UNDER_REVIEW: { startReview: false, decide: true },
  APPROVED: { startReview: false, decide: false },
  REJECTED: { startReview: false, decide: false },
}

export const rejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Say why in at least 10 characters')
    .max(300, 'Use 300 characters or fewer'),
})
export type RejectValues = z.infer<typeof rejectSchema>

export const noteSchema = z.object({
  text: z
    .string()
    .trim()
    .min(3, 'Write a note of at least 3 characters')
    .max(500, 'Use 500 characters or fewer'),
})
export type NoteValues = z.infer<typeof noteSchema>

export type ApprovalResult = { ok: true; partner: Partner; plan: Plan } | { ok: false; error: string }

/**
 * What approving an application creates: a pending partner of the application's own CRM, with the default
 * platform share and a default package made from the platform tier that was asked for. It is refused when
 * that tier is not an active platform plan of the CRM, or the CRM already has a partner with that name.
 */
export function approval(input: {
  application: PartnerApplication
  partners: readonly Partner[]
  plans: readonly Plan[]
  actorUserId: string
  at: string
}): ApprovalResult {
  const { application, partners, plans, actorUserId, at } = input
  const tier = platformTiers(plans).find((p) => p.id === application.requestedPlanId)
  if (!tier) {
    return { ok: false, error: 'The plan that was asked for is not an active platform plan of this product.' }
  }
  if (partnerNameTaken(partners, application.companyName)) {
    return { ok: false, error: `A partner called ${application.companyName} already exists in this product.` }
  }
  const partner = buildPartner({
    crm: application.crm,
    values: {
      name: application.companyName,
      legalName: `${application.companyName} LLC`,
      contactName: application.applicantName,
      contactEmail: application.email,
      contactPhone: application.phone,
      billingEmail: application.email,
      supportEmail: application.email,
      platformSharePercent: 20,
      maxSubTenants: Math.max(application.expectedSubTenants, 1),
      tierPlanId: tier.id,
    },
    existing: partners,
    actorUserId,
    at,
    applicationId: application.id,
  })
  const plan = defaultPackage(
    application.crm,
    partner,
    tier,
    plans.map((p) => p.id),
    at,
  )
  return { ok: true, partner: { ...partner, planId: plan.id }, plan }
}
