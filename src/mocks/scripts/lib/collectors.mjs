// Helpers that create records for cross-cutting entities (tasks, audit logs, AI logs, notifications)
// from any module. Records are collected and emitted later by the owning module.
import { collect, nextId, SNAPSHOT, at } from './ctx.mjs'

const TASK_DONE = ['COMPLETED', 'CANCELLED']
export function task(t) {
  const id = nextId('task')
  const dueAt = t.dueAt || null
  let status = t.status || 'NEW'
  if (!TASK_DONE.includes(status) && status !== 'ESCALATED' && dueAt && dueAt < SNAPSHOT) status = 'OVERDUE'
  const rec = {
    id,
    tenantId: t.tenantId,
    title: t.title,
    description: t.description || null,
    taskTypeId: t.taskTypeId,
    origin: t.origin,
    status,
    priorityLabel: t.priorityLabel || 'MEDIUM',
    priorityScore:
      t.priorityScore ?? { LOW: 25, MEDIUM: 50, HIGH: 75, URGENT: 95 }[t.priorityLabel || 'MEDIUM'],
    dueDate: dueAt ? dueAt.slice(0, 10) : null,
    dueTime: dueAt ? dueAt.slice(11, 16) : null,
    dueAt,
    assignedUserId: t.assignedUserId ?? null,
    assignedTeamId: t.assignedTeamId ?? null,
    createdBy: t.createdBy || 'USER',
    createdByUserId: t.createdByUserId ?? null,
    relatedModule: t.relatedModule,
    relatedEntityType: t.relatedEntityType ?? null,
    relatedEntityId: t.relatedEntityId ?? null,
    linkedFeaturePath: t.relatedEntityType
      ? `/${t.relatedEntityType.toLowerCase().replace(/_/g, '-')}s/${t.relatedEntityId}`
      : null,
    workflowAutomationId: t.workflowAutomationId ?? null,
    pipelineStageTaskId: t.pipelineStageTaskId ?? null,
    isMandatoryForStageExit: !!t.isMandatoryForStageExit,
    recurrenceScheduleId: t.recurrenceScheduleId ?? null,
    visibleFrom: t.visibleFrom ?? null,
    snoozedUntil: t.snoozedUntil ?? null,
    snoozeOption: t.snoozeOption ?? null,
    completedAt: status === 'COMPLETED' ? t.completedAt : null,
    completedByUserId: status === 'COMPLETED' ? (t.completedByUserId ?? t.assignedUserId ?? null) : null,
    completedVia: status === 'COMPLETED' ? t.completedVia || 'TASK' : null,
    completionNote: status === 'COMPLETED' ? t.completionNote || null : null,
    escalatedAt: status === 'ESCALATED' ? t.escalatedAt || SNAPSHOT : null,
    createdAt: t.createdAt,
    updatedAt: t.completedAt && status === 'COMPLETED' ? t.completedAt : t.createdAt,
  }
  collect('Task', rec)
  return rec
}

export function audit(a) {
  return collect('AuditLog', {
    id: nextId('audit'),
    tenantId: a.tenantId ?? null,
    actorType: a.actorType || 'USER',
    actorUserId: a.actorUserId ?? null,
    impersonatedByUserId: a.impersonatedByUserId ?? null,
    impersonationSessionId: a.impersonationSessionId ?? null,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    changes: a.changes || [],
    ipAddress: a.ipAddress || '192.0.2.10',
    occurredAt: a.occurredAt,
    category: a.category || 'USER_ACTION',
  })
}

export function aiLog(a) {
  return collect('AiExecutionLog', {
    id: nextId('ai_exec'),
    tenantId: a.tenantId ?? null,
    feature: a.feature,
    modelId: a.modelId ?? null,
    entityType: a.entityType ?? null,
    entityId: a.entityId ?? null,
    decisionType: a.decisionType,
    inputsSummary: a.inputs,
    reasoning: a.reasoning,
    outputSummary: a.output,
    guardrailsApplied: a.guardrails || ['NO_RATE_QUOTES', 'NO_UNDERWRITING_DECISIONS', 'NO_LEGAL_ADVICE'],
    status: a.status || 'SUCCESS',
    tokensUsed: a.tokens ?? 1200,
    latencyMs: a.latencyMs ?? 900,
    hitlReviewRequired: !!a.hitl,
    createdAt: a.createdAt,
  }).id
}

export function notify(n) {
  return collect('Notification', {
    id: nextId('notification'),
    tenantId: n.tenantId ?? null,
    recipientType: n.recipientType || 'USER',
    recipientId: n.recipientId,
    channel: n.channel || 'IN_APP',
    priority: n.priority || 'NORMAL',
    type: n.type,
    title: n.title,
    body: n.body,
    sourceEntityType: n.sourceEntityType ?? null,
    sourceEntityId: n.sourceEntityId ?? null,
    status: n.status || (n.readAt ? 'READ' : 'UNREAD'),
    createdAt: n.createdAt,
    readAt: n.readAt ?? null,
  })
}

export const day = (d, t) => at(d, t)
