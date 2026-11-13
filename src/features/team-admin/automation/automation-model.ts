import { z } from 'zod'
import {
  ACTION_TYPES,
  TRIGGER_TYPES,
  type ActionType,
  type Automation,
  type AutomationAction,
  type EscalationReason,
  type EscalationRecord,
  type SlaSettings,
  type TriggerType,
} from '@/features/team-admin/automation/automation-types'
import { slaState, type SlaState, type StageOption } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { displayStatus } from '@/features/team-admin/tasks/task-model'
import type { TaskRecord } from '@/features/team-admin/tasks/task-types'
import type { AutomationFields } from '@/redux/team-admin/automation-slice'

export const TRIGGER_LABEL: Record<TriggerType, string> = {
  LEAD_CREATED: 'A lead is created',
  STAGE_CHANGE: 'A lead enters a stage',
  MILESTONE: 'A milestone is reached',
  NO_ACTIVITY: 'A file is untouched',
  SLA_TIMER: 'A task is overdue',
  DEADLINE: 'A deadline is near',
  CONDITION_CREATED: 'A loan condition is created',
  DOCUMENT_UPLOADED: 'A document is uploaded',
  AUS_FINDINGS_ENTERED: 'Underwriting findings are entered',
  APPOINTMENT_NO_SHOW: 'An appointment is missed',
}

export const TRIGGER_HELP: Record<TriggerType, string> = {
  LEAD_CREATED: 'Runs when a new lead comes in, from any source or only from the sources you choose.',
  STAGE_CHANGE: 'Runs when a lead moves into one stage of one pipeline.',
  MILESTONE: 'Runs when a loan or a deal reaches a milestone of the workflow.',
  NO_ACTIVITY: 'Runs when a file has had no activity for a number of days: the stuck-file alert.',
  SLA_TIMER: 'Runs when a task stays overdue for a number of hours: the SLA timer.',
  DEADLINE: 'Runs a number of days before a contingency or closing deadline.',
  CONDITION_CREATED: 'Runs when underwriting adds a condition to a loan.',
  DOCUMENT_UPLOADED: 'Runs when a borrower or a team member uploads a document.',
  AUS_FINDINGS_ENTERED: 'Runs when the automated underwriting findings are entered.',
  APPOINTMENT_NO_SHOW: 'Runs when a client misses a showing or an appointment.',
}

export const ACTION_LABEL: Record<ActionType, string> = {
  CREATE_TASK: 'Create a task',
  SEND_SMS: 'Send a text message',
  SEND_EMAIL: 'Send an email',
  NOTIFY_USER: 'Notify someone',
  NOTIFY_REALTOR: 'Update the realtor partner',
  ESCALATE: 'Escalate',
  ASSIGN: 'Assign the lead',
  ENROLL_SEQUENCE: 'Enrol in a follow-up sequence',
  CREATE_DEADLINES: 'Create the deadline checklist',
  CREATE_CONDITIONS: 'List the conditions',
  UPDATE_CHECKLIST: 'Update the checklist',
  AI_CLASSIFY_DOCUMENT: 'Classify the document with AI',
}

/** The actions that send a message to a person outside the team, or write one with AI. */
export const MESSAGE_ACTIONS: ReadonlySet<ActionType> = new Set([
  'SEND_SMS',
  'SEND_EMAIL',
  'NOTIFY_REALTOR',
  'ENROLL_SEQUENCE',
])

export const NOTIFY_TARGETS = [
  { value: 'MANAGER', label: 'The manager' },
  { value: 'AGENT', label: 'The assigned agent' },
  { value: 'COLLABORATORS', label: 'The collaborators' },
] as const

export const ROUTING_OPTIONS = [
  { value: 'SPEED_TO_LEAD', label: 'Speed to lead' },
  { value: 'ROUND_ROBIN', label: 'Round robin' },
  { value: 'PERFORMANCE', label: 'By performance' },
] as const

export const SOURCE_CATEGORIES = [
  'API_INTAKE',
  'PAID_ADS',
  'ORGANIC',
  'REFERRAL',
  'WIDGET',
  'EVENT',
  'SMS',
  'IMPORT',
  'RETENTION',
] as const

export const DEADLINE_MILESTONES = [
  'INSPECTION_CONTINGENCY',
  'APPRAISAL',
  'FINANCING_CONTINGENCY',
  'CLOSING',
] as const

/** The milestones of the workflow documents that a stage can stand for. */
export const MILESTONES = [
  'LEAD_INTAKE',
  'PRE_QUALIFICATION_PRE_APPROVAL',
  'APPLICATION_PROCESSING',
  'UNDERWRITING_CLEAR_TO_CLOSE',
  'CLOSING_FUNDING',
  'POST_CLOSING_RETENTION',
  'LEAD_CAPTURE',
  'CLIENT_QUALIFICATION',
  'ACTIVE_SEARCH',
  'LISTING_PERIOD',
  'UNDER_CONTRACT',
  'CLOSING',
  'POST_CLOSING_RELATIONSHIP',
] as const

export const REASON_LABEL: Record<EscalationReason, string> = {
  STUCK_FILE: 'Stuck file',
  OVERDUE_TASK: 'Overdue task',
  SLA_BREACH: 'Past its time limit',
  DEADLINE_MISSED: 'Deadline missed',
}

export const ENTITY_LABEL: Record<string, string> = {
  LEAD: 'Lead',
  TASK: 'Task',
  MORTGAGE_LOAN: 'Loan file',
  TRANSACTION: 'Transaction',
  SHOWING: 'Showing',
}

/** "Stuck file" from a code, or the code made readable when it is not known. */
const ACRONYMS: ReadonlySet<string> = new Set(['api', 'sms', 'ai', 'sla', 'aus', 'ofac'])

export const labelOf = (labels: Record<string, string>, code: string) =>
  labels[code] ??
  code
    .toLowerCase()
    .split('_')
    .map((w, i) => (ACRONYMS.has(w) ? w.toUpperCase() : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ')

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const hours = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`
const num = (value: unknown) => (typeof value === 'number' ? value : null)

/** What starts an automation, in words, with its setting. */
export function describeTrigger(a: Pick<Automation, 'triggerType' | 'triggerConfig'>): string {
  const c = a.triggerConfig
  switch (a.triggerType) {
    case 'NO_ACTIVITY':
      return `A file is untouched for ${days(num(c.idleDays) ?? 0)}`
    case 'SLA_TIMER':
      return `A task is overdue for ${hours(num(c.overdueHours) ?? 0)}`
    case 'DEADLINE':
      return `${days(num(c.daysBefore) ?? 0)} before a deadline`
    case 'MILESTONE':
      return typeof c.milestone === 'string'
        ? `Milestone: ${labelOf({}, c.milestone)}`
        : TRIGGER_LABEL.MILESTONE
    case 'LEAD_CREATED': {
      const sources = Array.isArray(c.sourceCategories) ? (c.sourceCategories as string[]) : []
      return sources.length > 0
        ? `A lead is created from ${sources.map((s) => labelOf({}, s).toLowerCase()).join(', ')}`
        : TRIGGER_LABEL.LEAD_CREATED
    }
    default:
      return TRIGGER_LABEL[a.triggerType]
  }
}

export interface DescribeContext {
  taskTypeName: (id: string) => string
  roleName: (id: string) => string
}

/** One step of an automation in words, with its setting. */
export function describeAction(action: AutomationAction, ctx: DescribeContext): string {
  const base = ACTION_LABEL[action.type]
  switch (action.type) {
    case 'CREATE_TASK': {
      const due = action.dueInMinutes ? `, due in ${action.dueInMinutes} min` : ''
      return `${base}: ${action.taskTypeId ? ctx.taskTypeName(action.taskTypeId) : 'task'}${due}`
    }
    case 'NOTIFY_USER':
      return `${base}: ${NOTIFY_TARGETS.find((t) => t.value === action.target)?.label.toLowerCase() ?? action.target ?? 'someone'}`
    case 'ESCALATE':
      return action.toRoleId ? `${base} to ${ctx.roleName(action.toRoleId)}` : `${base} to the manager`
    case 'SEND_SMS':
    case 'SEND_EMAIL':
      return `${base}: ${labelOf({}, action.templateKey ?? 'template')}`
    case 'ASSIGN':
      return `${base}: ${ROUTING_OPTIONS.find((r) => r.value === action.routing)?.label.toLowerCase() ?? action.routing ?? 'by rule'}`
    case 'ENROLL_SEQUENCE':
      return `${base}: ${labelOf({}, action.sequenceKey ?? 'sequence')}`
    case 'CREATE_DEADLINES':
      return `${base} (${(action.milestones ?? []).length})`
    default:
      return base
  }
}

/** True when an automation sends or writes something a person would read, so AI content may need approval. */
export const sendsMessages = (actions: readonly AutomationAction[]) =>
  actions.some((a) => MESSAGE_ACTIONS.has(a.type))

// --- Runs ---------------------------------------------------------------------------------------------------------

export interface RunLike {
  automationId: string
  status: string
  startedAt: string
}

export interface RunStats {
  total: number
  success: number
  partial: number
  failed: number
  skipped: number
  /** Whole percent of the runs that fully succeeded, or null when it never ran. */
  successRate: number | null
  lastRunAt: string | null
}

export function runStats(runs: readonly RunLike[], automationId: string): RunStats {
  const own = runs.filter((r) => r.automationId === automationId)
  const count = (status: string) => own.filter((r) => r.status === status).length
  const last = own.reduce<string | null>(
    (best, r) => (best === null || Date.parse(r.startedAt) > Date.parse(best) ? r.startedAt : best),
    null,
  )
  return {
    total: own.length,
    success: count('SUCCESS'),
    partial: count('PARTIAL'),
    failed: count('FAILED'),
    skipped: count('SKIPPED'),
    successRate: own.length === 0 ? null : Math.round((count('SUCCESS') / own.length) * 100),
    lastRunAt: last,
  }
}

// --- The form -----------------------------------------------------------------------------------------------------

const wholeText = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), message)

const KEY = /^[A-Z][A-Z0-9_]*$/

export const actionFormSchema = z.object({
  type: z.enum(ACTION_TYPES),
  target: z.string(),
  toRoleId: z.string(),
  taskTypeId: z.string(),
  dueInMinutes: wholeText(1, 10080, 'Use whole minutes, 1 to 10,080'),
  templateKey: z.string().trim(),
  routing: z.string(),
  sequenceKey: z.string().trim(),
  milestones: z.array(z.string()),
})
export type ActionForm = z.infer<typeof actionFormSchema>

export const MAX_ACTIONS = 6

export const automationSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the automation').max(120, 'Use 120 characters or fewer'),
    triggerType: z.enum(TRIGGER_TYPES),
    idleDays: wholeText(1, 90, 'Use whole days, 1 to 90'),
    overdueHours: wholeText(1, 720, 'Use whole hours, 1 to 720'),
    daysBefore: wholeText(1, 30, 'Use whole days, 1 to 30'),
    milestone: z.string(),
    sourceCategories: z.array(z.string()),
    pipelineId: z.string(),
    stageId: z.string(),
    actions: z
      .array(actionFormSchema)
      .min(1, 'Add at least one action')
      .max(MAX_ACTIONS, `Use ${MAX_ACTIONS} actions or fewer`),
    requiresHitlForAiContent: z.boolean(),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const need = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message })
    if (v.triggerType === 'NO_ACTIVITY' && v.idleDays === '') need(['idleDays'], 'Enter the days')
    if (v.triggerType === 'SLA_TIMER' && v.overdueHours === '') need(['overdueHours'], 'Enter the hours')
    if (v.triggerType === 'DEADLINE' && v.daysBefore === '') need(['daysBefore'], 'Enter the days')
    if (v.triggerType === 'MILESTONE' && v.milestone === '') need(['milestone'], 'Choose the milestone')
    if (v.triggerType === 'STAGE_CHANGE') {
      if (v.pipelineId === '') need(['pipelineId'], 'Choose the pipeline')
      if (v.stageId === '') need(['stageId'], 'Choose the stage')
    }
    v.actions.forEach((a, i) => {
      if (a.type === 'CREATE_TASK' && a.taskTypeId === '')
        need(['actions', i, 'taskTypeId'], 'Choose the task type')
      if ((a.type === 'SEND_SMS' || a.type === 'SEND_EMAIL') && !KEY.test(a.templateKey))
        need(['actions', i, 'templateKey'], 'Use a template key such as WELCOME')
      if (a.type === 'NOTIFY_USER' && a.target === '') need(['actions', i, 'target'], 'Choose who is told')
      if (a.type === 'ASSIGN' && a.routing === '')
        need(['actions', i, 'routing'], 'Choose how it is assigned')
      if (a.type === 'ENROLL_SEQUENCE' && !KEY.test(a.sequenceKey))
        need(['actions', i, 'sequenceKey'], 'Use a sequence key such as PAST_CLIENT')
      if (a.type === 'CREATE_DEADLINES' && a.milestones.length === 0)
        need(['actions', i, 'milestones'], 'Choose at least one deadline')
    })
  })
export type AutomationFormInput = z.input<typeof automationSchema>
export type AutomationFormValues = z.output<typeof automationSchema>

export const emptyActionForm = (type: ActionType = 'CREATE_TASK'): ActionForm => ({
  type,
  target: type === 'NOTIFY_USER' ? 'MANAGER' : '',
  toRoleId: '',
  taskTypeId: '',
  dueInMinutes: '',
  templateKey: '',
  routing: type === 'ASSIGN' ? 'SPEED_TO_LEAD' : '',
  sequenceKey: '',
  milestones: [],
})

export const emptyAutomationForm = (): AutomationFormInput => ({
  name: '',
  triggerType: 'LEAD_CREATED',
  idleDays: '',
  overdueHours: '',
  daysBefore: '',
  milestone: '',
  sourceCategories: [],
  pipelineId: '',
  stageId: '',
  actions: [emptyActionForm()],
  requiresHitlForAiContent: true,
  isActive: true,
})

const text = (value: unknown) => (value === undefined || value === null ? '' : String(value))

export const actionToForm = (a: AutomationAction): ActionForm => ({
  type: a.type,
  target: text(a.target),
  toRoleId: text(a.toRoleId),
  taskTypeId: text(a.taskTypeId),
  dueInMinutes: text(a.dueInMinutes),
  templateKey: text(a.templateKey),
  routing: text(a.routing),
  sequenceKey: text(a.sequenceKey),
  milestones: [...(a.milestones ?? [])],
})

export const automationToForm = (a: Automation): AutomationFormInput => ({
  name: a.name,
  triggerType: a.triggerType,
  idleDays: text(a.triggerConfig.idleDays),
  overdueHours: text(a.triggerConfig.overdueHours),
  daysBefore: text(a.triggerConfig.daysBefore),
  milestone: text(a.triggerConfig.milestone),
  sourceCategories: Array.isArray(a.triggerConfig.sourceCategories)
    ? [...(a.triggerConfig.sourceCategories as string[])]
    : [],
  pipelineId: text(a.pipelineId),
  stageId: text(a.stageId),
  actions: a.actions.map(actionToForm),
  requiresHitlForAiContent: a.requiresHitlForAiContent,
  isActive: a.isActive,
})

/** What an action keeps from the form: only the fields its type uses. */
export function formToAction(a: ActionForm): AutomationAction {
  switch (a.type) {
    case 'CREATE_TASK':
      return {
        type: a.type,
        taskTypeId: a.taskTypeId,
        ...(a.dueInMinutes !== '' ? { dueInMinutes: Number(a.dueInMinutes) } : {}),
      }
    case 'NOTIFY_USER':
      return { type: a.type, target: a.target }
    case 'ESCALATE':
      return a.toRoleId ? { type: a.type, toRoleId: a.toRoleId } : { type: a.type }
    case 'SEND_SMS':
    case 'SEND_EMAIL':
      return { type: a.type, templateKey: a.templateKey }
    case 'ASSIGN':
      return { type: a.type, routing: a.routing }
    case 'ENROLL_SEQUENCE':
      return { type: a.type, sequenceKey: a.sequenceKey }
    case 'CREATE_DEADLINES':
      return { type: a.type, milestones: [...a.milestones] }
    default:
      return { type: a.type }
  }
}

/** What the trigger keeps from the form: only the setting its type uses. */
export function formToTriggerConfig(v: AutomationFormValues): Record<string, unknown> {
  switch (v.triggerType) {
    case 'NO_ACTIVITY':
      return { idleDays: Number(v.idleDays) }
    case 'SLA_TIMER':
      return { overdueHours: Number(v.overdueHours) }
    case 'DEADLINE':
      return { daysBefore: Number(v.daysBefore) }
    case 'MILESTONE':
      return { milestone: v.milestone }
    case 'LEAD_CREATED':
      return v.sourceCategories.length > 0 ? { sourceCategories: [...v.sourceCategories] } : {}
    default:
      return {}
  }
}

/** The pipeline and stage an automation is tied to: only a stage change and a milestone can be. */
export const SCOPED_TRIGGERS: ReadonlySet<TriggerType> = new Set(['STAGE_CHANGE', 'MILESTONE'])

export function formToFields(v: AutomationFormValues): AutomationFields {
  const scoped = SCOPED_TRIGGERS.has(v.triggerType) && v.pipelineId !== ''
  return {
    name: v.name.trim(),
    triggerType: v.triggerType,
    triggerConfig: formToTriggerConfig(v),
    actions: v.actions.map(formToAction),
    pipelineId: scoped ? v.pipelineId : null,
    stageId: scoped && v.stageId !== '' ? v.stageId : null,
    requiresHitlForAiContent: v.requiresHitlForAiContent,
    isActive: v.isActive,
  }
}

/** True when two automations of the organization have the same name, ignoring case and surrounding space. */
export const automationNameTaken = (
  automations: readonly Pick<Automation, 'id' | 'tenantId' | 'name'>[],
  tenantId: string,
  name: string,
  exceptId?: string,
) =>
  automations.some(
    (a) =>
      a.id !== exceptId &&
      a.tenantId === tenantId &&
      a.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )

// --- Escalation rules ---------------------------------------------------------------------------------------------

export interface EscalationRule {
  automation: Automation
  reason: EscalationReason
  /** The threshold in words: "untouched for 2 days". */
  threshold: string
}

/** The automations that escalate (an ESCALATE step), with the reason each one raises. */
export function escalationRules(automations: readonly Automation[]): EscalationRule[] {
  return automations
    .filter((a) => a.actions.some((x) => x.type === 'ESCALATE'))
    .map((a) => ({
      automation: a,
      reason: (a.triggerType === 'SLA_TIMER'
        ? 'OVERDUE_TASK'
        : a.triggerType === 'DEADLINE'
          ? 'DEADLINE_MISSED'
          : a.triggerType === 'NO_ACTIVITY'
            ? 'STUCK_FILE'
            : 'SLA_BREACH') as EscalationReason,
      threshold: describeTrigger(a),
    }))
}

// --- Escalations --------------------------------------------------------------------------------------------------

export interface EscalationSummary {
  total: number
  open: number
  acknowledged: number
  resolved: number
}

export const summarizeEscalations = (
  rows: readonly Pick<EscalationRecord, 'status'>[],
): EscalationSummary => ({
  total: rows.length,
  open: rows.filter((r) => r.status === 'OPEN').length,
  acknowledged: rows.filter((r) => r.status === 'ACKNOWLEDGED').length,
  resolved: rows.filter((r) => r.status === 'RESOLVED').length,
})

// --- Late items ---------------------------------------------------------------------------------------------------

export type AtRiskKind = 'STAGE' | 'UNTOUCHED' | 'OVERDUE_TASK'
export type AtRiskLevel = 'STUCK' | 'PAST' | 'APPROACHING' | 'UNTOUCHED' | 'OVERDUE'

export interface AtRiskRow {
  key: string
  kind: AtRiskKind
  level: AtRiskLevel
  entityType: 'LEAD' | 'TASK'
  entityId: string
  title: string
  /** Who has it: the agent of a lead or the assignee of a task. */
  ownerUserId: string | null
  /** Where it is late: the stage, or the task's due date. */
  where: string
  /** Days it has been in the stage, untouched, or overdue. */
  days: number
  /** The limit it is measured against, in words. */
  limit: string
  reason: EscalationReason
}

const DAY = 86_400_000
const HOUR = 3_600_000
const FINISHED = new Set(['CONVERTED', 'DEAD', 'MERGED'])

/** True for a lead still being worked: not converted, lost or merged away. */
export const isWorkedLead = (lead: Pick<LeadRecord, 'status'>) => !FINISHED.has(lead.status)

const LEVEL_OF: Record<Exclude<SlaState, null>, AtRiskLevel> = {
  STUCK: 'STUCK',
  PAST: 'PAST',
  APPROACHING: 'APPROACHING',
}

/**
 * The leads that are stuck, past or close to the time limit of their stage (the SLA timers of the stages). A stage with no
 * limit never makes a lead late.
 */
export function stageTimerRows(
  leads: readonly LeadRecord[],
  stageOf: (pipelineId: string, stageId: string) => (StageOption & { pipelineName: string }) | undefined,
): AtRiskRow[] {
  const rows: AtRiskRow[] = []
  for (const lead of leads) {
    if (!isWorkedLead(lead)) continue
    const stage = stageOf(lead.pipelineId, lead.stageId)
    const state = slaState(lead, stage)
    if (!state || !stage) continue
    rows.push({
      key: `stage-${lead.id}`,
      kind: 'STAGE',
      level: LEVEL_OF[state],
      entityType: 'LEAD',
      entityId: lead.id,
      title: lead.contactName,
      ownerUserId: lead.primaryAgentUserId,
      where: `${stage.pipelineName} › ${stage.name}`,
      days: lead.daysInStage,
      limit:
        state === 'STUCK' && stage.stuckAfterDays != null
          ? `stuck after ${days(stage.stuckAfterDays)}`
          : `${days(stage.slaDays ?? 0)} in the stage`,
      reason: state === 'STUCK' ? 'STUCK_FILE' : 'SLA_BREACH',
    })
  }
  return rows.sort((a, b) => b.days - a.days)
}

/** The leads nobody has touched for as long as the organization allows, or longer. */
export function untouchedRows(leads: readonly LeadRecord[], settings: SlaSettings, now: number): AtRiskRow[] {
  const rows: AtRiskRow[] = []
  for (const lead of leads) {
    if (!isWorkedLead(lead)) continue
    const since = Date.parse(lead.lastContactedAt ?? lead.stageEnteredAt)
    if (Number.isNaN(since)) continue
    const idle = Math.floor((now - since) / DAY)
    if (idle < settings.untouchedFileEscalationDays) continue
    rows.push({
      key: `untouched-${lead.id}`,
      kind: 'UNTOUCHED',
      level: 'UNTOUCHED',
      entityType: 'LEAD',
      entityId: lead.id,
      title: lead.contactName,
      ownerUserId: lead.primaryAgentUserId,
      where: lead.lastContactedAt ? 'Last contacted' : 'Never contacted: in its stage since',
      days: idle,
      limit: `untouched for ${days(settings.untouchedFileEscalationDays)}`,
      reason: 'STUCK_FILE',
    })
  }
  return rows.sort((a, b) => b.days - a.days)
}

/** The open tasks that have been overdue for as long as the organization allows, or longer. */
export function overdueTaskRows(
  tasks: readonly TaskRecord[],
  settings: SlaSettings,
  now: number,
): AtRiskRow[] {
  const rows: AtRiskRow[] = []
  for (const task of tasks) {
    if (displayStatus(task, now) !== 'OVERDUE') continue
    const late = now - Date.parse(task.dueAt)
    if (late < settings.overdueTaskEscalationHours * HOUR) continue
    rows.push({
      key: `task-${task.id}`,
      kind: 'OVERDUE_TASK',
      level: 'OVERDUE',
      entityType: 'TASK',
      entityId: task.id,
      title: task.title,
      ownerUserId: task.assignedUserId,
      where: `Due ${task.dueDate}`,
      days: Math.floor(late / DAY),
      limit: `overdue for ${hours(settings.overdueTaskEscalationHours)}`,
      reason: 'OVERDUE_TASK',
    })
  }
  return rows.sort((a, b) => b.days - a.days)
}

/** True when an item already has an escalation that is not finished for the reason. */
export const hasLiveEscalation = (
  escalations: readonly Pick<EscalationRecord, 'entityType' | 'entityId' | 'reason' | 'status'>[],
  row: Pick<AtRiskRow, 'entityType' | 'entityId' | 'reason'>,
) =>
  escalations.some(
    (e) =>
      e.entityType === row.entityType &&
      e.entityId === row.entityId &&
      e.reason === row.reason &&
      e.status !== 'RESOLVED',
  )

// --- Who a late item goes to --------------------------------------------------------------------------------------

export interface TargetUser {
  id: string
  roleId: string
  status: string
  managerUserId: string | null
}

/**
 * Who a late item is escalated to when nobody is chosen: the person of the role an active rule for the reason names, else the
 * manager of whoever has the item, else a branch manager, else the person raising it.
 */
export function defaultEscalationTarget(
  row: Pick<AtRiskRow, 'reason' | 'ownerUserId'>,
  rules: readonly EscalationRule[],
  users: readonly TargetUser[],
  actorId: string,
): string {
  const active = users.filter((u) => u.status === 'ACTIVE')
  const roleId = rules
    .filter((r) => r.automation.isActive && r.reason === row.reason)
    .flatMap((r) => r.automation.actions)
    .find((a) => a.type === 'ESCALATE' && a.toRoleId)?.toRoleId
  const byRole = roleId ? active.find((u) => u.roleId === roleId && u.id !== row.ownerUserId) : undefined
  if (byRole) return byRole.id
  const owner = users.find((u) => u.id === row.ownerUserId)
  const manager = owner?.managerUserId ? active.find((u) => u.id === owner.managerUserId) : undefined
  if (manager) return manager.id
  return active.find((u) => u.roleId === 'role_branch_manager' && u.id !== row.ownerUserId)?.id ?? actorId
}
