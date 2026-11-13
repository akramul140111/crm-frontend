/**
 * The phases of each CRM's workflow and what has to be true before a lead or deal leaves each one, taken from "Mortgage CRM
 * – Workflow V1" and "Realtor CRM – Workflow V1". A phase's id is the milestone the sample pipelines' stages are mapped to,
 * so a stage knows which phase it belongs to.
 */

export type WorkflowCrm = 'MORTGAGE' | 'REALTOR'

export interface CriterionDef {
  /** Unique across both workflows. */
  id: string
  label: string
  /**
   * `auto`: worked out from the records (loan, offers, consent, milestones). `manual`: a person confirms it. A criterion that
   * is `auto` and `attestable` is read from the records first, and a person can confirm it when the records cannot say (the
   * outcome of a conversation, for example).
   */
  kind: 'auto' | 'manual'
  attestable?: boolean
}

export interface PhaseDef {
  /** The milestone key the pipeline stages of this phase are mapped to. */
  id: string
  /** The number the document gives it: "1", "3A", "3B". */
  number: string
  name: string
  /** What must be true to move on. Empty for the last phase. */
  criteria: CriterionDef[]
  /** The last phase of the workflow: nothing to exit to. */
  terminal?: boolean
}

const auto = (id: string, label: string, attestable = false): CriterionDef => ({
  id,
  label,
  kind: 'auto',
  attestable,
})
const manual = (id: string, label: string): CriterionDef => ({ id, label, kind: 'manual' })

export const MORTGAGE_PHASES: readonly PhaseDef[] = [
  {
    id: 'LEAD_INTAKE',
    number: '1',
    name: 'Lead Intake',
    criteria: [
      auto('m1.contact', 'Initial contact attempt completed (call, SMS or email)', true),
      auto('m1.responded', 'Borrower has responded or confirmed interest', true),
      auto('m1.intent', 'Basic intent verified (purchase or refinance)', true),
      auto('m1.consent', 'Permission to proceed with the qualification confirmed', true),
      auto('m1.engaged', 'Lead marked Engaged / Qualified for Review', true),
    ],
  },
  {
    id: 'PRE_QUALIFICATION_PRE_APPROVAL',
    number: '2',
    name: 'Pre-Qualification',
    criteria: [
      auto('m2.intent', 'Borrower intent confirmed (purchase or refinance)', true),
      manual('m2.review', 'Income, assets and liabilities reviewed at a high level'),
      manual('m2.credit', 'Credit review (soft pull) completed, if required'),
      manual('m2.eligible', 'Borrower preliminarily eligible for one or more loan options'),
      auto('m2.status', 'Pre-Qualified or Pre-Approved status set'),
    ],
  },
  {
    id: 'LOAN_SELECTION_SCENARIO_ANALYSIS',
    number: '3',
    name: 'Loan Type & Scenario Analysis',
    criteria: [
      auto('m3.selected', 'A loan scenario is selected by the Loan Officer'),
      manual('m3.guidelines', 'Selected scenario meets basic investor and guideline requirements'),
      auto('m3.type', 'Loan Officer selected the loan type to proceed with the application'),
    ],
  },
  {
    id: 'APPLICATION_PROCESSING',
    number: '4',
    name: 'Application & Processing',
    criteria: [
      auto('m4.app', 'Application (1003) is complete'),
      auto('m4.docs', 'Required initial documents are received'),
      manual('m4.disclosures', 'Disclosures are acknowledged'),
      auto('m4.submitted', 'File is submitted to underwriting'),
    ],
  },
  {
    id: 'UNDERWRITING_CLEAR_TO_CLOSE',
    number: '5',
    name: 'Underwriting & Clear to Close',
    criteria: [
      auto('m5.conditions', 'All underwriting conditions are cleared'),
      auto('m5.ctc', 'Loan is marked Clear to Close (CTC)'),
      manual('m5.instruction', 'Closing instruction is issued'),
    ],
  },
  {
    id: 'CLOSING_FUNDING',
    number: '6',
    name: 'Closing & Funding',
    criteria: [
      auto('m6.funded', 'Loan funding is confirmed'),
      auto('m6.status', 'Loan status is set to Closed / Funded'),
    ],
  },
  {
    id: 'POST_CLOSING_RETENTION',
    number: '7',
    name: 'Post-Closing & Retention',
    criteria: [],
    terminal: true,
  },
]

const REALTOR_PHASE_LIST: Record<string, PhaseDef> = {
  LEAD_CAPTURE: {
    id: 'LEAD_CAPTURE',
    number: '1',
    name: 'Lead Capture',
    criteria: [
      auto('r1.contact', 'Initial contact attempt completed (call, SMS or email)', true),
      auto('r1.responded', 'Lead has responded or engaged', true),
      auto('r1.intent', 'Basic intent identified (Buyer, Seller or Dual representative)', true),
      auto('r1.consent', 'Consent for continued communication confirmed', true),
      auto('r1.engaged', 'Lead status updated to Engaged / Qualified for Review', true),
    ],
  },
  CLIENT_QUALIFICATION: {
    id: 'CLIENT_QUALIFICATION',
    number: '2',
    name: 'Client Qualification',
    criteria: [
      auto('r2.type', 'Client type confirmed (Buyer, Seller or Both)', true),
      manual('r2.timeline', 'Timeline is identified'),
      auto('r2.info', 'Basic qualification information collected'),
      manual('r2.proceed', 'Client agrees to proceed to the next step'),
      auto('r2.portal', 'Buyer and seller portal activated'),
    ],
  },
  ACTIVE_SEARCH: {
    id: 'ACTIVE_SEARCH',
    number: '3A',
    name: 'Buyer Workflow',
    criteria: [
      auto('r3a.property', 'A specific property is selected'),
      manual('r3a.intent', 'Buyer confirms intent to submit an offer'),
      auto('r3a.offer', 'Offer preparation begins'),
    ],
  },
  LISTING_PERIOD: {
    id: 'LISTING_PERIOD',
    number: '3B',
    name: 'Seller Workflow',
    criteria: [
      auto('r3b.offer', 'At least one formal offer is received'),
      manual('r3b.review', 'Offer review begins with the seller'),
    ],
  },
  OFFER_NEGOTIATION: {
    id: 'OFFER_NEGOTIATION',
    number: '4',
    name: 'Offer & Negotiation',
    criteria: [
      auto('r4.accepted', 'An offer is formally accepted'),
      manual('r4.executed', 'Purchase agreement is executed by both parties'),
      manual('r4.allparties', 'Purchase agreement is fully executed by all required parties'),
    ],
  },
  UNDER_CONTRACT: {
    id: 'UNDER_CONTRACT',
    number: '5',
    name: 'Under Contract',
    criteria: [
      auto('r5.contingencies', 'All contingencies are cleared'),
      auto('r5.financing', 'Financing is approved or waived'),
      manual('r5.title', 'Title is cleared'),
      auto('r5.closingdate', 'Closing date is confirmed'),
    ],
  },
  CLOSING: {
    id: 'CLOSING',
    number: '6',
    name: 'Closing',
    criteria: [
      manual('r6.docs', 'Documents are signed'),
      manual('r6.funds', 'Funds are disbursed'),
      auto('r6.closed', 'Transaction status is set to Closed'),
    ],
  },
  POST_CLOSING_RELATIONSHIP: {
    id: 'POST_CLOSING_RELATIONSHIP',
    number: '7',
    name: 'Post-Closing & Relationship Management',
    criteria: [],
    terminal: true,
  },
}

const BUYER_ORDER = [
  'LEAD_CAPTURE',
  'CLIENT_QUALIFICATION',
  'ACTIVE_SEARCH',
  'OFFER_NEGOTIATION',
  'UNDER_CONTRACT',
  'CLOSING',
  'POST_CLOSING_RELATIONSHIP',
]
const SELLER_ORDER = BUYER_ORDER.map((id) => (id === 'ACTIVE_SEARCH' ? 'LISTING_PERIOD' : id))

export const REALTOR_BUYER_PHASES: readonly PhaseDef[] = BUYER_ORDER.map((id) => REALTOR_PHASE_LIST[id])
export const REALTOR_SELLER_PHASES: readonly PhaseDef[] = SELLER_ORDER.map((id) => REALTOR_PHASE_LIST[id])

/**
 * The phases a pipeline moves through, in order, or null for a pipeline the documents do not describe (a custom pipeline):
 * that one keeps its own stages. The Mortgage CRM has one list; the Realtor CRM has a buyer path and a seller path.
 */
export function phasesForPipeline(vertical: string, pipelineType: string | null): readonly PhaseDef[] | null {
  if (vertical === 'MORTGAGE') return MORTGAGE_PHASES
  if (vertical === 'REALTOR') {
    if (pipelineType === 'SELLER_LISTING') return REALTOR_SELLER_PHASES
    if (pipelineType === 'BUYER') return REALTOR_BUYER_PHASES
  }
  return null
}

export const ALL_PHASES: readonly PhaseDef[] = [...MORTGAGE_PHASES, ...Object.values(REALTOR_PHASE_LIST)]

export const criterionById = (id: string): CriterionDef | undefined =>
  ALL_PHASES.flatMap((p) => p.criteria).find((c) => c.id === id)

/** Why a lead left the line without finishing: the dispositions of the documents. */
export interface Disposition {
  id: string
  label: string
  /** `DEAD` ends the lead; `NURTURE` keeps it for long-term follow-up. */
  status: 'DEAD' | 'NURTURE'
}

export const DISPOSITIONS: Record<WorkflowCrm, readonly Disposition[]> = {
  MORTGAGE: [
    { id: 'NO_RESPONSE', label: 'No response', status: 'DEAD' },
    { id: 'NOT_INTERESTED', label: 'Not interested', status: 'DEAD' },
    { id: 'PENDING_CONSENT', label: 'Pending consent', status: 'NURTURE' },
    { id: 'NOT_QUALIFIED', label: 'Not qualified', status: 'DEAD' },
    { id: 'CREDIT_ISSUE', label: 'Credit issue', status: 'DEAD' },
    { id: 'INCOME_ISSUE', label: 'Income issue', status: 'DEAD' },
    { id: 'ASSETS_ISSUE', label: 'Assets issue', status: 'DEAD' },
    { id: 'DENIED', label: 'Underwriting denied', status: 'DEAD' },
    { id: 'WITHDRAWN', label: 'Withdrawn', status: 'DEAD' },
    { id: 'NURTURE', label: 'Nurture / long-term follow-up', status: 'NURTURE' },
  ],
  REALTOR: [
    { id: 'UNRESPONSIVE', label: 'Unresponsive', status: 'DEAD' },
    { id: 'NOT_INTERESTED', label: 'Not interested', status: 'DEAD' },
    { id: 'INVALID', label: 'Invalid', status: 'DEAD' },
    { id: 'FAILED', label: 'Failed / terminated', status: 'DEAD' },
    { id: 'NURTURE', label: 'Nurture / long-term follow-up', status: 'NURTURE' },
  ],
}

export const dispositionLabel = (crm: WorkflowCrm, id: string | null) =>
  DISPOSITIONS[crm].find((d) => d.id === id)?.label ?? null
