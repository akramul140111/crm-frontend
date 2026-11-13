import { describe, expect, it } from 'vitest'
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_VIEWS,
  dailyReport,
  dateOf,
  describeRule,
  displayStatus,
  dueAtOf,
  emptyTaskForm,
  isOpenStatus,
  isScheduled,
  isSnoozed,
  groupTasks,
  MAIN_STATUS_COUNT,
  STATUS_GROUP_ORDER,
  monthGrid,
  monthlyReport,
  nextRunAfter,
  ruleFrom,
  snoozeUntil,
  statusLabel,
  taskSchema,
  taskToForm,
  weekStartOf,
  weeklyReport,
} from '@/features/team-admin/tasks/task-model'
import {
  PRIORITIES,
  PRIORITY_SCORE,
  TASK_STATUSES,
  type TaskRecord,
} from '@/features/team-admin/tasks/task-types'
import { makeInitialTasksState } from '@/redux/team-admin/tasks-slice'

const NOW = Date.parse('2026-10-20T16:00:00Z')
const tasksOf = (tenantId: string) => makeInitialTasksState().tasks.filter((t) => t.tenantId === tenantId)
const task = (patch: Partial<TaskRecord> = {}): TaskRecord => ({ ...tasksOf('tenant_001')[0], ...patch })
const byId = (id: string) => makeInitialTasksState().tasks.find((t) => t.id === id) as TaskRecord

describe('the status a person sees', () => {
  it('shows an open task past its due time as overdue, whatever status it was given', () => {
    for (const status of ['NEW', 'PENDING', 'IN_PROGRESS', 'WAITING'] as const) {
      expect(displayStatus({ status, dueAt: '2026-10-19T10:00:00Z' }, NOW)).toBe('OVERDUE')
      expect(displayStatus({ status, dueAt: '2026-10-21T10:00:00Z' }, NOW)).toBe(status)
    }
  })

  it('leaves finished, cancelled and escalated tasks with their own status', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'ESCALATED'] as const) {
      expect(displayStatus({ status, dueAt: '2026-10-01T10:00:00Z' }, NOW)).toBe(status)
    }
  })

  it('counts a task as open until it is completed or cancelled', () => {
    expect(TASK_STATUSES.filter(isOpenStatus).sort()).toEqual(
      ['ESCALATED', 'IN_PROGRESS', 'NEW', 'OVERDUE', 'PENDING', 'WAITING'].sort(),
    )
  })

  it('has words for every status and priority, and uses the organization’s own name for a renamed status', () => {
    for (const s of TASK_STATUSES) expect(STATUS_LABEL[s].length).toBeGreaterThan(0)
    for (const p of PRIORITIES) expect(PRIORITY_LABEL[p].length).toBeGreaterThan(0)
    expect(statusLabel('WAITING', { WAITING: 'Waiting on Client' })).toBe('Waiting on Client')
    expect(statusLabel('WAITING', {})).toBe('Waiting')
    expect(statusLabel('WAITING', { WAITING: '   ' })).toBe('Waiting')
  })

  it('gives each priority a higher score than the one below', () => {
    const scores = PRIORITIES.map((p) => PRIORITY_SCORE[p])
    expect(scores).toEqual([...scores].sort((a, b) => a - b))
    expect(new Set(scores).size).toBe(4)
  })
})

describe('hidden tasks', () => {
  it('hides a scheduled task until its moment, and a snoozed one until the snooze ends', () => {
    expect(isScheduled({ visibleFrom: '2026-10-25T06:00:00Z' }, NOW)).toBe(true)
    expect(isScheduled({ visibleFrom: '2026-10-19T06:00:00Z' }, NOW)).toBe(false)
    expect(isScheduled({ visibleFrom: null }, NOW)).toBe(false)
    expect(isSnoozed({ snoozedUntil: '2026-10-21T13:00:00Z' }, NOW)).toBe(true)
    expect(isSnoozed({ snoozedUntil: '2026-10-20T15:00:00Z' }, NOW)).toBe(false)
    expect(isSnoozed({ snoozedUntil: null }, NOW)).toBe(false)
  })
})

describe('the task views', () => {
  const ctx = { now: NOW, userId: 'user_010' }
  const view = (id: string) => TASK_VIEWS.find((v) => v.id === id)!
  const all = tasksOf('tenant_001')
  const ids = (id: string) => all.filter((t) => view(id).matches(t, ctx)).map((t) => t.id)

  it('has the views of the documentation', () => {
    expect(TASK_VIEWS.map((v) => v.id)).toEqual([
      'my',
      'all',
      'team',
      'overdue',
      'today',
      'upcoming',
      'completed',
      'hr-admin',
      'crm',
      'scheduled',
      'snoozed',
    ])
  })

  it('puts My tasks first, then All, then Team tasks', () => {
    expect(TASK_VIEWS.slice(0, 3).map((v) => v.label)).toEqual(['My tasks', 'All', 'Team tasks'])
  })

  it('shows my open, visible tasks and none that are scheduled for later', () => {
    expect(ids('my').sort()).toEqual(['task_053', 'task_054'])
    expect(ids('my')).not.toContain('task_050')
  })

  it('shows every open visible task in the team view, and not completed, scheduled or snoozed ones', () => {
    const team = ids('team')
    expect(team).toContain('task_053')
    expect(team).not.toContain('task_004')
    expect(team).not.toContain('task_050')
    expect(team).not.toContain('task_057')
  })

  it('puts an open task past its due time in Overdue', () => {
    expect(ids('overdue')).toContain('task_002')
    expect(ids('overdue')).not.toContain('task_001')
  })

  it('puts tasks due today in Today and later ones in Upcoming', () => {
    expect(ids('today')).toEqual(['task_061'])
    expect(ids('upcoming')).toContain('task_001')
    expect(ids('upcoming')).not.toContain('task_061')
  })

  it('has the completed, HR and admin, and CRM-linked views', () => {
    expect(ids('completed')).toContain('task_004')
    expect(ids('completed')).not.toContain('task_059')
    expect(ids('hr-admin').sort()).toEqual(expect.arrayContaining(['task_049', 'task_053', 'task_054']))
    expect(ids('crm')).toContain('task_001')
    expect(ids('crm')).not.toContain('task_053')
  })

  it('has the two hidden kinds in their own views', () => {
    expect(ids('scheduled')).toEqual(expect.arrayContaining(['task_044', 'task_050']))
    expect(ids('snoozed')).toEqual(['task_057'])
    expect(ids('all')).toHaveLength(all.length)
  })
})

describe('snoozing', () => {
  it('works out the moment each option stands for', () => {
    expect(snoozeUntil('LATER_TODAY', NOW)).toBe('2026-10-20T19:00:00.000Z')
    expect(snoozeUntil('TOMORROW', NOW)).toBe('2026-10-21T09:00:00.000Z')
    expect(snoozeUntil('NEXT_BUSINESS_DAY', NOW)).toBe('2026-10-21T09:00:00.000Z')
  })

  it('rolls the next business day over a weekend', () => {
    const friday = Date.parse('2026-10-23T12:00:00Z')
    expect(snoozeUntil('TOMORROW', friday)).toBe('2026-10-24T09:00:00.000Z')
    expect(snoozeUntil('NEXT_BUSINESS_DAY', friday)).toBe('2026-10-26T09:00:00.000Z')
    expect(snoozeUntil('NEXT_BUSINESS_DAY', Date.parse('2026-10-24T12:00:00Z'))).toBe(
      '2026-10-26T09:00:00.000Z',
    )
  })

  it('takes a custom moment as it is, and refuses a missing or bad one', () => {
    expect(snoozeUntil('CUSTOM', NOW, '2026-11-02T10:00:00Z')).toBe('2026-11-02T10:00:00.000Z')
    expect(snoozeUntil('CUSTOM', NOW)).toBeNull()
    expect(snoozeUntil('CUSTOM', NOW, 'someday')).toBeNull()
  })
})

describe('recurring tasks', () => {
  it('describes a rule in words', () => {
    expect(describeRule('FREQ=WEEKLY;BYDAY=MO')).toBe('Every Monday')
    expect(describeRule('FREQ=WEEKLY;BYDAY=FR')).toBe('Every Friday')
    expect(describeRule('FREQ=MONTHLY;BYMONTHDAY=28')).toBe('Monthly on day 28')
    expect(describeRule('FREQ=DAILY')).toBe('Every day')
    expect(describeRule('SOMETHING')).toBe('SOMETHING')
  })

  it('builds a rule from the form’s choices', () => {
    expect(ruleFrom('WEEKLY', 'TU')).toBe('FREQ=WEEKLY;BYDAY=TU')
    expect(ruleFrom('MONTHLY', '15')).toBe('FREQ=MONTHLY;BYMONTHDAY=15')
  })

  it('finds the next weekly date: the same weekday a week on, or the next one', () => {
    expect(nextRunAfter('FREQ=WEEKLY;BYDAY=MO', '2026-10-26')).toBe('2026-11-02')
    expect(nextRunAfter('FREQ=WEEKLY;BYDAY=FR', '2026-10-21')).toBe('2026-10-23')
    expect(nextRunAfter('FREQ=DAILY', '2026-10-31')).toBe('2026-11-01')
  })

  it('finds the next monthly date, and clamps to the end of a short month', () => {
    expect(nextRunAfter('FREQ=MONTHLY;BYMONTHDAY=28', '2026-10-28')).toBe('2026-11-28')
    expect(nextRunAfter('FREQ=MONTHLY;BYMONTHDAY=1', '2026-12-01')).toBe('2027-01-01')
    expect(nextRunAfter('FREQ=MONTHLY;BYMONTHDAY=31', '2027-01-31')).toBe('2027-02-28')
  })
})

describe('the calendar', () => {
  it('lays a month out in weeks of seven, Monday first, with empty cells around it', () => {
    const weeks = monthGrid(2026, 9)
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    // 1 October 2026 is a Thursday: three empty cells first.
    expect(weeks[0].slice(0, 4)).toEqual([null, null, null, '2026-10-01'])
    expect(weeks.flat().filter(Boolean)).toHaveLength(31)
    expect(weeks.flat().filter(Boolean).at(-1)).toBe('2026-10-31')
  })

  it('handles February in a leap year and a month that starts on Monday', () => {
    expect(monthGrid(2028, 1).flat().filter(Boolean)).toHaveLength(29)
    expect(monthGrid(2026, 5)[0][0]).toBe('2026-06-01')
  })
})

describe('the task form', () => {
  const ok = {
    ...emptyTaskForm('2026-10-20', 'user_010'),
    title: 'Call the lender',
    taskTypeId: 'tasktype_follow_up_call',
  }
  const issues = (v: unknown) => {
    const r = taskSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
  }

  it('accepts a task with a title, a type, a priority and a due time', () => {
    expect(issues(ok)).toEqual([])
  })

  it('asks for what is missing or wrong', () => {
    expect(issues({ ...ok, title: '   ' })).toEqual(['title: Enter a title'])
    expect(issues({ ...ok, title: 'x'.repeat(121) })).toEqual([
      'title: Keep the title to 120 characters or fewer',
    ])
    expect(issues({ ...ok, taskTypeId: '' })).toEqual(['taskTypeId: Choose a task type'])
    expect(issues({ ...ok, dueDate: '' })).toEqual(['dueDate: Choose a due date'])
    expect(issues({ ...ok, dueTime: '5pm' })).toEqual(['dueTime: Use the form 17:00'])
    expect(issues({ ...ok, visibleOn: 'tomorrow' })).toEqual(['visibleOn: Choose a valid date'])
    expect(issues({ ...ok, priorityLabel: 'SOON' })).toHaveLength(1)
  })

  it('starts a new form on today with a medium priority, and an edit form from the task', () => {
    expect(ok).toMatchObject({
      dueDate: '2026-10-20',
      dueTime: '17:00',
      priorityLabel: 'MEDIUM',
      assignedUserId: 'user_010',
    })
    const form = taskToForm(byId('task_057'))
    expect(form).toMatchObject({
      title: expect.stringContaining('Patricia Gomez'),
      assignedUserId: 'user_012',
      dueDate: '2026-10-21',
    })
    expect(taskToForm(byId('task_044')).visibleOn).toBe('2026-10-25')
  })

  it('makes the due moment from the date and time', () => {
    expect(dueAtOf('2026-10-27', '21:00')).toBe('2026-10-27T21:00:00Z')
    expect(dateOf(NOW)).toBe('2026-10-20')
  })
})

describe('the reports', () => {
  const tasks = tasksOf('tenant_001')
  const users = ['user_010', 'user_011', 'user_012', 'user_013', 'user_014', 'user_015', 'user_016']

  it('finds the Monday of a week', () => {
    expect(weekStartOf('2026-10-20')).toBe('2026-10-19')
    expect(weekStartOf('2026-10-19')).toBe('2026-10-19')
    expect(weekStartOf('2026-10-25')).toBe('2026-10-19')
    expect(weekStartOf('2026-10-26')).toBe('2026-10-26')
  })

  it('counts, for each person, what is due on the day, what they finished and what is overdue', () => {
    const rows = dailyReport(tasks, '2026-10-20', users, NOW)
    expect(rows).toHaveLength(7)
    expect(rows.find((r) => r.userId === 'user_012')).toMatchObject({ dueToday: 1, completedToday: 0 })
    expect(rows.find((r) => r.userId === 'user_014')?.overdue).toBeGreaterThanOrEqual(1)
    expect(rows.find((r) => r.userId === 'user_010')).toMatchObject({ dueToday: 0, completedToday: 0 })
  })

  it('counts a task finished on a day for that day only', () => {
    const rows = dailyReport(tasks, '2026-10-19', users, NOW)
    const finished = tasks.filter((t) => t.status === 'COMPLETED' && t.completedAt?.startsWith('2026-10-19'))
    expect(rows.reduce((n, r) => n + r.completedToday, 0)).toBe(finished.length)
  })

  it('works out the weekly report with a completion rate, and none for a person with nothing due', () => {
    const rows = weeklyReport(tasks, '2026-10-19', users, NOW)
    const own = rows.find((r) => r.userId === 'user_011')
    expect(own?.due).toBeGreaterThan(0)
    expect(own?.completionRate).toBe(((own?.completed ?? 0) / (own?.due ?? 1)) * 100)
    const idle = rows.find((r) => r.due === 0)
    expect(idle).toBeDefined()
    expect(idle?.completionRate).toBeNull()
  })

  it('counts the month by area, leaves out cancelled tasks, and lists every area', () => {
    const rows = monthlyReport(tasks, '2026-10')
    expect(rows.map((r) => r.relatedModule)).toHaveLength(8)
    const mortgage = rows.find((r) => r.relatedModule === 'MORTGAGE')
    expect(mortgage?.total).toBeGreaterThan(0)
    expect(mortgage?.completed).toBeLessThanOrEqual(mortgage?.total ?? 0)
    expect(monthlyReport(tasks, '2030-01').every((r) => r.total === 0)).toBe(true)
    expect(
      monthlyReport(
        [task({ status: 'CANCELLED', dueDate: '2026-10-05', relatedModule: 'ADMIN' })],
        '2026-10',
      ).find((r) => r.relatedModule === 'ADMIN')?.total,
    ).toBe(0)
  })
})

describe('the groups of the grouped view', () => {
  const ctx = {
    now: NOW,
    statusLabels: {} as Record<string, string>,
    nameOf: (id: string | null | undefined) => (id ? `Person ${id}` : 'Not assigned'),
  }
  const all = tasksOf('tenant_001')

  it('lists every status, Pending, In progress and Completed first, even a status with no task', () => {
    expect(STATUS_GROUP_ORDER.slice(0, MAIN_STATUS_COUNT)).toEqual(['PENDING', 'IN_PROGRESS', 'COMPLETED'])
    expect([...STATUS_GROUP_ORDER].sort()).toEqual([...TASK_STATUSES].sort())
    const groups = groupTasks([], 'status', ctx)
    expect(groups.map((g) => g.title)).toEqual([
      'Pending',
      'In progress',
      'Completed',
      'New',
      'Waiting',
      'Overdue',
      'Escalated',
      'Cancelled',
    ])
    expect(groups.every((g) => g.tasks.length === 0)).toBe(true)
  })

  it('puts every task in exactly one status group, by the status a person sees', () => {
    const groups = groupTasks(all, 'status', ctx)
    expect(groups.reduce((n, g) => n + g.tasks.length, 0)).toBe(all.length)
    for (const g of groups)
      for (const t of g.tasks) expect(displayStatus(t, NOW), `${t.id} in ${g.key}`).toBe(g.key)
    // an open task past its due time is Overdue, not Pending
    const late = task({ status: 'PENDING', dueAt: '2026-10-01T10:00:00Z' })
    expect(groupTasks([late], 'status', ctx).find((g) => g.tasks.length)?.key).toBe('OVERDUE')
  })

  it('uses the organization’s own name for a status', () => {
    const groups = groupTasks(all, 'status', { ...ctx, statusLabels: { PENDING: 'Waiting for me' } })
    expect(groups[0]).toMatchObject({ key: 'PENDING', title: 'Waiting for me' })
    expect(groups[1].title).toBe('In progress')
  })

  it('groups by priority, most urgent first, with every priority listed', () => {
    const groups = groupTasks(all, 'priority', ctx)
    expect(groups.map((g) => g.key)).toEqual(['URGENT', 'HIGH', 'MEDIUM', 'LOW'])
    expect(groups.reduce((n, g) => n + g.tasks.length, 0)).toBe(all.length)
  })

  it('groups by person, in name order, with the tasks nobody has as their own group', () => {
    const tasks = [
      task({ id: 'a', assignedUserId: 'user_z' }),
      task({ id: 'b', assignedUserId: 'user_a' }),
      task({ id: 'c', assignedUserId: null }),
      task({ id: 'd', assignedUserId: 'user_a' }),
    ]
    const groups = groupTasks(tasks, 'assignee', ctx)
    expect(groups.map((g) => [g.title, g.tasks.length])).toEqual([
      ['Not assigned', 1],
      ['Person user_a', 2],
      ['Person user_z', 1],
    ])
  })

  it('does not change the tasks it is given', () => {
    const copy = JSON.stringify(all)
    groupTasks(all, 'status', ctx)
    groupTasks(all, 'priority', ctx)
    expect(JSON.stringify(all)).toBe(copy)
  })
})
