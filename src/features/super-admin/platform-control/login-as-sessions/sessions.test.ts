import { describe, expect, it } from 'vitest'
import {
  LONG_SESSION_MINUTES,
  MANY_ACTIONS,
  attentionReasons,
  buildLoginAsSessions,
  formatSessionDuration,
  needsAttention,
  sessionDurationSeconds,
  sessionTimeline,
  summarizeSessions,
} from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { crmOfUser } from '@/features/super-admin/platform-control/shared/lookups'
import { impersonationSessions } from '@/mocks/modules/users-roles-permissions'
import { extraLoginAsSessions } from '@/mocks/platform-control/login-as-sessions'
import type { LoginAsSession } from '@/mocks/platform-control/types'

const built = buildLoginAsSessions()

const session = (over: Partial<LoginAsSession> = {}): LoginAsSession => ({
  id: 'test_1',
  crm: 'mortgage',
  adminUserId: 'user_001',
  targetUserId: 'user_012',
  targetTenantId: 'tenant_001',
  supportTicketId: 'support_ticket_001',
  reason: 'Testing',
  startedAt: '2026-10-14T15:00:00Z',
  endedAt: '2026-10-14T15:30:00Z',
  status: 'ENDED',
  ipAddress: '192.0.2.1',
  actionsPerformed: 3,
  endedByUserId: null,
  ...over,
})

describe('buildLoginAsSessions', () => {
  it('has every generated and every extra session, each in exactly one CRM', () => {
    const all = [...built.mortgage, ...built.realtor]
    expect(all).toHaveLength(impersonationSessions.length + extraLoginAsSessions.length)
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length)
  })

  it('keeps the two CRMs apart: every session is in the CRM of its target user', () => {
    for (const crm of ['mortgage', 'realtor'] as const) {
      for (const s of built[crm]) {
        expect(s.crm, s.id).toBe(crm)
        expect(crmOfUser(s.targetUserId), s.id).toBe(crm)
      }
    }
  })

  it('places a generated session by who it was opened for', () => {
    // impersonation_005 was for Henry Adams, a realtor at a tenant that has both CRMs.
    expect(built.realtor.some((s) => s.id === 'impersonation_005')).toBe(true)
    expect(built.mortgage.some((s) => s.id === 'impersonation_005')).toBe(false)
    expect(built.mortgage.some((s) => s.id === 'impersonation_001')).toBe(true)
  })

  it('lists the newest first', () => {
    for (const list of [built.mortgage, built.realtor]) {
      const times = list.map((s) => s.startedAt)
      expect(times).toEqual([...times].sort().reverse())
    }
  })

  it('has enough sessions in each CRM to page through, with several statuses', () => {
    for (const list of [built.mortgage, built.realtor]) {
      expect(list.length).toBeGreaterThanOrEqual(7)
      expect(new Set(list.map((s) => s.status)).size).toBeGreaterThanOrEqual(3)
    }
  })

  it('returns new lists each time, so one store cannot change another', () => {
    const a = buildLoginAsSessions()
    const b = buildLoginAsSessions()
    expect(a.mortgage).not.toBe(b.mortgage)
  })
})

describe('sessionDurationSeconds', () => {
  it('is the time between start and end', () => {
    expect(sessionDurationSeconds(session())).toBe(30 * 60)
  })

  it('runs to the sample moment for a session that is still active', () => {
    const active = session({
      status: 'ACTIVE',
      endedAt: null,
      startedAt: new Date(MOCK_NOW - 600_000).toISOString(),
    })
    expect(sessionDurationSeconds(active)).toBe(600)
    expect(formatSessionDuration(active)).toBe('10 min')
  })

  it('is never negative', () => {
    expect(sessionDurationSeconds(session({ endedAt: '2026-10-14T14:00:00Z' }))).toBe(0)
  })
})

describe('attentionReasons', () => {
  it('is empty for an ordinary session', () => {
    expect(attentionReasons(session())).toEqual([])
    expect(needsAttention(session())).toBe(false)
  })

  it('flags a session with no support ticket', () => {
    expect(attentionReasons(session({ supportTicketId: null }))).toEqual(['No support ticket is linked'])
  })

  it('flags an active session that has run for more than an hour, not a short one', () => {
    const long = session({
      status: 'ACTIVE',
      endedAt: null,
      startedAt: new Date(MOCK_NOW - (LONG_SESSION_MINUTES + 1) * 60_000).toISOString(),
    })
    const short = { ...long, startedAt: new Date(MOCK_NOW - 10 * 60_000).toISOString() }
    expect(attentionReasons(long)).toEqual([`Active for more than ${LONG_SESSION_MINUTES} minutes`])
    expect(attentionReasons(short)).toEqual([])
  })

  it('does not treat a long ended session as active for too long', () => {
    expect(
      attentionReasons(session({ startedAt: '2026-10-14T10:00:00Z', endedAt: '2026-10-14T15:00:00Z' })),
    ).toEqual([])
  })

  it('flags many actions from the threshold up', () => {
    expect(attentionReasons(session({ actionsPerformed: MANY_ACTIONS - 1 }))).toEqual([])
    expect(attentionReasons(session({ actionsPerformed: MANY_ACTIONS }))).toEqual([
      `${MANY_ACTIONS} actions were performed`,
    ])
  })

  it('flags a session an administrator ended early', () => {
    expect(attentionReasons(session({ status: 'TERMINATED', endedByUserId: 'user_001' }))).toEqual([
      'Ended early by an administrator',
    ])
  })

  it('lists every reason when there are several', () => {
    const reasons = attentionReasons(
      session({
        supportTicketId: null,
        actionsPerformed: 40,
        status: 'TERMINATED',
        endedByUserId: 'user_002',
      }),
    )
    expect(reasons).toHaveLength(3)
  })
})

describe('summarizeSessions', () => {
  it('counts each kind, with ended and terminated both as completed', () => {
    const list = [
      session({
        id: '1',
        status: 'ACTIVE',
        endedAt: null,
        startedAt: new Date(MOCK_NOW - 10 * 60_000).toISOString(),
      }),
      session({ id: '2', status: 'ENDED' }),
      session({ id: '3', status: 'TERMINATED', endedByUserId: 'user_001' }),
      session({ id: '4', status: 'EXPIRED' }),
      session({ id: '5', status: 'EXPIRED', supportTicketId: null }),
    ]
    expect(summarizeSessions(list)).toEqual({ active: 1, completed: 2, expired: 2, attention: 2 })
  })

  it('is all zeros for no sessions', () => {
    expect(summarizeSessions([])).toEqual({ active: 0, completed: 0, expired: 0, attention: 0 })
  })

  it('adds up to every session in each CRM’s sample data', () => {
    for (const list of [built.mortgage, built.realtor]) {
      const s = summarizeSessions(list)
      expect(s.active + s.completed + s.expired).toBe(list.length)
    }
  })
})

describe('sessionTimeline', () => {
  it('starts with the start and the reason, and ends with how it finished', () => {
    const entries = sessionTimeline(session({ reason: 'Fix a thing' }))
    expect(entries[0]).toMatchObject({ title: 'Login As started', detail: 'Fix a thing' })
    expect(entries[entries.length - 1].title).toBe('Login As ended')
  })

  it('says how an expired or terminated session ended', () => {
    expect(sessionTimeline(session({ status: 'EXPIRED' })).pop()?.title).toBe('Login As expired')
    expect(sessionTimeline(session({ status: 'TERMINATED' })).pop()?.title).toBe(
      'Login As ended by an administrator',
    )
  })

  it('has no end entry for a session that is still active', () => {
    const entries = sessionTimeline(session({ status: 'ACTIVE', endedAt: null }))
    expect(entries).toHaveLength(1)
  })

  it('includes the recorded actions of a generated session, in time order', () => {
    const entries = sessionTimeline(
      built.mortgage.find((s) => s.id === 'impersonation_001') as LoginAsSession,
    )
    expect(entries.length).toBeGreaterThan(2)
    expect(entries.map((e) => e.at)).toEqual([...entries.map((e) => e.at)].sort())
    expect(entries.some((e) => e.title === 'Checklist refreshed')).toBe(true)
  })
})
