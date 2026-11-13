import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import type {
  AssignmentRecord,
  Collaborator,
  Connection,
  DuplicateMatch,
  DuplicateStatus,
  LeadEvent,
  LeadRecord,
  LeadSource,
  LeadStatus,
  LeadTag,
  QualityFlag,
  RoutingMethod,
  RoutingRule,
  TagAssignment,
  Temperature,
  Vertical,
} from '@/features/team-admin/leads-crm/types'
import type { CrmModule } from '@/lib/crm-module'
import {
  contacts,
  dataQualityFlags,
  duplicateLeadMatches,
  leadActivities,
  leadAssignments,
  leadCollaborators,
  leadRoutingRules,
  leadSources,
  leadTagAssignments,
  leadTags,
  leads,
} from '@/mocks/modules/lead-management'
import { integrationConfigurations, integrations } from '@/mocks/modules/integrations'
import { pipelineStages, pipelines } from '@/mocks/modules/pipeline-workflow'

export const VERTICAL: Record<CrmModule, Vertical> = { mortgage: 'MORTGAGE', realtor: 'REALTOR' }

export const nowIso = () => new Date(MOCK_NOW).toISOString()

/** The statuses of a lead that is still being worked. */
export const OPEN_LEAD_STATUSES: ReadonlySet<string> = new Set([
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'APPOINTMENT_SET',
  'NURTURE',
])

export const STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  APPOINTMENT_SET: 'Appointment set',
  NURTURE: 'Nurture',
  CONVERTED: 'Converted',
  DEAD: 'Dead',
  MERGED: 'Merged',
}

export const TEMPERATURE_LABEL: Record<Temperature, string> = {
  HOT: 'Hot',
  WARM: 'Warm',
  COLD: 'Cold',
  DEAD: 'Dead',
}

// ---------------------------------------------------------------------------------------------------------------------
// Builders: the sample records as the pages hold them

export function buildLeads(): LeadRecord[] {
  return leads.map((lead) => {
    const contact = contacts.find((c) => c.id === lead.contactId)
    return {
      id: lead.id,
      tenantId: lead.tenantId,
      vertical: lead.vertical as Vertical,
      contactId: lead.contactId,
      contactName: contact?.fullName ?? 'Unknown contact',
      email: contact?.email ?? null,
      phone: contact?.phone ?? null,
      phoneValid: contact?.phoneValid ?? true,
      emailBounced: contact?.emailBounced ?? false,
      leadType: lead.leadType,
      intent: lead.intent,
      temperature: lead.temperature as Temperature,
      status: lead.status as LeadStatus,
      sourceId: lead.sourceId,
      primaryAgentUserId: lead.primaryAgentUserId,
      teamId: lead.teamId,
      pipelineId: lead.pipelineId,
      stageId: lead.stageId,
      daysInStage: lead.daysInStage,
      stageEnteredAt: lead.stageEnteredAt,
      priorityScore: lead.priorityScore,
      estimatedValue: lead.estimatedValue ?? null,
      estimatedRevenue: lead.estimatedRevenue ?? null,
      firstResponseMinutes: lead.firstResponseMinutes ?? null,
      isStuck: lead.isStuck,
      lastContactedAt: lead.lastContactedAt,
      nextFollowUpAt: lead.nextFollowUpAt,
      mergedIntoLeadId: lead.mergedIntoLeadId,
      dispositionReason: null,
      createdAt: lead.createdAt,
      updatedAt: lead.updatedAt,
    }
  })
}

export const buildTags = (): LeadTag[] =>
  leadTags.map((t) => ({
    id: t.id,
    tenantId: t.tenantId,
    name: t.name,
    category: t.category as LeadTag['category'],
    color: t.color,
  }))

export const buildTagAssignments = (): TagAssignment[] =>
  leadTagAssignments.map((a) => ({ leadId: a.leadId, tagId: a.tagId }))

export const buildCollaborators = (): Collaborator[] =>
  leadCollaborators.map((c) => ({
    leadId: c.leadId,
    userId: c.userId,
    role: c.role === 'PRIMARY' ? 'PRIMARY' : 'COLLABORATOR',
  }))

export const buildDuplicates = (): DuplicateMatch[] =>
  duplicateLeadMatches.map((d) => ({
    id: d.id,
    tenantId: d.tenantId,
    leadId: d.leadId,
    matchedLeadId: d.matchedLeadId,
    matchType: d.matchType,
    confidence: d.confidence,
    status: d.status as DuplicateStatus,
    survivingLeadId: d.survivingLeadId,
    detectedAt: d.detectedAt,
    note: d.note,
  }))

export const buildFlags = (): QualityFlag[] =>
  dataQualityFlags.map((f) => ({
    id: f.id,
    tenantId: f.tenantId,
    leadId: f.leadId,
    flagType: f.flagType,
    status: f.status === 'OPEN' ? 'OPEN' : 'RESOLVED',
    detectedAt: f.detectedAt,
  }))

/**
 * The routing rules of every organization. The sample priorities have gaps and ties (0, 0, 1, 9), so each organization's
 * rules are put in that order and numbered 1, 2, 3 and so on, which is what moving a rule up or down needs.
 */
export function buildRules(): RoutingRule[] {
  const rules: RoutingRule[] = leadRoutingRules.map((r) => ({
    id: r.id,
    tenantId: r.tenantId,
    name: r.name,
    method: r.method as RoutingMethod,
    teamId: r.teamId,
    memberUserIds: [...r.memberUserIds],
    priority: r.priority,
    conditions: { ...r.conditions },
    isActive: r.isActive,
    createdByUserId: r.createdByUserId,
    createdAt: r.createdAt,
  }))
  const byTenant = new Map<string, RoutingRule[]>()
  for (const rule of rules) byTenant.set(rule.tenantId, [...(byTenant.get(rule.tenantId) ?? []), rule])
  for (const own of byTenant.values()) {
    // A stable sort: rules with the same priority keep the order the sample lists them in.
    own.sort((x, y) => x.priority - y.priority)
    own.forEach((rule, index) => {
      rule.priority = index + 1
    })
  }
  return rules
}

export const buildSources = (): LeadSource[] =>
  leadSources
    .filter((s) => s.isActive)
    .map((s) => ({
      id: s.id,
      tenantId: null,
      name: s.name,
      category: s.category,
      verticals: s.verticals as Vertical[],
      integrationId: s.integrationId,
      isSystem: s.isSystem,
    }))

export const buildEvents = (): LeadEvent[] =>
  leadActivities.map((a) => ({
    id: a.id,
    leadId: a.leadId,
    tenantId: a.tenantId,
    type: a.activityType,
    summary: a.summary,
    actorUserId: a.actorUserId,
    occurredAt: a.occurredAt,
    sourceId: a.sourceEntityId ?? null,
  }))

export const buildAssignments = (): AssignmentRecord[] =>
  leadAssignments.map((a) => ({
    id: a.id,
    leadId: a.leadId,
    tenantId: a.tenantId,
    fromUserId: a.fromUserId,
    toUserId: a.toUserId,
    method: a.method,
    routingRuleId: a.routingRuleId,
    assignedAt: a.assignedAt,
  }))

/** The outside services an organization has connected, with what the platform calls them. */
export function buildConnections(): Connection[] {
  return integrationConfigurations.flatMap((config) => {
    if (!config.tenantId) return []
    const integration = integrations.find((i) => i.id === config.integrationId)
    if (!integration) return []
    return [
      {
        id: config.id,
        tenantId: config.tenantId,
        integrationId: config.integrationId,
        name: integration.name,
        category: integration.category,
        status: config.status,
        lastSyncAt: config.lastSyncAt,
        lastError: config.lastError,
        credentialRef: config.credentialRef ?? null,
        keyHint: null,
        connectedByUserId: config.connectedByUserId ?? null,
        connectedAt: config.connectedAt ?? null,
        settings: { ...(config.settings as Record<string, unknown>) },
      },
    ]
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Pipelines and stages

export interface StageOption {
  id: string
  name: string
  order: number
  category: string
  /** Days a lead may wait in the stage before it is late. Null for a stage with no limit, such as a closing stage. */
  slaDays: number | null
  /** Days after which a lead in the stage counts as stuck. */
  stuckAfterDays: number | null
}

/** The stages of a pipeline in order. */
export function stagesOf(pipelineId: string): StageOption[] {
  return pipelineStages
    .filter((s) => s.pipelineId === pipelineId)
    .map((s) => ({
      id: s.id,
      name: s.name,
      order: s.order,
      category: s.stageCategory,
      slaDays: s.slaDays ?? null,
      stuckAfterDays: s.stuckAfterDays ?? null,
    }))
    .sort((a, b) => a.order - b.order)
}

export const stageName = (stageId: string | null) =>
  pipelineStages.find((s) => s.id === stageId)?.name ?? 'No stage'

export const pipelineName = (pipelineId: string) =>
  pipelines.find((p) => p.id === pipelineId)?.name ?? 'Pipeline'

/**
 * Whether leads can move to a stage together. A stage belongs to one pipeline, so a bulk move needs every lead in the
 * same pipeline; otherwise it says why not.
 */
export function bulkStageProblem(selected: readonly LeadRecord[]): string | null {
  if (selected.length === 0) return 'Select at least one lead.'
  const pipelinesUsed = new Set(selected.map((l) => l.pipelineId))
  if (pipelinesUsed.size > 1) {
    return 'The selected leads are in different pipelines. Select leads from one pipeline to move them together.'
  }
  return null
}

// ---------------------------------------------------------------------------------------------------------------------
// Names and ids

export const nextId = (prefix: string, existing: readonly { id: string }[]): string => {
  const highest = existing.reduce((max, item) => {
    if (!item.id.startsWith(`${prefix}_`)) return max
    const n = Number(item.id.slice(prefix.length + 1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}_${String(highest + 1).padStart(3, '0')}`
}

export const LEAD_TYPES: Record<Vertical, string[]> = {
  MORTGAGE: ['BORROWER'],
  REALTOR: ['BUYER', 'SELLER', 'RENTER'],
}

export const INTENTS: Record<Vertical, string[]> = {
  MORTGAGE: ['PURCHASE', 'REFINANCE', 'RATE_SHOP', 'UNKNOWN'],
  REALTOR: ['PURCHASE', 'SELL', 'RENT', 'UNKNOWN'],
}

export const intentLabel = (intent: string) => (intent === 'RATE_SHOP' ? 'Rate shop' : humanize(intent))

// ---------------------------------------------------------------------------------------------------------------------
// Import: a CSV of leads, checked row by row

export interface ParsedLead {
  line: number
  name: string
  email: string | null
  phone: string | null
  sourceId: string
  intent: string
}

export interface ImportProblem {
  line: number
  message: string
}

export interface ImportPlan {
  rows: ParsedLead[]
  problems: ImportProblem[]
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const digits = (value: string) => value.replace(/\D/g, '')

/** A phone number as a key for matching: its last ten digits, so +1 303 555 0146 and (303) 555-0146 are the same. */
export const phoneKey = (value: string) => digits(value).slice(-10)

/** Splits one CSV line, keeping commas inside double quotes. */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else quoted = !quoted
    } else if (ch === ',' && !quoted) {
      cells.push(current.trim())
      current = ''
    } else current += ch
  }
  cells.push(current.trim())
  return cells
}

/**
 * Checks pasted CSV text: a header row naming `name`, `email`, `phone` and optionally `source` and `intent`, then one lead
 * per line. A row is kept only if it has a name, a valid email or phone, and is not a duplicate of a lead already in the
 * organization or of an earlier row (same email or same phone). Everything wrong is reported with its line number, so
 * the rest can still be imported.
 */
export function planLeadImport(
  text: string,
  existing: readonly Pick<LeadRecord, 'email' | 'phone'>[],
  sources: readonly Pick<LeadSource, 'id' | 'name'>[],
  vertical: Vertical,
): ImportPlan {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length === 0) return { rows: [], problems: [{ line: 1, message: 'The file is empty.' }] }
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase())
  const col = (name: string) => header.indexOf(name)
  if (col('name') === -1 || (col('email') === -1 && col('phone') === -1)) {
    return {
      rows: [],
      problems: [
        {
          line: 1,
          message:
            'The first line must name the columns: name, email, phone (and optionally source, intent).',
        },
      ],
    }
  }
  const seenEmail = new Set(existing.flatMap((l) => (l.email ? [l.email.toLowerCase()] : [])))
  const seenPhone = new Set(existing.flatMap((l) => (l.phone ? [phoneKey(l.phone)] : [])))
  const rows: ParsedLead[] = []
  const problems: ImportProblem[] = []
  const intents = new Set(INTENTS[vertical])

  lines.slice(1).forEach((raw, index) => {
    const line = index + 2
    const cells = splitCsvLine(raw)
    const get = (name: string) => (col(name) === -1 ? '' : (cells[col(name)] ?? '').trim())
    const name = get('name')
    const email = get('email')
    const phone = get('phone')
    if (!name) return void problems.push({ line, message: 'Missing name.' })
    if (!email && !phone) return void problems.push({ line, message: 'Needs an email or a phone number.' })
    if (email && !EMAIL.test(email))
      return void problems.push({ line, message: `“${email}” is not a valid email.` })
    if (phone && digits(phone).length < 10)
      return void problems.push({ line, message: `“${phone}” is not a valid phone number.` })
    if (email && seenEmail.has(email.toLowerCase()))
      return void problems.push({ line, message: `${email} is already a lead.` })
    if (phone && seenPhone.has(phoneKey(phone)))
      return void problems.push({ line, message: `${phone} is already a lead.` })
    const sourceName = get('source').toLowerCase()
    const source = sourceName ? sources.find((s) => s.name.toLowerCase() === sourceName) : undefined
    if (sourceName && !source)
      return void problems.push({ line, message: `Unknown source “${get('source')}”.` })
    const intent = get('intent')
      .toUpperCase()
      .replace(/[\s-]+/g, '_')
    if (intent && !intents.has(intent))
      return void problems.push({ line, message: `“${get('intent')}” is not an intent for this CRM.` })
    if (email) seenEmail.add(email.toLowerCase())
    if (phone) seenPhone.add(phoneKey(phone))
    rows.push({
      line,
      name,
      email: email || null,
      phone: phone || null,
      sourceId: source?.id ?? 'source_csv_import',
      intent: intent || 'UNKNOWN',
    })
  })
  return { rows, problems }
}

// ---------------------------------------------------------------------------------------------------------------------
// Routing: how each rule performs

export const METHOD_LABEL: Record<RoutingMethod, string> = {
  ROUND_ROBIN: 'Round robin',
  PERFORMANCE_BASED: 'Performance based',
  SPEED_TO_LEAD: 'Speed to lead',
  OVERFLOW: 'Overflow',
  PARTNER_FIXED: 'Partner fixed',
}

export const METHOD_HELP: Record<RoutingMethod, string> = {
  ROUND_ROBIN: 'Hands leads to the team in turn, so everyone gets a fair share.',
  PERFORMANCE_BASED: 'Gives more leads to the people who convert and respond best.',
  SPEED_TO_LEAD: 'Sends fast-moving leads to whoever can call within minutes.',
  OVERFLOW: 'Takes the leads a person cannot handle once they have too many open.',
  PARTNER_FIXED: 'Keeps leads from a referral partner with the person set for that partner.',
}

export interface RulePerformance {
  assigned: number
  converted: number
  /** Percent of assigned leads that converted, or null with none assigned. */
  conversionPct: number | null
  /** Average minutes to first response across the leads the rule assigned, or null with no data. */
  avgResponseMinutes: number | null
}

/** What a rule has done: how many leads it assigned, how many converted, and how fast they were answered. */
export function rulePerformance(
  ruleId: string,
  assignments: readonly AssignmentRecord[],
  allLeads: readonly LeadRecord[],
): RulePerformance {
  const byId = new Map(allLeads.map((l) => [l.id, l]))
  const mine = assignments.filter((a) => a.routingRuleId === ruleId)
  const leadsOfRule = mine.flatMap((a) => (byId.has(a.leadId) ? [byId.get(a.leadId) as LeadRecord] : []))
  const converted = leadsOfRule.filter((l) => l.status === 'CONVERTED').length
  const responses = leadsOfRule.flatMap((l) =>
    l.firstResponseMinutes == null ? [] : [l.firstResponseMinutes],
  )
  return {
    assigned: mine.length,
    converted,
    conversionPct: leadsOfRule.length === 0 ? null : Math.round((converted / leadsOfRule.length) * 1000) / 10,
    avgResponseMinutes:
      responses.length === 0 ? null : responses.reduce((a, b) => a + b, 0) / responses.length,
  }
}

/** The condition of a rule in words, for the list. */
export function describeConditions(rule: Pick<RoutingRule, 'method' | 'conditions'>): string {
  const c = rule.conditions
  const parts: string[] = []
  if (Array.isArray(c.sourceCategories) && c.sourceCategories.length > 0) {
    parts.push(
      `Sources: ${(c.sourceCategories as string[]).map((s) => humanize(s).toLowerCase()).join(', ')}`,
    )
  }
  if (typeof c.callWithinMinutes === 'number') parts.push(`Call within ${c.callWithinMinutes} min`)
  if (typeof c.maxOpenLeadsPerUser === 'number') parts.push(`Above ${c.maxOpenLeadsPerUser} open leads each`)
  if (c.referralPartnerPresent === true) parts.push('Lead comes from a referral partner')
  return parts.length === 0 ? 'Every lead' : parts.join(' · ')
}

// ---------------------------------------------------------------------------------------------------------------------
// Sources: how each performs

export interface SourceStats {
  leads: number
  converted: number
  conversionPct: number | null
  value: number
}

export function sourceStats(sourceId: string, tenantLeads: readonly LeadRecord[]): SourceStats {
  const mine = tenantLeads.filter((l) => l.sourceId === sourceId && l.status !== 'MERGED')
  const converted = mine.filter((l) => l.status === 'CONVERTED').length
  return {
    leads: mine.length,
    converted,
    conversionPct: mine.length === 0 ? null : Math.round((converted / mine.length) * 1000) / 10,
    value: mine.reduce((sum, l) => sum + (l.estimatedValue ?? 0), 0),
  }
}

export const sourceCategoryLabel = (category: string) =>
  ({
    API_INTAKE: 'API intake',
    PAID_ADS: 'Paid ads',
    IMPORT: 'Import',
    WIDGET: 'Website widget',
    SMS: 'SMS keyword',
    REFERRAL: 'Referral',
    EVENT: 'Event',
    RETENTION: 'Past clients',
    ORGANIC: 'Organic',
  })[category] ?? humanize(category)

/**
 * The pipeline a new lead starts in: the organization's own pipeline that fits the lead (a refinance in the Mortgage
 * CRM, a seller in the Realtor CRM), else its first pipeline of the CRM. Null when the organization has none.
 */
export function defaultPipelineFor(
  tenantId: string,
  vertical: Vertical,
  leadType: string,
  intent: string,
): { pipelineId: string; stageId: string } | null {
  const own = pipelines.filter((p) => p.tenantId === tenantId && p.vertical === vertical)
  const wanted =
    vertical === 'MORTGAGE'
      ? intent === 'REFINANCE'
        ? 'REFINANCE'
        : 'PURCHASE'
      : leadType === 'SELLER'
        ? 'SELLER_LISTING'
        : 'BUYER'
  const pipeline = own.find((p) => p.pipelineType === wanted) ?? own[0]
  const first = pipeline ? stagesOf(pipeline.id)[0] : undefined
  return pipeline && first ? { pipelineId: pipeline.id, stageId: first.id } : null
}

export interface PipelineOption {
  id: string
  name: string
}

/**
 * The pipelines a CRM's leads move through: the organization's own pipelines for the CRM, and any other pipeline one of
 * those leads is in (a custom pipeline can hold Realtor leads). Ordered by name.
 */
export function pipelinesFor(
  tenantId: string,
  vertical: Vertical,
  crmLeads: readonly Pick<LeadRecord, 'pipelineId'>[],
): PipelineOption[] {
  const used = new Set(crmLeads.map((l) => l.pipelineId))
  return pipelines
    .filter((p) => p.tenantId === tenantId && (p.vertical === vertical || used.has(p.id)))
    .map((p) => ({ id: p.id, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export type SlaState = 'STUCK' | 'PAST' | 'APPROACHING' | null

/**
 * How a lead is doing against its stage's time limit: stuck, past the limit, approaching it (80 percent used or more), or
 * fine (null). A stage with no limit, such as a closing stage, is always fine.
 */
export function slaState(
  lead: Pick<LeadRecord, 'daysInStage' | 'isStuck' | 'status'>,
  stage: Pick<StageOption, 'slaDays' | 'stuckAfterDays'> | undefined,
): SlaState {
  if (!stage || stage.slaDays == null) return null
  if (lead.status === 'CONVERTED' || lead.status === 'DEAD') return null
  if (lead.isStuck || (stage.stuckAfterDays != null && lead.daysInStage >= stage.stuckAfterDays))
    return 'STUCK'
  if (lead.daysInStage > stage.slaDays) return 'PAST'
  if (lead.daysInStage > 0 && lead.daysInStage >= stage.slaDays * 0.8) return 'APPROACHING'
  return null
}
