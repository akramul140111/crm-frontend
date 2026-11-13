import { describe, expect, it } from 'vitest'
import { permissionKeysFor } from '@/features/team-admin/navigation/access'
import { makeStore } from '@/redux/store'
import { actorSet } from '@/redux/team-admin/actor-slice'
import {
  allowancesOf,
  attendanceReducer,
  leaveAllowancesSet,
  leaveApplied,
  leaveMarked,
  leaveRequestCancelled,
  leaveRequestDecided,
  leaveRequestEdited,
  makeInitialAttendanceState,
  type AttendanceState,
} from '@/redux/team-admin/attendance-slice'
import { actorMay } from '@/redux/team-admin/permission-guard'

const fresh = (): AttendanceState => makeInitialAttendanceState()
const run = (state: AttendanceState, ...actions: Parameters<typeof attendanceReducer>[1][]) =>
  actions.reduce((s, a) => attendanceReducer(s, a), state)
const req = (s: AttendanceState, id: string) => s.requests.find((r) => r.id === id)!
const NOW = '2026-10-21T10:00:00Z'

const apply = (over: Partial<Parameters<typeof leaveApplied>[0]> = {}) =>
  leaveApplied({
    tenantId: 'tenant_001',
    userId: 'user_012',
    leaveType: 'SICK',
    startDate: '2026-12-08',
    endDate: '2026-12-09',
    reason: 'Dentist and some rest after',
    byUserId: 'user_012',
    at: NOW,
    ...over,
  })
const decide = (over: Partial<Parameters<typeof leaveRequestDecided>[0]> = {}) =>
  leaveRequestDecided({
    id: 'leave_request_002',
    tenantId: 'tenant_001',
    decision: 'APPROVED',
    note: '',
    byUserId: 'user_010',
    at: NOW,
    ...over,
  })

describe('the sample applications', () => {
  it('have each status, and an approved one points at the leave it made', () => {
    const s = fresh()
    expect(new Set(s.requests.map((r) => r.status))).toEqual(
      new Set(['PENDING', 'APPROVED', 'DENIED', 'CANCELLED']),
    )
    for (const r of s.requests.filter((x) => x.status === 'APPROVED')) {
      const leave = s.leaves.find((l) => l.id === r.leaveId)
      expect(leave, r.id).toMatchObject({ userId: r.userId, startDate: r.startDate, endDate: r.endDate })
      expect(leave?.leaveType).toBe(r.leaveType)
    }
    for (const r of s.requests.filter((x) => x.status !== 'APPROVED')) expect(r.leaveId, r.id).toBeNull()
  })

  it('give a denial its reason and a cancellation its time', () => {
    const s = fresh()
    for (const r of s.requests.filter((x) => x.status === 'DENIED')) expect(r.decisionNote).toBeTruthy()
    for (const r of s.requests.filter((x) => x.status === 'CANCELLED')) expect(r.cancelledAt).toBeTruthy()
  })
})

describe('applying', () => {
  it('makes an application that waits, and makes no leave', () => {
    const s = run(fresh(), apply())
    expect(s.requests.at(-1)).toMatchObject({
      id: 'leave_request_012',
      status: 'PENDING',
      userId: 'user_012',
      appliedByUserId: 'user_012',
      appliedAt: NOW,
      decidedByUserId: null,
      leaveId: null,
      reason: 'Dentist and some rest after',
    })
    expect(s.leaves).toHaveLength(5)
  })

  it('trims the reason, and may be made for someone by another person', () => {
    const s = run(fresh(), apply({ reason: '   Dentist and some rest after   ', byUserId: 'user_010' }))
    expect(s.requests.at(-1)).toMatchObject({
      reason: 'Dentist and some rest after',
      appliedByUserId: 'user_010',
    })
  })

  it.each([
    ['ends before it starts', { startDate: '2026-12-09', endDate: '2026-12-08' }],
    ['has no reason', { reason: '    ' }],
    ['has too short a reason', { reason: 'Sick' }],
    ['is only a weekend', { startDate: '2026-12-12', endDate: '2026-12-13' }],
    ['is only a holiday', { startDate: '2026-11-26', endDate: '2026-11-26' }],
    [
      'overlaps leave the person already has',
      { userId: 'user_013', startDate: '2026-11-04', endDate: '2026-11-04' },
    ],
    [
      'overlaps an application of theirs that waits',
      { userId: 'user_015', startDate: '2026-11-25', endDate: '2026-11-26' },
    ],
  ] as [string, Partial<Parameters<typeof leaveApplied>[0]>][])('is refused when it %s', (_why, over) => {
    expect(run(fresh(), apply(over)).requests).toHaveLength(11)
  })

  it('may sit beside a cancelled or denied application on the same days', () => {
    // Sofia's year-end leave was denied: she can ask for other days, or the same ones again
    const s = run(fresh(), apply({ leaveType: 'VACATION', startDate: '2026-12-21', endDate: '2026-12-23' }))
    expect(s.requests).toHaveLength(12)
  })

  it('is refused when it takes more of a type than is left of the year', () => {
    // personal leave: five days a year until set otherwise. Six working days are too many, five are fine.
    const six = run(fresh(), apply({ leaveType: 'PERSONAL', startDate: '2026-12-01', endDate: '2026-12-08' }))
    expect(six.requests).toHaveLength(11)
    const five = run(
      fresh(),
      apply({ leaveType: 'PERSONAL', startDate: '2026-12-01', endDate: '2026-12-07' }),
    )
    expect(five.requests).toHaveLength(12)
  })

  it('counts leave that waits against the allowance, so two applications cannot take more than there is', () => {
    const s = run(
      fresh(),
      apply({ leaveType: 'PERSONAL', startDate: '2026-12-01', endDate: '2026-12-03' }),
      apply({ leaveType: 'PERSONAL', startDate: '2026-12-14', endDate: '2026-12-16' }),
    )
    // 3 + 3 = 6 working days of personal leave, with five allowed: the second is refused
    expect(s.requests).toHaveLength(12)
  })

  it('takes the allowance an organization set, not only the default', () => {
    const s = run(
      fresh(),
      leaveAllowancesSet({ tenantId: 'tenant_001', allowances: { VACATION: 15, SICK: 10, PERSONAL: 8 } }),
      apply({ leaveType: 'PERSONAL', startDate: '2026-12-01', endDate: '2026-12-08' }),
    )
    expect(s.requests).toHaveLength(12)
  })
})

describe('changing a waiting application', () => {
  const edit = (over: Partial<Parameters<typeof leaveRequestEdited>[0]> = {}) =>
    leaveRequestEdited({
      id: 'leave_request_001',
      tenantId: 'tenant_001',
      userId: 'user_015',
      leaveType: 'VACATION',
      startDate: '2026-11-24',
      endDate: '2026-11-25',
      reason: 'A shorter trip than planned',
      ...over,
    })

  it('changes it, and it keeps its own days out of the overlap check', () => {
    const s = run(fresh(), edit())
    expect(req(s, 'leave_request_001')).toMatchObject({
      startDate: '2026-11-24',
      endDate: '2026-11-25',
      reason: 'A shorter trip than planned',
      status: 'PENDING',
    })
    expect(
      req(run(fresh(), edit({ startDate: '2026-11-23', endDate: '2026-11-27' })), 'leave_request_001').reason,
    ).toBe('A shorter trip than planned')
  })

  it('does not change one that was decided or cancelled, one of another organization, or into leave already taken', () => {
    for (const id of ['leave_request_003', 'leave_request_004', 'leave_request_005'])
      expect(req(run(fresh(), edit({ id })), id)).toEqual(req(fresh(), id))
    expect(req(run(fresh(), edit({ tenantId: 'tenant_002' })), 'leave_request_001')).toEqual(
      req(fresh(), 'leave_request_001'),
    )
    expect(
      req(
        run(fresh(), edit({ startDate: '2026-11-04', endDate: '2026-11-04', userId: 'user_013' })),
        'leave_request_001',
      ).userId,
    ).toBe('user_015')
  })
})

describe('deciding', () => {
  it('approves one, which makes the leave', () => {
    const s = run(fresh(), decide({ note: 'Fine, thanks for the notice.' }))
    expect(req(s, 'leave_request_002')).toMatchObject({
      status: 'APPROVED',
      decidedByUserId: 'user_010',
      decidedAt: NOW,
      decisionNote: 'Fine, thanks for the notice.',
      leaveId: 'leave_006',
    })
    expect(s.leaves.at(-1)).toMatchObject({
      id: 'leave_006',
      userId: 'user_014',
      leaveType: 'PERSONAL',
      startDate: '2026-10-28',
      endDate: '2026-10-28',
      markedByUserId: 'user_010',
      markedAt: NOW,
    })
  })

  it('needs no note to approve, and leaves it empty', () => {
    expect(req(run(fresh(), decide({ note: '   ' })), 'leave_request_002').decisionNote).toBeNull()
  })

  it('denies one, with a reason, and makes no leave', () => {
    const s = run(fresh(), decide({ decision: 'DENIED', note: 'Month-end close, please move it.' }))
    expect(req(s, 'leave_request_002')).toMatchObject({
      status: 'DENIED',
      decisionNote: 'Month-end close, please move it.',
      leaveId: null,
    })
    expect(s.leaves).toHaveLength(5)
  })

  it('does not deny without a reason', () => {
    for (const note of ['', '  ', 'no'])
      expect(req(run(fresh(), decide({ decision: 'DENIED', note })), 'leave_request_002').status).toBe(
        'PENDING',
      )
  })

  it('is never done by the person it is for', () => {
    expect(req(run(fresh(), decide({ byUserId: 'user_014' })), 'leave_request_002').status).toBe('PENDING')
    expect(
      req(
        run(fresh(), decide({ byUserId: 'user_014', decision: 'DENIED', note: 'No way' })),
        'leave_request_002',
      ).status,
    ).toBe('PENDING')
  })

  it('is done once: a decided or cancelled application cannot be decided again', () => {
    for (const id of ['leave_request_003', 'leave_request_004', 'leave_request_005'])
      expect(req(run(fresh(), decide({ id, decision: 'DENIED', note: 'Too late' })), id)).toEqual(
        req(fresh(), id),
      )
    const approved = run(fresh(), decide(), decide({ decision: 'DENIED', note: 'Changed my mind' }))
    expect(req(approved, 'leave_request_002').status).toBe('APPROVED')
    expect(approved.leaves).toHaveLength(6)
  })

  it('does not decide another organization’s application', () => {
    expect(req(run(fresh(), decide({ tenantId: 'tenant_002' })), 'leave_request_002').status).toBe('PENDING')
  })

  it('refuses to approve when the days have been taken since, and when the allowance is used up', () => {
    const taken = run(
      fresh(),
      leaveMarked({
        id: null,
        tenantId: 'tenant_001',
        userId: 'user_014',
        leaveType: 'SICK',
        startDate: '2026-10-28',
        endDate: '2026-10-28',
        byUserId: 'user_010',
        at: NOW,
      }),
      decide(),
    )
    expect(req(taken, 'leave_request_002').status).toBe('PENDING')
    const none = run(
      fresh(),
      leaveAllowancesSet({ tenantId: 'tenant_001', allowances: { VACATION: 15, SICK: 10, PERSONAL: 0 } }),
      decide(),
    )
    expect(req(none, 'leave_request_002').status).toBe('PENDING')
  })
})

describe('cancelling', () => {
  const cancel = (over: Partial<Parameters<typeof leaveRequestCancelled>[0]> = {}) =>
    leaveRequestCancelled({
      id: 'leave_request_001',
      tenantId: 'tenant_001',
      byUserId: 'user_015',
      at: NOW,
      today: '2026-10-21',
      ...over,
    })

  it('cancels an application that waits', () => {
    const s = run(fresh(), cancel())
    expect(req(s, 'leave_request_001')).toMatchObject({
      status: 'CANCELLED',
      cancelledByUserId: 'user_015',
      cancelledAt: NOW,
    })
    expect(s.leaves).toHaveLength(5)
  })

  it('cancels an approved application that has not started, and takes its leave away', () => {
    const s = run(fresh(), cancel({ id: 'leave_request_004', byUserId: 'user_010' }))
    expect(req(s, 'leave_request_004')).toMatchObject({ status: 'CANCELLED', leaveId: null })
    expect(s.leaves.find((l) => l.id === 'leave_004')).toBeUndefined()
    expect(s.leaves).toHaveLength(4)
  })

  it('does not cancel an approved application that has started or ended', () => {
    for (const today of ['2026-11-03', '2026-11-04', '2026-11-06']) {
      const s = run(fresh(), cancel({ id: 'leave_request_004', today }))
      expect(req(s, 'leave_request_004').status, today).toBe('APPROVED')
      expect(s.leaves.find((l) => l.id === 'leave_004')).toBeDefined()
    }
  })

  it('does not cancel a denied or cancelled one, or one of another organization', () => {
    for (const id of ['leave_request_003', 'leave_request_005'])
      expect(req(run(fresh(), cancel({ id })), id)).toEqual(req(fresh(), id))
    expect(req(run(fresh(), cancel({ tenantId: 'tenant_002' })), 'leave_request_001').status).toBe('PENDING')
  })
})

describe('the allowances', () => {
  it('start at the defaults, and an organization sets its own without changing another’s', () => {
    expect(allowancesOf(fresh(), 'tenant_001')).toEqual({ VACATION: 15, SICK: 10, PERSONAL: 5 })
    const s = run(
      fresh(),
      leaveAllowancesSet({ tenantId: 'tenant_001', allowances: { VACATION: 20, SICK: 12, PERSONAL: 3 } }),
    )
    expect(allowancesOf(s, 'tenant_001')).toEqual({ VACATION: 20, SICK: 12, PERSONAL: 3 })
    expect(allowancesOf(s, 'tenant_002')).toEqual({ VACATION: 15, SICK: 10, PERSONAL: 5 })
  })

  it('refuses a negative or fractional number', () => {
    for (const bad of [-1, 2.5]) {
      const s = run(
        fresh(),
        leaveAllowancesSet({ tenantId: 'tenant_001', allowances: { VACATION: bad, SICK: 10, PERSONAL: 5 } }),
      )
      expect(allowancesOf(s, 'tenant_001').VACATION).toBe(15)
    }
  })

  it('may be zero', () => {
    const s = run(
      fresh(),
      leaveAllowancesSet({ tenantId: 'tenant_001', allowances: { VACATION: 0, SICK: 0, PERSONAL: 0 } }),
    )
    expect(allowancesOf(s, 'tenant_001')).toEqual({ VACATION: 0, SICK: 0, PERSONAL: 0 })
  })
})

describe('who may, in the store', () => {
  const admin = { userId: 'user_010', roleId: 'role_team_admin', tenantId: 'tenant_001' }

  it('is held by the Team Admin for every step, and the guard knows each', () => {
    const held = permissionKeysFor('role_team_admin', 'tenant_001')
    for (const key of ['attendance:create', 'attendance:update', 'attendance:approve'])
      expect(held.has(key), key).toBe(true)
    for (const type of [
      'leaveApplied',
      'leaveRequestEdited',
      'leaveRequestDecided',
      'leaveRequestCancelled',
      'leaveAllowancesSet',
    ])
      expect(actorMay(admin, `teamAdminAttendance/${type}`), type).toBe(true)
  })

  it('lets a Team Admin apply and decide, and drops both for a role that may not', () => {
    const store = makeStore()
    store.dispatch(actorSet(admin))
    store.dispatch(apply({ byUserId: 'user_010' }))
    store.dispatch(decide())
    expect(store.getState().teamAdminAttendance.requests).toHaveLength(12)
    expect(
      store.getState().teamAdminAttendance.requests.find((r) => r.id === 'leave_request_002')?.status,
    ).toBe('APPROVED')

    const other = makeStore()
    // a loan officer can clock in but may not decide leave, and an assistant may not apply for others
    other.dispatch(actorSet({ ...admin, roleId: 'role_loan_officer' }))
    other.dispatch(decide())
    expect(
      other.getState().teamAdminAttendance.requests.find((r) => r.id === 'leave_request_002')?.status,
    ).toBe('PENDING')
  })

  it('drops a change when nobody is signed in', () => {
    const store = makeStore()
    store.dispatch(apply())
    store.dispatch(
      leaveAllowancesSet({ tenantId: 'tenant_001', allowances: { VACATION: 1, SICK: 1, PERSONAL: 1 } }),
    )
    expect(store.getState().teamAdminAttendance.requests).toHaveLength(11)
    expect(store.getState().teamAdminAttendance.allowances).toEqual({})
  })
})
