import { describe, expect, it } from 'vitest'
import type { Automation } from '@/features/team-admin/automation/automation-types'
import {
  automationCopied,
  automationDeleted,
  automationReducer,
  automationSaved,
  automationToggled,
  escalationAcknowledged,
  escalationRaised,
  escalationReassigned,
  escalationReopened,
  escalationResolved,
  makeInitialAutomationState,
  slaSaved,
  stageTaskDeleted,
  stageTaskSaved,
  stageTasksPruned,
  versionLogged,
  type AutomationFields,
  type AutomationState,
} from '@/redux/team-admin/automation-slice'

const fresh = (): AutomationState => makeInitialAutomationState()
const run = (state: AutomationState, ...actions: Parameters<typeof automationReducer>[1][]) =>
  actions.reduce((s, a) => automationReducer(s, a), state)
const AT = '2026-10-20T17:00:00Z'
const find = (s: AutomationState, id: string) => s.automations.find((a) => a.id === id) as Automation

const FIELDS: AutomationFields = {
  name: '  Welcome new leads  ',
  triggerType: 'LEAD_CREATED',
  triggerConfig: {},
  actions: [{ type: 'SEND_EMAIL', templateKey: 'WELCOME' }],
  pipelineId: null,
  stageId: null,
  requiresHitlForAiContent: true,
  isActive: true,
}
const save = (
  over: Partial<Parameters<typeof automationSaved>[0]> = {},
  fields: Partial<AutomationFields> = {},
) =>
  automationSaved({
    id: null,
    tenantId: 'tenant_001',
    fields: { ...FIELDS, ...fields },
    byUserId: 'user_010',
    at: AT,
    ...over,
  })

describe('the sample data', () => {
  it('starts as the sample has it, each store with its own copy', () => {
    const s = fresh()
    expect(s.automations).toHaveLength(14)
    expect(s.escalations).toHaveLength(6)
    expect(s.stageTasks).toHaveLength(10)
    expect(s.versions).toHaveLength(8)
    expect(s.sla.tenant_001).toEqual({ untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 24 })
    run(s, automationToggled({ id: 'automation_002', tenantId: 'tenant_001', at: AT }))
    expect(find(fresh(), 'automation_002').isActive).toBe(true)
  })
})

describe('making and changing an automation', () => {
  it('makes one for the organization, trimmed, at version 1', () => {
    const s = run(fresh(), save())
    expect(s.automations.at(-1)).toMatchObject({
      id: 'automation_015',
      tenantId: 'tenant_001',
      name: 'Welcome new leads',
      version: 1,
      createdByUserId: 'user_010',
      updatedAt: null,
      isActive: true,
    })
  })
  it('ignores one with no name or no step, or a name the organization already uses', () => {
    expect(run(fresh(), save({}, { name: '   ' })).automations).toHaveLength(14)
    expect(run(fresh(), save({}, { actions: [] })).automations).toHaveLength(14)
    expect(
      run(fresh(), save({}, { name: 'sla: overdue task > 24h escalates to branch manager' })).automations,
    ).toHaveLength(14)
    // Another organization can use the same name.
    expect(
      run(
        fresh(),
        save({ tenantId: 'tenant_002' }, { name: 'SLA: overdue task > 24h escalates to Branch Manager' }),
      ).automations,
    ).toHaveLength(15)
  })
  it('changes one of its own, raising the version, and keeps who made it', () => {
    const s = run(
      fresh(),
      save(
        { id: 'automation_005' },
        { name: 'Overdue tasks', triggerType: 'SLA_TIMER', triggerConfig: { overdueHours: 12 } },
      ),
    )
    expect(find(s, 'automation_005')).toMatchObject({
      name: 'Overdue tasks',
      version: 3,
      updatedAt: AT,
      triggerConfig: { overdueHours: 12 },
      createdByUserId: 'user_010',
    })
  })
  it('does not let one organization change another’s automation, the platform’s rule, or one that does not exist', () => {
    const base = fresh()
    expect(find(run(base, save({ id: 'automation_007' })), 'automation_007').name).toBe(
      find(base, 'automation_007').name,
    )
    expect(find(run(base, save({ id: 'automation_001' })), 'automation_001').name).toBe(
      find(base, 'automation_001').name,
    )
    expect(run(base, save({ id: 'nope' })).automations).toHaveLength(14)
  })
  it('switches its own automation on and off, but not another’s or the platform’s', () => {
    const off = run(fresh(), automationToggled({ id: 'automation_002', tenantId: 'tenant_001', at: AT }))
    expect(find(off, 'automation_002')).toMatchObject({ isActive: false, updatedAt: AT })
    expect(
      find(
        run(off, automationToggled({ id: 'automation_002', tenantId: 'tenant_001', at: AT })),
        'automation_002',
      ).isActive,
    ).toBe(true)
    expect(
      find(
        run(fresh(), automationToggled({ id: 'automation_007', tenantId: 'tenant_001', at: AT })),
        'automation_007',
      ).isActive,
    ).toBe(true)
    expect(
      find(
        run(fresh(), automationToggled({ id: 'automation_001', tenantId: 'tenant_001', at: AT })),
        'automation_001',
      ).isActive,
    ).toBe(true)
  })
  it('deletes its own automation only', () => {
    expect(
      run(fresh(), automationDeleted({ id: 'automation_002', tenantId: 'tenant_001' })).automations,
    ).toHaveLength(13)
    expect(
      run(fresh(), automationDeleted({ id: 'automation_007', tenantId: 'tenant_001' })).automations,
    ).toHaveLength(14)
    expect(
      run(fresh(), automationDeleted({ id: 'automation_001', tenantId: 'tenant_001' })).automations,
    ).toHaveLength(14)
  })
  it('copies an automation, or the platform’s rule, as the organization’s own, switched off, with a free name', () => {
    const s = run(
      fresh(),
      automationCopied({ id: 'automation_001', tenantId: 'tenant_001', byUserId: 'user_010', at: AT }),
      automationCopied({ id: 'automation_001', tenantId: 'tenant_001', byUserId: 'user_010', at: AT }),
    )
    expect(s.automations.slice(-2).map((a) => a.name)).toEqual([
      'Stuck file alert: untouched 2+ days -> notify manager (copy)',
      'Stuck file alert: untouched 2+ days -> notify manager (copy 2)',
    ])
    expect(s.automations.at(-1)).toMatchObject({
      tenantId: 'tenant_001',
      isActive: false,
      version: 1,
      createdByUserId: 'user_010',
    })
    // The copy does not share its steps with the original.
    expect(s.automations.at(-1)!.actions[0]).not.toBe(find(s, 'automation_001').actions[0])
    expect(s.automations.at(-1)!.actions).toEqual(find(s, 'automation_001').actions)
    // Another organization's automation cannot be copied.
    expect(
      run(fresh(), automationCopied({ id: 'automation_007', tenantId: 'tenant_001', byUserId: 'u', at: AT }))
        .automations,
    ).toHaveLength(14)
  })
})

describe('escalations', () => {
  const raise = (over: Partial<Parameters<typeof escalationRaised>[0]> = {}) =>
    escalationRaised({
      tenantId: 'tenant_001',
      entityType: 'LEAD',
      entityId: 'lead_020',
      reason: 'STUCK_FILE',
      idleDays: 8,
      toUserId: 'user_011',
      automationId: 'automation_005',
      note: '  Please look  ',
      at: AT,
      ...over,
    })
  it('raises one that is open, with the note trimmed', () => {
    const s = run(fresh(), raise())
    expect(s.escalations.at(-1)).toMatchObject({
      id: 'escalation_007',
      status: 'OPEN',
      note: 'Please look',
      escalatedToUserId: 'user_011',
      triggeredAt: AT,
      acknowledgedAt: null,
      resolvedAt: null,
    })
    expect(run(fresh(), raise({ note: '   ' })).escalations.at(-1)?.note).toBeNull()
  })
  it('does not raise the same item for the same reason twice while one is not finished, but can after it is resolved', () => {
    const once = run(fresh(), raise())
    expect(run(once, raise()).escalations).toHaveLength(7)
    expect(run(once, raise({ reason: 'SLA_BREACH' })).escalations).toHaveLength(8)
    const resolved = run(once, escalationResolved({ id: 'escalation_007', at: AT }))
    expect(run(resolved, raise()).escalations).toHaveLength(8)
    // The sample's open escalation for lead_010 blocks a second one.
    expect(run(fresh(), raise({ entityId: 'lead_010' })).escalations).toHaveLength(6)
  })
  it('acknowledges an open one once, resolves an unfinished one, and reopens a resolved one', () => {
    const ack = run(fresh(), escalationAcknowledged({ id: 'escalation_001', at: AT }))
    expect(ack.escalations[0]).toMatchObject({ status: 'ACKNOWLEDGED', acknowledgedAt: AT })
    expect(
      run(ack, escalationAcknowledged({ id: 'escalation_001', at: '2027-01-01T00:00:00Z' })).escalations[0]
        .acknowledgedAt,
    ).toBe(AT)
    const done = run(fresh(), escalationResolved({ id: 'escalation_001', at: AT }))
    expect(done.escalations[0]).toMatchObject({ status: 'RESOLVED', acknowledgedAt: AT, resolvedAt: AT })
    const open = run(done, escalationReopened({ id: 'escalation_001' }))
    expect(open.escalations[0]).toMatchObject({ status: 'OPEN', acknowledgedAt: null, resolvedAt: null })
    // A resolved one cannot be acknowledged or resolved again, and an open one cannot be reopened.
    expect(
      run(done, escalationAcknowledged({ id: 'escalation_001', at: '2027-01-01T00:00:00Z' })).escalations[0]
        .status,
    ).toBe('RESOLVED')
    expect(run(fresh(), escalationReopened({ id: 'escalation_001' })).escalations[0].status).toBe('OPEN')
    expect(run(fresh(), escalationResolved({ id: 'nope', at: AT })).escalations).toEqual(fresh().escalations)
  })
  it('gives an unfinished escalation to someone else, but not a resolved one', () => {
    expect(
      run(fresh(), escalationReassigned({ id: 'escalation_001', toUserId: 'user_012' })).escalations[0]
        .escalatedToUserId,
    ).toBe('user_012')
    expect(
      run(fresh(), escalationReassigned({ id: 'escalation_005', toUserId: 'user_021' })).escalations[4]
        .escalatedToUserId,
    ).toBe('user_020')
  })
})

describe('time limits', () => {
  it('saves the limits of one organization and leaves the others alone', () => {
    const s = run(
      fresh(),
      slaSaved({
        tenantId: 'tenant_001',
        settings: { untouchedFileEscalationDays: 5, overdueTaskEscalationHours: 48 },
      }),
    )
    expect(s.sla.tenant_001).toEqual({ untouchedFileEscalationDays: 5, overdueTaskEscalationHours: 48 })
    expect(s.sla.tenant_002).toEqual({ untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 24 })
  })
  it('refuses limits that are not whole numbers in range', () => {
    const before = fresh().sla.tenant_001
    for (const settings of [
      { untouchedFileEscalationDays: 0, overdueTaskEscalationHours: 24 },
      { untouchedFileEscalationDays: 91, overdueTaskEscalationHours: 24 },
      { untouchedFileEscalationDays: 2.5, overdueTaskEscalationHours: 24 },
      { untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 0 },
      { untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 721 },
    ]) {
      expect(run(fresh(), slaSaved({ tenantId: 'tenant_001', settings })).sla.tenant_001).toEqual(before)
    }
  })
})

describe('stage tasks', () => {
  const fields = {
    title: '  Order the title  ',
    taskTypeId: 'tasktype_processing',
    isMandatory: true,
    dueOffsetHours: 12,
    assigneeRoleId: 'role_loan_processor',
  }
  const add = () =>
    stageTaskSaved({
      id: null,
      tenantId: 'tenant_001',
      pipelineId: 'pipeline_005',
      stageId: 'stage_036',
      fields,
    })
  it('adds a task to a stage and changes one of the organization’s own', () => {
    const s = run(fresh(), add())
    expect(s.stageTasks.at(-1)).toMatchObject({
      id: 'stage_task_011',
      title: 'Order the title',
      tenantId: 'tenant_001',
      stageId: 'stage_036',
      isMandatory: true,
    })
    const edited = run(
      s,
      stageTaskSaved({
        id: 'stage_task_011',
        tenantId: 'tenant_001',
        pipelineId: 'pipeline_005',
        stageId: 'stage_036',
        fields: { ...fields, title: 'Order title', isMandatory: false },
      }),
    )
    expect(edited.stageTasks.at(-1)).toMatchObject({ title: 'Order title', isMandatory: false })
  })
  it('refuses a task with no title or a due time that is not whole hours, and another organization’s task', () => {
    expect(
      run(
        fresh(),
        stageTaskSaved({
          id: null,
          tenantId: 'tenant_001',
          pipelineId: 'p',
          stageId: 's',
          fields: { ...fields, title: ' ' },
        }),
      ).stageTasks,
    ).toHaveLength(10)
    expect(
      run(
        fresh(),
        stageTaskSaved({
          id: null,
          tenantId: 'tenant_001',
          pipelineId: 'p',
          stageId: 's',
          fields: { ...fields, dueOffsetHours: 1.5 },
        }),
      ).stageTasks,
    ).toHaveLength(10)
    const other = run(
      fresh(),
      stageTaskSaved({
        id: 'stage_task_006',
        tenantId: 'tenant_001',
        pipelineId: 'pipeline_014',
        stageId: 'stage_114',
        fields,
      }),
    )
    expect(other.stageTasks.find((t) => t.id === 'stage_task_006')?.title).toBe(
      'Upload executed contract to deal room',
    )
  })
  it('deletes its own, and drops the tasks of removed stages or of a deleted pipeline', () => {
    expect(
      run(fresh(), stageTaskDeleted({ id: 'stage_task_001', tenantId: 'tenant_001' })).stageTasks,
    ).toHaveLength(9)
    expect(
      run(fresh(), stageTaskDeleted({ id: 'stage_task_001', tenantId: 'tenant_002' })).stageTasks,
    ).toHaveLength(10)
    expect(
      run(fresh(), stageTasksPruned({ pipelineId: 'pipeline_005', stageIds: ['stage_036'] })).stageTasks.map(
        (t) => t.id,
      ),
    ).not.toEqual(expect.arrayContaining(['stage_task_002', 'stage_task_003']))
    expect(
      run(fresh(), stageTasksPruned({ pipelineId: 'pipeline_005', stageIds: ['stage_036'] })).stageTasks,
    ).toHaveLength(8)
    expect(run(fresh(), stageTasksPruned({ pipelineId: 'pipeline_005' })).stageTasks).toHaveLength(6)
  })
})

describe('pipeline history', () => {
  it('adds a line, and ignores an empty one', () => {
    const line = {
      tenantId: 'tenant_001',
      pipelineId: 'pipeline_005',
      version: 5,
      summary: '  New SLA 5 days → 7 days  ',
      previousValues: { slaDays: 5 },
      byUserId: 'user_010',
      at: AT,
    }
    const s = run(fresh(), versionLogged(line))
    expect(s.versions.at(-1)).toMatchObject({
      id: 'pipeline_version_009',
      version: 5,
      changeSummary: 'New SLA 5 days → 7 days',
      changedAt: AT,
    })
    expect(run(fresh(), versionLogged({ ...line, summary: '  ' })).versions).toHaveLength(8)
  })
})
