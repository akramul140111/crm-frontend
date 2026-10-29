// Module 16: task types, tasks (collected from all modules + manual/HR/admin/marketing/recurring), assignments, comments, attachments, history
import { table, all, at, addDays, addMinutes, addHours, fileUrl, SNAPSHOT } from '../lib/ctx.mjs'
import { task } from '../lib/collectors.mjs'

const TYPES = [
  ['tasktype_follow_up_call', 'Follow-up call'],
  ['tasktype_sms_follow_up', 'SMS follow-up'],
  ['tasktype_email_follow_up', 'Email follow-up'],
  ['tasktype_document_collection', 'Document collection'],
  ['tasktype_internal_review', 'Internal review'],
  ['tasktype_showing', 'Showing task'],
  ['tasktype_offer', 'Offer task'],
  ['tasktype_processing', 'Processing task'],
  ['tasktype_underwriting', 'Underwriting task'],
  ['tasktype_compliance', 'Compliance task'],
  ['tasktype_admin', 'Admin task'],
  ['tasktype_hr', 'HR task'],
  ['tasktype_marketing', 'Marketing task'],
]

export function run() {
  table(
    {
      path: '16-task-management/task-types.json',
      module: 'Task Management',
      entity: 'TaskType',
      description: 'Configurable task types: the 13 PDF defaults (platform-level) plus tenant custom types.',
      fk: { tenantId: 'Tenant?' },
      sourceType: 'PDF',
      pdfRefs: ['8.2.1.1 Default task types'],
    },
    [
      ...TYPES.map(([id, name]) => ({ id, tenantId: null, name, isDefault: true, isActive: true })),
      {
        id: 'tasktype_condition_clearing',
        tenantId: 'tenant_001',
        name: 'Condition clearing',
        isDefault: false,
        isActive: true,
      },
      {
        id: 'tasktype_open_house_prep',
        tenantId: 'tenant_002',
        name: 'Open house prep',
        isDefault: false,
        isActive: true,
      },
    ],
  )

  const rec = [
    [
      'tenant_001',
      'Weekly pipeline review',
      'FREQ=WEEKLY;BYDAY=MO',
      'user_011',
      'tasktype_internal_review',
      'MORTGAGE',
      '2026-10-26',
    ],
    [
      'tenant_002',
      'Weekly seller feedback calls',
      'FREQ=WEEKLY;BYDAY=FR',
      'user_021',
      'tasktype_follow_up_call',
      'REALTOR',
      '2026-10-23',
    ],
    [
      'tenant_003',
      'Monthly OFAC re-screen audit',
      'FREQ=MONTHLY;BYMONTHDAY=1',
      'user_035',
      'tasktype_compliance',
      'ADMIN',
      '2026-11-01',
    ],
    [
      'tenant_001',
      'Monthly attendance export',
      'FREQ=MONTHLY;BYMONTHDAY=28',
      'user_010',
      'tasktype_hr',
      'HR',
      '2026-10-28',
    ],
    [
      'tenant_002',
      'Monthly market update newsletter',
      'FREQ=MONTHLY;BYMONTHDAY=1',
      'user_020',
      'tasktype_marketing',
      'MARKETING',
      '2026-11-01',
    ],
  ]
  const schedules = table(
    {
      path: '16-task-management/recurring-task-schedules.json',
      module: 'Task Management',
      entity: 'RecurringTaskSchedule',
      description:
        'Recurring (weekly, monthly) and scheduled task definitions. Scheduled instances stay hidden from the assignee until visibleFrom.',
      fk: { tenantId: 'Tenant^', assignedUserId: 'User^', taskTypeId: 'TaskType', createdByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: ['8.2.1.8 Recurring Task / Scheduled Task'],
    },
    rec.map(([tenantId, title, rrule, uid, tt, origin, next], i) => ({
      id: `recurring_schedule_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      title,
      recurrenceRule: rrule,
      assignedUserId: uid,
      taskTypeId: tt,
      origin,
      nextRunDate: next,
      isActive: true,
      createdByUserId: { tenant_001: 'user_010', tenant_002: 'user_020', tenant_003: 'user_030' }[tenantId],
      createdAt: at(addDays('2026-03-01', i * 9), '15:00'),
    })),
  )
  const users = all('User')
  const teamOf = (uid) => users.find((u) => u.id === uid).primaryTeamId
  for (const s of schedules) {
    const prevDue = s.recurrenceRule.includes('WEEKLY')
      ? addDays(s.nextRunDate, -7)
      : addDays(s.nextRunDate, -30)
    task({
      tenantId: s.tenantId,
      title: `${s.title} (${prevDue})`,
      taskTypeId: s.taskTypeId,
      origin: s.origin,
      status: prevDue < '2026-10-20' ? 'COMPLETED' : 'NEW',
      priorityLabel: 'MEDIUM',
      dueAt: at(prevDue, '22:00'),
      assignedUserId: s.assignedUserId,
      assignedTeamId: teamOf(s.assignedUserId),
      createdBy: 'SYSTEM',
      relatedModule: s.origin,
      recurrenceScheduleId: s.id,
      createdAt: at(addDays(prevDue, -1), '06:00'),
      completedAt: at(prevDue, '21:00'),
    })
    task({
      tenantId: s.tenantId,
      title: `${s.title} (${s.nextRunDate})`,
      taskTypeId: s.taskTypeId,
      origin: s.origin,
      status: 'NEW',
      priorityLabel: 'MEDIUM',
      dueAt: at(s.nextRunDate, '22:00'),
      assignedUserId: s.assignedUserId,
      assignedTeamId: teamOf(s.assignedUserId),
      createdBy: 'SYSTEM',
      relatedModule: s.origin,
      recurrenceScheduleId: s.id,
      visibleFrom: at(addDays(s.nextRunDate, -1), '06:00'),
      createdAt: at('2026-10-20', '06:00'),
    })
  }
  // manual / admin / HR / marketing / edge-case tasks
  task({
    tenantId: 'tenant_001',
    title: 'Approve attendance correction - Grace Kim (10/14)',
    taskTypeId: 'tasktype_hr',
    origin: 'HR',
    status: 'PENDING',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-10-21', '22:00'),
    assignedUserId: 'user_010',
    assignedTeamId: 'team_001',
    createdBy: 'SYSTEM',
    relatedModule: 'HR',
    relatedEntityType: 'ATTENDANCE_CORRECTION',
    relatedEntityId: 'attendance_correction_001',
    createdAt: at('2026-10-15', '16:00'),
  })
  task({
    tenantId: 'tenant_001',
    title: 'Re-send invite or reallocate seat (Olivia Grant)',
    taskTypeId: 'tasktype_admin',
    origin: 'ADMIN',
    status: 'IN_PROGRESS',
    priorityLabel: 'LOW',
    dueAt: at('2026-10-24', '22:00'),
    assignedUserId: 'user_010',
    assignedTeamId: 'team_001',
    createdBy: 'USER',
    createdByUserId: 'user_010',
    relatedModule: 'ADMIN',
    relatedEntityType: 'USER',
    relatedEntityId: 'user_016',
    createdAt: at('2026-10-12', '15:00'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Print open house flyers & tablet sign-in for 10/25',
    taskTypeId: 'tasktype_open_house_prep',
    origin: 'MARKETING',
    status: 'NEW',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-10-24', '20:00'),
    assignedUserId: 'user_023',
    assignedTeamId: 'team_004',
    createdBy: 'USER',
    createdByUserId: 'user_021',
    relatedModule: 'MARKETING',
    relatedEntityType: 'OPEN_HOUSE',
    relatedEntityId: 'open_house_004',
    createdAt: at('2026-10-18', '16:00'),
  })
  task({
    tenantId: 'tenant_003',
    title: 'Quarterly AML policy attestation',
    taskTypeId: 'tasktype_compliance',
    origin: 'ADMIN',
    status: 'WAITING',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-31', '21:00'),
    assignedUserId: 'user_035',
    assignedTeamId: 'team_006',
    createdBy: 'USER',
    createdByUserId: 'user_030',
    relatedModule: 'COMPLIANCE',
    createdAt: at('2026-10-01', '14:00'),
  })
  task({
    tenantId: 'tenant_001',
    title: 'Call Patricia Gomez re: refinance timing',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'MORTGAGE',
    status: 'PENDING',
    priorityLabel: 'LOW',
    dueAt: at('2026-10-21', '17:00'),
    assignedUserId: 'user_012',
    assignedTeamId: 'team_002',
    createdBy: 'USER',
    createdByUserId: 'user_012',
    relatedModule: 'LEADS',
    relatedEntityType: 'LEAD',
    relatedEntityId: 'lead_010',
    snoozedUntil: at('2026-10-21', '13:00'),
    snoozeOption: 'NEXT_BUSINESS_DAY',
    createdAt: at('2026-10-16', '15:00'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Send 1-year home anniversary card - Celia Ward',
    taskTypeId: 'tasktype_marketing',
    origin: 'REALTOR',
    status: 'NEW',
    priorityLabel: 'LOW',
    dueAt: at('2027-05-22', '17:00'),
    assignedUserId: 'user_021',
    assignedTeamId: 'team_005',
    createdBy: 'USER',
    createdByUserId: 'user_021',
    relatedModule: 'REALTOR',
    relatedEntityType: 'BUYER',
    relatedEntityId: 'buyer_006',
    visibleFrom: at('2027-05-15', '00:00'),
    createdAt: at('2026-05-23', '15:00'),
  })
  task({
    tenantId: 'tenant_001',
    title: 'Order appraisal - BP-2026-0006',
    taskTypeId: 'tasktype_processing',
    origin: 'MORTGAGE',
    status: 'CANCELLED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-08-01', '21:00'),
    assignedUserId: 'user_014',
    assignedTeamId: 'team_003',
    createdBy: 'WORKFLOW',
    relatedModule: 'MORTGAGE',
    relatedEntityType: 'MORTGAGE_LOAN',
    relatedEntityId: 'loan_006',
    createdAt: at('2026-07-25', '15:00'),
  })
  task({
    tenantId: 'tenant_003',
    title: 'Pick up: VOD follow-ups (team queue)',
    taskTypeId: 'tasktype_processing',
    origin: 'MORTGAGE',
    status: 'NEW',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-22', '21:00'),
    assignedUserId: null,
    assignedTeamId: 'team_006',
    createdBy: 'USER',
    createdByUserId: 'user_035',
    relatedModule: 'MORTGAGE',
    relatedEntityType: 'MORTGAGE_LOAN',
    relatedEntityId: 'loan_008',
    createdAt: at('2026-10-19', '15:00'),
  })
  task({
    tenantId: 'tenant_001',
    title: 'Today: return Carlos Mendez text',
    taskTypeId: 'tasktype_sms_follow_up',
    origin: 'MORTGAGE',
    status: 'IN_PROGRESS',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-10-20', '22:00'),
    assignedUserId: 'user_012',
    assignedTeamId: 'team_002',
    createdBy: 'USER',
    createdByUserId: 'user_012',
    relatedModule: 'LEADS',
    relatedEntityType: 'LEAD',
    relatedEntityId: 'lead_009',
    createdAt: at('2026-10-20', '13:30'),
  })
  task({
    tenantId: 'tenant_006',
    title: 'Export data before read-only features archive',
    taskTypeId: 'tasktype_admin',
    origin: 'ADMIN',
    status: 'NEW',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-10-30', '22:00'),
    assignedUserId: 'user_060',
    assignedTeamId: 'team_011',
    createdBy: 'SYSTEM',
    relatedModule: 'BILLING',
    relatedEntityType: 'TENANT',
    relatedEntityId: 'tenant_006',
    createdAt: at('2026-09-01', '06:00'),
  })
  task({
    tenantId: 'tenant_007',
    title: 'Update payment method to restore account',
    taskTypeId: 'tasktype_admin',
    origin: 'SYSTEM_GENERATED',
    status: 'NEW',
    priorityLabel: 'URGENT',
    dueAt: at('2026-10-15', '22:00'),
    assignedUserId: 'user_070',
    assignedTeamId: 'team_012',
    createdBy: 'SYSTEM',
    relatedModule: 'BILLING',
    relatedEntityType: 'TENANT',
    relatedEntityId: 'tenant_007',
    createdAt: at('2026-10-08', '04:05'),
  })
  task({
    tenantId: 'tenant_002',
    title: 'Call Raymond Cho - prep listing presentation',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'REALTOR',
    status: 'COMPLETED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-09', '18:00'),
    assignedUserId: 'user_021',
    assignedTeamId: 'team_005',
    createdBy: 'USER',
    createdByUserId: 'user_021',
    relatedModule: 'LEADS',
    relatedEntityType: 'LEAD',
    relatedEntityId: 'lead_030',
    createdAt: at('2026-10-08', '18:00'),
    completedAt: at('2026-10-09', '16:00'),
    completionNote: 'Booked listing consultation for 10/22',
  })
  task({
    tenantId: 'tenant_005',
    title: 'Follow up with open house visitors',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'MARKETING',
    status: 'IN_PROGRESS',
    priorityLabel: 'MEDIUM',
    dueAt: at('2026-10-21', '20:00'),
    assignedUserId: 'user_051',
    assignedTeamId: 'team_010',
    createdBy: 'WORKFLOW',
    relatedModule: 'MARKETING',
    relatedEntityType: 'OPEN_HOUSE',
    relatedEntityId: 'open_house_002',
    createdAt: at('2026-10-12', '15:00'),
  })

  const tasks = table({
    path: '16-task-management/tasks.json',
    module: 'Task Management',
    entity: 'Task',
    description:
      'All tasks: manual, workflow/pipeline/milestone/SLA/condition generated and AI-generated, with origin tagging, priority label + score, snooze, recurring/scheduled visibility and feature-linked completion. Status OVERDUE is derived when dueAt < snapshot and the task is open.',
    fk: {
      tenantId: 'Tenant^',
      taskTypeId: 'TaskType^',
      assignedUserId: 'User?^',
      assignedTeamId: 'Team?^',
      createdByUserId: 'User?',
      workflowAutomationId: 'WorkflowAutomation?',
      pipelineStageTaskId: 'PipelineStageTask?',
      recurrenceScheduleId: 'RecurringTaskSchedule?',
      completedByUserId: 'User?',
    },
    poly: [{ type: 'relatedEntityType', id: 'relatedEntityId', nullable: true }],
    enums: {
      origin: ['MORTGAGE', 'REALTOR', 'MARKETING', 'HR', 'ADMIN', 'SYSTEM_GENERATED', 'AI_GENERATED'],
      status: ['NEW', 'PENDING', 'IN_PROGRESS', 'WAITING', 'COMPLETED', 'OVERDUE', 'CANCELLED', 'ESCALATED'],
      priorityLabel: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
      createdBy: ['USER', 'SYSTEM', 'WORKFLOW', 'AI'],
      completedVia: ['TASK', 'FEATURE', null],
      relatedModule: ['MORTGAGE', 'REALTOR', 'LEADS', 'MARKETING', 'HR', 'ADMIN', 'BILLING', 'COMPLIANCE'],
      snoozeOption: ['LATER_TODAY', 'TOMORROW', 'NEXT_BUSINESS_DAY', 'CUSTOM', null],
    },
    sourceType: 'PDF',
    pdfRefs: [
      '8.2.1 Task Management Module (8.2.1.1 - 8.2.1.8)',
      '2.3 Follow-Up, Tasks, Reminders',
      '5.1 Condition task mapping',
    ],
  })

  // assignments, history, comments, attachments
  const assigns = []
  const hist = []
  const comments = []
  const atts = []
  for (const t of tasks) {
    const type =
      t.createdBy === 'USER' && t.createdByUserId === t.assignedUserId
        ? 'SELF'
        : t.createdBy === 'USER'
          ? users.find((u) => u.id === t.createdByUserId)?.roleId === 'role_team_admin'
            ? 'ADMIN'
            : 'MANAGER'
          : t.assignedUserId
            ? 'WORKFLOW_RULE'
            : 'TEAM'
    assigns.push({
      taskId: t.id,
      tenantId: t.tenantId,
      fromUserId: null,
      toUserId: t.assignedUserId,
      toTeamId: t.assignedTeamId,
      assignmentType: type,
      assignedByUserId: t.createdByUserId,
      assignedAt: t.createdAt,
    })
    hist.push({
      taskId: t.id,
      tenantId: t.tenantId,
      event: 'CREATED',
      actorUserId: t.createdByUserId,
      details: { status: 'NEW', origin: t.origin },
      occurredAt: t.createdAt,
    })
    if (t.status === 'COMPLETED')
      hist.push({
        taskId: t.id,
        tenantId: t.tenantId,
        event: 'COMPLETED',
        actorUserId: t.completedByUserId,
        details: { completedVia: t.completedVia },
        occurredAt: t.completedAt,
      })
    if (t.status === 'ESCALATED')
      hist.push({
        taskId: t.id,
        tenantId: t.tenantId,
        event: 'ESCALATED',
        actorUserId: null,
        details: { reason: 'Overdue past SLA' },
        occurredAt: t.escalatedAt,
      })
    if (t.status === 'OVERDUE')
      hist.push({
        taskId: t.id,
        tenantId: t.tenantId,
        event: 'MARKED_OVERDUE',
        actorUserId: null,
        details: { dueAt: t.dueAt },
        occurredAt: addMinutes(t.dueAt, 1),
      })
    if (t.snoozedUntil)
      hist.push({
        taskId: t.id,
        tenantId: t.tenantId,
        event: 'SNOOZED',
        actorUserId: t.assignedUserId,
        details: { snoozeOption: t.snoozeOption, until: t.snoozedUntil },
        occurredAt: addHours(t.createdAt, 26),
      })
    if (t.status === 'CANCELLED')
      hist.push({
        taskId: t.id,
        tenantId: t.tenantId,
        event: 'CANCELLED',
        actorUserId: 'user_014',
        details: { reason: 'Loan withdrawn' },
        occurredAt: at('2026-07-30', '16:30'),
      })
  }
  // a reassignment (team queue claimed) and a manager reassignment
  const teamTask = tasks.find((t) => t.assignedUserId === null)
  assigns.push({
    taskId: teamTask.id,
    tenantId: teamTask.tenantId,
    fromUserId: null,
    toUserId: null,
    toTeamId: 'team_006',
    assignmentType: 'TEAM',
    assignedByUserId: 'user_035',
    assignedAt: addMinutes(teamTask.createdAt, 1),
  })
  const reTask = tasks.find((t) => t.relatedEntityId === 'loan_002' && t.status !== 'COMPLETED')
  if (reTask) {
    assigns.push({
      taskId: reTask.id,
      tenantId: reTask.tenantId,
      fromUserId: 'user_016',
      toUserId: reTask.assignedUserId,
      toTeamId: reTask.assignedTeamId,
      assignmentType: 'REASSIGN',
      assignedByUserId: 'user_011',
      assignedAt: addHours(reTask.createdAt, 2),
    })
    hist.push({
      taskId: reTask.id,
      tenantId: reTask.tenantId,
      event: 'REASSIGNED',
      actorUserId: 'user_011',
      details: { from: 'user_016', to: reTask.assignedUserId },
      occurredAt: addHours(reTask.createdAt, 2),
    })
  }
  table(
    {
      path: '16-task-management/task-assignments.json',
      module: 'Task Management',
      entity: 'TaskAssignment',
      description:
        'Task assignment history: self, admin, manager, team, workflow-rule assignment and reassignment.',
      fk: {
        taskId: 'Task^',
        tenantId: 'Tenant',
        fromUserId: 'User?',
        toUserId: 'User?',
        toTeamId: 'Team?',
        assignedByUserId: 'User?',
      },
      enums: { assignmentType: ['SELF', 'ADMIN', 'MANAGER', 'TEAM', 'WORKFLOW_RULE', 'REASSIGN'] },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['8.2.1.2 Task Assignment and Ownership'],
    },
    assigns.map((a, i) => ({ id: `task_assignment_${String(i + 1).padStart(3, '0')}`, ...a })),
  )
  const pick = (pred) => tasks.filter(pred)
  const cTargets = [
    ...pick((t) => t.relatedEntityType === 'LOAN_CONDITION' && !['COMPLETED'].includes(t.status)).slice(0, 6),
    ...pick((t) => t.origin === 'REALTOR' && t.status !== 'COMPLETED').slice(0, 4),
    ...pick((t) => t.origin === 'AI_GENERATED').slice(0, 2),
    ...pick((t) => t.origin === 'HR' || t.origin === 'ADMIN').slice(0, 3),
  ]
  const lines = [
    'Borrower says upload will happen tonight.',
    'Waiting on lender response.',
    'Escalated to branch manager.',
    'Client prefers text updates.',
    'Internal note: double-check employer name spelling.',
    'Done on my side - please review.',
    'Need manager approval before proceeding.',
  ]
  cTargets.forEach((t, i) => {
    const author =
      t.assignedUserId || users.find((u) => u.tenantId === t.tenantId && u.roleId === 'role_team_admin').id
    const when = addHours(t.createdAt, 3 + i)
    comments.push({
      taskId: t.id,
      tenantId: t.tenantId,
      authorUserId: author,
      body: lines[i % lines.length],
      isInternalNote: i % 3 === 0,
      isCompletionNote: false,
      createdAt: when < SNAPSHOT ? when : addMinutes(t.createdAt, 5),
    })
  })
  for (const t of tasks.filter((x) => x.status === 'COMPLETED' && x.completionNote).slice(0, 5))
    comments.push({
      taskId: t.id,
      tenantId: t.tenantId,
      authorUserId: t.completedByUserId,
      body: t.completionNote,
      isInternalNote: false,
      isCompletionNote: true,
      createdAt: t.completedAt,
    })
  table(
    {
      path: '16-task-management/task-comments.json',
      module: 'Task Management',
      entity: 'TaskComment',
      description: 'Task comments / internal notes and completion notes.',
      fk: { taskId: 'Task^', tenantId: 'Tenant', authorUserId: 'User^' },
      sourceType: 'PDF',
      pdfRefs: ['8.2.1.5 Task Collaboration'],
    },
    comments.map((c, i) => ({ id: `task_comment_${String(i + 1).padStart(3, '0')}`, ...c })),
  )
  const docs = all('LoanDocument')
  for (const t of tasks.filter((x) => x.relatedEntityType === 'LOAN_CONDITION').slice(0, 5)) {
    const cond = all('LoanCondition').find((c) => c.id === t.relatedEntityId)
    if (!cond.documentId) continue
    atts.push({
      taskId: t.id,
      tenantId: t.tenantId,
      fileName: `${cond.documentId}.pdf`,
      fileUrl: docs.find((d) => d.id === cond.documentId).fileUrl || fileUrl(`tasks/${t.id}/placeholder.pdf`),
      mimeType: 'application/pdf',
      loanDocumentId: cond.documentId,
      uploadedByUserId: t.assignedUserId,
      uploadedAt: addHours(t.createdAt, 1),
    })
  }
  for (const t of tasks.filter((x) => ['MARKETING', 'HR', 'ADMIN'].includes(x.origin)).slice(0, 4))
    atts.push({
      taskId: t.id,
      tenantId: t.tenantId,
      fileName: `${t.origin.toLowerCase()}-${t.id}.pdf`,
      fileUrl: fileUrl(`tasks/${t.id}/attachment.pdf`),
      mimeType: 'application/pdf',
      loanDocumentId: null,
      uploadedByUserId: t.assignedUserId || t.createdByUserId,
      uploadedAt: addHours(t.createdAt, 1),
    })
  table(
    {
      path: '16-task-management/task-attachments.json',
      module: 'Task Management',
      entity: 'TaskAttachment',
      description: 'Files attached to tasks (optionally linked to a loan document).',
      fk: { taskId: 'Task^', tenantId: 'Tenant', loanDocumentId: 'LoanDocument?', uploadedByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: ['8.2.1.1 attachment support', '8.2.1.5 attachments'],
    },
    atts.map((a, i) => ({ id: `task_attachment_${String(i + 1).padStart(3, '0')}`, ...a })),
  )
  table(
    {
      path: '16-task-management/task-history.json',
      module: 'Task Management',
      entity: 'TaskHistory',
      description: 'Task history: who created, edited, reassigned, snoozed, completed or escalated a task.',
      fk: { taskId: 'Task^', tenantId: 'Tenant', actorUserId: 'User?' },
      enums: {
        event: [
          'CREATED',
          'EDITED',
          'REASSIGNED',
          'SNOOZED',
          'COMPLETED',
          'ESCALATED',
          'MARKED_OVERDUE',
          'CANCELLED',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['8.2.1.5 maintain task history'],
    },
    hist
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
      .map((h, i) => ({ id: `task_history_${String(i + 1).padStart(3, '0')}`, ...h })),
  )
}
