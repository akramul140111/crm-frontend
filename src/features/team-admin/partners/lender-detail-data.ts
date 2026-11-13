import {
  SUBMISSION_OUTCOMES,
  type LenderProduct,
  type LenderSubmission,
  type LoanLenderAssignment,
  type SubmissionOutcome,
} from '@/features/team-admin/partners/partner-types'
import { usd } from '@/features/team-admin/partners/partner-model'

/** The eligibility of a product in a line: credit, loan to value, debt to income, loan size and states. */
export const eligibilityText = (p: LenderProduct) =>
  `Credit ${p.eligibility.minCreditScore}+ · LTV up to ${p.eligibility.maxLtv}% · DTI up to ${p.eligibility.maxDti}% · ${usd(p.eligibility.minLoanAmount)} to ${usd(p.eligibility.maxLoanAmount)} · ${p.eligibility.states.join(', ')}`

export interface OutcomeShare {
  outcome: SubmissionOutcome
  count: number
  /** The count against the most common answer, 0 to 1: the length of its bar. */
  share: number
}

/** How the loans sent to a lender were answered, in the order of the answers, leaving out the ones nobody got. */
export function outcomeMix(submissions: ReadonlyArray<Pick<LenderSubmission, 'outcome'>>): OutcomeShare[] {
  const rows = SUBMISSION_OUTCOMES.map((outcome) => ({
    outcome,
    count: submissions.filter((s) => s.outcome === outcome).length,
  })).filter((r) => r.count > 0)
  const biggest = Math.max(0, ...rows.map((r) => r.count))
  return rows.map((r) => ({ ...r, share: biggest === 0 ? 0 : r.count / biggest }))
}

export interface ProductCounts {
  total: number
  active: number
}

export const productCounts = (products: ReadonlyArray<Pick<LenderProduct, 'isActive'>>): ProductCounts => ({
  total: products.length,
  active: products.filter((p) => p.isActive).length,
})

export interface AssignedLoan {
  assignment: LoanLenderAssignment
  /** The product the loan was given to, or null when the product is gone or none was chosen. */
  product: LenderProduct | null
}

/** The loans of the organization that were given to a lender, newest assignment first (the ones with no date last). */
export function assignedLoans(
  assignments: readonly LoanLenderAssignment[],
  tenantId: string,
  lenderId: string,
  products: readonly LenderProduct[],
): AssignedLoan[] {
  return assignments
    .filter((a) => a.tenantId === tenantId && a.lenderId === lenderId)
    .map((assignment) => ({
      assignment,
      product: products.find((p) => p.id === assignment.productId) ?? null,
    }))
    .sort(
      (a, b) =>
        (b.assignment.assignedAt ? Date.parse(b.assignment.assignedAt) : 0) -
        (a.assignment.assignedAt ? Date.parse(a.assignment.assignedAt) : 0),
    )
}

/** The rank the sample's performance data gives a lender for a kind of loan, as "#1", or a dash when it has none. */
export const rankText = (ranks: Record<string, number> | undefined, dealType: string) =>
  ranks?.[dealType] ? `#${ranks[dealType]}` : '—'
