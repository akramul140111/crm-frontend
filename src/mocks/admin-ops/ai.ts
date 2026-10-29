import { crmsOfTenant } from '@/features/super-admin/platform-control/shared/lookups'
import aiConversationMemory from '@/mocks/18-ai-features/ai-conversation-memory.json'
import aiChannelDecisions from '@/mocks/18-ai-features/ai-channel-decisions.json'
import aiConversionPredictions from '@/mocks/18-ai-features/ai-conversion-predictions.json'
import {
  aiExecutionLogs,
  aiGuardrailEvents,
  aiModels,
  aiVoiceCallSchedules,
} from '@/mocks/modules/ai-features'
import leadActivities from '@/mocks/05-lead-management/lead-activities.json'
import leadScores from '@/mocks/05-lead-management/lead-scores.json'
import portalActivities from '@/mocks/14-customer-portals/portal-activities.json'
import propertyInteractions from '@/mocks/12-property-management/property-interactions.json'
import savedSearches from '@/mocks/12-property-management/saved-searches.json'
import emailLogs from '@/mocks/17-communication/email-logs.json'
import borrowers from '@/mocks/06-mortgage-crm/borrowers.json'
import coBorrowers from '@/mocks/06-mortgage-crm/co-borrowers.json'
import mortgageLoans from '@/mocks/06-mortgage-crm/mortgage-loans.json'
import loanDocuments from '@/mocks/07-loan-processing/loan-documents.json'
import documentExtractions from '@/mocks/07-loan-processing/document-extractions.json'
import financialAssessments from '@/mocks/08-underwriting/financial-assessments.json'
import underwritingReviews from '@/mocks/08-underwriting/underwriting-reviews.json'
import lenderMatches from '@/mocks/09-lender-management/lender-matches.json'
import lenderSubmissions from '@/mocks/09-lender-management/lender-submissions.json'
import buyers from '@/mocks/11-realtor-crm/buyers.json'
import sellers from '@/mocks/11-realtor-crm/sellers.json'
import coClients from '@/mocks/11-realtor-crm/co-clients.json'
import openHouseSignins from '@/mocks/11-realtor-crm/open-house-signins.json'
import properties from '@/mocks/12-property-management/properties.json'
import propertyShowings from '@/mocks/12-property-management/property-showings.json'
import showingFeedback from '@/mocks/12-property-management/showing-feedback.json'
import offers from '@/mocks/13-offers-transactions/offers.json'
import transactions from '@/mocks/13-offers-transactions/transactions.json'

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH'
export type ApprovalStatus = 'APPROVED' | 'PENDING_REVIEW' | 'NOT_SUBMITTED' | 'REJECTED'
export type ModelStatus = 'DEPLOYED' | 'TESTING' | 'TRAINING' | 'DEACTIVATED'
export type Product = 'MORTGAGE' | 'REALTOR'

const productsOfTenant = (tenantId: string | null): Product[] =>
  crmsOfTenant(tenantId).map((c) => (c === 'mortgage' ? 'MORTGAGE' : 'REALTOR'))

// ---- AI events: model executions, guardrail events and AI call-flow runs, one list -------------------------------

export type AiEventKind = 'EXECUTION' | 'GUARDRAIL' | 'FLOW_RUN'
export type AiEventStatus = 'SUCCESS' | 'BLOCKED' | 'WARNING' | 'PENDING'

export interface AiEventRow {
  id: string
  at: string
  kind: AiEventKind
  feature: string
  modelId: string | null
  flowId: string | null
  tenantId: string | null
  products: Product[]
  status: AiEventStatus
  risk: RiskLevel
  entityType: string
  summary: string
  inputs: string
  reasoning: string
  guardrails: string[]
  tokens: number
  latencyMs: number
  hitlReview: boolean
}

export interface CallFlowStep {
  id: string
  kind:
    | 'GREETING'
    | 'DISCLOSURE'
    | 'CONSENT_CHECK'
    | 'CALL_WINDOW_CHECK'
    | 'QUALIFY'
    | 'SCHEDULE'
    | 'HANDOFF'
    | 'VOICEMAIL'
    | 'END'
  label: string
  /** What must hold to continue, when the step is a check. */
  condition: string | null
  /** Where the flow goes when the condition fails. */
  otherwise: string | null
}

export interface CallFlowRow {
  id: string
  name: string
  purpose: string
  status: 'ACTIVE' | 'PAUSED' | 'DRAFT'
  modelId: string
  products: Product[]
  trigger: string
  approvalMode: 'PRE_APPROVAL' | 'POST_REVIEW'
  scriptTemplateId: string | null
  steps: CallFlowStep[]
  updatedAt: string
}

export interface FlowRunRow {
  id: string
  flowId: string
  tenantId: string
  scheduledFor: string
  status: 'COMPLETED' | 'SCHEDULED' | 'CANCELLED' | 'BLOCKED_NO_CONSENT' | 'DEFERRED'
  approvalStatus: 'APPROVED' | 'PENDING' | 'REJECTED'
  callWindow: 'PASS' | 'FAIL'
  outcome: string
  durationSeconds: number
  /** Always true here: no call was placed, this is sample data. */
  mock: true
}

const step = (
  id: string,
  kind: CallFlowStep['kind'],
  label: string,
  condition: string | null = null,
  otherwise: string | null = null,
): CallFlowStep => ({ id, kind, label, condition, otherwise })

export const callFlowRows: readonly CallFlowRow[] = [
  {
    id: 'flow_speed_to_lead',
    name: 'Speed-to-lead intro call',
    purpose: 'Calls a new lead within minutes to introduce the agent and offer a time to talk.',
    status: 'ACTIVE',
    modelId: 'ai_model_005',
    products: ['MORTGAGE', 'REALTOR'],
    trigger: 'New lead with call consent',
    approvalMode: 'PRE_APPROVAL',
    scriptTemplateId: 'comm_template_009',
    updatedAt: '2026-09-28T14:00:00Z',
    steps: [
      step(
        's1',
        'CONSENT_CHECK',
        'Check call consent',
        'A valid call consent is on record',
        'Stop: log as blocked, no call',
      ),
      step(
        's2',
        'CALL_WINDOW_CHECK',
        "Check the lead's local calling window",
        'Inside the allowed local hours',
        'Defer to the next window',
      ),
      step('s3', 'DISCLOSURE', 'Play the recording disclosure'),
      step('s4', 'GREETING', 'Greet and introduce the agent'),
      step('s5', 'QUALIFY', 'Ask two qualifying questions'),
      step(
        's6',
        'SCHEDULE',
        'Offer an appointment time',
        'The lead wants to talk',
        'Leave a voicemail script',
      ),
      step('s7', 'END', 'End and write a summary for review'),
    ],
  },
  {
    id: 'flow_appointment',
    name: 'Appointment confirmation and reminder',
    purpose: 'Confirms an upcoming appointment and offers to reschedule.',
    status: 'ACTIVE',
    modelId: 'ai_model_005',
    products: ['MORTGAGE', 'REALTOR'],
    trigger: 'Appointment within 24 hours',
    approvalMode: 'PRE_APPROVAL',
    scriptTemplateId: 'comm_template_009',
    updatedAt: '2026-09-12T10:00:00Z',
    steps: [
      step(
        's1',
        'CONSENT_CHECK',
        'Check call consent',
        'A valid call consent is on record',
        'Send no call; create a task',
      ),
      step(
        's2',
        'CALL_WINDOW_CHECK',
        'Check calling window',
        'Inside the allowed local hours',
        'Defer to the next window',
      ),
      step('s3', 'DISCLOSURE', 'Play the recording disclosure'),
      step(
        's4',
        'SCHEDULE',
        'Confirm or move the appointment',
        'The lead asks to move it',
        'Confirm and end',
      ),
      step('s5', 'HANDOFF', 'Hand over to the agent if the lead has a question'),
      step('s6', 'END', 'End and log the outcome'),
    ],
  },
  {
    id: 'flow_resurrection',
    name: 'Lead resurrection call',
    purpose: 'Re-engages an inactive lead the system finds worth another try.',
    status: 'ACTIVE',
    modelId: 'ai_model_006',
    products: ['MORTGAGE', 'REALTOR'],
    trigger: 'AI resurrection eligibility',
    approvalMode: 'PRE_APPROVAL',
    scriptTemplateId: 'comm_template_010',
    updatedAt: '2026-10-02T09:00:00Z',
    steps: [
      step(
        's1',
        'CONSENT_CHECK',
        'Check call consent',
        'A valid call consent is on record',
        'Stop: log as blocked',
      ),
      step('s2', 'CALL_WINDOW_CHECK', 'Check calling window', 'Inside the allowed local hours', 'Defer'),
      step('s3', 'DISCLOSURE', 'Play the recording disclosure'),
      step('s4', 'GREETING', 'Re-introduce and ask if plans changed'),
      step(
        's5',
        'QUALIFY',
        'Capture the new timeline',
        'The lead is still interested',
        'Mark as not interested and end',
      ),
      step('s6', 'VOICEMAIL', 'Leave the resurrection voicemail when nobody answers'),
      step('s7', 'END', 'End and write a summary for review'),
    ],
  },
  {
    id: 'flow_showing_reschedule',
    name: 'Missed showing reschedule',
    purpose: 'Calls a buyer after a missed showing to book a new time.',
    status: 'ACTIVE',
    modelId: 'ai_model_005',
    products: ['REALTOR'],
    trigger: 'Showing marked as missed',
    approvalMode: 'PRE_APPROVAL',
    scriptTemplateId: null,
    updatedAt: '2026-08-30T16:00:00Z',
    steps: [
      step(
        's1',
        'CONSENT_CHECK',
        'Check call consent',
        'A valid call consent is on record',
        'Send no call; create a task',
      ),
      step('s2', 'CALL_WINDOW_CHECK', 'Check calling window', 'Inside the allowed local hours', 'Defer'),
      step('s3', 'GREETING', 'Ask what happened'),
      step('s4', 'SCHEDULE', 'Offer two new showing times'),
      step('s5', 'END', 'End and update the showing'),
    ],
  },
  {
    id: 'flow_doc_chase',
    name: 'Document request follow-up',
    purpose: 'Reminds a borrower about outstanding loan documents.',
    status: 'PAUSED',
    modelId: 'ai_model_005',
    products: ['MORTGAGE'],
    trigger: 'A document request is 3 days old',
    approvalMode: 'PRE_APPROVAL',
    scriptTemplateId: null,
    updatedAt: '2026-09-20T13:00:00Z',
    steps: [
      step(
        's1',
        'CONSENT_CHECK',
        'Check call consent',
        'A valid call consent is on record',
        'Send no call; email the reminder instead',
      ),
      step('s2', 'CALL_WINDOW_CHECK', 'Check calling window', 'Inside the allowed local hours', 'Defer'),
      step('s3', 'GREETING', 'Name the missing documents'),
      step('s4', 'HANDOFF', 'Hand over to the processor if the borrower has questions'),
      step('s5', 'END', 'End and log the outcome'),
    ],
  },
  {
    id: 'flow_post_close',
    name: 'Post-closing check-in',
    purpose: 'A friendly check-in after closing, with a referral ask. Not live yet.',
    status: 'DRAFT',
    modelId: 'ai_model_006',
    products: ['MORTGAGE', 'REALTOR'],
    trigger: '30 days after closing',
    approvalMode: 'POST_REVIEW',
    scriptTemplateId: null,
    updatedAt: '2026-10-15T11:00:00Z',
    steps: [
      step(
        's1',
        'CONSENT_CHECK',
        'Check call consent',
        'A valid call consent is on record',
        'Stop: log as blocked',
      ),
      step('s2', 'GREETING', 'Thank the client'),
      step('s3', 'QUALIFY', 'Ask how the move or loan is going'),
      step('s4', 'END', 'End and write a summary for review'),
    ],
  },
]

const FLOW_OF_SCHEDULE: Record<string, string> = {
  ai_voice_call_001: 'flow_speed_to_lead',
  ai_voice_call_002: 'flow_resurrection',
  ai_voice_call_003: 'flow_appointment',
  ai_voice_call_004: 'flow_appointment',
  ai_voice_call_005: 'flow_speed_to_lead',
}

const OUTCOME: Record<string, string> = {
  COMPLETED: 'Call summary written and sent for review',
  SCHEDULED: 'Waiting for its time',
  CANCELLED: 'Cancelled: not approved, outside the calling window',
  BLOCKED_NO_CONSENT: 'Not placed: no valid call consent',
  DEFERRED: 'Moved to the next calling window',
}

const run = (
  id: string,
  flowId: string,
  tenantId: string,
  scheduledFor: string,
  status: FlowRunRow['status'],
  approvalStatus: FlowRunRow['approvalStatus'],
  callWindow: FlowRunRow['callWindow'],
  durationSeconds: number,
): FlowRunRow => ({
  id,
  flowId,
  tenantId,
  scheduledFor,
  status,
  approvalStatus,
  callWindow,
  outcome: OUTCOME[status],
  durationSeconds,
  mock: true,
})

export const flowRunRows: readonly FlowRunRow[] = [
  ...aiVoiceCallSchedules.map((s) =>
    run(
      s.id,
      FLOW_OF_SCHEDULE[s.id] ?? 'flow_speed_to_lead',
      s.tenantId,
      s.scheduledFor,
      (s.status === 'BLOCKED_NO_CONSENT' ? 'BLOCKED_NO_CONSENT' : s.status) as FlowRunRow['status'],
      s.approvalStatus as FlowRunRow['approvalStatus'],
      s.callWindowCheck as FlowRunRow['callWindow'],
      s.status === 'COMPLETED' ? 186 : 0,
    ),
  ),
  run(
    'flow_run_006',
    'flow_speed_to_lead',
    'tenant_003',
    '2026-10-14T15:30:00Z',
    'COMPLETED',
    'APPROVED',
    'PASS',
    142,
  ),
  run(
    'flow_run_007',
    'flow_appointment',
    'tenant_002',
    '2026-10-15T16:00:00Z',
    'COMPLETED',
    'APPROVED',
    'PASS',
    95,
  ),
  run(
    'flow_run_008',
    'flow_showing_reschedule',
    'tenant_002',
    '2026-10-16T18:00:00Z',
    'COMPLETED',
    'APPROVED',
    'PASS',
    118,
  ),
  run(
    'flow_run_009',
    'flow_resurrection',
    'tenant_001',
    '2026-10-17T22:30:00Z',
    'DEFERRED',
    'APPROVED',
    'FAIL',
    0,
  ),
  run(
    'flow_run_010',
    'flow_doc_chase',
    'tenant_003',
    '2026-09-22T14:00:00Z',
    'COMPLETED',
    'APPROVED',
    'PASS',
    131,
  ),
  run(
    'flow_run_011',
    'flow_showing_reschedule',
    'tenant_005',
    '2026-10-19T17:00:00Z',
    'SCHEDULED',
    'PENDING',
    'PASS',
    0,
  ),
]

export const flowById = (id: string) => callFlowRows.find((f) => f.id === id)

const modelRisk: Record<string, RiskLevel> = {
  LEAD_SCORING: 'MEDIUM',
  CONVERSION_PREDICTION: 'MEDIUM',
  DOCUMENT_INTELLIGENCE: 'HIGH',
  LENDER_RANKING: 'MEDIUM',
  SUMMARIZATION_DRAFTING: 'HIGH',
  CHANNEL_ORCHESTRATION: 'HIGH',
}

const guardrailStatus = (action: string): AiEventStatus => (action === 'BLOCKED' ? 'BLOCKED' : 'WARNING')

function buildEvents(): AiEventRow[] {
  const executions: AiEventRow[] = aiExecutionLogs.map((l) => {
    const status: AiEventStatus = l.status === 'SUCCESS' ? 'SUCCESS' : 'BLOCKED'
    return {
      id: l.id,
      at: l.createdAt,
      kind: 'EXECUTION',
      feature: l.feature,
      modelId: l.modelId,
      flowId: null,
      tenantId: l.tenantId,
      products: productsOfTenant(l.tenantId),
      status,
      risk: status === 'BLOCKED' ? 'HIGH' : l.hitlReviewRequired ? 'MEDIUM' : 'LOW',
      entityType: l.entityType,
      summary: l.outputSummary,
      inputs: l.inputsSummary,
      reasoning: l.reasoning,
      guardrails: [...l.guardrailsApplied],
      tokens: l.tokensUsed,
      latencyMs: l.latencyMs,
      hitlReview: l.hitlReviewRequired,
    }
  })
  const guardrails: AiEventRow[] = aiGuardrailEvents.map((g) => ({
    id: g.id,
    at: g.occurredAt,
    kind: 'GUARDRAIL',
    feature: `GUARDRAIL_${g.guardrail}`,
    modelId: aiExecutionLogs.find((l) => l.id === g.aiExecutionLogId)?.modelId ?? null,
    flowId: null,
    tenantId: g.tenantId,
    products: productsOfTenant(g.tenantId),
    status: guardrailStatus(g.action),
    risk: g.action === 'BLOCKED' ? 'HIGH' : 'MEDIUM',
    entityType: g.entityType,
    summary: `${g.guardrail.replace(/_/g, ' ').toLowerCase()}: ${g.action.replace(/_/g, ' ').toLowerCase()}`,
    inputs: g.entityId,
    reasoning: g.detail,
    guardrails: [g.guardrail],
    tokens: 0,
    latencyMs: 0,
    hitlReview: g.action === 'ROUTED_TO_HUMAN',
  }))
  const runs: AiEventRow[] = flowRunRows.map((r) => {
    const flow = flowById(r.flowId)
    const status: AiEventStatus =
      r.status === 'COMPLETED'
        ? 'SUCCESS'
        : r.status === 'SCHEDULED'
          ? 'PENDING'
          : r.status === 'BLOCKED_NO_CONSENT' || r.status === 'CANCELLED'
            ? 'BLOCKED'
            : 'WARNING'
    return {
      id: `evt_${r.id}`,
      at: r.scheduledFor,
      kind: 'FLOW_RUN',
      feature: 'AI_VOICE_CALL_FLOW',
      modelId: flow?.modelId ?? null,
      flowId: r.flowId,
      tenantId: r.tenantId,
      products: productsOfTenant(r.tenantId),
      status,
      risk: status === 'BLOCKED' ? 'HIGH' : 'MEDIUM',
      entityType: 'AI_CALL_FLOW',
      summary: `${flow?.name ?? r.flowId}: ${r.outcome}`,
      inputs: `Run ${r.id}`,
      reasoning: `Approval ${r.approvalStatus.toLowerCase()}, calling window ${r.callWindow.toLowerCase()}. No call was placed: sample data.`,
      guardrails: ['CALL_WINDOW', 'CONSENT_BEFORE_OUTREACH'],
      tokens: 0,
      latencyMs: 0,
      hitlReview: r.approvalStatus !== 'APPROVED',
    }
  })
  return [...executions, ...guardrails, ...runs].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export const aiEventRows: readonly AiEventRow[] = buildEvents()

// ---- AI models -------------------------------------------------------------------------------------------------

export interface AiModelRow {
  id: string
  name: string
  purpose: string
  provider: string
  version: string
  status: ModelStatus
  approval: ApprovalStatus
  risk: RiskLevel
  /** What the model may not do, from its governance settings. */
  hitlRequiredForOutreach: boolean
  blocksRateQuotes: boolean
  blocksUnderwritingDecisions: boolean
  blocksLegalAdvice: boolean
  metric: string
  trainingDatasetRef: string
  runs: number
  blockedRuns: number
  avgLatencyMs: number
  tokens: number
  deployedAt: string | null
  reviewNote: string
}

const PROVIDER: Record<string, string> = {
  LEAD_SCORING: 'Platform model (internal, mock)',
  CONVERSION_PREDICTION: 'Platform model (internal, mock)',
  DOCUMENT_INTELLIGENCE: 'Platform OCR and NLP (internal, mock)',
  LENDER_RANKING: 'Platform model (internal, mock)',
  SUMMARIZATION_DRAFTING: 'Hosted language model (mock provider)',
  CHANNEL_ORCHESTRATION: 'Platform model (internal, mock)',
}

export const aiModelRows: readonly AiModelRow[] = aiModels.map((m) => {
  const events = aiEventRows.filter((e) => e.modelId === m.id)
  const timed = events.filter((e) => e.latencyMs > 0)
  const metricEntries = Object.entries(m.metrics ?? {})
  return {
    id: m.id,
    name: m.name,
    purpose: m.purpose,
    provider: PROVIDER[m.purpose] ?? 'Platform model (internal, mock)',
    version: m.version,
    status: m.status as ModelStatus,
    approval:
      m.status === 'DEPLOYED' ? 'APPROVED' : m.status === 'TESTING' ? 'PENDING_REVIEW' : 'NOT_SUBMITTED',
    risk: modelRisk[m.purpose] ?? 'MEDIUM',
    hitlRequiredForOutreach: m.governance.hitlRequiredForOutreach,
    blocksRateQuotes: m.governance.blocksRateQuotes,
    blocksUnderwritingDecisions: m.governance.blocksUnderwritingDecisions,
    blocksLegalAdvice: m.governance.blocksLegalAdvice,
    metric: metricEntries.length
      ? metricEntries.map(([k, v]) => `${k.toUpperCase()} ${v}`).join(', ')
      : 'No metric yet',
    trainingDatasetRef: m.trainingDatasetRef,
    runs: events.length,
    blockedRuns: events.filter((e) => e.status === 'BLOCKED').length,
    avgLatencyMs: timed.length ? Math.round(timed.reduce((s, e) => s + e.latencyMs, 0) / timed.length) : 0,
    tokens: events.reduce((s, e) => s + e.tokens, 0),
    deployedAt: m.deployedAt ?? null,
    reviewNote: '',
  }
})

// ---- data governance records (behavioral, mortgage, realtor) ---------------------------------------------------

export type DataDomain = 'BEHAVIORAL' | 'MORTGAGE' | 'REALTOR'
export type Classification = 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED'
export type Sensitivity = 'LOW' | 'MODERATE' | 'HIGH'

export interface DataRecordRow {
  id: string
  name: string
  domain: DataDomain
  products: Product[]
  category: string
  source: string
  description: string
  classification: Classification
  sensitivity: Sensitivity
  consentBasis: string
  retention: string
  accessRoles: string[]
  recordCount: number
  status: 'ACTIVE' | 'UNDER_REVIEW' | 'RESTRICTED'
  usedByModels: string[]
  /** Records processed per month, oldest first, for the last six months. */
  trend: number[]
  lastReviewedAt: string
  owner: string
}

const trendOf = (id: string, count: number): number[] => {
  let seed = [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7)
  return Array.from({ length: 6 }, (_, i) => {
    seed = (seed * 1103515245 + 12345) >>> 0
    return Math.max(1, Math.round((count / 6) * (0.7 + (seed % 60) / 100) * (0.85 + i * 0.06)))
  })
}

const rec = (
  id: string,
  name: string,
  domain: DataDomain,
  products: Product[],
  category: string,
  source: string,
  description: string,
  classification: Classification,
  sensitivity: Sensitivity,
  consentBasis: string,
  retention: string,
  accessRoles: string[],
  recordCount: number,
  status: DataRecordRow['status'],
  usedByModels: string[],
  reviewedDays: number,
  owner: string,
): DataRecordRow => ({
  id,
  name,
  domain,
  products,
  category,
  source,
  description,
  classification,
  sensitivity,
  consentBasis,
  retention,
  accessRoles,
  recordCount,
  status,
  usedByModels,
  trend: trendOf(id, recordCount),
  lastReviewedAt: new Date(Date.parse('2026-10-20T16:00:00Z') - reviewedDays * 86_400_000).toISOString(),
  owner,
})

const BOTH: Product[] = ['MORTGAGE', 'REALTOR']
const RETAIN = 'Sample policy: 36 months after the last activity'

export const behavioralRows: readonly DataRecordRow[] = [
  rec(
    'beh_lead_activity',
    'Lead activity timeline',
    'BEHAVIORAL',
    BOTH,
    'Engagement',
    'lead-activities',
    'Calls, texts, emails and notes logged against a lead.',
    'CONFIDENTIAL',
    'MODERATE',
    'Contact consent per channel (Consent Vault)',
    RETAIN,
    ['Team Admin', 'Loan Officer', 'Realtor'],
    leadActivities.length,
    'ACTIVE',
    ['ai_model_001', 'ai_model_002'],
    12,
    'Platform data governance',
  ),
  rec(
    'beh_lead_scores',
    'Lead scores and engagement',
    'BEHAVIORAL',
    BOTH,
    'Scoring',
    'lead-scores',
    'Hot, warm and cold engagement scores calculated from activity.',
    'CONFIDENTIAL',
    'MODERATE',
    'Derived from consented activity',
    RETAIN,
    ['Team Admin', 'Loan Officer', 'Realtor'],
    leadScores.length,
    'ACTIVE',
    ['ai_model_001'],
    9,
    'Platform data governance',
  ),
  rec(
    'beh_property_views',
    'Property views and saves',
    'BEHAVIORAL',
    ['REALTOR'],
    'Property activity',
    'property-interactions',
    'Which listings a buyer viewed, saved or shared.',
    'CONFIDENTIAL',
    'MODERATE',
    'Portal terms and channel consent',
    RETAIN,
    ['Team Admin', 'Realtor'],
    propertyInteractions.length,
    'ACTIVE',
    ['ai_model_002'],
    21,
    'Realtor product owner',
  ),
  rec(
    'beh_saved_searches',
    'Saved searches and preferences',
    'BEHAVIORAL',
    ['REALTOR'],
    'Preferences',
    'saved-searches',
    'Search criteria and alerts a buyer saved.',
    'INTERNAL',
    'LOW',
    'Portal terms',
    RETAIN,
    ['Team Admin', 'Realtor'],
    savedSearches.length,
    'ACTIVE',
    [],
    30,
    'Realtor product owner',
  ),
  rec(
    'beh_portal_activity',
    'Portal activity',
    'BEHAVIORAL',
    BOTH,
    'Engagement',
    'portal-activities',
    'Logins, document views and messages in customer portals.',
    'CONFIDENTIAL',
    'MODERATE',
    'Portal terms',
    RETAIN,
    ['Team Admin', 'Loan Processor', 'Realtor'],
    portalActivities.length,
    'ACTIVE',
    ['ai_model_005'],
    15,
    'Platform data governance',
  ),
  rec(
    'beh_email_engagement',
    'Email opens and clicks',
    'BEHAVIORAL',
    BOTH,
    'Engagement',
    'email-logs',
    'Whether an email was opened or a link clicked, and bounces.',
    'INTERNAL',
    'LOW',
    'Email consent (Consent Vault)',
    'Sample policy: 12 months',
    ['Team Admin', 'Marketing'],
    emailLogs.length,
    'ACTIVE',
    ['ai_model_006'],
    18,
    'Marketing owner',
  ),
  rec(
    'beh_conversation_memory',
    'AI conversation memory',
    'BEHAVIORAL',
    BOTH,
    'AI context',
    'ai-conversation-memory',
    'Facts the AI remembers between conversations with a contact.',
    'RESTRICTED',
    'HIGH',
    'Contact consent; reviewed before use',
    'Sample policy: 12 months, then summarized',
    ['Team Admin'],
    aiConversationMemory.length,
    'UNDER_REVIEW',
    ['ai_model_005'],
    4,
    'AI governance board',
  ),
  rec(
    'beh_channel_decisions',
    'Channel decisions',
    'BEHAVIORAL',
    BOTH,
    'AI context',
    'ai-channel-decisions',
    'Why the AI picked text, email or call for a contact.',
    'CONFIDENTIAL',
    'MODERATE',
    'Channel consent',
    'Sample policy: 12 months',
    ['Team Admin'],
    aiChannelDecisions.length,
    'ACTIVE',
    ['ai_model_006'],
    11,
    'AI governance board',
  ),
  rec(
    'beh_conversion_predictions',
    'Conversion predictions',
    'BEHAVIORAL',
    BOTH,
    'Scoring',
    'ai-conversion-predictions',
    'Likelihood a lead converts in 7, 30 and 90 days.',
    'CONFIDENTIAL',
    'MODERATE',
    'Derived from consented activity',
    RETAIN,
    ['Team Admin', 'Loan Officer', 'Realtor'],
    aiConversionPredictions.length,
    'ACTIVE',
    ['ai_model_002', 'ai_model_007'],
    7,
    'AI governance board',
  ),
]

export const mortgageDataRows: readonly DataRecordRow[] = [
  rec(
    'mtg_borrowers',
    'Borrowers',
    'MORTGAGE',
    ['MORTGAGE'],
    'Borrower profile',
    'borrowers',
    'Borrower profiles with contact and employment summary (synthetic).',
    'RESTRICTED',
    'HIGH',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Loan Officer', 'Loan Processor', 'Underwriter'],
    borrowers.length,
    'ACTIVE',
    ['ai_model_001'],
    6,
    'Mortgage product owner',
  ),
  rec(
    'mtg_co_borrowers',
    'Co-borrowers',
    'MORTGAGE',
    ['MORTGAGE'],
    'Borrower profile',
    'co-borrowers',
    'Co-borrower profiles linked to a loan.',
    'RESTRICTED',
    'HIGH',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Loan Officer', 'Loan Processor', 'Underwriter'],
    coBorrowers.length,
    'ACTIVE',
    [],
    6,
    'Mortgage product owner',
  ),
  rec(
    'mtg_loans',
    'Mortgage loans',
    'MORTGAGE',
    ['MORTGAGE'],
    'Loan file',
    'mortgage-loans',
    'Loan amount, type, stage and milestone.',
    'CONFIDENTIAL',
    'MODERATE',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Loan Officer', 'Loan Processor', 'Underwriter', 'Team Admin'],
    mortgageLoans.length,
    'ACTIVE',
    ['ai_model_004'],
    8,
    'Mortgage product owner',
  ),
  rec(
    'mtg_loan_documents',
    'Loan documents',
    'MORTGAGE',
    ['MORTGAGE'],
    'Documents',
    'loan-documents',
    'Uploaded pay stubs, statements and disclosures (synthetic files).',
    'RESTRICTED',
    'HIGH',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Loan Processor', 'Underwriter'],
    loanDocuments.length,
    'ACTIVE',
    ['ai_model_003'],
    5,
    'Mortgage product owner',
  ),
  rec(
    'mtg_doc_extractions',
    'Document extractions',
    'MORTGAGE',
    ['MORTGAGE'],
    'Documents',
    'document-extractions',
    'Fields the AI read from documents, for staff to confirm.',
    'RESTRICTED',
    'HIGH',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Loan Processor', 'Underwriter'],
    documentExtractions.length,
    'UNDER_REVIEW',
    ['ai_model_003'],
    3,
    'AI governance board',
  ),
  rec(
    'mtg_financial_assessments',
    'Financial assessments',
    'MORTGAGE',
    ['MORTGAGE'],
    'Underwriting',
    'financial-assessments',
    'Income, debt and ratio summaries used in underwriting.',
    'RESTRICTED',
    'HIGH',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Underwriter'],
    financialAssessments.length,
    'RESTRICTED',
    [],
    2,
    'Underwriting lead',
  ),
  rec(
    'mtg_underwriting',
    'Underwriting reviews',
    'MORTGAGE',
    ['MORTGAGE'],
    'Underwriting',
    'underwriting-reviews',
    'Underwriter decisions. Decisions are human only; the AI may not make them.',
    'RESTRICTED',
    'HIGH',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Underwriter'],
    underwritingReviews.length,
    'RESTRICTED',
    [],
    2,
    'Underwriting lead',
  ),
  rec(
    'mtg_lender_matches',
    'Lender matches',
    'MORTGAGE',
    ['MORTGAGE'],
    'Lender data',
    'lender-matches',
    'Lenders matched to a loan scenario and their fit.',
    'CONFIDENTIAL',
    'MODERATE',
    'Tenant data',
    RETAIN,
    ['Loan Officer', 'Team Admin'],
    lenderMatches.length,
    'ACTIVE',
    ['ai_model_004'],
    14,
    'Lender management',
  ),
  rec(
    'mtg_lender_submissions',
    'Lender submissions',
    'MORTGAGE',
    ['MORTGAGE'],
    'Lender data',
    'lender-submissions',
    'Files submitted to lenders and their responses.',
    'CONFIDENTIAL',
    'MODERATE',
    'Loan file authorization',
    'Sample policy: life of the loan plus 84 months',
    ['Loan Officer', 'Loan Processor'],
    lenderSubmissions.length,
    'ACTIVE',
    [],
    10,
    'Lender management',
  ),
]

export const realtorDataRows: readonly DataRecordRow[] = [
  rec(
    'rlt_buyers',
    'Buyers',
    'REALTOR',
    ['REALTOR'],
    'Client profile',
    'buyers',
    'Buyer profiles with budget and preferences (synthetic).',
    'CONFIDENTIAL',
    'MODERATE',
    'Client agreement and channel consent',
    RETAIN,
    ['Realtor', 'Team Admin'],
    buyers.length,
    'ACTIVE',
    ['ai_model_002'],
    8,
    'Realtor product owner',
  ),
  rec(
    'rlt_sellers',
    'Sellers',
    'REALTOR',
    ['REALTOR'],
    'Client profile',
    'sellers',
    'Seller profiles and listing agreements.',
    'CONFIDENTIAL',
    'MODERATE',
    'Client agreement and channel consent',
    RETAIN,
    ['Realtor', 'Team Admin'],
    sellers.length,
    'ACTIVE',
    [],
    8,
    'Realtor product owner',
  ),
  rec(
    'rlt_co_clients',
    'Co-clients',
    'REALTOR',
    ['REALTOR'],
    'Client profile',
    'co-clients',
    'Co-buyers and co-sellers linked to a client.',
    'CONFIDENTIAL',
    'MODERATE',
    'Client agreement',
    RETAIN,
    ['Realtor', 'Team Admin'],
    coClients.length,
    'ACTIVE',
    [],
    8,
    'Realtor product owner',
  ),
  rec(
    'rlt_properties',
    'Properties',
    'REALTOR',
    ['REALTOR'],
    'Property',
    'properties',
    'Property facts: address, size, type (synthetic).',
    'INTERNAL',
    'LOW',
    'Public listing data',
    'Sample policy: while listed, then 24 months',
    ['Realtor', 'Team Admin', 'Assistant'],
    properties.length,
    'ACTIVE',
    ['ai_model_002'],
    20,
    'Realtor product owner',
  ),
  rec(
    'rlt_showings',
    'Property showings',
    'REALTOR',
    ['REALTOR'],
    'Property',
    'property-showings',
    'Showings scheduled, attended or missed.',
    'CONFIDENTIAL',
    'LOW',
    'Client agreement',
    RETAIN,
    ['Realtor', 'Assistant'],
    propertyShowings.length,
    'ACTIVE',
    ['ai_model_006'],
    13,
    'Realtor product owner',
  ),
  rec(
    'rlt_showing_feedback',
    'Showing feedback',
    'REALTOR',
    ['REALTOR'],
    'Property',
    'showing-feedback',
    'What buyers said after a showing.',
    'CONFIDENTIAL',
    'MODERATE',
    'Client agreement',
    RETAIN,
    ['Realtor'],
    showingFeedback.length,
    'UNDER_REVIEW',
    ['ai_model_005'],
    5,
    'AI governance board',
  ),
  rec(
    'rlt_offers',
    'Offers',
    'REALTOR',
    ['REALTOR'],
    'Transactions',
    'offers',
    'Offers and counteroffers on a listing.',
    'RESTRICTED',
    'HIGH',
    'Client agreement',
    'Sample policy: life of the transaction plus 84 months',
    ['Realtor', 'Team Admin'],
    offers.length,
    'RESTRICTED',
    [],
    4,
    'Realtor product owner',
  ),
  rec(
    'rlt_transactions',
    'Transactions',
    'REALTOR',
    ['REALTOR'],
    'Transactions',
    'transactions',
    'Deals under contract and their milestones.',
    'RESTRICTED',
    'HIGH',
    'Client agreement',
    'Sample policy: life of the transaction plus 84 months',
    ['Realtor', 'Team Admin'],
    transactions.length,
    'ACTIVE',
    [],
    4,
    'Realtor product owner',
  ),
  rec(
    'rlt_openhouse',
    'Open house sign-ins',
    'REALTOR',
    ['REALTOR'],
    'Lead capture',
    'open-house-signins',
    'Visitors who signed in at an open house, with the consent they gave.',
    'CONFIDENTIAL',
    'MODERATE',
    'Open house sign-in consent',
    RETAIN,
    ['Realtor', 'Assistant'],
    openHouseSignins.length,
    'ACTIVE',
    [],
    16,
    'Realtor product owner',
  ),
]
