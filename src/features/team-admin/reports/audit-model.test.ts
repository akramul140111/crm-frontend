import { describe, expect, it } from 'vitest'
import {
  EMPTY_AUDIT_FILTER,
  auditSummary,
  categoryLabel,
  matchesAudit,
  newestFirst,
  valueText,
} from '@/features/team-admin/reports/audit-model'
import { auditLogs } from '@/mocks/modules/compliance'
import type { AuditEntry } from '@/redux/team-admin/reports-slice'

const mine = auditLogs.filter((a) => a.tenantId === 'tenant_001') as AuditEntry[]
const entry = (over: Partial<AuditEntry>): AuditEntry => ({ ...mine[0], ...over })

describe('labels and values', () => {
  it('writes a category in words, also one it does not know', () => {
    expect(categoryLabel('DATA_EXPORT')).toBe('Data export')
    expect(categoryLabel('SOMETHING_NEW')).toBe('Something new')
  })
  it('writes a changed value for a person', () => {
    expect(valueText(null)).toBe('None')
    expect(valueText(undefined)).toBe('None')
    expect(valueText('lender_003')).toBe('lender_003')
    expect(valueText(0)).toBe('0')
    expect(valueText(false)).toBe('false')
    expect(valueText({ a: 1 })).toBe('{"a":1}')
  })
})

describe('matchesAudit', () => {
  it('lets everything through with no filter', () => {
    expect(mine.every((e) => matchesAudit(e, EMPTY_AUDIT_FILTER))).toBe(true)
  })
  it('filters by category, action and who', () => {
    const e = entry({ category: 'SECURITY', action: 'ACCOUNT_LOCKED', actorUserId: 'user_014' })
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, category: 'SECURITY' })).toBe(true)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, category: 'FINANCIAL' })).toBe(false)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, action: 'ACCOUNT_LOCKED' })).toBe(true)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, action: 'OTHER' })).toBe(false)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, actor: 'user_014' })).toBe(true)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, actor: 'user_015' })).toBe(false)
    expect(
      matchesAudit(entry({ actorUserId: null, actorType: 'SYSTEM' }), {
        ...EMPTY_AUDIT_FILTER,
        actor: 'SYSTEM',
      }),
    ).toBe(true)
  })
  it('includes both ends of a date range', () => {
    const e = entry({ occurredAt: '2026-10-10T23:59:00Z' })
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, from: '2026-10-10', to: '2026-10-10' })).toBe(true)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, from: '2026-10-11' })).toBe(false)
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, to: '2026-10-09' })).toBe(false)
  })
  it('searches the action, the record and the id, ignoring case and underscores', () => {
    const e = entry({
      action: 'LENDER_ASSIGNED',
      entityType: 'MORTGAGE_LOAN',
      entityId: 'loan_005',
      id: 'audit_004',
    })
    for (const q of [
      'lender assigned',
      'LENDER_ASSIGNED',
      'loan_005',
      'mortgage loan',
      'audit_004',
      '  loan ',
    ]) {
      expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, query: q })).toBe(true)
    }
    expect(matchesAudit(e, { ...EMPTY_AUDIT_FILTER, query: 'payment' })).toBe(false)
  })
})

describe('order and summary', () => {
  it('puts the newest first, and does not change the list it is given', () => {
    const list = [
      entry({ id: 'a', occurredAt: '2026-01-01T00:00:00Z' }),
      entry({ id: 'b', occurredAt: '2026-03-01T00:00:00Z' }),
      entry({ id: 'c', occurredAt: '2026-03-01T00:00:00Z' }),
    ]
    expect(newestFirst(list).map((e) => e.id)).toEqual(['c', 'b', 'a'])
    expect(list.map((e) => e.id)).toEqual(['a', 'b', 'c'])
  })
  it('counts the entries, the last 30 days, security events, exports and impersonated actions', () => {
    const list = [
      entry({ occurredAt: '2026-10-20T10:00:00Z', category: 'SECURITY', impersonatedByUserId: null }),
      entry({
        occurredAt: '2026-09-21T10:00:00Z',
        category: 'DATA_EXPORT',
        impersonatedByUserId: 'user_001',
      }),
      entry({ occurredAt: '2026-09-20T10:00:00Z', category: 'USER_ACTION', impersonatedByUserId: null }),
    ]
    expect(auditSummary(list, '2026-10-20')).toEqual({
      total: 3,
      recent: 2,
      security: 1,
      exports: 1,
      impersonated: 1,
    })
    expect(auditSummary([], '2026-10-20')).toEqual({
      total: 0,
      recent: 0,
      security: 0,
      exports: 0,
      impersonated: 0,
    })
  })
})
