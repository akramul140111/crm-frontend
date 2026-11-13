import type { StatusTone } from '@/components/admin/status-badge'
import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import { SAMPLE_RECORDS, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import { loanConditions } from '@/mocks/modules/loan-processing'
import { loanMilestones } from '@/mocks/modules/mortgage-crm'
import { pipelineStages, pipelines } from '@/mocks/modules/pipeline-workflow'
import { MORTGAGE_PHASES } from '@/features/team-admin/workflow/phases'

const DAY = 24 * 3600 * 1000

/** The steps a loan file moves through, in order. A file that stops (withdrawn, denied, suspended) leaves the line. */
export const LOAN_STEPS = [
  'SCENARIO_ANALYSIS',
  'PRE_QUALIFICATION',
  'PRE_APPROVED',
  'PROCESSING',
  'UNDERWRITING',
  'CONDITIONALLY_APPROVED',
  'CLEAR_TO_CLOSE',
  'CLOSED',
] as const

export const STOPPED_STATUSES: ReadonlySet<string> = new Set(['WITHDRAWN', 'DENIED', 'SUSPENDED'])
const OPEN_CONDITION_STATUSES = new Set(['OPEN', 'REQUESTED', 'SUBMITTED'])

export const STEP_LABEL: Record<string, string> = {
  SCENARIO_ANALYSIS: 'Scenario analysis',
  PRE_QUALIFICATION: 'Pre-qualification',
  PRE_APPROVED: 'Pre-approved',
  PROCESSING: 'Processing',
  UNDERWRITING: 'Underwriting',
  CONDITIONALLY_APPROVED: 'Conditionally approved',
  CLEAR_TO_CLOSE: 'Clear to close',
  CLOSED: 'Closed',
  WITHDRAWN: 'Withdrawn',
  DENIED: 'Denied',
  SUSPENDED: 'Suspended',
}

/**
 * The phase of the Mortgage workflow a loan file is in, by its status. The documents have seven phases; a file's status has
 * more steps than that, so several statuses share a phase (pre-qualification and pre-approval, for example).
 */
export const PHASE_OF_STATUS: Record<string, string> = {
  SCENARIO_ANALYSIS: 'LOAN_SELECTION_SCENARIO_ANALYSIS',
  PRE_QUALIFICATION: 'PRE_QUALIFICATION_PRE_APPROVAL',
  PRE_APPROVED: 'PRE_QUALIFICATION_PRE_APPROVAL',
  PROCESSING: 'APPLICATION_PROCESSING',
  UNDERWRITING: 'UNDERWRITING_CLEAR_TO_CLOSE',
  CONDITIONALLY_APPROVED: 'UNDERWRITING_CLEAR_TO_CLOSE',
  CLEAR_TO_CLOSE: 'UNDERWRITING_CLEAR_TO_CLOSE',
  CLOSED: 'CLOSING_FUNDING',
}

export const statusLabel = (status: string) => STEP_LABEL[status] ?? humanize(status)

/** The colour of a loan file's status: green when it is closed or clear to close, grey when it stopped, blue while it moves. */
export const loanStatusTone = (status: string): StatusTone =>
  status === 'CLOSED' || status === 'CLEAR_TO_CLOSE'
    ? 'success'
    : STOPPED_STATUSES.has(status)
      ? 'neutral'
      : 'info'

export interface LoanFileRow {
  id: string
  loanNumber: string
  /** The lead the loan came from, so its phase can be checked against the lead's records. */
  leadId: string | null
  borrower: string
  purpose: string
  loanType: string
  amount: number
  status: string
  /** The milestone of the 7-step loan flow the file is at, in words. */
  milestone: string
  milestoneNumber: number
  stage: string
  /** The pipeline the file is in: Purchase, Refinance, HELOC or Commercial. */
  pipelineId: string
  pipelineName: string
  /** The kind of the pipeline, such as PURCHASE or HELOC. */
  pipelineType: string
  /** The Mortgage workflow phase the file is in, or null for a file that stopped. */
  phaseId: string | null
  loanOfficerId: string
  processorId: string | null
  expectedClosing: string | null
  closedAt: string | null
  ltv: number | null
  rate: number | null
  openConditions: number
  /** Whether the file is still moving: not closed, withdrawn, denied or suspended. */
  active: boolean
}

/** The loan files of one organization, with the borrower's name and how many conditions are still open. */
export function loanFileRows(tenantId: string | null, data: RecordsData = SAMPLE_RECORDS): LoanFileRow[] {
  const { loans: mortgageLoans, borrowers } = data
  return mortgageLoans
    .filter((l) => l.tenantId === tenantId)
    .map((l) => {
      const borrower = borrowers.find((b) => b.id === l.primaryBorrowerId)
      return {
        id: l.id,
        loanNumber: l.loanNumber,
        leadId: l.leadId ?? null,
        borrower: borrower?.fullName ?? 'Unknown borrower',
        purpose: l.loanPurpose,
        loanType: l.loanType,
        amount: l.loanAmount,
        status: l.status,
        milestone: humanize(l.currentMilestone),
        milestoneNumber: l.milestoneNumber,
        stage: pipelineStages.find((s) => s.id === l.pipelineStageId)?.name ?? 'No stage',
        pipelineId: l.pipelineId,
        pipelineName: pipelines.find((p) => p.id === l.pipelineId)?.name ?? 'No pipeline',
        pipelineType: pipelines.find((p) => p.id === l.pipelineId)?.pipelineType ?? '',
        phaseId: PHASE_OF_STATUS[l.status] ?? null,
        loanOfficerId: l.loanOfficerId,
        processorId: l.processorId,
        expectedClosing: l.expectedClosingDate,
        closedAt: l.closedAt,
        ltv: l.ltv ?? null,
        rate: l.interestRatePercent ?? null,
        openConditions: loanConditions.filter(
          (c) => c.loanId === l.id && OPEN_CONDITION_STATUSES.has(c.status),
        ).length,
        active: l.status !== 'CLOSED' && !STOPPED_STATUSES.has(l.status),
      }
    })
}

export interface LoanSummary {
  active: number
  pipelineAmount: number
  closingSoon: number
  openConditions: number
}

/** The headline numbers: files still moving, what they are worth, what closes in the next 30 days, conditions to clear. */
export function summarizeLoans(rows: readonly LoanFileRow[], now = MOCK_NOW): LoanSummary {
  const active = rows.filter((r) => r.active)
  return {
    active: active.length,
    pipelineAmount: active.reduce((sum, r) => sum + r.amount, 0),
    closingSoon: active.filter((r) => {
      const t = r.expectedClosing ? Date.parse(r.expectedClosing) : NaN
      return t >= now - DAY && t <= now + 30 * DAY
    }).length,
    openConditions: active.reduce((sum, r) => sum + r.openConditions, 0),
  }
}

export interface BoardColumn {
  phaseId: string
  /** The phase number from the documents. */
  number: string
  label: string
  files: LoanFileRow[]
  amount: number
}

/** One column per phase of the Mortgage workflow, in order, with the files in it and what they add up to. Files that stopped are not in a column. */
export function loanBoard(rows: readonly LoanFileRow[]): BoardColumn[] {
  return MORTGAGE_PHASES.map((phase) => {
    const files = rows.filter((r) => r.phaseId === phase.id)
    return {
      phaseId: phase.id,
      number: phase.number,
      label: phase.name,
      files,
      amount: files.reduce((sum, f) => sum + f.amount, 0),
    }
  })
}

export interface MilestoneRow {
  id: string
  number: number
  name: string
  status: string
  completedAt: string | null
  dueDate: string | null
}

export const milestonesOf = (loanId: string): MilestoneRow[] =>
  loanMilestones
    .filter((m) => m.loanId === loanId)
    .map((m) => ({
      id: m.id,
      number: m.milestoneNumber,
      name: m.name,
      status: m.status,
      completedAt: m.completedAt,
      dueDate: m.dueDate,
    }))
    .sort((a, b) => a.number - b.number)

export interface ConditionRow {
  id: string
  description: string
  status: string
  dueDate: string | null
  category: string
}

export const conditionsOf = (loanId: string): ConditionRow[] =>
  loanConditions
    .filter((c) => c.loanId === loanId)
    .map((c) => ({
      id: c.id,
      description: c.description,
      status: c.status,
      dueDate: c.dueDate,
      category: c.category,
    }))

export interface LoanPipeline {
  id: string
  name: string
  type: string
}

/** The Mortgage pipelines of one organization (Purchase, Refinance, HELOC, Commercial), whether or not they hold a file yet. */
export const loanPipelines = (tenantId: string | null): LoanPipeline[] =>
  tenantId === null
    ? []
    : pipelines
        .filter((p) => p.tenantId === tenantId && p.vertical === 'MORTGAGE')
        .map((p) => ({ id: p.id, name: p.name, type: p.pipelineType }))

/** The "stage" of the list that shows every file. */
export const ALL_STAGES = 'ALL'
/** The "stage" of the files that stopped (withdrawn, denied, suspended): they are in no phase. */
export const STOPPED_STAGE = 'STOPPED'

/** The stage of the list a file is under: its workflow phase, or the stopped files. */
export const stageOfRow = (row: Pick<LoanFileRow, 'phaseId'>) => row.phaseId ?? STOPPED_STAGE

export interface StageEntry {
  id: string
  /** The phase number from the documents; null for "All stages" and the stopped files. */
  number: string | null
  label: string
  files: number
  amount: number
}

/**
 * The list of stages beside the files: "All stages", then the seven phases of the Mortgage workflow in order, then the
 * files that stopped, each with how many files are in it and what they add up to.
 */
export function stageList(rows: readonly LoanFileRow[]): StageEntry[] {
  const entry = (
    id: string,
    number: string | null,
    label: string,
    inStage: readonly LoanFileRow[],
  ): StageEntry => ({
    id,
    number,
    label,
    files: inStage.length,
    amount: inStage.reduce((sum, r) => sum + r.amount, 0),
  })
  return [
    entry(ALL_STAGES, null, 'All stages', rows),
    ...MORTGAGE_PHASES.map((p) =>
      entry(
        p.id,
        p.number,
        p.name,
        rows.filter((r) => r.phaseId === p.id),
      ),
    ),
    entry(
      STOPPED_STAGE,
      null,
      'Not moving forward',
      rows.filter((r) => r.phaseId === null),
    ),
  ]
}
