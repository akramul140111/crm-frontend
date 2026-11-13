import type { AuditEntry } from '@/redux/team-admin/reports-slice'

export const CATEGORY_LABEL: Record<string, string> = {
  USER_ACTION: 'User action',
  CONFIGURATION: 'Configuration',
  FINANCIAL: 'Financial',
  SECURITY: 'Security',
  PERMISSION: 'Permission',
  AI_GOVERNANCE: 'AI governance',
  DATA_EXPORT: 'Data export',
}

export const categoryLabel = (c: string) =>
  CATEGORY_LABEL[c] ?? c.charAt(0) + c.slice(1).toLowerCase().replace(/_/g, ' ')

export interface AuditFilter {
  query: string
  category: string
  action: string
  actor: string
  /** First and last day, "2026-10-01", or empty. */
  from: string
  to: string
}

export const EMPTY_AUDIT_FILTER: AuditFilter = {
  query: '',
  category: '',
  action: '',
  actor: '',
  from: '',
  to: '',
}

/** Whether an entry passes the filters. The search looks in the action, the thing it was done to and its id. */
export function matchesAudit(e: AuditEntry, f: AuditFilter): boolean {
  if (f.category && e.category !== f.category) return false
  if (f.action && e.action !== f.action) return false
  if (f.actor && (e.actorUserId ?? e.actorType) !== f.actor) return false
  const day = e.occurredAt.slice(0, 10)
  if (f.from && day < f.from) return false
  if (f.to && day > f.to) return false
  const q = f.query.trim().toLowerCase()
  if (!q) return true
  return `${e.action} ${e.entityType} ${e.entityId} ${e.id}`
    .toLowerCase()
    .replace(/_/g, ' ')
    .includes(q.replace(/_/g, ' '))
}

/** Newest first. The log is never edited; this only orders what is shown. */
export const newestFirst = (entries: readonly AuditEntry[]) =>
  [...entries].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id.localeCompare(a.id))

/** A changed value written for a person: nothing for null, text as it is, anything else as JSON. */
export function valueText(v: unknown): string {
  if (v === null || v === undefined) return 'None'
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return JSON.stringify(v)
}

export interface AuditSummary {
  total: number
  recent: number
  security: number
  exports: number
  impersonated: number
}

/** The headline figures: all entries, those in the last 30 days, security events, exports and actions taken while impersonated. */
export function auditSummary(entries: readonly AuditEntry[], today: string): AuditSummary {
  const since = Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000
  return {
    total: entries.length,
    recent: entries.filter((e) => Date.parse(e.occurredAt) >= since).length,
    security: entries.filter((e) => e.category === 'SECURITY').length,
    exports: entries.filter((e) => e.category === 'DATA_EXPORT').length,
    impersonated: entries.filter((e) => e.impersonatedByUserId !== null).length,
  }
}
