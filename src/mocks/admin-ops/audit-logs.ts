import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { aiEventRows, type AiEventRow } from '@/mocks/admin-ops/ai'
import { auditRows, type AuditResult, type AuditSeverity } from '@/mocks/admin-ops/compliance'
import { dncReleaseRequests } from '@/mocks/modules/compliance'

/**
 * Every audit-type record of the platform in one list: the action audit (who changed what), the AI activity (what the
 * AI did and which guardrails fired) and the compliance reviews (requests to lift a do-not-call restriction and the
 * decisions on them). Each source keeps its own page for its own detail; this is the single view across them. The
 * records are historical and read only, and the values are synthetic.
 */
export const LOG_SOURCES = ['ACTION', 'AI', 'COMPLIANCE'] as const
export type LogSource = (typeof LOG_SOURCES)[number]

export const LOG_SOURCE_LABEL: Record<LogSource, string> = {
  ACTION: 'Action audit',
  AI: 'AI activity',
  COMPLIANCE: 'Compliance review',
}

export interface LogDetail {
  label: string
  value: string
}

export interface LogRow {
  id: string
  at: string
  source: LogSource
  /** The kind of record inside its source, such as a category of action. */
  category: string
  /** The code of what happened, such as `TENANT_SUSPENDED`. */
  action: string
  actor: string
  /** What it was done to, in words. */
  target: string
  tenantId: string | null
  severity: AuditSeverity
  result: AuditResult
  /** The network address, when the source records one. */
  ipAddress: string | null
  /** One line for the list. */
  summary: string
  /** Facts of the record, in the order they should be read. */
  details: LogDetail[]
  /** Before and after values, for a record that changed something. */
  changes: { field: string; oldValue: unknown; newValue: unknown }[]
}

const fromAction: LogRow[] = auditRows.map((a) => ({
  id: a.id,
  at: a.at,
  source: 'ACTION',
  category: a.category,
  action: a.action,
  actor: a.impersonatedBy ? `${a.actor} (via ${a.impersonatedBy})` : a.actor,
  target: `${humanize(a.entityType)} ${a.entityId}`,
  tenantId: a.tenantId,
  severity: a.severity,
  result: a.result,
  ipAddress: a.ipAddress,
  summary:
    a.changes.length === 0
      ? `${humanize(a.action)}.`
      : `${humanize(a.action)}: ${a.changes.length} ${a.changes.length === 1 ? 'field' : 'fields'} changed.`,
  details: [
    { label: 'Actor type', value: humanize(a.actorType) },
    { label: 'Category', value: humanize(a.category) },
    { label: 'Recorded by', value: a.source },
    ...(a.impersonatedBy ? [{ label: 'Impersonated by', value: a.impersonatedBy }] : []),
  ],
  changes: a.changes,
}))

const aiSeverity = (e: AiEventRow): AuditSeverity =>
  e.status === 'BLOCKED' || e.status === 'WARNING'
    ? 'WARNING'
    : e.risk === 'HIGH' || e.hitlReview
      ? 'NOTICE'
      : 'INFO'

const fromAi: LogRow[] = aiEventRows.map((e) => ({
  id: e.id,
  at: e.at,
  source: 'AI',
  category: e.kind,
  action: `${e.kind}_${e.feature}`,
  actor: 'AI system',
  target: `${humanize(e.entityType)}`,
  tenantId: e.tenantId,
  severity: aiSeverity(e),
  result: e.status === 'BLOCKED' ? 'FAILURE' : 'SUCCESS',
  ipAddress: null,
  summary: e.summary,
  details: [
    { label: 'Kind', value: humanize(e.kind) },
    { label: 'Feature', value: humanize(e.feature) },
    { label: 'Status', value: humanize(e.status) },
    { label: 'Risk', value: humanize(e.risk) },
    { label: 'Human review', value: e.hitlReview ? 'Required' : 'Not required' },
    { label: 'Tokens', value: e.tokens.toLocaleString('en-US') },
    { label: 'Latency', value: `${e.latencyMs} ms` },
    { label: 'Inputs', value: e.inputs },
    { label: 'Reasoning', value: e.reasoning },
    ...(e.guardrails.length > 0
      ? [{ label: 'Guardrails', value: e.guardrails.map((g) => humanize(g)).join(', ') }]
      : []),
  ],
  changes: [],
}))

const fromCompliance: LogRow[] = dncReleaseRequests.flatMap((r): LogRow[] => {
  const requested: LogRow = {
    id: `${r.id}_requested`,
    at: r.requestedAt,
    source: 'COMPLIANCE',
    category: 'DNC_RELEASE',
    action: 'DNC_RELEASE_REQUESTED',
    actor: userName(r.requestedByUserId),
    target: `Do-not-call entry ${r.dncEntryId}`,
    tenantId: r.tenantId,
    severity: 'NOTICE',
    result: 'SUCCESS',
    ipAddress: null,
    summary: `Asked to lift a do-not-call restriction: ${r.reason}`,
    details: [
      { label: 'Reason', value: r.reason },
      { label: 'Request', value: r.id },
    ],
    changes: [],
  }
  if (!r.reviewedAt) return [requested]
  const approved = r.status === 'APPROVED'
  return [
    requested,
    {
      id: `${r.id}_decided`,
      at: r.reviewedAt,
      source: 'COMPLIANCE',
      category: 'DNC_RELEASE',
      action: approved ? 'DNC_RELEASE_APPROVED' : 'DNC_RELEASE_REJECTED',
      actor: userName(r.reviewedByUserId),
      target: `Do-not-call entry ${r.dncEntryId}`,
      tenantId: r.tenantId,
      severity: approved ? 'WARNING' : 'NOTICE',
      result: 'SUCCESS',
      ipAddress: null,
      summary: `${approved ? 'Approved' : 'Rejected'}: ${r.decisionNote ?? 'No note'}`,
      details: [
        { label: 'Decision', value: approved ? 'Approved' : 'Rejected' },
        { label: 'Note', value: r.decisionNote ?? 'None' },
        { label: 'Request', value: r.id },
      ],
      changes: [],
    },
  ]
})

/** Every log, newest first. */
export const logRows: readonly LogRow[] = [...fromAction, ...fromAi, ...fromCompliance].sort(
  (a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id),
)
