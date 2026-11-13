import { describe, expect, it } from 'vitest'
import {
  automationNameTaken,
  automationSchema,
  automationToForm,
  defaultEscalationTarget,
  describeAction,
  describeTrigger,
  emptyActionForm,
  emptyAutomationForm,
  escalationRules,
  formToFields,
  hasLiveEscalation,
  labelOf,
  overdueTaskRows,
  runStats,
  sendsMessages,
  stageTimerRows,
  summarizeEscalations,
  untouchedRows,
  type AutomationFormInput,
} from '@/features/team-admin/automation/automation-model'
import type { Automation } from '@/features/team-admin/automation/automation-types'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TaskRecord } from '@/features/team-admin/tasks/task-types'
import { makeInitialAutomationState } from '@/redux/team-admin/automation-slice'
import { makeInitialTasksState } from '@/redux/team-admin/tasks-slice'

const automations = makeInitialAutomationState().automations
const byId = (id: string) => automations.find((a) => a.id === id) as Automation
const ctx = {
  taskTypeName: (id: string) => (id === 'tasktype_processing' ? 'Processing task' : 'Task'),
  roleName: (id: string) => (id === 'role_branch_manager' ? 'Branch Manager' : id),
}
const NOW = Date.parse('2026-10-20T16:00:00Z')
const DAY = 86_400_000

describe('describeTrigger', () => {
  it('puts the setting of the trigger in words', () => {
    expect(describeTrigger(byId('automation_001'))).toBe('A file is untouched for 2 days')
    expect(describeTrigger(byId('automation_005'))).toBe('A task is overdue for 24 hours')
    expect(describeTrigger(byId('automation_008'))).toBe('3 days before a deadline')
    expect(describeTrigger(byId('automation_003'))).toBe('Milestone: Underwriting clear to close')
    expect(describeTrigger(byId('automation_004'))).toBe('A lead is created from api intake, paid ads')
  })
  it('says the plain trigger when it has no setting, and uses the singular for one day or hour', () => {
    expect(describeTrigger(byId('automation_002'))).toBe('A lead enters a stage')
    expect(describeTrigger(byId('automation_014'))).toBe('A lead is created')
    expect(describeTrigger({ triggerType: 'NO_ACTIVITY', triggerConfig: { idleDays: 1 } })).toBe(
      'A file is untouched for 1 day',
    )
    expect(describeTrigger({ triggerType: 'SLA_TIMER', triggerConfig: { overdueHours: 1 } })).toBe(
      'A task is overdue for 1 hour',
    )
  })
})

describe('describeAction', () => {
  it('names the step and its setting', () => {
    const [task, sms, realtor] = byId('automation_002').actions
    expect(describeAction(task, ctx)).toBe('Create a task: Task')
    expect(describeAction(sms, ctx)).toBe('Send a text message: Borrower milestone')
    expect(describeAction(realtor, ctx)).toBe('Update the realtor partner')
    expect(describeAction(byId('automation_005').actions[0], ctx)).toBe('Escalate to Branch Manager')
    expect(describeAction(byId('automation_001').actions[1], ctx)).toBe('Escalate to the manager')
    expect(describeAction(byId('automation_001').actions[0], ctx)).toBe('Notify someone: the manager')
    expect(describeAction(byId('automation_004').actions[0], ctx)).toBe('Assign the lead: speed to lead')
    expect(describeAction(byId('automation_004').actions[1], ctx)).toBe('Create a task: Task, due in 5 min')
    expect(describeAction(byId('automation_007').actions[1], ctx)).toBe('Create the deadline checklist (4)')
    expect(describeAction(byId('automation_013').actions[0], ctx)).toBe(
      'Enrol in a follow-up sequence: Past client',
    )
  })
})

describe('labelOf', () => {
  it('uses a known label, or makes the code readable', () => {
    expect(labelOf({ A: 'Alpha' }, 'A')).toBe('Alpha')
    expect(labelOf({}, 'PAST_CLIENT')).toBe('Past client')
    expect(labelOf({}, 'X')).toBe('X')
    expect(labelOf({}, 'API_INTAKE')).toBe('API intake')
    expect(labelOf({}, 'SMS')).toBe('SMS')
  })
})

describe('sendsMessages', () => {
  it('is true when a step messages someone outside the team', () => {
    expect(sendsMessages(byId('automation_002').actions)).toBe(true)
    expect(sendsMessages(byId('automation_005').actions)).toBe(false)
    expect(sendsMessages([])).toBe(false)
  })
})

describe('runStats', () => {
  const runs = [
    { automationId: 'a', status: 'SUCCESS', startedAt: '2026-10-01T00:00:00Z' },
    { automationId: 'a', status: 'FAILED', startedAt: '2026-10-05T00:00:00Z' },
    { automationId: 'a', status: 'PARTIAL', startedAt: '2026-10-03T00:00:00Z' },
    { automationId: 'a', status: 'SKIPPED', startedAt: '2026-10-02T00:00:00Z' },
    { automationId: 'b', status: 'SUCCESS', startedAt: '2026-10-09T00:00:00Z' },
  ]
  it('counts each result, the success rate and the last run', () => {
    expect(runStats(runs, 'a')).toEqual({
      total: 4,
      success: 1,
      partial: 1,
      failed: 1,
      skipped: 1,
      successRate: 25,
      lastRunAt: '2026-10-05T00:00:00Z',
    })
  })
  it('has no rate and no last run for an automation that never ran', () => {
    expect(runStats(runs, 'none')).toMatchObject({ total: 0, successRate: null, lastRunAt: null })
    expect(runStats([], 'a').total).toBe(0)
  })
})

describe('the automation form', () => {
  const valid = (over: Partial<AutomationFormInput> = {}): AutomationFormInput => ({
    ...emptyAutomationForm(),
    name: 'Welcome',
    actions: [{ ...emptyActionForm('SEND_EMAIL'), templateKey: 'WELCOME' }],
    ...over,
  })
  const issues = (input: AutomationFormInput) => {
    const r = automationSchema.safeParse(input)
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
  }

  it('accepts a complete automation', () => {
    expect(issues(valid())).toEqual([])
  })
  it('needs a name and at least one action, and no more than six', () => {
    expect(issues(valid({ name: '   ' }))).toContain('name: Name the automation')
    expect(issues(valid({ actions: [] }))).toContain('actions: Add at least one action')
    expect(
      issues(
        valid({ actions: Array.from({ length: 7 }, () => ({ ...emptyActionForm('UPDATE_CHECKLIST') })) }),
      ),
    ).toContain('actions: Use 6 actions or fewer')
  })
  it('needs the setting of the trigger it uses, within range', () => {
    expect(issues(valid({ triggerType: 'NO_ACTIVITY' }))).toContain('idleDays: Enter the days')
    expect(issues(valid({ triggerType: 'NO_ACTIVITY', idleDays: '0' }))).toContain(
      'idleDays: Use whole days, 1 to 90',
    )
    expect(issues(valid({ triggerType: 'NO_ACTIVITY', idleDays: '91' }))).toContain(
      'idleDays: Use whole days, 1 to 90',
    )
    expect(issues(valid({ triggerType: 'NO_ACTIVITY', idleDays: '2.5' }))).toContain(
      'idleDays: Use whole days, 1 to 90',
    )
    expect(issues(valid({ triggerType: 'NO_ACTIVITY', idleDays: '90' }))).toEqual([])
    expect(issues(valid({ triggerType: 'SLA_TIMER' }))).toContain('overdueHours: Enter the hours')
    expect(issues(valid({ triggerType: 'DEADLINE' }))).toContain('daysBefore: Enter the days')
    expect(issues(valid({ triggerType: 'MILESTONE' }))).toContain('milestone: Choose the milestone')
    expect(issues(valid({ triggerType: 'STAGE_CHANGE' }))).toEqual(
      expect.arrayContaining(['pipelineId: Choose the pipeline', 'stageId: Choose the stage']),
    )
  })
  it('needs the setting of each step it takes', () => {
    const one = (type: Parameters<typeof emptyActionForm>[0], over = {}) =>
      issues(valid({ actions: [{ ...emptyActionForm(type), ...over }] }))
    expect(one('CREATE_TASK')).toContain('actions.0.taskTypeId: Choose the task type')
    expect(one('CREATE_TASK', { taskTypeId: 't', dueInMinutes: '20000' })).toContain(
      'actions.0.dueInMinutes: Use whole minutes, 1 to 10,080',
    )
    expect(one('CREATE_TASK', { taskTypeId: 't', dueInMinutes: '5' })).toEqual([])
    expect(one('SEND_SMS')).toContain('actions.0.templateKey: Use a template key such as WELCOME')
    expect(one('SEND_SMS', { templateKey: 'welcome' })).toContain(
      'actions.0.templateKey: Use a template key such as WELCOME',
    )
    expect(one('NOTIFY_USER', { target: '' })).toContain('actions.0.target: Choose who is told')
    expect(one('ASSIGN', { routing: '' })).toContain('actions.0.routing: Choose how it is assigned')
    expect(one('ENROLL_SEQUENCE')).toContain('actions.0.sequenceKey: Use a sequence key such as PAST_CLIENT')
    expect(one('CREATE_DEADLINES')).toContain('actions.0.milestones: Choose at least one deadline')
    expect(one('ESCALATE')).toEqual([])
    expect(one('AI_CLASSIFY_DOCUMENT')).toEqual([])
  })

  it('turns an automation into a form and back without losing anything', () => {
    for (const a of automations.filter((x) => x.tenantId !== null)) {
      const form = automationToForm(a)
      const parsed = automationSchema.parse(form)
      const fields = formToFields(parsed)
      expect(fields).toMatchObject({
        name: a.name,
        triggerType: a.triggerType,
        triggerConfig: a.triggerConfig,
        pipelineId: a.pipelineId,
        stageId: a.stageId,
        actions: a.actions,
        requiresHitlForAiContent: a.requiresHitlForAiContent,
        isActive: a.isActive,
      })
    }
  })
  it('keeps only the setting of the trigger and the step that are used', () => {
    const parsed = automationSchema.parse(
      valid({
        triggerType: 'SLA_TIMER',
        overdueHours: '12',
        idleDays: '5',
        milestone: 'CLOSING',
        pipelineId: 'pipeline_005',
        stageId: 'stage_035',
        actions: [{ ...emptyActionForm('ESCALATE'), taskTypeId: 'leftover', templateKey: 'LEFT' }],
      }),
    )
    const fields = formToFields(parsed)
    expect(fields.triggerConfig).toEqual({ overdueHours: 12 })
    expect(fields.actions).toEqual([{ type: 'ESCALATE' }])
    // A task timer is not tied to a pipeline, even if one was left in the form.
    expect(fields.pipelineId).toBeNull()
    expect(fields.stageId).toBeNull()
  })
  it('ties a stage change to its pipeline and stage', () => {
    const parsed = automationSchema.parse(
      valid({ triggerType: 'STAGE_CHANGE', pipelineId: 'pipeline_005', stageId: 'stage_036' }),
    )
    expect(formToFields(parsed)).toMatchObject({
      pipelineId: 'pipeline_005',
      stageId: 'stage_036',
      triggerConfig: {},
    })
  })
  it('keeps the sources a lead trigger is limited to, or none', () => {
    expect(
      formToFields(automationSchema.parse(valid({ sourceCategories: ['PAID_ADS'] }))).triggerConfig,
    ).toEqual({
      sourceCategories: ['PAID_ADS'],
    })
    expect(formToFields(automationSchema.parse(valid())).triggerConfig).toEqual({})
  })
})

describe('automationNameTaken', () => {
  it('compares names of one organization, ignoring case and space, and skips the automation being changed', () => {
    expect(automationNameTaken(automations, 'tenant_001', '  new lead welcome EMAIL ')).toBe(false)
    expect(
      automationNameTaken(automations, 'tenant_001', 'clear to close: notify borrower and partner'),
    ).toBe(true)
    expect(
      automationNameTaken(
        automations,
        'tenant_001',
        'Clear to Close: notify borrower and partner',
        'automation_003',
      ),
    ).toBe(false)
    expect(
      automationNameTaken(automations, 'tenant_002', 'Clear to Close: notify borrower and partner'),
    ).toBe(false)
  })
})

describe('escalationRules', () => {
  it('finds the automations that escalate and the reason each raises', () => {
    const rules = escalationRules(automations)
    expect(rules.map((r) => [r.automation.id, r.reason])).toEqual([
      ['automation_001', 'STUCK_FILE'],
      ['automation_005', 'OVERDUE_TASK'],
    ])
    expect(rules[0].threshold).toBe('A file is untouched for 2 days')
  })
})

describe('summarizeEscalations', () => {
  it('counts each status', () => {
    expect(
      summarizeEscalations([
        { status: 'OPEN' },
        { status: 'OPEN' },
        { status: 'RESOLVED' },
        { status: 'ACKNOWLEDGED' },
      ]),
    ).toEqual({
      total: 4,
      open: 2,
      acknowledged: 1,
      resolved: 1,
    })
    expect(summarizeEscalations([]).total).toBe(0)
  })
})

describe('late items', () => {
  const lead = (over: Partial<LeadRecord>): LeadRecord =>
    ({
      id: 'lead_x',
      contactName: 'Ana',
      status: 'CONTACTED',
      pipelineId: 'p',
      stageId: 's',
      daysInStage: 0,
      isStuck: false,
      primaryAgentUserId: 'user_012',
      lastContactedAt: null,
      stageEnteredAt: '2026-10-20T00:00:00Z',
      ...over,
    }) as LeadRecord
  const stage = {
    id: 's',
    name: 'Processing',
    order: 1,
    category: 'OPEN',
    slaDays: 5,
    stuckAfterDays: 10,
    pipelineName: 'Purchase',
  }
  const stageOf = (p: string, s: string) => (p === 'p' && s === 's' ? stage : undefined)

  it('lists leads that are stuck, past or close to the limit of their stage, longest first', () => {
    const rows = stageTimerRows(
      [
        lead({ id: 'a', daysInStage: 3 }),
        lead({ id: 'b', daysInStage: 4 }),
        lead({ id: 'c', daysInStage: 6 }),
        lead({ id: 'd', daysInStage: 12 }),
        lead({ id: 'e', daysInStage: 20, status: 'DEAD' }),
        lead({ id: 'f', daysInStage: 20, stageId: 'gone' }),
      ],
      stageOf,
    )
    expect(rows.map((r) => [r.entityId, r.level, r.reason])).toEqual([
      ['d', 'STUCK', 'STUCK_FILE'],
      ['c', 'PAST', 'SLA_BREACH'],
      ['b', 'APPROACHING', 'SLA_BREACH'],
    ])
    expect(rows[0]).toMatchObject({ where: 'Purchase › Processing', limit: 'stuck after 10 days', days: 12 })
  })
  it('never makes a lead late in a stage with no limit', () => {
    expect(stageTimerRows([lead({ daysInStage: 99 })], () => ({ ...stage, slaDays: null }))).toEqual([])
  })

  it('lists leads untouched for as long as the organization allows, using the stage entry for a lead never contacted', () => {
    const settings = { untouchedFileEscalationDays: 3, overdueTaskEscalationHours: 24 }
    const rows = untouchedRows(
      [
        lead({ id: 'a', lastContactedAt: new Date(NOW - 2 * DAY).toISOString() }),
        lead({ id: 'b', lastContactedAt: new Date(NOW - 3 * DAY).toISOString() }),
        lead({ id: 'c', lastContactedAt: null, stageEnteredAt: new Date(NOW - 9 * DAY).toISOString() }),
        lead({ id: 'd', lastContactedAt: new Date(NOW - 30 * DAY).toISOString(), status: 'CONVERTED' }),
        lead({ id: 'e', lastContactedAt: 'not a date' }),
      ],
      settings,
      NOW,
    )
    expect(rows.map((r) => [r.entityId, r.days])).toEqual([
      ['c', 9],
      ['b', 3],
    ])
    expect(rows[0].where).toBe('Never contacted: in its stage since')
  })

  it('lists open tasks overdue for as long as the organization allows, and no finished or not yet late task', () => {
    const tasks = makeInitialTasksState().tasks.filter((t) => t.tenantId === 'tenant_001')
    const settings = { untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 24 }
    const rows = overdueTaskRows(tasks, settings, NOW)
    expect(rows.map((r) => r.entityId).sort()).toEqual(['task_002', 'task_072', 'task_077'])
    expect(rows.find((r) => r.entityId === 'task_002')).toMatchObject({
      level: 'OVERDUE',
      reason: 'OVERDUE_TASK',
      days: 2,
      entityType: 'TASK',
    })
    // A limit longer than the lateness leaves it out; a shorter one still lists it.
    expect(overdueTaskRows(tasks, { ...settings, overdueTaskEscalationHours: 100 }, NOW)).toEqual([])
    const one: TaskRecord[] = tasks.filter((t) => t.id === 'task_004')
    expect(overdueTaskRows(one, settings, NOW)).toEqual([])
  })

  it('knows when an item already has a live escalation for the reason', () => {
    const rows = [
      { entityType: 'LEAD', entityId: 'lead_010', reason: 'STUCK_FILE', status: 'OPEN' },
      { entityType: 'LEAD', entityId: 'lead_011', reason: 'STUCK_FILE', status: 'RESOLVED' },
    ] as const
    expect(hasLiveEscalation(rows, { entityType: 'LEAD', entityId: 'lead_010', reason: 'STUCK_FILE' })).toBe(
      true,
    )
    expect(hasLiveEscalation(rows, { entityType: 'LEAD', entityId: 'lead_010', reason: 'SLA_BREACH' })).toBe(
      false,
    )
    expect(hasLiveEscalation(rows, { entityType: 'LEAD', entityId: 'lead_011', reason: 'STUCK_FILE' })).toBe(
      false,
    )
  })
})

describe('defaultEscalationTarget', () => {
  const users = [
    { id: 'owner', roleId: 'role_loan_officer', status: 'ACTIVE', managerUserId: 'boss' },
    { id: 'boss', roleId: 'role_loan_officer', status: 'ACTIVE', managerUserId: null },
    { id: 'bm', roleId: 'role_branch_manager', status: 'ACTIVE', managerUserId: null },
    { id: 'gone', roleId: 'role_branch_manager', status: 'SUSPENDED', managerUserId: null },
  ]
  const rules = escalationRules(automations)
  it('prefers the person of the role an active rule names', () => {
    expect(
      defaultEscalationTarget({ reason: 'OVERDUE_TASK', ownerUserId: 'owner' }, rules, users, 'me'),
    ).toBe('bm')
  })
  it('falls back to the manager of whoever has the item, then a branch manager, then the person raising it', () => {
    expect(defaultEscalationTarget({ reason: 'STUCK_FILE', ownerUserId: 'owner' }, [], users, 'me')).toBe(
      'boss',
    )
    expect(defaultEscalationTarget({ reason: 'STUCK_FILE', ownerUserId: 'boss' }, [], users, 'me')).toBe('bm')
    expect(defaultEscalationTarget({ reason: 'STUCK_FILE', ownerUserId: null }, [], [], 'me')).toBe('me')
  })
  it('does not pick the person who has the item, or someone who is not active', () => {
    expect(defaultEscalationTarget({ reason: 'OVERDUE_TASK', ownerUserId: 'bm' }, rules, users, 'me')).toBe(
      'me',
    )
    expect(
      defaultEscalationTarget(
        { reason: 'STUCK_FILE', ownerUserId: 'owner' },
        [],
        users.map((u) => (u.id === 'boss' ? { ...u, status: 'SUSPENDED' } : u)),
        'me',
      ),
    ).toBe('bm')
  })
})
