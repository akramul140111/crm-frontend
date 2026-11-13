import { describe, expect, it } from 'vitest'
import type { TaskRecord } from '@/features/team-admin/tasks/task-types'
import {
  attachmentAdded,
  commentAdded,
  makeInitialTasksState,
  scheduleDeleted,
  scheduleRun,
  scheduleSaved,
  scheduleToggled,
  statusLabelsSaved,
  taskCancelled,
  taskCompleted,
  taskCreated,
  taskDeleted,
  taskEdited,
  taskEscalated,
  taskReassigned,
  taskReopened,
  taskSnoozeCleared,
  taskSnoozed,
  taskStatusChanged,
  taskTypeAdded,
  taskTypeToggled,
  tasksReducer,
  type TaskFields,
  type TasksState,
} from '@/redux/team-admin/tasks-slice'

const fresh = (): TasksState => makeInitialTasksState()
const run = (state: TasksState, ...actions: Parameters<typeof tasksReducer>[1][]) =>
  actions.reduce((s, a) => tasksReducer(s, a), state)
const task = (s: TasksState, id: string) => s.tasks.find((t) => t.id === id) as TaskRecord
const AT = '2026-10-20T17:00:00Z'
const stamp = (id: string) => ({ id, byUserId: 'user_010', at: AT })
const historyOf = (s: TasksState, id: string) => s.history.filter((h) => h.taskId === id).map((h) => h.event)

const FIELDS: TaskFields = {
  title: '  Call the lender  ',
  description: 'About the appraisal',
  taskTypeId: 'tasktype_follow_up_call',
  priorityLabel: 'HIGH',
  dueDate: '2026-10-22',
  dueTime: '15:00',
  assignedUserId: 'user_012',
  assignedTeamId: 'team_002',
  relatedModule: 'MORTGAGE',
  relatedEntityType: 'LEAD',
  relatedEntityId: 'lead_001',
  linkedFeaturePath: '/leads/lead_001',
  visibleFrom: null,
}
const create = (fields: Partial<TaskFields> = {}) =>
  taskCreated({
    tenantId: 'tenant_001',
    origin: 'MORTGAGE',
    fields: { ...FIELDS, ...fields },
    byUserId: 'user_010',
    at: AT,
  })

describe('the sample tasks', () => {
  it('start as the sample data has them, with their history', () => {
    const s = fresh()
    expect(s.tasks).toHaveLength(115)
    expect(s.assignments).toHaveLength(117)
    expect(s.comments).toHaveLength(20)
    expect(s.attachments).toHaveLength(8)
    expect(s.history).toHaveLength(167)
    expect(s.schedules).toHaveLength(5)
    expect(s.types).toHaveLength(15)
    expect(s.statusLabels.tenant_002).toEqual({ WAITING: 'Waiting on Client' })
    expect(s.statusLabels.tenant_001).toEqual({})
  })

  it('give both CRM organizations a full list, with new, in progress, waiting, overdue and finished work', () => {
    const s = fresh()
    for (const tenantId of ['tenant_001', 'tenant_002']) {
      const mine = s.tasks.filter((t) => t.tenantId === tenantId)
      expect(mine.length, tenantId).toBeGreaterThanOrEqual(35)
      for (const status of ['NEW', 'IN_PROGRESS', 'WAITING', 'OVERDUE', 'COMPLETED']) {
        expect(
          mine.some((t) => t.status === status),
          `${tenantId} ${status}`,
        ).toBe(true)
      }
      // Every status shown is real: an open task past its due moment is overdue, a finished one has a finish moment.
      expect(mine.filter((t) => t.status === 'COMPLETED').every((t) => t.completedAt !== null)).toBe(true)
      expect(
        mine
          .filter((t) => t.status === 'NEW' || t.status === 'IN_PROGRESS')
          .every((t) => !t.dueAt || t.dueAt >= '2026-10-20T16:00:00Z'),
      ).toBe(true)
    }
  })

  it('give each store its own copy', () => {
    const a = fresh()
    run(a, taskCompleted({ ...stamp('task_001'), note: '' }))
    expect(task(fresh(), 'task_001').status).toBe('PENDING')
  })
})

describe('making a task', () => {
  it('makes a new task with its due moment, priority score and the first lines of its history', () => {
    const s = run(fresh(), create())
    const made = s.tasks.at(-1) as TaskRecord
    expect(made).toMatchObject({
      id: 'task_116',
      title: 'Call the lender',
      status: 'NEW',
      priorityLabel: 'HIGH',
      priorityScore: 75,
      dueAt: '2026-10-22T15:00:00Z',
      createdBy: 'USER',
      createdByUserId: 'user_010',
      relatedEntityId: 'lead_001',
      origin: 'MORTGAGE',
    })
    expect(historyOf(s, made.id)).toEqual(['CREATED'])
    expect(s.assignments.at(-1)).toMatchObject({
      taskId: made.id,
      assignmentType: 'ADMIN',
      toUserId: 'user_012',
    })
  })

  it('records a task given to yourself as self-assigned, and one given to no one as the team’s', () => {
    expect(run(fresh(), create({ assignedUserId: 'user_010' })).assignments.at(-1)?.assignmentType).toBe(
      'SELF',
    )
    const s = run(fresh(), create({ assignedUserId: null }))
    expect(s.assignments.at(-1)).toMatchObject({ assignmentType: 'TEAM', toUserId: null })
    expect((s.tasks.at(-1) as TaskRecord).assignedUserId).toBeNull()
  })

  it('keeps a scheduled task hidden until its day, and turns an empty description into none', () => {
    const s = run(fresh(), create({ visibleFrom: '2026-10-21T06:00:00Z', description: '   ' }))
    expect(s.tasks.at(-1)).toMatchObject({ visibleFrom: '2026-10-21T06:00:00Z', description: null })
  })
})

describe('changing a task', () => {
  it('edits what it says, rescoring the priority and moving the due moment, and keeps the change in its history', () => {
    const s = run(
      fresh(),
      taskEdited({
        ...stamp('task_001'),
        fields: { ...FIELDS, assignedUserId: 'user_014', priorityLabel: 'LOW', title: 'New title' },
      }),
    )
    expect(task(s, 'task_001')).toMatchObject({
      title: 'New title',
      priorityLabel: 'LOW',
      priorityScore: 25,
      dueAt: '2026-10-22T15:00:00Z',
      updatedAt: AT,
    })
    expect(historyOf(s, 'task_001').slice(-1)).toEqual(['EDITED'])
  })

  it('reassigns through an edit and records it as a reassignment', () => {
    const s = run(
      fresh(),
      taskEdited({
        ...stamp('task_001'),
        fields: { ...FIELDS, assignedUserId: 'user_012', assignedTeamId: 'team_002' },
      }),
    )
    expect(task(s, 'task_001').assignedUserId).toBe('user_012')
    expect(historyOf(s, 'task_001')).toContain('REASSIGNED')
    expect(s.assignments.at(-1)).toMatchObject({
      taskId: 'task_001',
      assignmentType: 'REASSIGN',
      toUserId: 'user_012',
    })
  })

  it('does not edit a finished or cancelled task, or one that does not exist', () => {
    const base = fresh()
    expect(task(run(base, taskEdited({ ...stamp('task_004'), fields: FIELDS })), 'task_004').title).toBe(
      task(base, 'task_004').title,
    )
    expect(task(run(base, taskEdited({ ...stamp('task_059'), fields: FIELDS })), 'task_059').title).toBe(
      task(base, 'task_059').title,
    )
    expect(run(base, taskEdited({ ...stamp('nope'), fields: FIELDS })).tasks).toHaveLength(115)
  })

  it('reassigns a task to a person or back to the team, and does nothing when the person is the same', () => {
    const base = fresh()
    const s = run(base, taskReassigned({ ...stamp('task_001'), toUserId: 'user_012', toTeamId: 'team_002' }))
    expect(task(s, 'task_001').assignedUserId).toBe('user_012')
    expect(s.assignments).toHaveLength(base.assignments.length + 1)
    expect(historyOf(s, 'task_001').slice(-1)).toEqual(['REASSIGNED'])
    const same = run(s, taskReassigned({ ...stamp('task_001'), toUserId: 'user_012', toTeamId: 'team_002' }))
    expect(same.assignments).toHaveLength(s.assignments.length)
    expect(
      task(run(s, taskReassigned({ ...stamp('task_001'), toUserId: null, toTeamId: 'team_002' })), 'task_001')
        .assignedUserId,
    ).toBeNull()
  })
})

describe('working a task', () => {
  it('moves it through the working statuses and says so in its history', () => {
    const s = run(
      fresh(),
      taskStatusChanged({ ...stamp('task_001'), status: 'IN_PROGRESS' }),
      taskStatusChanged({ ...stamp('task_001'), status: 'WAITING' }),
    )
    expect(task(s, 'task_001').status).toBe('WAITING')
    expect(s.history.filter((h) => h.taskId === 'task_001' && h.event === 'EDITED').at(-1)?.details).toEqual({
      status: { from: 'IN_PROGRESS', to: 'WAITING' },
    })
  })

  it('does not change a status to itself, or a finished task’s status', () => {
    const base = fresh()
    expect(run(base, taskStatusChanged({ ...stamp('task_001'), status: 'PENDING' })).history).toHaveLength(
      base.history.length,
    )
    expect(
      task(run(base, taskStatusChanged({ ...stamp('task_004'), status: 'IN_PROGRESS' })), 'task_004').status,
    ).toBe('COMPLETED')
  })

  it('completes a task with who, when and how, and keeps the note as a completion comment', () => {
    const s = run(fresh(), taskCompleted({ ...stamp('task_001'), note: '  Done by phone  ' }))
    expect(task(s, 'task_001')).toMatchObject({
      status: 'COMPLETED',
      completedAt: AT,
      completedByUserId: 'user_010',
      completedVia: 'TASK',
      completionNote: 'Done by phone',
    })
    expect(s.comments.at(-1)).toMatchObject({
      taskId: 'task_001',
      body: 'Done by phone',
      isCompletionNote: true,
    })
    expect(historyOf(s, 'task_001').slice(-1)).toEqual(['COMPLETED'])
  })

  it('completes without a note, and clears a snooze', () => {
    const snoozed = run(
      fresh(),
      taskSnoozed({ ...stamp('task_001'), option: 'TOMORROW', until: '2026-10-21T09:00:00Z' }),
    )
    const s = run(snoozed, taskCompleted({ ...stamp('task_001'), note: '' }))
    expect(task(s, 'task_001')).toMatchObject({
      completionNote: null,
      snoozedUntil: null,
      snoozeOption: null,
    })
    expect(s.comments).toHaveLength(fresh().comments.length)
  })

  it('does not complete a task twice', () => {
    const base = fresh()
    expect(run(base, taskCompleted({ ...stamp('task_004'), note: 'again' })).history).toHaveLength(
      base.history.length,
    )
  })

  it('reopens a completed or cancelled task as pending, and clears how it was finished', () => {
    const s = run(fresh(), taskReopened(stamp('task_004')), taskReopened(stamp('task_059')))
    expect(task(s, 'task_004')).toMatchObject({
      status: 'PENDING',
      completedAt: null,
      completedByUserId: null,
      completedVia: null,
    })
    expect(task(s, 'task_059').status).toBe('PENDING')
    expect(task(run(fresh(), taskReopened(stamp('task_001'))), 'task_001').status).toBe('PENDING')
  })

  it('snoozes a task until a moment and brings it back', () => {
    const s = run(
      fresh(),
      taskSnoozed({ ...stamp('task_001'), option: 'CUSTOM', until: '2026-10-30T10:00:00Z' }),
    )
    expect(task(s, 'task_001')).toMatchObject({
      snoozedUntil: '2026-10-30T10:00:00Z',
      snoozeOption: 'CUSTOM',
    })
    expect(historyOf(s, 'task_001').slice(-1)).toEqual(['SNOOZED'])
    const back = run(s, taskSnoozeCleared(stamp('task_001')))
    expect(task(back, 'task_001')).toMatchObject({ snoozedUntil: null, snoozeOption: null })
    expect(run(fresh(), taskSnoozeCleared(stamp('task_001'))).history).toHaveLength(fresh().history.length)
  })

  it('refuses to snooze until a moment that is not a date, or to snooze a finished task', () => {
    expect(
      task(run(fresh(), taskSnoozed({ ...stamp('task_001'), option: 'CUSTOM', until: 'later' })), 'task_001')
        .snoozedUntil,
    ).toBeNull()
    expect(
      task(
        run(
          fresh(),
          taskSnoozed({ ...stamp('task_004'), option: 'TOMORROW', until: '2026-10-21T09:00:00Z' }),
        ),
        'task_004',
      ).snoozedUntil,
    ).toBeNull()
  })

  it('escalates an open task once, and cancels an open task', () => {
    const s = run(
      fresh(),
      taskEscalated(stamp('task_001')),
      taskEscalated(stamp('task_001')),
      taskCancelled(stamp('task_003')),
    )
    expect(task(s, 'task_001')).toMatchObject({ status: 'ESCALATED', escalatedAt: AT })
    expect(historyOf(s, 'task_001').filter((e) => e === 'ESCALATED')).toHaveLength(1)
    expect(task(s, 'task_003').status).toBe('CANCELLED')
    expect(historyOf(s, 'task_003').slice(-1)).toEqual(['CANCELLED'])
    expect(task(run(fresh(), taskCancelled(stamp('task_004'))), 'task_004').status).toBe('COMPLETED')
  })

  it('deletes only a new or cancelled task made by hand, with everything attached to it', () => {
    const made = run(
      fresh(),
      create(),
      commentAdded({ taskId: 'task_116', body: 'note', internal: false, byUserId: 'user_010', at: AT }),
    )
    const s = run(made, taskDeleted({ id: 'task_116' }))
    expect(s.tasks.find((t) => t.id === 'task_116')).toBeUndefined()
    expect(s.assignments.some((a) => a.taskId === 'task_116')).toBe(false)
    expect(s.comments.some((c) => c.taskId === 'task_116')).toBe(false)
    expect(s.history.some((h) => h.taskId === 'task_116')).toBe(false)
    // A system task, or one with work in it, stays.
    expect(run(fresh(), taskDeleted({ id: 'task_001' })).tasks).toHaveLength(115)
    expect(
      run(
        made,
        taskStatusChanged({ ...stamp('task_116'), status: 'IN_PROGRESS' }),
        taskDeleted({ id: 'task_116' }),
      ).tasks,
    ).toHaveLength(116)
  })
})

describe('comments and files', () => {
  it('adds a comment, trimmed, as an internal note or not', () => {
    const s = run(
      fresh(),
      commentAdded({
        taskId: 'task_001',
        body: '  Waiting on the borrower  ',
        internal: true,
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(s.comments.at(-1)).toMatchObject({
      taskId: 'task_001',
      body: 'Waiting on the borrower',
      isInternalNote: true,
      isCompletionNote: false,
      tenantId: 'tenant_001',
    })
  })

  it('ignores an empty comment or one for a task that does not exist', () => {
    const base = fresh()
    expect(
      run(
        base,
        commentAdded({ taskId: 'task_001', body: '   ', internal: false, byUserId: 'user_010', at: AT }),
      ).comments,
    ).toHaveLength(base.comments.length)
    expect(
      run(base, commentAdded({ taskId: 'nope', body: 'x', internal: false, byUserId: 'user_010', at: AT }))
        .comments,
    ).toHaveLength(base.comments.length)
  })

  it('records an attachment by name, kind and who added it, and ignores an empty name', () => {
    const base = fresh()
    const s = run(
      base,
      attachmentAdded({
        taskId: 'task_001',
        fileName: 'pay stub.pdf',
        mimeType: 'application/pdf',
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(s.attachments.at(-1)).toMatchObject({
      taskId: 'task_001',
      fileName: 'pay stub.pdf',
      mimeType: 'application/pdf',
      uploadedByUserId: 'user_010',
    })
    expect(s.attachments.at(-1)?.fileUrl).toContain('pay%20stub.pdf')
    expect(
      run(base, attachmentAdded({ taskId: 'task_001', fileName: ' ', mimeType: 'x', byUserId: 'u', at: AT }))
        .attachments,
    ).toHaveLength(base.attachments.length)
  })
})

describe('recurring schedules', () => {
  const save = (over: Partial<Parameters<typeof scheduleSaved>[0]> = {}) =>
    scheduleSaved({
      id: null,
      tenantId: 'tenant_001',
      title: '  Friday review  ',
      recurrenceRule: 'FREQ=WEEKLY;BYDAY=FR',
      assignedUserId: 'user_011',
      taskTypeId: 'tasktype_internal_review',
      origin: 'MORTGAGE',
      nextRunDate: '2026-10-23',
      byUserId: 'user_010',
      at: AT,
      ...over,
    })

  it('makes a schedule and changes it', () => {
    const s = run(fresh(), save())
    expect(s.schedules.at(-1)).toMatchObject({
      id: 'recurring_schedule_006',
      title: 'Friday review',
      isActive: true,
      nextRunDate: '2026-10-23',
    })
    const edited = run(
      s,
      save({ id: 'recurring_schedule_006', title: 'Friday wrap-up', nextRunDate: '2026-10-30' }),
    )
    expect(edited.schedules.at(-1)).toMatchObject({ title: 'Friday wrap-up', nextRunDate: '2026-10-30' })
    expect(edited.schedules).toHaveLength(s.schedules.length)
  })

  it('refuses an empty title, and a change to another organization’s schedule', () => {
    const base = fresh()
    expect(run(base, save({ title: '  ' })).schedules).toHaveLength(5)
    expect(
      run(base, save({ id: 'recurring_schedule_002', title: 'Hijacked' })).schedules.find(
        (s) => s.id === 'recurring_schedule_002',
      )?.title,
    ).toBe('Weekly seller feedback calls')
  })

  it('makes the next task, hidden until the day before, and moves the schedule on', () => {
    const s = run(
      fresh(),
      scheduleRun({ id: 'recurring_schedule_001', teamId: 'team_003', byUserId: 'user_010', at: AT }),
    )
    const made = s.tasks.at(-1) as TaskRecord
    expect(made).toMatchObject({
      title: 'Weekly pipeline review (2026-10-26)',
      dueDate: '2026-10-26',
      assignedUserId: 'user_011',
      recurrenceScheduleId: 'recurring_schedule_001',
      visibleFrom: '2026-10-25T06:00:00Z',
      createdBy: 'WORKFLOW',
      status: 'NEW',
    })
    expect(s.schedules.find((x) => x.id === 'recurring_schedule_001')?.nextRunDate).toBe('2026-11-02')
    expect(s.assignments.at(-1)?.assignmentType).toBe('WORKFLOW_RULE')
    expect(historyOf(s, made.id)).toEqual(['CREATED'])
  })

  it('makes nothing from a schedule that is off, and turns a schedule on and off', () => {
    const off = run(fresh(), scheduleToggled({ id: 'recurring_schedule_001' }))
    expect(off.schedules.find((x) => x.id === 'recurring_schedule_001')?.isActive).toBe(false)
    expect(
      run(off, scheduleRun({ id: 'recurring_schedule_001', teamId: 't', byUserId: 'u', at: AT })).tasks,
    ).toHaveLength(115)
    expect(
      run(off, scheduleToggled({ id: 'recurring_schedule_001' })).schedules.find(
        (x) => x.id === 'recurring_schedule_001',
      )?.isActive,
    ).toBe(true)
  })

  it('deletes a schedule and keeps the tasks it made', () => {
    const made = run(
      fresh(),
      scheduleRun({ id: 'recurring_schedule_001', teamId: 'team_003', byUserId: 'user_010', at: AT }),
    )
    const s = run(made, scheduleDeleted({ id: 'recurring_schedule_001' }))
    expect(s.schedules.some((x) => x.id === 'recurring_schedule_001')).toBe(false)
    expect(s.tasks).toHaveLength(made.tasks.length)
  })
})

describe('task types and status names', () => {
  it('adds an organization’s own task type, once, and switches only its own on and off', () => {
    const s = run(fresh(), taskTypeAdded({ tenantId: 'tenant_001', name: '  Client visit  ' }))
    const added = s.types.at(-1)
    expect(added).toMatchObject({
      name: 'Client visit',
      tenantId: 'tenant_001',
      isDefault: false,
      isActive: true,
    })
    expect(run(s, taskTypeAdded({ tenantId: 'tenant_001', name: 'client visit' })).types).toHaveLength(
      s.types.length,
    )
    expect(run(s, taskTypeAdded({ tenantId: 'tenant_001', name: 'admin task' })).types).toHaveLength(
      s.types.length,
    )
    expect(run(s, taskTypeAdded({ tenantId: 'tenant_001', name: '  ' })).types).toHaveLength(s.types.length)
    const off = run(s, taskTypeToggled({ id: (added as { id: string }).id, tenantId: 'tenant_001' }))
    expect(off.types.at(-1)?.isActive).toBe(false)
    expect(
      run(s, taskTypeToggled({ id: (added as { id: string }).id, tenantId: 'tenant_002' })).types.at(-1)
        ?.isActive,
    ).toBe(true)
    expect(
      run(fresh(), taskTypeToggled({ id: 'tasktype_admin', tenantId: 'tenant_001' })).types.find(
        (t) => t.id === 'tasktype_admin',
      )?.isActive,
    ).toBe(true)
  })

  it('saves what an organization calls its statuses, without empty names, and leaves other organizations alone', () => {
    const s = run(
      fresh(),
      statusLabelsSaved({ tenantId: 'tenant_001', labels: { WAITING: ' On hold ', NEW: '   ' } }),
    )
    expect(s.statusLabels.tenant_001).toEqual({ WAITING: 'On hold' })
    expect(s.statusLabels.tenant_002).toEqual({ WAITING: 'Waiting on Client' })
  })
})
