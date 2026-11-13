import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import { dueAtOf, isOpenStatus, nextRunAfter } from '@/features/team-admin/tasks/task-model'
import {
  PRIORITY_SCORE,
  type AssignmentType,
  type HistoryEvent,
  type Priority,
  type RecurringSchedule,
  type SnoozeOption,
  type TaskAssignment,
  type TaskAttachment,
  type TaskComment,
  type TaskHistoryItem,
  type TaskModule,
  type TaskRecord,
  type TaskStatus,
  type TaskType,
} from '@/features/team-admin/tasks/task-types'
import {
  recurringTaskSchedules,
  taskAssignments,
  taskAttachments,
  taskComments,
  taskHistory,
  taskTypes,
  tasks,
} from '@/mocks/modules/task-management'
import { tenantSettings } from '@/mocks/modules/tenant-management'

export interface TasksState {
  tasks: TaskRecord[]
  assignments: TaskAssignment[]
  comments: TaskComment[]
  attachments: TaskAttachment[]
  history: TaskHistoryItem[]
  schedules: RecurringSchedule[]
  types: TaskType[]
  /** What each organization calls the statuses, when it renamed any: `{ WAITING: "Waiting on Client" }`. */
  statusLabels: Record<string, Record<string, string>>
}

export const makeInitialTasksState = (): TasksState => ({
  tasks: tasks.map((t) => ({ ...t }) as unknown as TaskRecord),
  assignments: taskAssignments.map((a) => ({ ...a }) as unknown as TaskAssignment),
  comments: taskComments.map((c) => ({ ...c }) as TaskComment),
  attachments: taskAttachments.map((a) => ({ ...a }) as TaskAttachment),
  history: taskHistory.map((h) => ({ ...h, details: { ...h.details } }) as unknown as TaskHistoryItem),
  schedules: recurringTaskSchedules.map((s) => ({ ...s }) as RecurringSchedule),
  types: taskTypes.map((t) => ({ ...t })),
  statusLabels: Object.fromEntries(
    tenantSettings.map((t) => [t.tenantId, { ...t.taskStatusLabels } as Record<string, string>]),
  ),
})

interface Stamp {
  id: string
  byUserId: string
  at: string
}

/** The fields of a task a person fills in. */
export interface TaskFields {
  title: string
  description: string | null
  taskTypeId: string
  priorityLabel: Priority
  dueDate: string
  dueTime: string
  assignedUserId: string | null
  assignedTeamId: string
  relatedModule: TaskModule
  relatedEntityType: string | null
  relatedEntityId: string | null
  linkedFeaturePath: string | null
  /** Hide from the assignee until this moment. */
  visibleFrom: string | null
}

const log = (
  state: TasksState,
  task: TaskRecord,
  event: HistoryEvent,
  actorUserId: string | null,
  at: string,
  details: Record<string, unknown> = {},
) => {
  state.history.push({
    id: nextId('task_history', state.history),
    taskId: task.id,
    tenantId: task.tenantId,
    event,
    actorUserId,
    details,
    occurredAt: at,
  })
}

const assign = (
  state: TasksState,
  task: TaskRecord,
  type: AssignmentType,
  toUserId: string | null,
  byUserId: string | null,
  at: string,
) => {
  state.assignments.push({
    id: nextId('task_assignment', state.assignments),
    taskId: task.id,
    tenantId: task.tenantId,
    toUserId,
    toTeamId: task.assignedTeamId,
    assignmentType: type,
    assignedByUserId: byUserId,
    assignedAt: at,
  })
}

const find = (state: TasksState, id: string) => state.tasks.find((t) => t.id === id)

/**
 * The tasks of every organization (`tasks`, with their assignments, comments, attachments and history, the recurring
 * schedules, the task types and the status names). Every change leaves a history line saying who did it and when, as the
 * documentation asks. A finished or cancelled task is not changed again except to reopen it. Nothing leaves the tab.
 */
export const tasksSlice = createSlice({
  name: 'teamAdminTasks',
  initialState: makeInitialTasksState,
  reducers: {
    taskCreated: (
      state,
      action: PayloadAction<{
        tenantId: string
        origin: string
        fields: TaskFields
        byUserId: string
        at: string
        recurrenceScheduleId?: string | null
        createdBy?: 'USER' | 'WORKFLOW'
      }>,
    ) => {
      const { tenantId, origin, fields, byUserId, at } = action.payload
      const task: TaskRecord = {
        id: nextId('task', state.tasks),
        tenantId,
        title: fields.title.trim(),
        description: fields.description?.trim() || null,
        taskTypeId: fields.taskTypeId,
        origin,
        status: 'NEW',
        priorityLabel: fields.priorityLabel,
        priorityScore: PRIORITY_SCORE[fields.priorityLabel],
        dueDate: fields.dueDate,
        dueTime: fields.dueTime,
        dueAt: dueAtOf(fields.dueDate, fields.dueTime),
        assignedUserId: fields.assignedUserId,
        assignedTeamId: fields.assignedTeamId,
        createdBy: action.payload.createdBy ?? 'USER',
        createdByUserId: action.payload.createdBy === 'WORKFLOW' ? null : byUserId,
        relatedModule: fields.relatedModule,
        relatedEntityType: fields.relatedEntityType,
        relatedEntityId: fields.relatedEntityId,
        linkedFeaturePath: fields.linkedFeaturePath,
        pipelineStageTaskId: null,
        isMandatoryForStageExit: false,
        recurrenceScheduleId: action.payload.recurrenceScheduleId ?? null,
        visibleFrom: fields.visibleFrom,
        snoozedUntil: null,
        snoozeOption: null,
        completedAt: null,
        completedByUserId: null,
        completedVia: null,
        completionNote: null,
        escalatedAt: null,
        createdAt: at,
        updatedAt: at,
      }
      state.tasks.push(task)
      assign(
        state,
        task,
        task.assignedUserId === null ? 'TEAM' : task.assignedUserId === byUserId ? 'SELF' : 'ADMIN',
        task.assignedUserId,
        byUserId,
        at,
      )
      log(state, task, 'CREATED', action.payload.createdBy === 'WORKFLOW' ? null : byUserId, at, {
        status: 'NEW',
        origin,
      })
    },
    /** Changes what a task says, when it is due, how urgent it is or who has it. Only a task with work left can be edited. */
    taskEdited: (state, action: PayloadAction<Stamp & { fields: TaskFields }>) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status)) return
      const { fields, byUserId, at } = action.payload
      const before = { ...task }
      task.title = fields.title.trim()
      task.description = fields.description?.trim() || null
      task.taskTypeId = fields.taskTypeId
      task.priorityLabel = fields.priorityLabel
      task.priorityScore = PRIORITY_SCORE[fields.priorityLabel]
      task.dueDate = fields.dueDate
      task.dueTime = fields.dueTime
      task.dueAt = dueAtOf(fields.dueDate, fields.dueTime)
      task.relatedModule = fields.relatedModule
      task.relatedEntityType = fields.relatedEntityType
      task.relatedEntityId = fields.relatedEntityId
      task.linkedFeaturePath = fields.linkedFeaturePath
      task.visibleFrom = fields.visibleFrom
      task.updatedAt = at
      const changed = (
        [
          'title',
          'description',
          'taskTypeId',
          'priorityLabel',
          'dueAt',
          'relatedModule',
          'relatedEntityId',
          'visibleFrom',
        ] as const
      ).filter((key) => before[key] !== task[key])
      if (changed.length > 0) log(state, task, 'EDITED', byUserId, at, { changed })
      if (fields.assignedUserId !== before.assignedUserId) {
        task.assignedUserId = fields.assignedUserId
        task.assignedTeamId = fields.assignedTeamId
        assign(state, task, 'REASSIGN', fields.assignedUserId, byUserId, at)
        log(state, task, 'REASSIGNED', byUserId, at, {
          from: before.assignedUserId,
          to: fields.assignedUserId,
        })
      }
    },
    taskReassigned: (state, action: PayloadAction<Stamp & { toUserId: string | null; toTeamId: string }>) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status) || task.assignedUserId === action.payload.toUserId) return
      const from = task.assignedUserId
      task.assignedUserId = action.payload.toUserId
      task.assignedTeamId = action.payload.toTeamId
      task.updatedAt = action.payload.at
      assign(state, task, 'REASSIGN', action.payload.toUserId, action.payload.byUserId, action.payload.at)
      log(state, task, 'REASSIGNED', action.payload.byUserId, action.payload.at, {
        from,
        to: action.payload.toUserId,
      })
    },
    /** Moves a task through the working statuses. Completing, cancelling and escalating have their own actions. */
    taskStatusChanged: (
      state,
      action: PayloadAction<Stamp & { status: Extract<TaskStatus, 'PENDING' | 'IN_PROGRESS' | 'WAITING'> }>,
    ) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status) || task.status === action.payload.status) return
      const from = task.status
      task.status = action.payload.status
      task.updatedAt = action.payload.at
      log(state, task, 'EDITED', action.payload.byUserId, action.payload.at, {
        status: { from, to: action.payload.status },
      })
    },
    taskCompleted: (state, action: PayloadAction<Stamp & { note: string }>) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status)) return
      const note = action.payload.note.trim()
      task.status = 'COMPLETED'
      task.completedAt = action.payload.at
      task.completedByUserId = action.payload.byUserId
      task.completedVia = 'TASK'
      task.completionNote = note || null
      task.snoozedUntil = null
      task.snoozeOption = null
      task.updatedAt = action.payload.at
      if (note) {
        state.comments.push({
          id: nextId('task_comment', state.comments),
          taskId: task.id,
          tenantId: task.tenantId,
          authorUserId: action.payload.byUserId,
          body: note,
          isInternalNote: false,
          isCompletionNote: true,
          createdAt: action.payload.at,
        })
      }
      log(state, task, 'COMPLETED', action.payload.byUserId, action.payload.at, { via: 'TASK' })
    },
    /** Puts a finished or cancelled task back to pending. */
    taskReopened: (state, action: PayloadAction<Stamp>) => {
      const task = find(state, action.payload.id)
      if (!task || (task.status !== 'COMPLETED' && task.status !== 'CANCELLED')) return
      const from = task.status
      task.status = 'PENDING'
      task.completedAt = null
      task.completedByUserId = null
      task.completedVia = null
      task.completionNote = null
      task.updatedAt = action.payload.at
      log(state, task, 'EDITED', action.payload.byUserId, action.payload.at, {
        status: { from, to: 'PENDING' },
      })
    },
    taskSnoozed: (state, action: PayloadAction<Stamp & { option: SnoozeOption; until: string }>) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status) || Number.isNaN(Date.parse(action.payload.until))) return
      task.snoozedUntil = action.payload.until
      task.snoozeOption = action.payload.option
      task.updatedAt = action.payload.at
      log(state, task, 'SNOOZED', action.payload.byUserId, action.payload.at, {
        option: action.payload.option,
        until: action.payload.until,
      })
    },
    /** Brings a snoozed task back now. */
    taskSnoozeCleared: (state, action: PayloadAction<Stamp>) => {
      const task = find(state, action.payload.id)
      if (!task || task.snoozedUntil === null) return
      task.snoozedUntil = null
      task.snoozeOption = null
      task.updatedAt = action.payload.at
      log(state, task, 'EDITED', action.payload.byUserId, action.payload.at, { snooze: 'cleared' })
    },
    taskEscalated: (state, action: PayloadAction<Stamp>) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status) || task.status === 'ESCALATED') return
      task.status = 'ESCALATED'
      task.escalatedAt = action.payload.at
      task.updatedAt = action.payload.at
      log(state, task, 'ESCALATED', action.payload.byUserId, action.payload.at)
    },
    taskCancelled: (state, action: PayloadAction<Stamp>) => {
      const task = find(state, action.payload.id)
      if (!task || !isOpenStatus(task.status)) return
      task.status = 'CANCELLED'
      task.updatedAt = action.payload.at
      log(state, task, 'CANCELLED', action.payload.byUserId, action.payload.at)
    },
    /** Removes a task made by hand that nobody has worked: a new or cancelled one. */
    taskDeleted: (state, action: PayloadAction<{ id: string }>) => {
      const task = find(state, action.payload.id)
      if (!task || task.createdBy !== 'USER' || (task.status !== 'NEW' && task.status !== 'CANCELLED')) return
      state.tasks = state.tasks.filter((t) => t.id !== task.id)
      state.assignments = state.assignments.filter((a) => a.taskId !== task.id)
      state.comments = state.comments.filter((c) => c.taskId !== task.id)
      state.attachments = state.attachments.filter((a) => a.taskId !== task.id)
      state.history = state.history.filter((h) => h.taskId !== task.id)
    },
    commentAdded: (
      state,
      action: PayloadAction<{
        taskId: string
        body: string
        internal: boolean
        byUserId: string
        at: string
      }>,
    ) => {
      const task = find(state, action.payload.taskId)
      const body = action.payload.body.trim()
      if (!task || !body) return
      state.comments.push({
        id: nextId('task_comment', state.comments),
        taskId: task.id,
        tenantId: task.tenantId,
        authorUserId: action.payload.byUserId,
        body,
        isInternalNote: action.payload.internal,
        isCompletionNote: false,
        createdAt: action.payload.at,
      })
    },
    attachmentAdded: (
      state,
      action: PayloadAction<{
        taskId: string
        fileName: string
        mimeType: string
        byUserId: string
        at: string
      }>,
    ) => {
      const task = find(state, action.payload.taskId)
      const fileName = action.payload.fileName.trim()
      if (!task || !fileName) return
      state.attachments.push({
        id: nextId('task_attachment', state.attachments),
        taskId: task.id,
        tenantId: task.tenantId,
        fileName,
        fileUrl: `https://files.example.com/mock/${task.tenantId}/${task.id}/${encodeURIComponent(fileName)}`,
        mimeType: action.payload.mimeType,
        loanDocumentId: null,
        uploadedByUserId: action.payload.byUserId,
        uploadedAt: action.payload.at,
      })
    },
    /** Makes or changes a recurring schedule. A new one starts on the date given. */
    scheduleSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        title: string
        recurrenceRule: string
        assignedUserId: string
        taskTypeId: string
        origin: string
        nextRunDate: string
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const title = p.title.trim()
      if (!title) return
      const existing = p.id
        ? state.schedules.find((s) => s.id === p.id && s.tenantId === p.tenantId)
        : undefined
      if (existing) {
        existing.title = title
        existing.recurrenceRule = p.recurrenceRule
        existing.assignedUserId = p.assignedUserId
        existing.taskTypeId = p.taskTypeId
        existing.nextRunDate = p.nextRunDate
        return
      }
      state.schedules.push({
        id: nextId('recurring_schedule', state.schedules),
        tenantId: p.tenantId,
        title,
        recurrenceRule: p.recurrenceRule,
        assignedUserId: p.assignedUserId,
        taskTypeId: p.taskTypeId,
        origin: p.origin,
        nextRunDate: p.nextRunDate,
        isActive: true,
        createdByUserId: p.byUserId,
        createdAt: p.at,
      })
    },
    scheduleToggled: (state, action: PayloadAction<{ id: string }>) => {
      const schedule = state.schedules.find((s) => s.id === action.payload.id)
      if (schedule) schedule.isActive = !schedule.isActive
    },
    scheduleDeleted: (state, action: PayloadAction<{ id: string }>) => {
      state.schedules = state.schedules.filter((s) => s.id !== action.payload.id)
    },
    /**
     * Makes the next task of a schedule: it is hidden from its assignee until the day before it is due, and the schedule moves
     * on to its next date. A schedule that is switched off makes nothing.
     */
    scheduleRun: (
      state,
      action: PayloadAction<{ id: string; teamId: string; byUserId: string; at: string }>,
    ) => {
      const schedule = state.schedules.find((s) => s.id === action.payload.id)
      if (!schedule || !schedule.isActive) return
      const date = schedule.nextRunDate
      const dayBefore = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
      const task: TaskRecord = {
        id: nextId('task', state.tasks),
        tenantId: schedule.tenantId,
        title: `${schedule.title} (${date})`,
        description: null,
        taskTypeId: schedule.taskTypeId,
        origin: schedule.origin,
        status: 'NEW',
        priorityLabel: 'MEDIUM',
        priorityScore: PRIORITY_SCORE.MEDIUM,
        dueDate: date,
        dueTime: '17:00',
        dueAt: dueAtOf(date, '17:00'),
        assignedUserId: schedule.assignedUserId,
        assignedTeamId: action.payload.teamId,
        createdBy: 'WORKFLOW',
        createdByUserId: null,
        relatedModule: (['MORTGAGE', 'REALTOR', 'MARKETING', 'HR', 'ADMIN'].includes(schedule.origin)
          ? schedule.origin
          : 'ADMIN') as TaskModule,
        relatedEntityType: null,
        relatedEntityId: null,
        linkedFeaturePath: null,
        pipelineStageTaskId: null,
        isMandatoryForStageExit: false,
        recurrenceScheduleId: schedule.id,
        visibleFrom: `${dayBefore}T06:00:00Z`,
        snoozedUntil: null,
        snoozeOption: null,
        completedAt: null,
        completedByUserId: null,
        completedVia: null,
        completionNote: null,
        escalatedAt: null,
        createdAt: action.payload.at,
        updatedAt: action.payload.at,
      }
      state.tasks.push(task)
      assign(state, task, 'WORKFLOW_RULE', schedule.assignedUserId, null, action.payload.at)
      log(state, task, 'CREATED', null, action.payload.at, { status: 'NEW', schedule: schedule.id })
      schedule.nextRunDate = nextRunAfter(schedule.recurrenceRule, date)
    },
    taskTypeAdded: (state, action: PayloadAction<{ tenantId: string; name: string }>) => {
      const name = action.payload.name.trim()
      if (!name) return
      if (
        state.types.some(
          (t) =>
            (t.tenantId === null || t.tenantId === action.payload.tenantId) &&
            t.name.toLowerCase() === name.toLowerCase(),
        )
      )
        return
      state.types.push({
        id: nextId('tasktype_custom', state.types),
        tenantId: action.payload.tenantId,
        name,
        isDefault: false,
        isActive: true,
      })
    },
    /** Switches one of the organization's own task types on or off. The types every organization has cannot be changed. */
    taskTypeToggled: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      const type = state.types.find((t) => t.id === action.payload.id)
      if (type && type.tenantId === action.payload.tenantId) type.isActive = !type.isActive
    },
    statusLabelsSaved: (
      state,
      action: PayloadAction<{ tenantId: string; labels: Record<string, string> }>,
    ) => {
      const clean = Object.fromEntries(
        Object.entries(action.payload.labels)
          .map(([k, v]) => [k, v.trim()] as const)
          .filter(([, v]) => v !== ''),
      )
      state.statusLabels[action.payload.tenantId] = clean
    },
  },
})

export const {
  taskCreated,
  taskEdited,
  taskReassigned,
  taskStatusChanged,
  taskCompleted,
  taskReopened,
  taskSnoozed,
  taskSnoozeCleared,
  taskEscalated,
  taskCancelled,
  taskDeleted,
  commentAdded,
  attachmentAdded,
  scheduleSaved,
  scheduleToggled,
  scheduleDeleted,
  scheduleRun,
  taskTypeAdded,
  taskTypeToggled,
  statusLabelsSaved,
} = tasksSlice.actions
export const tasksReducer = tasksSlice.reducer

type WithTasks = { teamAdminTasks: TasksState }
export const selectTasksState = (state: WithTasks) => state.teamAdminTasks
