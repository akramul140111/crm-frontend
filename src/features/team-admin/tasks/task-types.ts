/** The statuses of a task, as the documentation names them. OVERDUE is worked out from the due time, not set by hand. */
export const TASK_STATUSES = [
  'NEW',
  'PENDING',
  'IN_PROGRESS',
  'WAITING',
  'COMPLETED',
  'OVERDUE',
  'CANCELLED',
  'ESCALATED',
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const
export type Priority = (typeof PRIORITIES)[number]

/** The score each priority label stands for (`tasks.priorityScore`). */
export const PRIORITY_SCORE: Record<Priority, number> = { LOW: 25, MEDIUM: 50, HIGH: 75, URGENT: 95 }

/** What a task is about: the area of the business it belongs to (`tasks.relatedModule`). */
export const MODULES = [
  'MORTGAGE',
  'REALTOR',
  'LEADS',
  'MARKETING',
  'HR',
  'ADMIN',
  'BILLING',
  'COMPLIANCE',
] as const
export type TaskModule = (typeof MODULES)[number]

export const ORIGINS = [
  'MORTGAGE',
  'REALTOR',
  'MARKETING',
  'HR',
  'ADMIN',
  'SYSTEM_GENERATED',
  'AI_GENERATED',
] as const

export type SnoozeOption = 'LATER_TODAY' | 'TOMORROW' | 'NEXT_BUSINESS_DAY' | 'CUSTOM'
export type AssignmentType = 'SELF' | 'ADMIN' | 'MANAGER' | 'TEAM' | 'WORKFLOW_RULE' | 'REASSIGN'
export type HistoryEvent =
  'CREATED' | 'EDITED' | 'REASSIGNED' | 'SNOOZED' | 'COMPLETED' | 'ESCALATED' | 'MARKED_OVERDUE' | 'CANCELLED'

export interface TaskRecord {
  id: string
  tenantId: string
  title: string
  description: string | null
  taskTypeId: string
  origin: string
  status: TaskStatus
  priorityLabel: Priority
  priorityScore: number
  dueDate: string
  dueTime: string
  /** The moment the task is due, from the date and time. */
  dueAt: string
  assignedUserId: string | null
  assignedTeamId: string
  createdBy: 'USER' | 'SYSTEM' | 'WORKFLOW' | 'AI'
  createdByUserId: string | null
  relatedModule: TaskModule
  relatedEntityType: string | null
  relatedEntityId: string | null
  /** Where the work is done, when finishing the work in that feature finishes the task. */
  linkedFeaturePath: string | null
  pipelineStageTaskId: string | null
  isMandatoryForStageExit: boolean
  recurrenceScheduleId: string | null
  /** A scheduled task stays hidden from the assignee until this moment. */
  visibleFrom: string | null
  snoozedUntil: string | null
  snoozeOption: SnoozeOption | null
  completedAt: string | null
  completedByUserId: string | null
  completedVia: 'TASK' | 'FEATURE' | null
  completionNote: string | null
  escalatedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface TaskAssignment {
  id: string
  taskId: string
  tenantId: string
  toUserId: string | null
  toTeamId: string
  assignmentType: AssignmentType
  assignedByUserId: string | null
  assignedAt: string
}

export interface TaskComment {
  id: string
  taskId: string
  tenantId: string
  authorUserId: string
  body: string
  isInternalNote: boolean
  isCompletionNote: boolean
  createdAt: string
}

export interface TaskAttachment {
  id: string
  taskId: string
  tenantId: string
  fileName: string
  fileUrl: string
  mimeType: string
  loanDocumentId: string | null
  uploadedByUserId: string
  uploadedAt: string
}

export interface TaskHistoryItem {
  id: string
  taskId: string
  tenantId: string
  event: HistoryEvent
  actorUserId: string | null
  details: Record<string, unknown>
  occurredAt: string
}

export interface TaskType {
  id: string
  /** Null for the types every organization has. */
  tenantId: string | null
  name: string
  isDefault: boolean
  isActive: boolean
}

export interface RecurringSchedule {
  id: string
  tenantId: string
  title: string
  /** "FREQ=WEEKLY;BYDAY=MO" or "FREQ=MONTHLY;BYMONTHDAY=28". */
  recurrenceRule: string
  assignedUserId: string
  taskTypeId: string
  origin: string
  /** The date of the next task the schedule makes. */
  nextRunDate: string
  isActive: boolean
  createdByUserId: string
  createdAt: string
}
