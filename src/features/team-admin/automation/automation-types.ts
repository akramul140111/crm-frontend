/** What starts an automation (the sample's `WorkflowAutomation.triggerType`). */
export const TRIGGER_TYPES = [
  'LEAD_CREATED',
  'STAGE_CHANGE',
  'MILESTONE',
  'NO_ACTIVITY',
  'SLA_TIMER',
  'DEADLINE',
  'CONDITION_CREATED',
  'DOCUMENT_UPLOADED',
  'AUS_FINDINGS_ENTERED',
  'APPOINTMENT_NO_SHOW',
] as const
export type TriggerType = (typeof TRIGGER_TYPES)[number]

/** What an automation does when it runs. */
export const ACTION_TYPES = [
  'CREATE_TASK',
  'SEND_SMS',
  'SEND_EMAIL',
  'NOTIFY_USER',
  'NOTIFY_REALTOR',
  'ESCALATE',
  'ASSIGN',
  'ENROLL_SEQUENCE',
  'CREATE_DEADLINES',
  'CREATE_CONDITIONS',
  'UPDATE_CHECKLIST',
  'AI_CLASSIFY_DOCUMENT',
] as const
export type ActionType = (typeof ACTION_TYPES)[number]

/** One step of an automation. Only the fields its type uses are set. */
export interface AutomationAction {
  type: ActionType
  /** Who is told: the manager, the agent or the collaborators. */
  target?: string
  /** A role to escalate to. Without one a late item goes to the manager. */
  toRoleId?: string
  taskTypeId?: string
  dueInMinutes?: number
  templateKey?: string
  /** How a new lead is given out, such as speed to lead. */
  routing?: string
  sequenceKey?: string
  milestones?: string[]
}

export interface Automation {
  id: string
  /** Null for the platform's own rule, which every organization has and cannot change. */
  tenantId: string | null
  pipelineId: string | null
  stageId: string | null
  name: string
  triggerType: TriggerType
  triggerConfig: Record<string, unknown>
  actions: AutomationAction[]
  /** AI-written messages wait for a person's approval before they go out. */
  requiresHitlForAiContent: boolean
  isActive: boolean
  version: number
  createdByUserId: string
  createdAt: string
  /** When a person last changed it, if they did. */
  updatedAt: string | null
}

export const ESCALATION_REASONS = ['STUCK_FILE', 'OVERDUE_TASK', 'SLA_BREACH', 'DEADLINE_MISSED'] as const
export type EscalationReason = (typeof ESCALATION_REASONS)[number]
export type EscalationStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'

export interface EscalationRecord {
  id: string
  tenantId: string
  /** The rule that raised it, or null when a person raised it by hand. */
  automationId: string | null
  entityType: string
  entityId: string
  reason: EscalationReason
  /** How long the item has been idle, or past its time, in days. */
  idleDays: number
  escalatedToUserId: string
  status: EscalationStatus
  /** A note from the person who raised it, if any. */
  note: string | null
  triggeredAt: string
  acknowledgedAt: string | null
  resolvedAt: string | null
}

/** A task every file that enters a stage gets (features PDF 1.7: custom mandatory and optional stage tasks). */
export interface StageTask {
  id: string
  pipelineId: string
  stageId: string
  tenantId: string
  title: string
  taskTypeId: string
  /** A mandatory task must be done before the file can leave the stage. */
  isMandatory: boolean
  dueOffsetHours: number
  assigneeRoleId: string
}

/** One line of a pipeline's change history. */
export interface PipelineVersionRow {
  id: string
  pipelineId: string
  tenantId: string | null
  version: number
  changedByUserId: string
  changeSummary: string
  previousValues: Record<string, unknown>
  changedAt: string
}

/** What an organization may be late by before a late item is escalated. */
export interface SlaSettings {
  /** Days a file may go untouched before it is escalated. */
  untouchedFileEscalationDays: number
  /** Hours a task may be overdue before it is escalated. */
  overdueTaskEscalationHours: number
}
