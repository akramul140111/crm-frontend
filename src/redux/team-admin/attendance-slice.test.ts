import { describe, expect, it } from 'vitest'
import type { AttendanceRecord } from '@/features/team-admin/attendance/attendance-types'
import {
  attendanceMarked,
  attendanceReducer,
  breakEnded,
  breakStarted,
  clockedIn,
  clockedOut,
  correctionDecided,
  correctionRequested,
  holidayDeleted,
  holidayMarked,
  leaveDeleted,
  leaveMarked,
  makeInitialAttendanceState,
  type AttendanceState,
  type MarkFields,
} from '@/redux/team-admin/attendance-slice'

const fresh = (): AttendanceState => makeInitialAttendanceState()
const run = (state: AttendanceState, ...actions: Parameters<typeof attendanceReducer>[1][]) =>
  actions.reduce((s, a) => attendanceReducer(s, a), state)
const rec = (s: AttendanceState, id: string) => s.records.find((r) => r.id === id) as AttendanceRecord
const todayOf = (s: AttendanceState, userId: string, date: string) =>
  s.records.find((r) => r.userId === userId && r.date === date) as AttendanceRecord

const WHO = { tenantId: 'tenant_001', userId: 'user_016', roleId: 'role_loan_officer', teamId: 'team_002' }
const clockIn = (at: string, over: Partial<Parameters<typeof clockedIn>[0]> = {}) =>
  clockedIn({ ...WHO, captureMode: 'WEB_APP', remote: false, at, ...over })

describe('the sample attendance', () => {
  it('starts as the sample has it, each store with its own copy', () => {
    const s = fresh()
    expect(s.records).toHaveLength(140)
    expect(s.corrections).toHaveLength(3)
    expect(s.leaves).toHaveLength(5)
    expect(s.requests).toHaveLength(11)
    expect(s.holidays).toHaveLength(4)
    run(s, breakEnded({ id: 'attendance_028', at: '2026-10-20T16:10:00Z' }))
    expect(rec(fresh(), 'attendance_028').status).toBe('ON_BREAK')
  })
})

describe('the clock', () => {
  it('starts the day: on time, late, or remote', () => {
    const onTime = todayOf(run(fresh(), clockIn('2026-10-21T15:05:00Z')), 'user_016', '2026-10-21')
    expect(onTime).toMatchObject({
      status: 'PRESENT',
      captureMode: 'WEB_APP',
      checkInAt: '2026-10-21T15:05:00Z',
      totalWorkMinutes: null,
      id: 'attendance_141',
    })
    expect(todayOf(run(fresh(), clockIn('2026-10-21T15:10:00Z')), 'user_016', '2026-10-21').status).toBe(
      'LATE',
    )
    expect(
      todayOf(run(fresh(), clockIn('2026-10-21T15:40:00Z', { remote: true })), 'user_016', '2026-10-21')
        .status,
    ).toBe('REMOTE')
    expect(
      todayOf(
        run(fresh(), clockIn('2026-10-21T15:00:00Z', { captureMode: 'MOBILE_APP' })),
        'user_016',
        '2026-10-21',
      ).captureMode,
    ).toBe('MOBILE_APP')
  })
  it('gives a person one record a day', () => {
    const s = run(fresh(), clockIn('2026-10-21T15:00:00Z'), clockIn('2026-10-21T16:00:00Z'))
    expect(s.records).toHaveLength(141)
    expect(run(fresh(), clockIn('2026-10-20T15:00:00Z', { userId: 'user_010' })).records).toHaveLength(140)
    expect(
      run(
        fresh(),
        clockIn('2026-10-21T15:00:00Z'),
        clockIn('2026-10-21T15:00:00Z', { tenantId: 'tenant_002' }),
      ).records,
    ).toHaveLength(142)
  })
  it('takes a break and comes back, and the break is counted', () => {
    const base = run(fresh(), clockIn('2026-10-21T15:00:00Z'))
    const id = 'attendance_141'
    const on = run(base, breakStarted({ id, at: '2026-10-21T18:00:00Z' }))
    expect(rec(on, id)).toMatchObject({ status: 'ON_BREAK', breakMinutes: 0 })
    expect(rec(on, id).breaks).toEqual([{ start: '2026-10-21T18:00:00Z', end: null }])
    const back = run(on, breakEnded({ id, at: '2026-10-21T18:40:00Z' }))
    expect(rec(back, id)).toMatchObject({ status: 'BACK_FROM_BREAK', breakMinutes: 40 })
  })
  it('refuses a second break while one is going, a break end with none going, and a break before the check-in', () => {
    const base = run(
      fresh(),
      clockIn('2026-10-21T15:00:00Z'),
      breakStarted({ id: 'attendance_141', at: '2026-10-21T18:00:00Z' }),
    )
    expect(
      run(base, breakStarted({ id: 'attendance_141', at: '2026-10-21T19:00:00Z' })).records.at(-1)?.breaks,
    ).toHaveLength(1)
    expect(
      run(
        fresh(),
        clockIn('2026-10-21T15:00:00Z'),
        breakEnded({ id: 'attendance_141', at: '2026-10-21T19:00:00Z' }),
      ).records.at(-1)?.status,
    ).toBe('PRESENT')
    expect(
      run(
        fresh(),
        clockIn('2026-10-21T15:00:00Z'),
        breakStarted({ id: 'attendance_141', at: '2026-10-21T14:00:00Z' }),
      ).records.at(-1)?.breaks,
    ).toEqual([])
    expect(
      run(base, breakEnded({ id: 'attendance_141', at: '2026-10-21T17:00:00Z' })).records.at(-1)?.breaks[0]
        .end,
    ).toBeNull()
  })
  it('ends the day: the hours are worked out and the status follows them', () => {
    const day = (...a: Parameters<typeof attendanceReducer>[1][]) =>
      run(fresh(), clockIn('2026-10-21T15:00:00Z'), ...a).records.at(-1) as AttendanceRecord
    const full = day(
      breakStarted({ id: 'attendance_141', at: '2026-10-21T18:00:00Z' }),
      breakEnded({ id: 'attendance_141', at: '2026-10-21T18:30:00Z' }),
      clockedOut({ id: 'attendance_141', at: '2026-10-21T23:30:00Z' }),
    )
    expect(full).toMatchObject({
      status: 'PRESENT',
      checkOutAt: '2026-10-21T23:30:00Z',
      breakMinutes: 30,
      totalWorkMinutes: 480,
    })
    expect(day(clockedOut({ id: 'attendance_141', at: '2026-10-21T18:00:00Z' })).status).toBe('HALF_DAY')
    const lateDay = run(
      fresh(),
      clockIn('2026-10-21T15:20:00Z'),
      clockedOut({ id: 'attendance_141', at: '2026-10-21T23:30:00Z' }),
    ).records.at(-1)
    expect(lateDay?.status).toBe('LATE')
    const remote = run(
      fresh(),
      clockIn('2026-10-21T15:00:00Z', { remote: true }),
      clockedOut({ id: 'attendance_141', at: '2026-10-21T17:00:00Z' }),
    ).records.at(-1)
    expect(remote?.status).toBe('REMOTE')
  })
  it('ends a break that is still going when the day ends', () => {
    const s = run(
      fresh(),
      clockIn('2026-10-21T15:00:00Z'),
      breakStarted({ id: 'attendance_141', at: '2026-10-21T22:00:00Z' }),
      clockedOut({ id: 'attendance_141', at: '2026-10-21T22:30:00Z' }),
    )
    expect(rec(s, 'attendance_141')).toMatchObject({ breakMinutes: 30, totalWorkMinutes: 420 })
    expect(rec(s, 'attendance_141').breaks[0].end).toBe('2026-10-21T22:30:00Z')
  })
  it('ends a day only once, and not before it began', () => {
    const out = run(
      fresh(),
      clockIn('2026-10-21T15:00:00Z'),
      clockedOut({ id: 'attendance_141', at: '2026-10-21T23:00:00Z' }),
    )
    expect(
      rec(run(out, clockedOut({ id: 'attendance_141', at: '2026-10-22T01:00:00Z' })), 'attendance_141')
        .checkOutAt,
    ).toBe('2026-10-21T23:00:00Z')
    expect(
      rec(
        run(
          fresh(),
          clockIn('2026-10-21T15:00:00Z'),
          clockedOut({ id: 'attendance_141', at: '2026-10-21T14:00:00Z' }),
        ),
        'attendance_141',
      ).checkOutAt,
    ).toBeNull()
    expect(
      run(out, breakStarted({ id: 'attendance_141', at: '2026-10-21T23:30:00Z' })).records.at(-1)?.breaks,
    ).toEqual([])
  })
})

describe('marking attendance by hand', () => {
  const fields: MarkFields = {
    status: 'PRESENT',
    checkInAt: '2026-10-19T15:00:00Z',
    checkOutAt: '2026-10-19T23:00:00Z',
    breakMinutes: 30,
    remarks: ' Forgot ',
  }
  const mark = (over: Partial<Parameters<typeof attendanceMarked>[0]> = {}) =>
    attendanceMarked({
      ...WHO,
      date: '2026-10-19',
      fields,
      reason: '  Forgot to clock in  ',
      byUserId: 'user_010',
      at: '2026-10-20T17:00:00Z',
      ...over,
    })
  it('makes a record for a day that has none, entered by hand', () => {
    const s = run(fresh(), mark())
    expect(s.records.at(-1)).toMatchObject({
      captureMode: 'MANUAL',
      status: 'PRESENT',
      totalWorkMinutes: 450,
      breakMinutes: 30,
      remarks: 'Forgot',
      approverUserId: 'user_010',
      correctionId: null,
    })
    expect(s.corrections).toHaveLength(3)
  })
  it('corrects an existing day and writes the correction down as approved, with the reason', () => {
    const s = run(
      fresh(),
      mark({
        userId: 'user_012',
        roleId: 'role_loan_officer',
        date: '2026-10-19',
        fields: { ...fields, status: 'LATE', checkInAt: '2026-10-19T15:30:00Z' },
      }),
    )
    const r = s.records.find((x) => x.userId === 'user_012' && x.date === '2026-10-19') as AttendanceRecord
    expect(r).toMatchObject({ status: 'LATE', checkInAt: '2026-10-19T15:30:00Z', approverUserId: 'user_010' })
    expect(r.correctionId).toBe('attendance_correction_004')
    expect(s.corrections.at(-1)).toMatchObject({
      status: 'APPROVED',
      reason: 'Forgot to clock in',
      requestedByUserId: 'user_010',
      approverUserId: 'user_010',
      attendanceRecordId: r.id,
    })
    expect(s.corrections.at(-1)?.previousValues).toMatchObject({ status: 'PRESENT' })
    expect(s.records).toHaveLength(140)
  })
  it('refuses an entry with no reason, and does not touch another organization’s day', () => {
    expect(run(fresh(), mark({ reason: '  ' })).records).toHaveLength(140)
    const other = run(fresh(), mark({ tenantId: 'tenant_002', userId: 'user_020', date: '2026-10-19' }))
    expect(other.records.filter((r) => r.userId === 'user_020' && r.date === '2026-10-19')).toHaveLength(1)
    expect(other.records.filter((r) => r.tenantId === 'tenant_001' && r.date === '2026-10-19')).toHaveLength(
      6,
    )
  })
  it('lets a day with no times be marked leave or absent', () => {
    const s = run(
      fresh(),
      mark({
        fields: { status: 'ABSENT', checkInAt: null, checkOutAt: null, breakMinutes: 0, remarks: null },
      }),
    )
    expect(s.records.at(-1)).toMatchObject({ status: 'ABSENT', checkInAt: null, totalWorkMinutes: null })
  })
})

describe('corrections', () => {
  const ask = (over: Partial<Parameters<typeof correctionRequested>[0]> = {}) =>
    correctionRequested({
      recordId: 'attendance_021',
      tenantId: 'tenant_001',
      byUserId: 'user_012',
      approverUserId: 'user_011',
      reason: ' Clock-in failed ',
      requested: { checkInAt: '2026-10-20T15:00:00Z' },
      at: '2026-10-20T17:00:00Z',
      ...over,
    })
  it('puts the day on hold until someone decides, keeping what it was', () => {
    const s = run(fresh(), ask())
    expect(rec(s, 'attendance_021')).toMatchObject({
      status: 'MANUAL_CORRECTION_PENDING',
      correctionId: 'attendance_correction_004',
    })
    expect(s.corrections.at(-1)).toMatchObject({
      status: 'PENDING',
      reason: 'Clock-in failed',
      approverUserId: 'user_011',
      previousValues: { checkInAt: '2026-10-20T15:08:00Z' },
      requestedValues: { checkInAt: '2026-10-20T15:00:00Z' },
      statusBefore: 'PRESENT',
      decidedAt: null,
    })
  })
  it('refuses a request with no change or no reason, for a day that is not there, or a second one while one waits', () => {
    expect(run(fresh(), ask({ requested: {} })).corrections).toHaveLength(3)
    expect(run(fresh(), ask({ reason: ' ' })).corrections).toHaveLength(3)
    expect(run(fresh(), ask({ recordId: 'nope' })).corrections).toHaveLength(3)
    expect(run(fresh(), ask({ tenantId: 'tenant_002' })).corrections).toHaveLength(3)
    expect(run(fresh(), ask(), ask({ reason: 'Again' })).corrections).toHaveLength(4)
    expect(run(fresh(), ask({ recordId: 'attendance_031' })).corrections).toHaveLength(3)
  })
  it('applies an approved correction and works the day out again', () => {
    const s = run(
      fresh(),
      correctionDecided({
        id: 'attendance_correction_001',
        decision: 'APPROVED',
        byUserId: 'user_010',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    expect(rec(s, 'attendance_031')).toMatchObject({
      checkOutAt: '2026-10-14T23:50:00Z',
      totalWorkMinutes: 479,
      status: 'PRESENT',
      approverUserId: 'user_010',
    })
    expect(s.corrections[0]).toMatchObject({ status: 'APPROVED', decidedAt: '2026-10-20T17:00:00Z' })
  })
  it('gives the day the status that was asked for, if one was', () => {
    const s = run(
      fresh(),
      ask({ requested: { status: 'REMOTE' } }),
      correctionDecided({
        id: 'attendance_correction_004',
        decision: 'APPROVED',
        byUserId: 'user_011',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    expect(rec(s, 'attendance_021').status).toBe('REMOTE')
  })
  it('restores the day when a request is rejected, and leaves its times alone', () => {
    const s = run(
      fresh(),
      ask(),
      correctionDecided({
        id: 'attendance_correction_004',
        decision: 'REJECTED',
        byUserId: 'user_011',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    expect(rec(s, 'attendance_021')).toMatchObject({ status: 'PRESENT', checkInAt: '2026-10-20T15:08:00Z' })
    expect(s.corrections.at(-1)?.status).toBe('REJECTED')
    const late = run(
      fresh(),
      correctionDecided({
        id: 'attendance_correction_001',
        decision: 'REJECTED',
        byUserId: 'user_010',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    expect(rec(late, 'attendance_031').status).toBe('PRESENT')
  })
  it('does not let anyone decide their own request, or one that is already decided', () => {
    const own = run(
      fresh(),
      correctionDecided({
        id: 'attendance_correction_001',
        decision: 'APPROVED',
        byUserId: 'user_014',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    expect(own.corrections[0].status).toBe('PENDING')
    expect(rec(own, 'attendance_031').status).toBe('MANUAL_CORRECTION_PENDING')
    const done = run(
      fresh(),
      correctionDecided({
        id: 'attendance_correction_002',
        decision: 'REJECTED',
        byUserId: 'user_020',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    expect(done.corrections[1].status).toBe('APPROVED')
    expect(
      run(
        fresh(),
        correctionDecided({
          id: 'nope',
          decision: 'APPROVED',
          byUserId: 'user_010',
          at: '2026-10-20T17:00:00Z',
        }),
      ).corrections,
    ).toEqual(fresh().corrections)
  })
})

describe('leave', () => {
  const leave = (over: Partial<Parameters<typeof leaveMarked>[0]> = {}) =>
    leaveMarked({
      id: null,
      tenantId: 'tenant_001',
      userId: 'user_012',
      leaveType: 'SICK',
      startDate: '2026-10-26',
      endDate: '2026-10-27',
      byUserId: 'user_010',
      at: '2026-10-20T17:00:00Z',
      ...over,
    })
  it('marks leave for a person', () => {
    expect(run(fresh(), leave()).leaves.at(-1)).toMatchObject({
      id: 'leave_006',
      userId: 'user_012',
      leaveType: 'SICK',
      markedByUserId: 'user_010',
    })
  })
  it('refuses a leave that ends before it starts, or overlaps another of the same person', () => {
    expect(run(fresh(), leave({ startDate: '2026-10-28', endDate: '2026-10-27' })).leaves).toHaveLength(5)
    expect(
      run(fresh(), leave({ userId: 'user_013', startDate: '2026-11-05', endDate: '2026-11-06' })).leaves,
    ).toHaveLength(5)
    expect(
      run(fresh(), leave({ userId: 'user_011', startDate: '2026-11-05', endDate: '2026-11-06' })).leaves,
    ).toHaveLength(6)
  })
  it('changes a leave of the organization that nobody applied for, but not another’s', () => {
    const edited = run(
      fresh(),
      leave({
        id: 'leave_003',
        tenantId: 'tenant_004',
        userId: 'user_043',
        leaveType: 'SICK',
        startDate: '2026-10-15',
        endDate: '2026-10-16',
      }),
    )
    expect(edited.leaves.find((l) => l.id === 'leave_003')).toMatchObject({
      leaveType: 'SICK',
      endDate: '2026-10-16',
    })
    const other = run(fresh(), leave({ id: 'leave_003', userId: 'user_043', leaveType: 'VACATION' }))
    expect(other.leaves.find((l) => l.id === 'leave_003')?.leaveType).toBe('PERSONAL')
  })
  it('does not change a leave that an application made: the application says what the leave is', () => {
    const edited = run(
      fresh(),
      leave({
        id: 'leave_004',
        userId: 'user_013',
        leaveType: 'PERSONAL',
        startDate: '2026-11-03',
        endDate: '2026-11-04',
      }),
    )
    expect(edited.leaves.find((l) => l.id === 'leave_004')).toMatchObject({
      leaveType: 'VACATION',
      endDate: '2026-11-05',
    })
  })
  it('deletes a leave of the organization only, and cancels the application that made it', () => {
    const deleted = run(
      fresh(),
      leaveDeleted({
        id: 'leave_004',
        tenantId: 'tenant_001',
        byUserId: 'user_010',
        at: '2026-10-21T10:00:00Z',
      }),
    )
    expect(deleted.leaves).toHaveLength(4)
    expect(deleted.requests.find((r) => r.id === 'leave_request_004')).toMatchObject({
      status: 'CANCELLED',
      leaveId: null,
      cancelledByUserId: 'user_010',
      cancelledAt: '2026-10-21T10:00:00Z',
    })
    const other = run(fresh(), leaveDeleted({ id: 'leave_004', tenantId: 'tenant_002' }))
    expect(other.leaves).toHaveLength(5)
    expect(other.requests.find((r) => r.id === 'leave_request_004')?.status).toBe('APPROVED')
  })
})

describe('holidays', () => {
  const holiday = (over: Partial<Parameters<typeof holidayMarked>[0]> = {}) =>
    holidayMarked({
      id: null,
      tenantId: 'tenant_001',
      name: '  Christmas  ',
      date: '2026-12-25',
      byUserId: 'user_010',
      ...over,
    })
  it('marks a holiday, trimmed', () => {
    expect(run(fresh(), holiday()).holidays.at(-1)).toMatchObject({
      id: 'holiday_005',
      name: 'Christmas',
      date: '2026-12-25',
      markedByUserId: 'user_010',
    })
  })
  it('has one holiday a day, and a name', () => {
    expect(run(fresh(), holiday({ date: '2026-11-26' })).holidays).toHaveLength(4)
    expect(run(fresh(), holiday({ name: ' ' })).holidays).toHaveLength(4)
    expect(run(fresh(), holiday({ tenantId: 'tenant_002', date: '2026-12-25' })).holidays).toHaveLength(5)
  })
  it('changes and deletes the organization’s own', () => {
    const edited = run(fresh(), holiday({ id: 'holiday_002', name: 'Thanksgiving Day', date: '2026-11-26' }))
    expect(edited.holidays.find((h) => h.id === 'holiday_002')?.name).toBe('Thanksgiving Day')
    expect(
      run(fresh(), holiday({ id: 'holiday_003', name: 'Hijack', date: '2026-11-26' })).holidays.find(
        (h) => h.id === 'holiday_003',
      )?.name,
    ).toBe('Thanksgiving')
    expect(run(fresh(), holidayDeleted({ id: 'holiday_002', tenantId: 'tenant_001' })).holidays).toHaveLength(
      3,
    )
    expect(run(fresh(), holidayDeleted({ id: 'holiday_002', tenantId: 'tenant_002' })).holidays).toHaveLength(
      4,
    )
  })
})
