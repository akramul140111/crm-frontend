import { z } from 'zod'
import { planOptionsFor, tenantNameTaken } from '@/features/super-admin/tenant-management/tenants/tenants'
import type { Plan } from '@/mocks/commercial/types'
import type { Tenant, TenantApplication } from '@/mocks/tenant-management/types'

export interface ApplicationSummary {
  total: number
  pending: number
  underReview: number
  approved: number
  rejected: number
}

export function summarizeApplications(applications: readonly TenantApplication[]): ApplicationSummary {
  const count = (status: TenantApplication['status']) =>
    applications.filter((a) => a.status === status).length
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
  TenantApplication['status'],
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

/** An id that no note of the application has. */
export const nextNoteId = (application: TenantApplication) => {
  const highest = application.notes.reduce((max, note) => {
    const n = Number(note.id.split('_note_')[1])
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${application.id}_note_${highest + 1}`
}

export type ApprovalCheck = { ok: true; plan: Plan } | { ok: false; error: string }

/**
 * Whether an application can be approved now: its requested plan must be an active plan of the same CRM
 * that the applicant may have (a partner's package only for that partner's referrals), and the CRM must not
 * have a tenant with the company's name already.
 */
export function approvalCheck(
  application: TenantApplication,
  tenants: readonly Tenant[],
  plans: readonly Plan[],
): ApprovalCheck {
  const plan = planOptionsFor(plans, application.referredByResellerId).find(
    (p) => p.id === application.requestedPlanId,
  )
  if (!plan) {
    return {
      ok: false,
      error: 'The plan that was asked for is not an active plan this applicant can have.',
    }
  }
  if (tenantNameTaken(tenants, application.companyName)) {
    return { ok: false, error: `A tenant called ${application.companyName} already exists in this product.` }
  }
  return { ok: true, plan }
}
