// Module 15 (part B): stage history, stage tasks, versions, automations, execution logs, escalations, custom fields
import { table, all, at, addDays, addMinutes, addHours, SNAPSHOT, daysBetween } from '../lib/ctx.mjs'
import { task, audit, notify } from '../lib/collectors.mjs'
import { stageId } from './m15a-pipelines.mjs'

export function run() {
  const leads = all('Lead')
  const stages = all('PipelineStage')
  const users = all('User')
  const teamOf = (uid) => users.find((u) => u.id === uid).primaryTeamId

  // ---------------- stage history ----------------
  const hist = []
  const push = (l, from, to, when, method, by) =>
    hist.push({
      leadId: l.id,
      tenantId: l.tenantId,
      pipelineId: l.pipelineId,
      fromStageId: from,
      toStageId: to,
      changedAt: when,
      method,
      changedByUserId: by,
    })
  for (const l of leads) {
    const ps = stages.filter((s) => s.pipelineId === l.pipelineId).sort((a, b) => a.order - b.order)
    const cur = ps.find((s) => s.id === l.stageId)
    const finalAt = l.id === 'lead_025' ? at('2026-08-10', '15:00') : l.stageEnteredAt
    const targetOrder = l.id === 'lead_025' ? ps.find((s) => s.name === 'Active Buyer').order : cur.order
    const path = ps.filter((s) => s.order <= targetOrder)
    const t0 = new Date(l.createdAt).getTime()
    const t1 = new Date(finalAt).getTime()
    path.forEach((s, k) => {
      const when =
        k === 0
          ? l.createdAt
          : k === path.length - 1
            ? finalAt
            : new Date(Math.round((t0 + ((t1 - t0) * k) / (path.length - 1)) / 60000) * 60000)
                .toISOString()
                .replace('.000Z', 'Z')
      push(
        l,
        k === 0 ? null : path[k - 1].id,
        s.id,
        when,
        k === 0 ? 'AUTOMATION' : k % 3 === 0 ? 'AUTOMATION' : 'MANUAL',
        k === 0 || k % 3 === 0 ? null : l.primaryAgentUserId,
      )
    })
    if (l.id === 'lead_025') {
      const ab = stageId(l.pipelineId, 'Active Buyer')
      const uc = stageId(l.pipelineId, 'Under Contract')
      push(l, ab, uc, at('2026-08-31', '18:00'), 'AUTOMATION', null)
      push(l, uc, ab, l.stageEnteredAt, 'MANUAL', 'user_022')
    }
  }
  // bulk stage move example (team admin moved two dead leads to nurture-ish stage is not modeled; record bulk move on lead_034)
  hist.sort((a, b) => (a.changedAt < b.changedAt ? -1 : 1))
  table(
    {
      path: '15-pipeline-workflow/stage-history.json',
      module: 'Pipeline & Workflow',
      entity: 'StageHistory',
      description:
        'Append-only stage transitions per lead/deal; drives stage aging and the "stuck" worklist. The last row per lead equals leads.stageId/stageEnteredAt.',
      fk: {
        leadId: 'Lead^',
        tenantId: 'Tenant',
        pipelineId: 'Pipeline',
        fromStageId: 'PipelineStage?',
        toStageId: 'PipelineStage^',
        changedByUserId: 'User?',
      },
      enums: { method: ['MANUAL', 'AUTOMATION', 'BULK_MOVE'] },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '2.1 Stage aging + "stuck" worklist',
        '2.2 Stage-based progression',
        '2.2 Reopen, recycle, and re-engagement logic',
      ],
    },
    hist.map((h, i) => ({ id: `stage_history_${String(i + 1).padStart(4, '0')}`, ...h })),
  )

  // ---------------- stage tasks ----------------
  const stTasks = [
    [
      'pipeline_005',
      'Application',
      'Collect signed application & disclosures',
      'tasktype_document_collection',
      true,
      24,
      'role_loan_officer',
    ],
    ['pipeline_005', 'Processing', 'Order appraisal', 'tasktype_processing', true, 48, 'role_loan_processor'],
    [
      'pipeline_005',
      'Processing',
      'Send realtor status update',
      'tasktype_email_follow_up',
      false,
      24,
      'role_loan_officer',
    ],
    [
      'pipeline_005',
      'Clear to Close',
      'Schedule closing with title company',
      'tasktype_processing',
      true,
      24,
      'role_loan_processor',
    ],
    [
      'pipeline_009',
      'Underwriting',
      'Mandatory OFAC re-check before final approval',
      'tasktype_compliance',
      true,
      72,
      'role_underwriter',
    ],
    [
      'pipeline_014',
      'Under Contract',
      'Upload executed contract to deal room',
      'tasktype_offer',
      true,
      24,
      'role_realtor',
    ],
    ['pipeline_014', 'Under Contract', 'Book home inspection', 'tasktype_showing', false, 48, 'role_realtor'],
    [
      'pipeline_015',
      'Active Seller',
      'Collect showing feedback weekly',
      'tasktype_follow_up_call',
      false,
      168,
      'role_realtor',
    ],
    [
      'pipeline_016',
      'Application Received',
      'Run rental application screening',
      'tasktype_internal_review',
      true,
      48,
      'role_realtor',
    ],
    [
      'pipeline_012',
      'Under Contract',
      'Notify LO collaborator of contract dates',
      'tasktype_email_follow_up',
      true,
      4,
      'role_realtor',
    ],
  ]
  const stageTaskRows = table(
    {
      path: '15-pipeline-workflow/pipeline-stage-tasks.json',
      module: 'Pipeline & Workflow',
      entity: 'PipelineStageTask',
      description:
        'Custom tasks attached to a pipeline stage; mandatory tasks must be completed to clear/exit the stage.',
      fk: {
        pipelineId: 'Pipeline^',
        stageId: 'PipelineStage^',
        tenantId: 'Tenant?',
        taskTypeId: 'TaskType',
        assigneeRoleId: 'Role',
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.7 Add Custom task under stage/Pipeline - mandatory or optional to clear/exit that stage',
        '2.2 Stage change -> next-step checklist/tasks auto-created',
      ],
    },
    stTasks.map(([pid, sname, title, tt, mand, hours, role], i) => ({
      id: `stage_task_${String(i + 1).padStart(3, '0')}`,
      pipelineId: pid,
      stageId: stageId(pid, sname),
      tenantId: stages.find((s) => s.pipelineId === pid).tenantId,
      title,
      taskTypeId: tt,
      isMandatory: mand,
      dueOffsetHours: hours,
      assigneeRoleId: role,
    })),
  )
  task({
    tenantId: 'tenant_001',
    title: 'Order appraisal - BP-2026-0001',
    taskTypeId: 'tasktype_processing',
    origin: 'MORTGAGE',
    status: 'COMPLETED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-09-22', '21:00'),
    assignedUserId: 'user_014',
    assignedTeamId: 'team_003',
    createdBy: 'WORKFLOW',
    relatedModule: 'MORTGAGE',
    relatedEntityType: 'MORTGAGE_LOAN',
    relatedEntityId: 'loan_001',
    pipelineStageTaskId: stageTaskRows[1].id,
    isMandatoryForStageExit: true,
    createdAt: at('2026-09-20', '15:00'),
    completedAt: at('2026-09-21', '17:00'),
    completedVia: 'FEATURE',
  })
  task({
    tenantId: 'tenant_002',
    title: 'Upload executed contract - 1842 Larkspur Lane',
    taskTypeId: 'tasktype_offer',
    origin: 'REALTOR',
    status: 'COMPLETED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-05', '18:00'),
    assignedUserId: 'user_021',
    assignedTeamId: 'team_005',
    createdBy: 'WORKFLOW',
    relatedModule: 'REALTOR',
    relatedEntityType: 'TRANSACTION',
    relatedEntityId: 'transaction_002',
    pipelineStageTaskId: stageTaskRows[5].id,
    isMandatoryForStageExit: true,
    createdAt: at('2026-10-04', '18:00'),
    completedAt: at('2026-10-05', '14:00'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Run rental application screening - Jordan Pike',
    taskTypeId: 'tasktype_internal_review',
    origin: 'REALTOR',
    status: 'IN_PROGRESS',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-10-21', '18:00'),
    assignedUserId: 'user_023',
    assignedTeamId: 'team_004',
    createdBy: 'WORKFLOW',
    relatedModule: 'REALTOR',
    relatedEntityType: 'LEAD',
    relatedEntityId: 'lead_044',
    pipelineStageTaskId: stageTaskRows[8].id,
    isMandatoryForStageExit: true,
    createdAt: at('2026-10-19', '15:00'),
  })

  table(
    {
      path: '15-pipeline-workflow/pipeline-versions.json',
      module: 'Pipeline & Workflow',
      entity: 'PipelineVersion',
      description: 'Versioned pipeline changes with previous values (also mirrored in the audit log).',
      fk: { pipelineId: 'Pipeline^', tenantId: 'Tenant?', changedByUserId: 'User' },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.7 All pipeline changes are versioned and logged with User ID, Timestamp, and Previous Values',
      ],
    },
    [
      [
        'pipeline_001',
        2,
        'user_001',
        'Renamed "Pre-Approval" to "Pre-Qualification"',
        { stageName: 'Pre-Approval' },
        '2026-01-12',
      ],
      [
        'pipeline_004',
        2,
        'user_004',
        'Locked structure for Summit tenants',
        { isLocked: false },
        '2026-02-11',
      ],
      ['pipeline_004', 3, 'user_004', 'Pushed to tenant_004', { pushedToTenantIds: [] }, '2026-02-12'],
      ['pipeline_005', 3, 'user_010', 'Underwriting SLA 5 -> 7 days', { slaDays: 5 }, '2026-05-03'],
      [
        'pipeline_005',
        4,
        'user_010',
        'Added mandatory stage task "Order appraisal"',
        { stageTasks: 1 },
        '2026-06-18',
      ],
      [
        'pipeline_014',
        2,
        'user_020',
        'Active Buyer probability 30% -> 35%',
        { probabilityPercent: 30 },
        '2026-07-01',
      ],
      ['pipeline_015', 2, 'user_020', 'Added optional weekly feedback task', { stageTasks: 0 }, '2026-07-02'],
      [
        'pipeline_011',
        3,
        'user_004',
        'Template update propagated from pipeline_004',
        { version: 2 },
        '2026-04-30',
      ],
    ].map(([pid, version, by, summary, prev, date], i) => ({
      id: `pipeline_version_${String(i + 1).padStart(3, '0')}`,
      pipelineId: pid,
      tenantId: all('Pipeline').find((p) => p.id === pid).tenantId,
      version,
      changedByUserId: by,
      changeSummary: summary,
      previousValues: prev,
      changedAt: at(date, '16:00'),
    })),
  )

  // ---------------- automations ----------------
  const autos = [
    [
      null,
      null,
      null,
      'Stuck file alert: untouched 2+ days -> notify manager',
      'NO_ACTIVITY',
      { idleDays: 2 },
      [{ type: 'NOTIFY_USER', target: 'MANAGER' }, { type: 'ESCALATE' }],
      false,
      'user_001',
    ],
    [
      'tenant_001',
      'pipeline_005',
      'Processing',
      'Processing stage: doc tasks + borrower SMS + realtor update',
      'STAGE_CHANGE',
      {},
      [
        { type: 'CREATE_TASK', taskTypeId: 'tasktype_document_collection' },
        { type: 'SEND_SMS', templateKey: 'BORROWER_MILESTONE' },
        { type: 'NOTIFY_REALTOR' },
      ],
      true,
      'user_010',
    ],
    [
      'tenant_001',
      'pipeline_005',
      'Clear to Close',
      'Clear to Close: notify borrower and partner',
      'MILESTONE',
      { milestone: 'UNDERWRITING_CLEAR_TO_CLOSE' },
      [{ type: 'SEND_EMAIL', templateKey: 'CTC' }, { type: 'NOTIFY_REALTOR' }],
      false,
      'user_010',
    ],
    [
      'tenant_001',
      null,
      null,
      'Speed-to-lead: call-now task within 5 minutes',
      'LEAD_CREATED',
      { sourceCategories: ['API_INTAKE', 'PAID_ADS'] },
      [
        { type: 'ASSIGN', routing: 'SPEED_TO_LEAD' },
        { type: 'CREATE_TASK', taskTypeId: 'tasktype_follow_up_call', dueInMinutes: 5 },
      ],
      false,
      'user_010',
    ],
    [
      'tenant_001',
      null,
      null,
      'SLA: overdue task > 24h escalates to Branch Manager',
      'SLA_TIMER',
      { overdueHours: 24 },
      [{ type: 'ESCALATE', toRoleId: 'role_branch_manager' }],
      false,
      'user_010',
    ],
    [
      'tenant_001',
      null,
      null,
      'Condition created -> task with owner & due date',
      'CONDITION_CREATED',
      {},
      [
        { type: 'CREATE_TASK', taskTypeId: 'tasktype_processing' },
        { type: 'SEND_EMAIL', templateKey: 'BORROWER_CONDITION_REQUEST' },
      ],
      true,
      'user_010',
    ],
    [
      'tenant_002',
      'pipeline_014',
      'Under Contract',
      'Under contract: deadline checklist + reminders',
      'STAGE_CHANGE',
      {},
      [
        { type: 'CREATE_TASK', taskTypeId: 'tasktype_offer' },
        {
          type: 'CREATE_DEADLINES',
          milestones: ['INSPECTION_CONTINGENCY', 'APPRAISAL', 'FINANCING_CONTINGENCY', 'CLOSING'],
        },
      ],
      false,
      'user_020',
    ],
    [
      'tenant_002',
      null,
      null,
      'Contingency deadline alert 3 days before',
      'DEADLINE',
      { daysBefore: 3 },
      [
        { type: 'NOTIFY_USER', target: 'AGENT' },
        { type: 'SEND_SMS', templateKey: 'CLIENT_DEADLINE' },
      ],
      true,
      'user_020',
    ],
    [
      'tenant_002',
      null,
      null,
      'Failed showing -> reschedule + reminder until under contract',
      'APPOINTMENT_NO_SHOW',
      {},
      [
        { type: 'CREATE_TASK', taskTypeId: 'tasktype_showing' },
        { type: 'SEND_SMS', templateKey: 'RESCHEDULE' },
      ],
      true,
      'user_020',
    ],
    [
      'tenant_003',
      null,
      null,
      'Document uploaded -> AI OCR classify + checklist update',
      'DOCUMENT_UPLOADED',
      {},
      [{ type: 'AI_CLASSIFY_DOCUMENT' }, { type: 'UPDATE_CHECKLIST' }],
      false,
      'user_030',
    ],
    [
      'tenant_003',
      null,
      null,
      'AUS findings entered -> list conditions',
      'AUS_FINDINGS_ENTERED',
      {},
      [{ type: 'CREATE_CONDITIONS' }, { type: 'CREATE_TASK', taskTypeId: 'tasktype_underwriting' }],
      false,
      'user_030',
    ],
    [
      'tenant_004',
      'pipeline_012',
      'Under Contract',
      'Buyer under contract -> notify LO collaborator',
      'STAGE_CHANGE',
      {},
      [{ type: 'NOTIFY_USER', target: 'COLLABORATORS' }],
      false,
      'user_040',
    ],
    [
      'tenant_002',
      'pipeline_014',
      'Past Client Nurture',
      'Post-close nurture drip enrollment',
      'STAGE_CHANGE',
      {},
      [{ type: 'ENROLL_SEQUENCE', sequenceKey: 'PAST_CLIENT' }],
      true,
      'user_020',
    ],
    [
      'tenant_006',
      null,
      null,
      'New lead welcome email',
      'LEAD_CREATED',
      {},
      [{ type: 'SEND_EMAIL', templateKey: 'WELCOME' }],
      true,
      'user_060',
    ],
  ]
  const automations = table(
    {
      path: '15-pipeline-workflow/workflow-automations.json',
      module: 'Pipeline & Workflow',
      entity: 'WorkflowAutomation',
      description:
        'Milestone triggers, stage-change automations, SLA timers & escalation, deadline alerts and speed-to-lead rules.',
      fk: {
        tenantId: 'Tenant?',
        pipelineId: 'Pipeline?',
        stageId: 'PipelineStage?',
        createdByUserId: 'User',
      },
      enums: {
        triggerType: [
          'STAGE_CHANGE',
          'MILESTONE',
          'SLA_TIMER',
          'DEADLINE',
          'LEAD_CREATED',
          'NO_ACTIVITY',
          'CONDITION_CREATED',
          'DOCUMENT_UPLOADED',
          'AUS_FINDINGS_ENTERED',
          'APPOINTMENT_NO_SHOW',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.3 Workflow & Automation Settings - Milestone Triggers, SLA Timers & Escalation',
        '2.2 Shared Pipeline Mechanics',
        '2.3 Follow-Up, Tasks, Reminders',
      ],
    },
    autos.map(([tenantId, pid, sname, name, trig, cfg, actions, hitl, by], i) => ({
      id: `automation_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      pipelineId: pid,
      stageId: pid && sname ? stageId(pid, sname) : null,
      name,
      triggerType: trig,
      triggerConfig: cfg,
      actions,
      requiresHitlForAiContent: hitl,
      isActive: !(tenantId === 'tenant_006'),
      version: 1 + (i % 3),
      createdByUserId: by,
      createdAt: at(addDays('2026-01-20', i * 9), '15:00'),
    })),
  )
  const A = (n) => automations[n - 1].id

  // execution logs
  const logs = [
    [2, 'tenant_001', 'LEAD', 'lead_001', 'SUCCESS', 3, 3, null, at('2026-09-20', '15:00')],
    [2, 'tenant_001', 'LEAD', 'lead_005', 'SUCCESS', 3, 3, null, at('2026-07-10', '15:00')],
    [3, 'tenant_001', 'MORTGAGE_LOAN', 'loan_003', 'SUCCESS', 2, 2, null, at('2026-10-16', '19:45')],
    [4, 'tenant_001', 'LEAD', 'lead_008', 'PARTIAL', 2, 1, 'CONSENT_MISSING', at('2026-10-19', '13:01')],
    [4, 'tenant_001', 'LEAD', 'lead_009', 'SUCCESS', 2, 2, null, at('2026-10-10', '13:01')],
    [4, 'tenant_001', 'LEAD', 'lead_004', 'SUCCESS', 2, 2, null, at('2026-10-09', '13:01')],
    [5, 'tenant_001', 'LEAD', 'lead_010', 'SUCCESS', 1, 1, null, at('2026-10-02', '06:00')],
    [6, 'tenant_001', 'MORTGAGE_LOAN', 'loan_002', 'SUCCESS', 2, 2, null, at('2026-10-13', '16:00')],
    [
      6,
      'tenant_001',
      'MORTGAGE_LOAN',
      'loan_001',
      'FAILED',
      2,
      1,
      'EMAIL_PROVIDER_TIMEOUT',
      at('2026-10-12', '16:00'),
    ],
    [7, 'tenant_002', 'LEAD', 'lead_024', 'SUCCESS', 2, 2, null, at('2026-09-30', '18:00')],
    [7, 'tenant_002', 'LEAD', 'lead_026', 'SUCCESS', 2, 2, null, at('2026-10-04', '18:00')],
    [
      8,
      'tenant_002',
      'TRANSACTION',
      'transaction_001',
      'SKIPPED',
      2,
      0,
      'OUTSIDE_CALL_WINDOW',
      at('2026-10-07', '04:30'),
    ],
    [8, 'tenant_002', 'TRANSACTION', 'transaction_002', 'SUCCESS', 2, 2, null, at('2026-10-11', '15:00')],
    [9, 'tenant_002', 'SHOWING', 'showing_008', 'SUCCESS', 2, 2, null, at('2026-10-14', '23:30')],
    [10, 'tenant_003', 'MORTGAGE_LOAN', 'loan_008', 'SUCCESS', 2, 2, null, at('2026-10-15', '17:00')],
    [10, 'tenant_003', 'MORTGAGE_LOAN', 'loan_009', 'SUCCESS', 2, 2, null, at('2026-09-27', '17:00')],
    [11, 'tenant_003', 'MORTGAGE_LOAN', 'loan_009', 'SUCCESS', 2, 2, null, at('2026-10-01', '17:05')],
    [11, 'tenant_003', 'MORTGAGE_LOAN', 'loan_008', 'SUCCESS', 2, 2, null, at('2026-10-06', '17:05')],
    [12, 'tenant_004', 'LEAD', 'lead_021', 'SUCCESS', 1, 1, null, at('2026-09-25', '18:00')],
    [13, 'tenant_002', 'LEAD', 'lead_028', 'SUCCESS', 1, 1, null, at('2026-08-22', '09:00')],
    [13, 'tenant_002', 'LEAD', 'lead_041', 'SUCCESS', 1, 1, null, at('2026-05-23', '09:00')],
    [14, 'tenant_006', 'LEAD', 'lead_039', 'SKIPPED', 1, 0, 'AUTOMATION_INACTIVE', at('2026-10-16', '13:01')],
    [1, 'tenant_002', 'LEAD', 'lead_034', 'SUCCESS', 2, 2, null, at('2026-10-12', '06:00')],
    [1, 'tenant_003', 'MORTGAGE_LOAN', 'loan_009', 'SUCCESS', 2, 2, null, at('2026-10-20', '06:00')],
  ]
  const ERR = {
    CONSENT_MISSING: 'SMS step blocked: no SMS consent on record (ask-permission link pending)',
    EMAIL_PROVIDER_TIMEOUT: 'Email provider did not respond within 30s (mock)',
    OUTSIDE_CALL_WINDOW: 'Deferred: outside lead local call window',
    AUTOMATION_INACTIVE: 'Automation disabled for tenant (read-only after downgrade)',
  }
  table(
    {
      path: '15-pipeline-workflow/workflow-execution-logs.json',
      module: 'Pipeline & Workflow',
      entity: 'WorkflowExecutionLog',
      description:
        'Append-only automation run log with SUCCESS / PARTIAL / FAILED / SKIPPED outcomes and error details.',
      fk: { automationId: 'WorkflowAutomation^', tenantId: 'Tenant' },
      poly: [{ type: 'triggerEntityType', id: 'triggerEntityId' }],
      enums: { status: ['SUCCESS', 'PARTIAL', 'FAILED', 'SKIPPED'] },
      appendOnly: true,
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['1.3 Workflow & Automation Settings', '1.6 User Action Logs'],
    },
    logs.map(([n, tenantId, etype, eid, status, att, ok, err, when], i) => ({
      id: `workflow_run_${String(i + 1).padStart(3, '0')}`,
      automationId: A(n),
      tenantId: automations[n - 1].tenantId === null ? tenantId : tenantId,
      triggerEntityType: etype,
      triggerEntityId: eid,
      status,
      actionsAttempted: att,
      actionsSucceeded: ok,
      errorCode: err,
      errorMessage: err ? ERR[err] : null,
      startedAt: when,
      durationMs: 180 + i * 37,
    })),
  )

  // escalations
  const esc = [
    ['tenant_001', 5, 'LEAD', 'lead_010', 'STUCK_FILE', 'user_011', 'OPEN', '2026-10-02'],
    ['tenant_001', 5, 'MORTGAGE_LOAN', 'loan_002', 'OVERDUE_TASK', 'user_011', 'ACKNOWLEDGED', '2026-10-14'],
    ['tenant_003', 1, 'MORTGAGE_LOAN', 'loan_009', 'STUCK_FILE', 'user_035', 'ACKNOWLEDGED', '2026-10-20'],
    ['tenant_004', 1, 'TRANSACTION', 'transaction_005', 'DEADLINE_MISSED', 'user_040', 'OPEN', '2026-10-18'],
    ['tenant_002', 1, 'LEAD', 'lead_034', 'STUCK_FILE', 'user_020', 'RESOLVED', '2026-10-12'],
    ['tenant_002', 1, 'LEAD', 'lead_030', 'SLA_BREACH', 'user_020', 'RESOLVED', '2026-10-11'],
  ]
  table(
    {
      path: '15-pipeline-workflow/escalations.json',
      module: 'Pipeline & Workflow',
      entity: 'Escalation',
      description:
        'Escalation events for stuck files, overdue tasks, SLA breaches and missed deadlines (e.g., notify manager if a file is untouched for 2+ days).',
      fk: { tenantId: 'Tenant^', automationId: 'WorkflowAutomation', escalatedToUserId: 'User^' },
      poly: [{ type: 'entityType', id: 'entityId' }],
      enums: {
        reason: ['STUCK_FILE', 'OVERDUE_TASK', 'SLA_BREACH', 'DEADLINE_MISSED'],
        status: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.3 SLA Timers & Escalation',
        '2.2 Stuck-file detection + manager alerts',
        '2.3 Escalation rules for overdue/stuck items',
      ],
    },
    esc.map(([tenantId, n, etype, eid, reason, to, status, date], i) => {
      const l = etype === 'LEAD' ? leads.find((x) => x.id === eid) : null
      const trig = at(date, '06:00')
      const nid = notify({
        tenantId,
        recipientId: to,
        priority: 'HIGH',
        type: 'ESCALATION',
        title: `Escalation: ${reason.replace(/_/g, ' ').toLowerCase()}`,
        body: `${etype} ${eid} requires manager attention.`,
        sourceEntityType: etype,
        sourceEntityId: eid,
        createdAt: trig,
        readAt: status === 'OPEN' ? null : addHours(trig, 3),
      }).id
      return {
        id: `escalation_${String(i + 1).padStart(3, '0')}`,
        tenantId,
        automationId: A(n),
        entityType: etype,
        entityId: eid,
        reason,
        idleDays: l ? daysBetween(l.stageEnteredAt, trig) : 2 + i,
        escalatedToUserId: to,
        status,
        notificationId: nid,
        triggeredAt: trig,
        acknowledgedAt: status !== 'OPEN' ? addHours(trig, 3) : null,
        resolvedAt: status === 'RESOLVED' ? addDays(trig, 1) : null,
      }
    }),
  )

  // custom fields
  const defs = [
    [
      'tenant_001',
      'LEAD',
      null,
      'preferredLoanTerm',
      'Preferred loan term',
      'SELECT',
      ['15', '20', '30'],
      false,
    ],
    ['tenant_001', 'MORTGAGE_LOAN', null, 'rateLockExpiration', 'Rate lock expiration', 'DATE', null, false],
    ['tenant_001', 'LEAD', null, 'veteranStatus', 'Veteran status', 'BOOLEAN', null, false],
    ['tenant_002', 'BUYER', null, 'mustHaveFeatures', 'Must-have features', 'TEXT', null, false],
    ['tenant_002', 'SELLER', null, 'showingInstructions', 'Showing instructions', 'TEXT', null, true],
    [
      'tenant_003',
      'MORTGAGE_LOAN',
      null,
      'investorCommitmentNumber',
      'Investor commitment #',
      'TEXT',
      null,
      false,
    ],
    ['tenant_002', 'LEAD', 'pipeline_016', 'desiredMoveInDate', 'Desired move-in date', 'DATE', null, true],
    [
      'tenant_004',
      'LEAD',
      null,
      'bundleDiscountEligible',
      'Buy + finance bundle discount eligible',
      'BOOLEAN',
      null,
      false,
    ],
  ]
  const defRows = table(
    {
      path: '15-pipeline-workflow/custom-field-definitions.json',
      module: 'Pipeline & Workflow',
      entity: 'CustomFieldDefinition',
      description: 'Custom dynamic data fields configurable per workflow / entity type.',
      fk: { tenantId: 'Tenant^', pipelineId: 'Pipeline?', createdByUserId: 'User' },
      enums: {
        entityType: ['LEAD', 'MORTGAGE_LOAN', 'BUYER', 'SELLER'],
        dataType: ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN'],
      },
      sourceType: 'PDF',
      pdfRefs: ['2.1 Custom dynamic data fields (configurable per workflow)'],
    },
    defs.map(([tenantId, et, pid, key, label, dt, opts, req], i) => ({
      id: `custom_field_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      entityType: et,
      pipelineId: pid,
      key,
      label,
      dataType: dt,
      options: opts,
      isRequired: req,
      createdByUserId: {
        tenant_001: 'user_010',
        tenant_002: 'user_020',
        tenant_003: 'user_030',
        tenant_004: 'user_040',
      }[tenantId],
      createdAt: at(addDays('2026-02-01', i * 6), '15:00'),
    })),
  )
  const vals = [
    [1, 'LEAD', 'lead_001', '30'],
    [1, 'LEAD', 'lead_008', '30'],
    [1, 'LEAD', 'lead_009', '15'],
    [2, 'MORTGAGE_LOAN', 'loan_002', '2026-11-05'],
    [2, 'MORTGAGE_LOAN', 'loan_003', '2026-10-31'],
    [3, 'LEAD', 'lead_013', false],
    [4, 'BUYER', 'buyer_002', 'Home office, 2-car garage'],
    [4, 'BUYER', 'buyer_005', 'Main-floor bedroom'],
    [5, 'SELLER', 'seller_001', 'Call 2 hours ahead; dog on premises'],
    [5, 'SELLER', 'seller_002', 'Lockbox on side door'],
    [6, 'MORTGAGE_LOAN', 'loan_008', 'MOCK-INV-77812'],
    [7, 'LEAD', 'lead_044', '2026-11-15'],
    [8, 'LEAD', 'lead_021', true],
    [8, 'LEAD', 'lead_022', true],
  ]
  table(
    {
      path: '15-pipeline-workflow/custom-field-values.json',
      module: 'Pipeline & Workflow',
      entity: 'CustomFieldValue',
      description: 'Values of custom fields on specific records.',
      fk: { definitionId: 'CustomFieldDefinition^', tenantId: 'Tenant' },
      poly: [{ type: 'entityType', id: 'entityId' }],
      sourceType: 'PDF',
      pdfRefs: ['2.1 Custom dynamic data fields'],
    },
    vals.map(([n, et, eid, value], i) => ({
      id: `custom_value_${String(i + 1).padStart(3, '0')}`,
      definitionId: defRows[n - 1].id,
      tenantId: defRows[n - 1].tenantId,
      entityType: et,
      entityId: eid,
      value,
      updatedAt: at('2026-10-15', '15:00'),
    })),
  )

  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_010',
    action: 'PIPELINE_UPDATED',
    entityType: 'PIPELINE',
    entityId: 'pipeline_005',
    changes: [{ field: 'stage.Underwriting.slaDays', oldValue: 5, newValue: 7 }],
    occurredAt: at('2026-05-03', '16:00'),
    category: 'CONFIGURATION',
  })
  audit({
    tenantId: null,
    actorUserId: 'user_004',
    action: 'PIPELINE_LOCKED',
    entityType: 'PIPELINE',
    entityId: 'pipeline_004',
    changes: [{ field: 'isLocked', oldValue: false, newValue: true }],
    occurredAt: at('2026-02-11', '16:00'),
    category: 'CONFIGURATION',
  })
  void SNAPSHOT
  void addMinutes
  void teamOf
}
