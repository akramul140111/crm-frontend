import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import {
  auditLogs,
  complianceChecks,
  consentRecords,
  dncEntries,
  dncReleaseRequests,
} from '@/mocks/modules/compliance'

const SNAPSHOT = Date.parse('2026-10-20T16:00:00Z')

// ---- Consent Vault ---------------------------------------------------------------------------------------------

export interface ConsentVaultRow {
  id: string
  tenantId: string
  contactId: string
  leadId: string | null
  channel: string
  status: 'GRANTED' | 'REVOKED' | 'EXPIRED'
  source: string
  capturedAt: string
  validUntil: string | null
  disclosureVersionId: string | null
  supersedesConsentId: string | null
  /** The first eight characters of the record hash; the vault is append-only. */
  hashPrefix: string
  expiresSoon: boolean
}

export const consentVaultRows: readonly ConsentVaultRow[] = consentRecords.map((c) => ({
  id: c.id,
  tenantId: c.tenantId,
  contactId: c.contactId,
  leadId: c.leadId ?? null,
  channel: c.channel,
  status: c.status as ConsentVaultRow['status'],
  source: c.source,
  capturedAt: c.capturedAt,
  validUntil: c.validUntil ?? null,
  disclosureVersionId: c.disclosureVersionId ?? null,
  supersedesConsentId: c.supersedesConsentId ?? null,
  hashPrefix: c.recordHash.slice(0, 8),
  expiresSoon:
    c.status === 'GRANTED' &&
    c.validUntil !== null &&
    Date.parse(c.validUntil) - SNAPSHOT < 30 * 86_400_000 &&
    Date.parse(c.validUntil) > SNAPSHOT,
}))

// ---- Audit Trail -----------------------------------------------------------------------------------------------

export type AuditSeverity = 'INFO' | 'NOTICE' | 'WARNING'
export type AuditResult = 'SUCCESS' | 'FAILURE'

export interface AuditRow {
  id: string
  at: string
  tenantId: string | null
  actorType: string
  actor: string
  impersonatedBy: string | null
  action: string
  category: string
  entityType: string
  entityId: string
  changes: { field: string; oldValue: unknown; newValue: unknown }[]
  ipAddress: string
  severity: AuditSeverity
  result: AuditResult
  source: string
}

const WARNING_ACTIONS = new Set([
  'ACCOUNT_LOCKED',
  'ACCESS_DENIED',
  'MFA_FACTOR_REVOKED',
  'TRUSTED_DEVICE_REVOKED',
  'TENANT_SUSPENDED',
  'RESELLER_SUSPENDED',
  'BULK_EXPORT',
  'PORTAL_ACCESS_REVOKED',
])

export const auditRows: readonly AuditRow[] = auditLogs
  .map((a): AuditRow => ({
    id: a.id,
    at: a.occurredAt,
    tenantId: a.tenantId ?? null,
    actorType: a.actorType,
    actor:
      a.actorType === 'SYSTEM'
        ? 'System'
        : a.actorType === 'PORTAL_ACCOUNT'
          ? 'Portal account'
          : userName(a.actorUserId),
    impersonatedBy: a.impersonatedByUserId ? userName(a.impersonatedByUserId) : null,
    action: a.action,
    category: a.category,
    entityType: a.entityType,
    entityId: a.entityId,
    changes: a.changes.map((c) => ({ field: c.field, oldValue: c.oldValue, newValue: c.newValue })),
    ipAddress: a.ipAddress ?? 'Not recorded',
    severity: WARNING_ACTIONS.has(a.action)
      ? 'WARNING'
      : a.category === 'SECURITY' || a.category === 'AI_GOVERNANCE' || a.category === 'PERMISSION'
        ? 'NOTICE'
        : 'INFO',
    result: a.action === 'ACCESS_DENIED' ? 'FAILURE' : 'SUCCESS',
    source:
      a.actorType === 'SYSTEM'
        ? 'Automated job'
        : a.actorType === 'PORTAL_ACCOUNT'
          ? 'Customer portal'
          : 'Staff application',
  }))
  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

// ---- Compliance checks and review ------------------------------------------------------------------------------

export type CheckResult = 'PASS' | 'WARNING' | 'BLOCKED'
export type ReviewStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'NO_ACTION'

export interface FindingRow {
  id: string
  at: string
  tenantId: string
  checkType: string
  entityType: string
  entityId: string
  result: CheckResult
  details: string
  overridden: boolean
  review: ReviewStatus
  team: string
  note: string
}

const TEAM: Record<string, string> = {
  CONSENT_CHECK: 'Compliance officers',
  DNC_CHECK: 'Compliance officers',
  RISKY_LANGUAGE: 'AI governance board',
  OFAC_RECHECK: 'Underwriting compliance',
  CALL_WINDOW: 'Compliance officers',
  FREQUENCY_CAP: 'Compliance officers',
  RECORDING_DISCLOSURE: 'Compliance officers',
  DATA_QUALITY: 'Data governance',
}

export const findingRows: readonly FindingRow[] = complianceChecks
  .map((c): FindingRow => {
    const result = c.result as CheckResult
    const old = SNAPSHOT - Date.parse(c.checkedAt) > 7 * 86_400_000
    const overridden = c.overriddenByUserId !== null && c.overriddenByUserId !== undefined
    return {
      id: c.id,
      at: c.checkedAt,
      tenantId: c.tenantId,
      checkType: c.checkType,
      entityType: c.entityType,
      entityId: c.entityId,
      result,
      details: c.details,
      overridden,
      review:
        result === 'PASS'
          ? 'NO_ACTION'
          : overridden
            ? 'IN_REVIEW'
            : result === 'BLOCKED' && old
              ? 'RESOLVED'
              : 'OPEN',
      team: TEAM[c.checkType] ?? 'Compliance officers',
      note: '',
    }
  })
  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

// ---- Do Not Contact --------------------------------------------------------------------------------------------

export interface DncRow {
  id: string
  tenantId: string
  phone: string
  contactId: string | null
  listType: 'FEDERAL' | 'STATE' | 'INTERNAL'
  status: 'ACTIVE' | 'RELEASED'
  source: string
  addedAt: string
  releasedAt: string | null
  addedBy: string
}

export const dncRows: readonly DncRow[] = dncEntries.map((d) => ({
  id: d.id,
  tenantId: d.tenantId,
  phone: d.phone,
  contactId: d.contactId ?? null,
  listType: d.listType as DncRow['listType'],
  status: d.status as DncRow['status'],
  source: d.source,
  addedAt: d.addedAt,
  releasedAt: d.releasedAt ?? null,
  addedBy: d.addedByUserId ? userName(d.addedByUserId) : 'Bulk scrub job',
}))

export interface OverrideRow {
  id: string
  tenantId: string
  dncEntryId: string
  requestedBy: string
  reviewedBy: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reason: string
  decisionNote: string
  requestedAt: string
  reviewedAt: string | null
}

export const overrideRows: readonly OverrideRow[] = dncReleaseRequests.map((r) => ({
  id: r.id,
  tenantId: r.tenantId,
  dncEntryId: r.dncEntryId,
  requestedBy: userName(r.requestedByUserId),
  reviewedBy: r.reviewedByUserId ? userName(r.reviewedByUserId) : null,
  status: r.status as OverrideRow['status'],
  reason: r.reason,
  decisionNote: r.decisionNote ?? '',
  requestedAt: r.requestedAt,
  reviewedAt: r.reviewedAt ?? null,
}))
