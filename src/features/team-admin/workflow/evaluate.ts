import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { SAMPLE_RECORDS, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { phasesForPipeline, type CriterionDef, type PhaseDef } from '@/features/team-admin/workflow/phases'
import { consentRecords } from '@/mocks/modules/compliance'
import { portalAccounts } from '@/mocks/modules/customer-portals'
import { loanConditions, loanDocuments } from '@/mocks/modules/loan-processing'
import { loanScenarios, mortgageLoans } from '@/mocks/modules/mortgage-crm'
import { offers, transactionMilestones, transactions } from '@/mocks/modules/offers-transactions'
import { pipelineStages, pipelines } from '@/mocks/modules/pipeline-workflow'
import { savedProperties } from '@/mocks/modules/property-management'
import { buyers, sellers } from '@/mocks/modules/realtor-crm'

/**
 * What is true of a lead's deal, read from the records: its loan, scenarios, documents and conditions in the Mortgage CRM;
 * its buyer or seller record, offers, transaction and milestones in the Realtor CRM; and its consent and portal. The
 * exit criteria of each phase are worked out from these.
 */
export interface LeadFacts {
  loan?: (typeof mortgageLoans)[number]
  scenarios: (typeof loanScenarios)[number][]
  documents: (typeof loanDocuments)[number][]
  conditions: (typeof loanConditions)[number][]
  buyer?: (typeof buyers)[number]
  seller?: (typeof sellers)[number]
  offers: (typeof offers)[number][]
  hasSavedProperty: boolean
  transaction?: (typeof transactions)[number]
  milestones: (typeof transactionMilestones)[number][]
  consentGranted: boolean
  portalActive: boolean
}

const CONSENT_CHANNELS = new Set(['CALL', 'SMS', 'EMAIL'])

export function leadFacts(
  lead: Pick<LeadRecord, 'id' | 'tenantId' | 'contactId'>,
  now = MOCK_NOW,
  /** The loan files, listings, offers and deals to read: the sample, plus what was made from a lead in this tab. */
  data: RecordsData = SAMPLE_RECORDS,
): LeadFacts {
  const { loans: mortgageLoans, buyers, sellers, offers, transactions, listings: propertyListings } = data
  const loan = mortgageLoans.find((l) => l.tenantId === lead.tenantId && l.leadId === lead.id)
  const buyer = buyers.find((b) => b.tenantId === lead.tenantId && b.leadId === lead.id)
  const seller = sellers.find((s) => s.tenantId === lead.tenantId && s.leadId === lead.id)
  const sellerListingIds = seller
    ? propertyListings.filter((l) => l.sellerId === seller.id).map((l) => l.id)
    : []
  const myOffers = offers.filter(
    (o) =>
      o.tenantId === lead.tenantId &&
      ((buyer && o.buyerId === buyer.id) || (o.listingId && sellerListingIds.includes(o.listingId))),
  )
  const transaction = transactions.find(
    (t) =>
      t.tenantId === lead.tenantId &&
      (t.leadId === lead.id || (buyer && t.buyerId === buyer.id) || (seller && t.sellerId === seller.id)),
  )
  return {
    loan,
    scenarios: loan ? loanScenarios.filter((s) => s.loanId === loan.id) : [],
    documents: loan ? loanDocuments.filter((d) => d.loanId === loan.id) : [],
    conditions: loan ? loanConditions.filter((c) => c.loanId === loan.id) : [],
    buyer,
    seller,
    offers: myOffers,
    hasSavedProperty: buyer ? savedProperties.some((s) => s.buyerId === buyer.id) : false,
    transaction,
    milestones: transaction ? transactionMilestones.filter((m) => m.transactionId === transaction.id) : [],
    consentGranted: consentRecords.some(
      (c) =>
        c.tenantId === lead.tenantId &&
        c.contactId === lead.contactId &&
        c.status === 'GRANTED' &&
        CONSENT_CHANNELS.has(c.channel) &&
        (!c.validUntil || Date.parse(c.validUntil) > now),
    ),
    portalActive: portalAccounts.some(
      (a) =>
        a.tenantId === lead.tenantId &&
        a.subjectType === 'CONTACT' &&
        a.subjectId === lead.contactId &&
        a.status === 'ACTIVE',
    ),
  }
}

type Check = { met: boolean; detail: string }
const ok = (detail: string): Check => ({ met: true, detail })
const no = (detail: string): Check => ({ met: false, detail })

const ENGAGED = new Set(['QUALIFIED', 'APPOINTMENT_SET', 'CONVERTED'])
const OPEN_CONDITION = new Set(['OPEN', 'REQUESTED', 'SUBMITTED', 'REJECTED'])
const CONTINGENCIES = new Set(['INSPECTION_CONTINGENCY', 'APPRAISAL', 'FINANCING_CONTINGENCY'])

type Evaluator = (lead: LeadRecord, f: LeadFacts) => Check

const contact: Evaluator = (l) =>
  l.lastContactedAt ? ok('A contact attempt is recorded.') : no('No contact attempt is recorded yet.')
const responded: Evaluator = (l) =>
  l.firstResponseMinutes != null ? ok('The lead has responded.') : no('The lead has not responded yet.')
const consent: Evaluator = (_l, f) =>
  f.consentGranted
    ? ok('Consent is on record.')
    : no('No current consent for call, SMS or email is on record.')
const engaged: Evaluator = (l) =>
  ENGAGED.has(l.status) ? ok('The lead is engaged.') : no('The lead is not yet marked Engaged / Qualified.')
const mortgageIntent: Evaluator = (l) =>
  l.intent === 'PURCHASE' || l.intent === 'REFINANCE'
    ? ok('Intent is purchase or refinance.')
    : no('Intent is not yet purchase or refinance.')
const clientType: Evaluator = (l) =>
  l.leadType === 'BUYER' || l.leadType === 'SELLER'
    ? ok('The client type is set.')
    : no('The client is not yet a buyer or seller.')

/** Criteria read from the records. Each answers with whether it is met and a sentence saying why. */
const EVALUATORS: Record<string, Evaluator> = {
  'm1.contact': contact,
  'm1.responded': responded,
  'm1.intent': mortgageIntent,
  'm1.consent': consent,
  'm1.engaged': engaged,
  'm2.intent': mortgageIntent,
  'm2.status': (_l, f) =>
    f.loan && f.loan.milestoneNumber >= 2
      ? ok('The loan is pre-qualified.')
      : no('No pre-qualified loan exists yet.'),
  'm3.selected': (_l, f) =>
    f.scenarios.some((s) => s.isSelected)
      ? ok('A scenario is selected.')
      : no('No loan scenario is selected yet.'),
  'm3.type': (_l, f) => (f.loan?.loanType ? ok('A loan type is chosen.') : no('No loan type is chosen yet.')),
  'm4.app': (_l, f) =>
    f.loan?.applicationDate
      ? ok('The application is complete.')
      : no('The application (1003) is not complete yet.'),
  'm4.docs': (_l, f) => {
    if (!f.loan) return no('There is no loan file yet.')
    const missing = f.documents.filter((d) => d.status === 'REQUESTED' || d.status === 'REJECTED').length
    if (f.documents.length === 0) return no('No documents have been requested or received.')
    return missing === 0
      ? ok('All requested documents are in.')
      : no(`${missing} requested documents are still missing or rejected.`)
  },
  'm4.submitted': (_l, f) =>
    f.loan && f.loan.milestoneNumber >= 5
      ? ok('The file is with underwriting.')
      : no('The file is not yet submitted to underwriting.'),
  'm5.conditions': (_l, f) => {
    if (!f.loan) return no('There is no loan file yet.')
    const open = f.conditions.filter((c) => OPEN_CONDITION.has(c.status)).length
    return open === 0
      ? ok('Every condition is cleared.')
      : no(`${open} underwriting conditions are not cleared.`)
  },
  'm5.ctc': (_l, f) =>
    f.loan && (f.loan.status === 'CLEAR_TO_CLOSE' || f.loan.status === 'CLOSED')
      ? ok('The loan is Clear to Close.')
      : no('The loan is not yet Clear to Close.'),
  'm6.funded': (_l, f) =>
    f.loan?.fundedAt ? ok('Funding is confirmed.') : no('Funding is not confirmed yet.'),
  'm6.status': (_l, f) =>
    f.loan?.status === 'CLOSED'
      ? ok('The loan is Closed / Funded.')
      : no('The loan is not Closed / Funded yet.'),

  'r1.contact': contact,
  'r1.responded': responded,
  'r1.intent': clientType,
  'r1.consent': consent,
  'r1.engaged': engaged,
  'r2.type': clientType,
  'r2.info': (_l, f) =>
    f.buyer || f.seller
      ? ok('Qualification details are on file.')
      : no('No buyer or seller details are on file yet.'),
  'r2.portal': (_l, f) =>
    f.portalActive ? ok('The portal is active.') : no('The client portal is not active yet.'),
  'r3a.property': (_l, f) =>
    f.hasSavedProperty || f.offers.length > 0
      ? ok('A property is selected.')
      : no('No property is selected yet.'),
  'r3a.offer': (_l, f) =>
    f.offers.length > 0 ? ok('An offer is being prepared.') : no('No offer has been started.'),
  'r3b.offer': (_l, f) =>
    f.offers.some((o) => o.status !== 'DRAFT')
      ? ok('A formal offer is in.')
      : no('No formal offer has been received yet.'),
  'r4.accepted': (_l, f) =>
    f.offers.some((o) => o.status === 'ACCEPTED')
      ? ok('An offer is accepted.')
      : no('No offer is accepted yet.'),
  'r5.contingencies': (_l, f) => {
    if (!f.transaction) return no('There is no transaction yet.')
    const open = f.milestones.filter(
      (m) => CONTINGENCIES.has(m.milestoneType) && m.status !== 'COMPLETED',
    ).length
    return open === 0 ? ok('Every contingency is cleared.') : no(`${open} contingencies are not cleared.`)
  },
  'r5.financing': (_l, f) => {
    if (!f.transaction) return no('There is no transaction yet.')
    if (f.transaction.financingType === 'CASH') return ok('A cash purchase: financing is waived.')
    return f.milestones.some((m) => m.milestoneType === 'FINANCING_CONTINGENCY' && m.status === 'COMPLETED')
      ? ok('Financing is approved.')
      : no('Financing is not approved yet.')
  },
  'r5.closingdate': (_l, f) =>
    f.transaction?.scheduledClosingDate ? ok('A closing date is set.') : no('No closing date is set yet.'),
  'r6.closed': (_l, f) =>
    f.transaction?.status === 'CLOSED'
      ? ok('The transaction is Closed.')
      : no('The transaction is not Closed yet.'),
}

/** The key under which a person's confirmation of a criterion is kept. */
export const attestKey = (leadId: string, criterionId: string) => `${leadId}|${criterionId}`

export interface CriterionResult {
  criterion: CriterionDef
  met: boolean
  /** Where the answer comes from: the records, a person who confirmed it, or nothing yet. */
  source: 'records' | 'confirmed' | 'pending'
  /** One sentence on why. */
  detail: string
}

/** The exit criteria of a phase for a lead, each met or not. */
export function evaluatePhase(
  phase: PhaseDef,
  lead: LeadRecord,
  facts: LeadFacts,
  confirmed: ReadonlySet<string>,
): CriterionResult[] {
  return phase.criteria.map((criterion) => {
    const wasConfirmed = confirmed.has(attestKey(lead.id, criterion.id))
    if (criterion.kind === 'manual') {
      return wasConfirmed
        ? { criterion, met: true, source: 'confirmed', detail: 'Confirmed by a team member.' }
        : { criterion, met: false, source: 'pending', detail: 'Waiting for a team member to confirm.' }
    }
    const check = (EVALUATORS[criterion.id] ?? (() => no('Not available.')))(lead, facts)
    if (check.met) return { criterion, met: true, source: 'records', detail: check.detail }
    if (criterion.attestable && wasConfirmed) {
      return { criterion, met: true, source: 'confirmed', detail: 'Confirmed by a team member.' }
    }
    return { criterion, met: false, source: 'pending', detail: check.detail }
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Where a pipeline's stages sit in the phases

export interface StageInfo {
  id: string
  name: string
  order: number
  category: string
  phaseId: string | null
}

export interface PhaseSlot {
  phase: PhaseDef
  /** The pipeline's stages in this phase, in order. Empty when the pipeline has no stage for it. */
  stages: StageInfo[]
}

/** The stages of a pipeline, in order, with the phase each belongs to. */
export function pipelineStagesInfo(pipelineId: string): StageInfo[] {
  return pipelineStages
    .filter((s) => s.pipelineId === pipelineId)
    .map((s) => ({
      id: s.id,
      name: s.name,
      order: s.order,
      category: s.stageCategory,
      phaseId: s.mappedMilestone ?? null,
    }))
    .sort((a, b) => a.order - b.order)
}

/**
 * The phases of a pipeline with the stages that sit in each, or null for a pipeline the documents do not describe. A
 * phase the pipeline has no stage for is still listed, because its exit criteria still apply to a lead that passes it.
 */
export function pipelineSlots(pipelineId: string): PhaseSlot[] | null {
  const pipeline = pipelines.find((p) => p.id === pipelineId)
  if (!pipeline) return null
  const phases = phasesForPipeline(pipeline.vertical, pipeline.pipelineType)
  if (!phases) return null
  const stages = pipelineStagesInfo(pipelineId)
  if (!stages.some((s) => s.phaseId)) return null
  return phases.map((phase) => ({ phase, stages: stages.filter((s) => s.phaseId === phase.id) }))
}

export const slotIndexOfStage = (slots: readonly PhaseSlot[], stageId: string) =>
  slots.findIndex((slot) => slot.stages.some((s) => s.id === stageId))

export interface PhaseBlockers {
  phase: PhaseDef
  /** The criteria of the phase that are not met. */
  unmet: CriterionResult[]
}

export interface MoveCheck {
  allowed: boolean
  /** Moving within a phase, to a later phase, or back to an earlier one. */
  direction: 'SAME' | 'FORWARD' | 'BACK' | 'FREE'
  /** For a forward move, what stands in the way, phase by phase. */
  blockers: PhaseBlockers[]
  /** For a forward move, every phase it passes with all its criteria, met or not. */
  passed: Array<{ phase: PhaseDef; results: CriterionResult[] }>
}

/**
 * Whether a lead may move to a stage. Moving back, or within a phase, is always allowed. Moving forward needs the exit
 * criteria of the lead's phase, and of every phase the move passes, to be met (a phase the pipeline has no stage for
 * still counts). A pipeline the documents do not describe moves freely.
 */
export function checkMove(args: {
  lead: LeadRecord
  targetStageId: string
  confirmed: ReadonlySet<string>
  facts?: LeadFacts
}): MoveCheck {
  const { lead, targetStageId, confirmed } = args
  const slots = pipelineSlots(lead.pipelineId)
  if (!slots) return { allowed: true, direction: 'FREE', blockers: [], passed: [] }
  const from = slotIndexOfStage(slots, lead.stageId)
  const to = slotIndexOfStage(slots, targetStageId)
  if (from < 0 || to < 0 || to === from) return { allowed: true, direction: 'SAME', blockers: [], passed: [] }
  if (to < from) return { allowed: true, direction: 'BACK', blockers: [], passed: [] }
  const facts = args.facts ?? leadFacts(lead)
  const blockers: PhaseBlockers[] = []
  const passed: MoveCheck['passed'] = []
  for (let i = from; i < to; i += 1) {
    const results = evaluatePhase(slots[i].phase, lead, facts, confirmed)
    passed.push({ phase: slots[i].phase, results })
    const unmet = results.filter((r) => !r.met)
    if (unmet.length > 0) blockers.push({ phase: slots[i].phase, unmet })
  }
  return { allowed: blockers.length === 0, direction: 'FORWARD', blockers, passed }
}
