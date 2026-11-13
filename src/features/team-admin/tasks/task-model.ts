import { z } from 'zod'
import {
  MODULES,
  PRIORITIES,
  type Priority,
  type SnoozeOption,
  type TaskModule,
  type TaskRecord,
  type TaskStatus,
} from '@/features/team-admin/tasks/task-types'

const DAY = 86_400_000
const OPEN: ReadonlySet<TaskStatus> = new Set(['NEW', 'PENDING', 'IN_PROGRESS', 'WAITING'])

/** A task that still has work in it: not finished, not cancelled. An escalated task is still open work. */
export const isOpenStatus = (status: TaskStatus) =>
  OPEN.has(status) || status === 'ESCALATED' || status === 'OVERDUE'

export const dueAtOf = (date: string, time: string) => `${date}T${time}:00Z`
/** The date of a moment, "2026-10-20". */
export const dateOf = (at: number) => new Date(at).toISOString().slice(0, 10)

/**
 * The status a person sees. A task that is open and past its due time is overdue, whatever status it was given: the
 * documentation derives OVERDUE from the due time. Escalated and finished tasks keep their own status.
 */
export function displayStatus(task: Pick<TaskRecord, 'status' | 'dueAt'>, now: number): TaskStatus {
  if (OPEN.has(task.status) && Date.parse(task.dueAt) < now) return 'OVERDUE'
  return task.status
}

/** A scheduled task is hidden from its assignee until the moment it is shown from. */
export const isScheduled = (task: Pick<TaskRecord, 'visibleFrom'>, now: number) =>
  task.visibleFrom !== null && Date.parse(task.visibleFrom) > now
/** A snoozed task is hidden until the snooze ends. */
export const isSnoozed = (task: Pick<TaskRecord, 'snoozedUntil'>, now: number) =>
  task.snoozedUntil !== null && Date.parse(task.snoozedUntil) > now

export const STATUS_LABEL: Record<TaskStatus, string> = {
  NEW: 'New',
  PENDING: 'Pending',
  IN_PROGRESS: 'In progress',
  WAITING: 'Waiting',
  COMPLETED: 'Completed',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
  ESCALATED: 'Escalated',
}

/** A status in the organization's own words when it renamed it, otherwise the standard name. */
export const statusLabel = (status: TaskStatus, labels: Readonly<Record<string, string>>) =>
  labels[status]?.trim() || STATUS_LABEL[status]

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
}

export const MODULE_LABEL: Record<TaskModule, string> = {
  MORTGAGE: 'Mortgage',
  REALTOR: 'Realtor',
  LEADS: 'Leads',
  MARKETING: 'Marketing',
  HR: 'HR',
  ADMIN: 'Admin',
  BILLING: 'Billing',
  COMPLIANCE: 'Compliance',
}

export const ORIGIN_LABEL: Record<string, string> = {
  MORTGAGE: 'Mortgage',
  REALTOR: 'Realtor',
  MARKETING: 'Marketing',
  HR: 'HR',
  ADMIN: 'Admin',
  SYSTEM_GENERATED: 'The system',
  AI_GENERATED: 'AI',
}

export interface ViewContext {
  now: number
  /** The signed-in person. */
  userId: string
}

export interface TaskView {
  id: string
  label: string
  description: string
  matches: (task: TaskRecord, ctx: ViewContext) => boolean
}

const visible = (t: TaskRecord, now: number) => !isScheduled(t, now) && !isSnoozed(t, now)
const open = (t: TaskRecord) => isOpenStatus(t.status)

/**
 * The views of "8.2.1.4", in the order of the tabs: my tasks, all of them, the team's, what is overdue, due today, coming up, done, the HR and admin tasks, the
 * ones linked to a CRM record, and the two hidden kinds (scheduled and snoozed). A scheduled or snoozed task shows in its
 * own view and in none of the working ones until it is due to appear.
 */
export const TASK_VIEWS: readonly TaskView[] = [
  {
    id: 'my',
    label: 'My tasks',
    description: 'Open tasks assigned to you.',
    matches: (t, c) => open(t) && visible(t, c.now) && t.assignedUserId === c.userId,
  },
  { id: 'all', label: 'All', description: 'Every task, finished or not.', matches: () => true },
  {
    id: 'team',
    label: 'Team tasks',
    description: 'Every open task of the organization.',
    matches: (t, c) => open(t) && visible(t, c.now),
  },
  {
    id: 'overdue',
    label: 'Overdue',
    description: 'Open and past their due time.',
    matches: (t, c) => visible(t, c.now) && displayStatus(t, c.now) === 'OVERDUE',
  },
  {
    id: 'today',
    label: 'Today',
    description: 'Open and due today.',
    matches: (t, c) => open(t) && visible(t, c.now) && t.dueDate === dateOf(c.now),
  },
  {
    id: 'upcoming',
    label: 'Upcoming',
    description: 'Open and due after today.',
    matches: (t, c) => open(t) && visible(t, c.now) && t.dueDate > dateOf(c.now),
  },
  {
    id: 'completed',
    label: 'Completed',
    description: 'Finished tasks.',
    matches: (t) => t.status === 'COMPLETED',
  },
  {
    id: 'hr-admin',
    label: 'HR & Admin',
    description: 'Tasks about people, the account and billing.',
    matches: (t) => t.relatedModule === 'HR' || t.relatedModule === 'ADMIN' || t.relatedModule === 'BILLING',
  },
  {
    id: 'crm',
    label: 'Linked to a CRM',
    description: 'Tasks about a lead, loan, listing or transaction.',
    matches: (t) =>
      t.relatedModule === 'MORTGAGE' || t.relatedModule === 'REALTOR' || t.relatedModule === 'LEADS',
  },
  {
    id: 'scheduled',
    label: 'Scheduled',
    description: 'Hidden from the assignee until their day comes.',
    matches: (t, c) => open(t) && isScheduled(t, c.now),
  },
  {
    id: 'snoozed',
    label: 'Snoozed',
    description: 'Hidden until the snooze ends.',
    matches: (t, c) => open(t) && isSnoozed(t, c.now),
  },
]

/** The first moment after a snooze option, counted from now. "Custom" needs the moment itself. */
export function snoozeUntil(option: SnoozeOption, now: number, custom?: string): string | null {
  const at = new Date(now)
  if (option === 'CUSTOM')
    return custom && !Number.isNaN(Date.parse(custom)) ? new Date(custom).toISOString() : null
  if (option === 'LATER_TODAY') return new Date(now + 3 * 3_600_000).toISOString()
  const next = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1, 9, 0, 0))
  if (option === 'TOMORROW') return next.toISOString()
  // The next business day is the next weekday after today: Friday and the weekend roll over to Monday.
  while (next.getUTCDay() === 0 || next.getUTCDay() === 6) next.setUTCDate(next.getUTCDate() + 1)
  return next.toISOString()
}

const DAY_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const DAY_NAME: Record<string, string> = {
  SU: 'Sunday',
  MO: 'Monday',
  TU: 'Tuesday',
  WE: 'Wednesday',
  TH: 'Thursday',
  FR: 'Friday',
  SA: 'Saturday',
}

/** "FREQ=WEEKLY;BYDAY=MO" as "Every Monday"; "FREQ=MONTHLY;BYMONTHDAY=28" as "Monthly on day 28". */
export function describeRule(rule: string): string {
  const parts = Object.fromEntries(rule.split(';').map((p) => p.split('=') as [string, string]))
  if (parts.FREQ === 'WEEKLY') return `Every ${DAY_NAME[parts.BYDAY] ?? 'week'}`
  if (parts.FREQ === 'MONTHLY') return `Monthly on day ${parts.BYMONTHDAY ?? '1'}`
  if (parts.FREQ === 'DAILY') return 'Every day'
  return rule
}

/** The rules a schedule can have, as the form offers them. */
export function ruleFrom(kind: 'WEEKLY' | 'MONTHLY', value: string): string {
  return kind === 'WEEKLY' ? `FREQ=WEEKLY;BYDAY=${value}` : `FREQ=MONTHLY;BYMONTHDAY=${value}`
}
export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR'].map((code) => ({ value: code, label: DAY_NAME[code] }))

/** The date a schedule next runs after a date it has run on: a week later, or the same day next month (clamped to month end). */
export function nextRunAfter(rule: string, from: string): string {
  const parts = Object.fromEntries(rule.split(';').map((p) => p.split('=') as [string, string]))
  const date = new Date(`${from}T00:00:00Z`)
  if (parts.FREQ === 'MONTHLY') {
    const day = Number(parts.BYMONTHDAY ?? date.getUTCDate())
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0)).getUTCDate()
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, Math.min(day, last)))
      .toISOString()
      .slice(0, 10)
  }
  if (parts.FREQ === 'DAILY') return new Date(date.getTime() + DAY).toISOString().slice(0, 10)
  // Weekly: the next matching weekday strictly after the date.
  const want = DAY_CODE.indexOf(parts.BYDAY ?? DAY_CODE[date.getUTCDay()])
  let days = (want - date.getUTCDay() + 7) % 7
  if (days === 0) days = 7
  return new Date(date.getTime() + days * DAY).toISOString().slice(0, 10)
}

/** The weeks of a month, Monday first, as dates. Days outside the month are null. */
export function monthGrid(year: number, month: number): Array<Array<string | null>> {
  const first = new Date(Date.UTC(year, month, 1))
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const offset = (first.getUTCDay() + 6) % 7
  const cells: Array<string | null> = Array.from({ length: offset }, () => null)
  for (let d = 1; d <= days; d += 1) cells.push(new Date(Date.UTC(year, month, d)).toISOString().slice(0, 10))
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: Array<Array<string | null>> = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** What a task is made from in the form: the fields every task needs, as the documentation lists them. */
export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Keep the title to 120 characters or fewer'),
  description: z.string().trim().max(1000, 'Keep the description to 1,000 characters or fewer'),
  taskTypeId: z.string().min(1, 'Choose a task type'),
  priorityLabel: z.enum(PRIORITIES),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a due date'),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the form 17:00'),
  assignedUserId: z.string(),
  relatedModule: z.enum(MODULES),
  /** A lead the task is about, or empty. */
  leadId: z.string(),
  /** Hide the task from its assignee until this date. Empty shows it now. */
  visibleOn: z.string().refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Choose a valid date'),
  repeat: z.enum(['NONE', 'WEEKLY', 'MONTHLY']),
})
export type TaskInput = z.input<typeof taskSchema>
export type TaskValues = z.output<typeof taskSchema>

export const emptyTaskForm = (today: string, assignedUserId = ''): TaskInput => ({
  title: '',
  description: '',
  taskTypeId: '',
  priorityLabel: 'MEDIUM',
  dueDate: today,
  dueTime: '17:00',
  assignedUserId,
  relatedModule: 'ADMIN',
  leadId: '',
  visibleOn: '',
  repeat: 'NONE',
})

export const taskToForm = (t: TaskRecord): TaskInput => ({
  title: t.title,
  description: t.description ?? '',
  taskTypeId: t.taskTypeId,
  priorityLabel: t.priorityLabel,
  dueDate: t.dueDate,
  dueTime: t.dueTime,
  assignedUserId: t.assignedUserId ?? '',
  relatedModule: t.relatedModule,
  leadId: t.relatedEntityType === 'LEAD' ? (t.relatedEntityId ?? '') : '',
  visibleOn: t.visibleFrom ? t.visibleFrom.slice(0, 10) : '',
  repeat: 'NONE',
})

export interface UserRow {
  userId: string
  assigned: number
  open: number
  dueToday: number
  completedToday: number
  completed: number
  overdue: number
}

/**
 * The daily task report ("8.2.4"): for each person, what is due on the day, what they finished that day, and what is
 * overdue as of the end of it. Counts only tasks assigned to someone.
 */
export function dailyReport(
  tasks: readonly TaskRecord[],
  date: string,
  userIds: readonly string[],
  now: number,
) {
  const dayEnd = Date.parse(`${date}T23:59:59Z`)
  return userIds.map((userId) => {
    const mine = tasks.filter((t) => t.assignedUserId === userId)
    return {
      userId,
      dueToday: mine.filter((t) => t.dueDate === date && isOpenStatus(t.status)).length,
      completedToday: mine.filter((t) => t.status === 'COMPLETED' && t.completedAt?.slice(0, 10) === date)
        .length,
      overdue: mine.filter((t) => {
        if (!isOpenStatus(t.status) && t.status !== 'COMPLETED') return false
        const finished = t.status === 'COMPLETED' ? Date.parse(t.completedAt ?? '') : Infinity
        return Date.parse(t.dueAt) < Math.min(dayEnd, now) && finished > dayEnd
      }).length,
    }
  })
}

/** The Monday of the week a date falls in. */
export function weekStartOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10)
}

/** The weekly report: for each person, the tasks due in the week, how many are done, overdue, and the completion rate. */
export function weeklyReport(
  tasks: readonly TaskRecord[],
  weekStart: string,
  userIds: readonly string[],
  now: number,
) {
  const end = new Date(Date.parse(`${weekStart}T00:00:00Z`) + 6 * DAY).toISOString().slice(0, 10)
  return userIds.map((userId) => {
    const due = tasks.filter(
      (t) =>
        t.assignedUserId === userId && t.status !== 'CANCELLED' && t.dueDate >= weekStart && t.dueDate <= end,
    )
    const completed = due.filter((t) => t.status === 'COMPLETED').length
    return {
      userId,
      due: due.length,
      completed,
      overdue: due.filter((t) => displayStatus(t, now) === 'OVERDUE').length,
      completionRate: due.length === 0 ? null : (completed / due.length) * 100,
    }
  })
}

/** The monthly completion report: for each area, the tasks due in the month and how many are completed. */
export function monthlyReport(tasks: readonly TaskRecord[], month: string) {
  return MODULES.map((relatedModule) => {
    const inMonth = tasks.filter(
      (t) => t.relatedModule === relatedModule && t.status !== 'CANCELLED' && t.dueDate.startsWith(month),
    )
    return {
      relatedModule,
      total: inMonth.length,
      completed: inMonth.filter((t) => t.status === 'COMPLETED').length,
    }
  })
}

/**
 * The statuses in the order the grouped view lists them: the three that most people look for first, then the rest. Every
 * status is listed, even one with no task, so a person sees where each status stands.
 */
export const STATUS_GROUP_ORDER: readonly TaskStatus[] = [
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'NEW',
  'WAITING',
  'OVERDUE',
  'ESCALATED',
  'CANCELLED',
]
/** How many of the first statuses are the main ones, with the others set apart under them. */
export const MAIN_STATUS_COUNT = 3

export type GroupBy = 'status' | 'assignee' | 'priority'

export interface TaskGroup {
  key: string
  title: string
  tasks: TaskRecord[]
}

/**
 * The tasks split into groups. By status every status is a group (an empty one has no tasks); by priority every priority
 * is, most urgent first; by person only the people who have a task, and the tasks nobody has, as "Unassigned".
 */
export function groupTasks(
  tasks: readonly TaskRecord[],
  groupBy: GroupBy,
  ctx: {
    now: number
    statusLabels: Readonly<Record<string, string>>
    nameOf: (userId: string | null | undefined) => string
  },
): TaskGroup[] {
  const keyOf = (t: TaskRecord) =>
    groupBy === 'status'
      ? displayStatus(t, ctx.now)
      : groupBy === 'priority'
        ? t.priorityLabel
        : (t.assignedUserId ?? 'none')
  const map = new Map<string, TaskRecord[]>()
  for (const t of tasks) map.set(keyOf(t), [...(map.get(keyOf(t)) ?? []), t])

  if (groupBy === 'status')
    return STATUS_GROUP_ORDER.map((status) => ({
      key: status,
      title: statusLabel(status, ctx.statusLabels),
      tasks: map.get(status) ?? [],
    }))
  if (groupBy === 'priority')
    return [...PRIORITIES].reverse().map((p) => ({
      key: p,
      title: PRIORITY_LABEL[p],
      tasks: map.get(p) ?? [],
    }))
  const name = (key: string) => ctx.nameOf(key === 'none' ? null : key)
  return [...map.keys()]
    .sort((a, b) => name(a).localeCompare(name(b)))
    .map((key) => ({ key, title: name(key), tasks: map.get(key) as TaskRecord[] }))
}
