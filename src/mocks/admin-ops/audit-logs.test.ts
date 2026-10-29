import { describe, expect, it } from 'vitest'
import { aiEventRows } from '@/mocks/admin-ops/ai'
import { LOG_SOURCES, logRows } from '@/mocks/admin-ops/audit-logs'
import { auditRows } from '@/mocks/admin-ops/compliance'
import { dncReleaseRequests } from '@/mocks/modules/compliance'

const of = (source: (typeof LOG_SOURCES)[number]) => logRows.filter((r) => r.source === source)

describe('the unified audit logs', () => {
  it('holds every record of every source, once', () => {
    const decided = dncReleaseRequests.filter((r) => r.reviewedAt).length
    expect(of('ACTION')).toHaveLength(auditRows.length)
    expect(of('AI')).toHaveLength(aiEventRows.length)
    expect(of('COMPLIANCE')).toHaveLength(dncReleaseRequests.length + decided)
    expect(logRows).toHaveLength(auditRows.length + aiEventRows.length + dncReleaseRequests.length + decided)
    expect(new Set(logRows.map((r) => r.id)).size).toBe(logRows.length)
  })

  it('is newest first', () => {
    for (let i = 1; i < logRows.length; i += 1)
      expect(Date.parse(logRows[i - 1].at)).toBeGreaterThanOrEqual(Date.parse(logRows[i].at))
  })

  it('gives every log the fields the page shows', () => {
    for (const r of logRows) {
      expect(r.actor, r.id).not.toBe('')
      expect(r.summary, r.id).not.toBe('')
      expect(r.target, r.id).not.toBe('')
      expect(['INFO', 'NOTICE', 'WARNING']).toContain(r.severity)
      expect(['SUCCESS', 'FAILURE']).toContain(r.result)
      expect(Number.isNaN(Date.parse(r.at)), r.id).toBe(false)
    }
  })

  it('keeps the before and after values of an action, and none for the other sources', () => {
    expect(of('ACTION').some((r) => r.changes.length > 0)).toBe(true)
    for (const r of [...of('AI'), ...of('COMPLIANCE')]) expect(r.changes).toEqual([])
  })

  it('names a compliance decision after what was decided, and the request before it', () => {
    const rows = of('COMPLIANCE')
    for (const request of dncReleaseRequests) {
      const requested = rows.find((r) => r.id === `${request.id}_requested`)
      expect(requested?.action).toBe('DNC_RELEASE_REQUESTED')
      if (request.reviewedAt) {
        const decided = rows.find((r) => r.id === `${request.id}_decided`)
        expect(decided?.action).toBe(
          request.status === 'APPROVED' ? 'DNC_RELEASE_APPROVED' : 'DNC_RELEASE_REJECTED',
        )
        expect(Date.parse(decided!.at)).toBeGreaterThanOrEqual(Date.parse(requested!.at))
      }
    }
  })

  it('marks a blocked AI event as a failed warning', () => {
    const blocked = of('AI').filter((r) => r.result === 'FAILURE')
    for (const r of blocked) expect(r.severity).toBe('WARNING')
  })
})
