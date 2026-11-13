import { describe, expect, it } from 'vitest'
import {
  addDays,
  attendanceSummary,
  boardRows,
  breakMinutesOf,
  clockText,
  datesBetween,
  describeCorrection,
  didAttend,
  durationText,
  exceptionRows,
  holidaySchema,
  isLateCheckIn,
  isWeekend,
  isWorkday,
  leaveDays,
  leaveOverlaps,
  leaveSchema,
  markSchema,
  previousOf,
  requestSchema,
  requestedValues,
  statusFromTimes,
  summarizeBoard,
  wasLate,
  workMinutes,
  workedSoFar,
  type MarkInput,
} from '@/features/team-admin/attendance/attendance-model'
import type { AttendanceRecord } from '@/features/team-admin/attendance/attendance-types'
import { makeInitialAttendanceState } from '@/redux/team-admin/attendance-slice'

const state = makeInitialAttendanceState()
const mine = <T extends { tenantId: string }>(rows: T[], tenantId = 'tenant_001') =>
  rows.filter((r) => r.tenantId === tenantId)
const records = mine(state.records)
const leaves = mine(state.leaves)
const holidays = mine(state.holidays)
const USERS = ['user_010', 'user_011', 'user_012', 'user_013', 'user_014', 'user_015']
const NOW = Date.parse('2026-10-20T16:00:00Z')
const rec = (over: Partial<AttendanceRecord>): AttendanceRecord => ({
  id: 'r',
  userId: 'u',
  tenantId: 't',
  roleId: 'x',
  teamId: null,
  date: '2026-10-20',
  status: 'PRESENT',
  captureMode: 'WEB_APP',
  checkInAt: '2026-10-20T15:00:00Z',
  checkOutAt: null,
  breaks: [],
  breakMinutes: 0,
  totalWorkMinutes: null,
  remarks: null,
  correctionId: null,
  approverUserId: null,
  ...over,
})

describe('dates and times', () => {
  it('knows weekends, working days and the days between two dates', () => {
    expect(isWeekend('2026-10-17')).toBe(true)
    expect(isWeekend('2026-10-19')).toBe(false)
    expect(isWorkday('2026-11-26', holidays)).toBe(false)
    expect(isWorkday('2026-11-27', holidays)).toBe(true)
    expect(isWorkday('2026-11-28', holidays)).toBe(false)
    expect(datesBetween('2026-10-30', '2026-11-02')).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ])
    expect(datesBetween('2026-10-02', '2026-10-01')).toEqual([])
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('writes times and durations', () => {
    expect(clockText('2026-10-20T15:07:00Z')).toBe('15:07')
    expect(clockText(null)).toBe('')
    expect(durationText(0)).toBe('0m')
    expect(durationText(59)).toBe('59m')
    expect(durationText(485)).toBe('8h 05m')
    expect(durationText(null)).toBe('-')
  })
  it('calls a check-in late from ten minutes after the day starts', () => {
    expect(isLateCheckIn('2026-10-20T15:09:59Z')).toBe(false)
    expect(isLateCheckIn('2026-10-20T15:10:00Z')).toBe(true)
    expect(isLateCheckIn('2026-10-20T14:00:00Z')).toBe(false)
    expect(isLateCheckIn(null)).toBe(false)
  })
})

describe('totals', () => {
  it('adds the breaks, counting one still going only up to a moment', () => {
    const breaks = [
      { start: '2026-10-20T18:00:00Z', end: '2026-10-20T18:30:00Z' },
      { start: '2026-10-20T20:00:00Z', end: null },
    ]
    expect(breakMinutesOf(breaks)).toBe(30)
    expect(breakMinutesOf(breaks, Date.parse('2026-10-20T20:20:00Z'))).toBe(50)
    expect(breakMinutesOf([])).toBe(0)
  })
  it('works out the minutes worked, or none when a time is missing or the order is wrong', () => {
    expect(workMinutes('2026-10-20T15:00:00Z', '2026-10-20T23:00:00Z', 30)).toBe(450)
    expect(workMinutes('2026-10-20T15:00:00Z', null, 0)).toBeNull()
    expect(workMinutes(null, '2026-10-20T23:00:00Z', 0)).toBeNull()
    expect(workMinutes('2026-10-20T23:00:00Z', '2026-10-20T15:00:00Z', 0)).toBeNull()
    expect(workMinutes('2026-10-20T15:00:00Z', '2026-10-20T15:20:00Z', 90)).toBe(0)
  })
  it('counts the hours so far on an open day, breaks taken off', () => {
    const open = rec({ breaks: [{ start: '2026-10-20T15:30:00Z', end: '2026-10-20T15:45:00Z' }] })
    expect(workedSoFar(open, NOW)).toBe(45)
    expect(workedSoFar(rec({ checkInAt: null }), NOW)).toBeNull()
    expect(workedSoFar(rec({ totalWorkMinutes: 480, checkOutAt: '2026-10-20T23:00:00Z' }), NOW)).toBe(480)
  })
  it('gives a finished day its status from its times: remote stays, under four hours is half a day, late is late', () => {
    const day = { checkInAt: '2026-10-20T15:00:00Z', totalWorkMinutes: 480, status: 'PRESENT' as const }
    expect(statusFromTimes(day)).toBe('PRESENT')
    expect(statusFromTimes({ ...day, totalWorkMinutes: 239 })).toBe('HALF_DAY')
    expect(statusFromTimes({ ...day, totalWorkMinutes: 240 })).toBe('PRESENT')
    expect(statusFromTimes({ ...day, checkInAt: '2026-10-20T15:30:00Z' })).toBe('LATE')
    expect(statusFromTimes({ ...day, status: 'REMOTE', totalWorkMinutes: 100 })).toBe('REMOTE')
    expect(statusFromTimes({ ...day, totalWorkMinutes: null, checkInAt: '2026-10-20T15:30:00Z' })).toBe(
      'LATE',
    )
  })
  it('counts a late arrival who is on or back from a break as late', () => {
    expect(wasLate(rec({ status: 'LATE' }))).toBe(true)
    expect(wasLate(rec({ status: 'BACK_FROM_BREAK', checkInAt: '2026-10-20T15:30:00Z' }))).toBe(true)
    expect(wasLate(rec({ status: 'ON_BREAK' }))).toBe(false)
    expect(wasLate(rec({ status: 'REMOTE', checkInAt: '2026-10-20T15:30:00Z' }))).toBe(false)
    expect(didAttend('ABSENT')).toBe(false)
    expect(didAttend('ON_BREAK')).toBe(true)
  })
})

describe('leave', () => {
  it('counts the working days of a leave, without weekends or holidays', () => {
    expect(leaveDays({ startDate: '2026-11-03', endDate: '2026-11-05' }, holidays)).toBe(3)
    expect(leaveDays({ startDate: '2026-11-25', endDate: '2026-11-27' }, holidays)).toBe(2)
    expect(leaveDays({ startDate: '2026-11-07', endDate: '2026-11-08' }, holidays)).toBe(0)
  })
  it('finds a leave that overlaps another of the same person', () => {
    expect(leaveOverlaps(leaves, 'user_013', '2026-11-05', '2026-11-09')).toBe(true)
    expect(leaveOverlaps(leaves, 'user_013', '2026-11-06', '2026-11-09')).toBe(false)
    expect(leaveOverlaps(leaves, 'user_012', '2026-11-03', '2026-11-05')).toBe(false)
    expect(leaveOverlaps(leaves, 'user_013', '2026-11-03', '2026-11-05', 'leave_004')).toBe(false)
  })
})

describe('the day board', () => {
  const users = USERS.map((id) => ({ id }))
  it('gives each person their record, or says why they have none', () => {
    const rows = boardRows(users, '2026-10-20', records, leaves, holidays, NOW)
    expect(rows).toHaveLength(6)
    expect(rows.find((r) => r.user.id === 'user_014')).toMatchObject({ status: 'LATE' })
    expect(rows.find((r) => r.user.id === 'user_013')).toMatchObject({ status: 'ON_BREAK' })
    const none = boardRows(
      [{ id: 'user_013' }, { id: 'user_012' }],
      '2026-11-04',
      records,
      leaves,
      holidays,
      NOW,
    )
    expect(none.map((r) => r.status)).toEqual(['LEAVE', 'NOT_IN'])
    expect(boardRows(users, '2026-11-26', [], leaves, holidays, NOW)[0].status).toBe('HOLIDAY')
    expect(boardRows(users, '2026-10-17', [], [], holidays, NOW)[0].status).toBe('DAY_OFF')
    expect(boardRows([], '2026-10-20', records, leaves, holidays, NOW)).toEqual([])
  })
  it('counts who is in, late, on a break, away or not in', () => {
    const today = summarizeBoard(boardRows(users, '2026-10-20', records, leaves, holidays, NOW))
    expect(today).toEqual({ total: 6, in: 6, late: 1, remote: 0, onBreak: 1, away: 0, notIn: 0 })
    const away = summarizeBoard(boardRows(users, '2026-11-04', [], leaves, holidays, NOW))
    expect(away).toMatchObject({ in: 0, away: 1, notIn: 5 })
  })
})

describe('corrections', () => {
  it('describes what a correction changes', () => {
    const c = state.corrections.find((x) => x.id === 'attendance_correction_001')!
    expect(describeCorrection(c)).toEqual(['Check-out none → 23:50 UTC'])
    expect(
      describeCorrection({
        previousValues: { status: 'PRESENT', checkInAt: '2026-10-13T15:03:00Z' },
        requestedValues: { status: 'REMOTE', checkInAt: '2026-10-13T15:00:00Z' },
      }),
    ).toEqual(['Status Present → Remote', 'Check-in 15:03 UTC → 15:00 UTC'])
  })
  it('keeps what a record had for the fields a correction changes', () => {
    const r = rec({ status: 'LATE', checkInAt: '2026-10-20T15:30:00Z' })
    expect(previousOf(r, { checkInAt: '2026-10-20T15:00:00Z' })).toEqual({
      checkInAt: '2026-10-20T15:30:00Z',
    })
    expect(previousOf(r, { status: 'PRESENT', checkOutAt: '2026-10-20T23:00:00Z' })).toEqual({
      status: 'LATE',
      checkOutAt: null,
    })
  })
})

describe('the attendance summary', () => {
  it('counts each person’s days over a range, leaving out weekends and days after today', () => {
    const rows = attendanceSummary(USERS, '2026-10-12', '2026-10-25', records, leaves, holidays, '2026-10-20')
    const grace = rows.find((r) => r.userId === 'user_014')!
    expect(grace).toMatchObject({ workdays: 7, present: 5, late: 2, absent: 0, leave: 0, rate: 100 })
    const emily = rows.find((r) => r.userId === 'user_010')!
    expect(emily).toMatchObject({ workdays: 7, present: 7, late: 0 })
    expect(emily.hours).toBeGreaterThan(40)
    expect(emily.averageHours).toBeGreaterThan(8)
  })
  it('counts a working day with no record as absent, a leave day as leave and a holiday as neither', () => {
    const rows = attendanceSummary(
      ['user_013', 'user_012'],
      '2026-11-02',
      '2026-11-27',
      [],
      leaves,
      holidays,
      '2026-11-30',
    )
    const liam = rows.find((r) => r.userId === 'user_013')!
    expect(liam).toMatchObject({ leave: 3, holidays: 1, absent: 16, workdays: 16, rate: 0 })
    expect(rows.find((r) => r.userId === 'user_012')).toMatchObject({ leave: 0, holidays: 1, absent: 19 })
  })
  it('does not count today as absent before the person has clocked in, and has no rate when nothing was expected', () => {
    const rows = attendanceSummary(['user_012'], '2026-10-20', '2026-10-20', [], [], [], '2026-10-20')
    expect(rows[0]).toMatchObject({ workdays: 0, absent: 0, rate: null, averageHours: null })
    expect(
      attendanceSummary([], '2026-10-12', '2026-10-20', records, leaves, holidays, '2026-10-20'),
    ).toEqual([])
    expect(
      attendanceSummary(['user_010'], '2026-10-20', '2026-10-12', records, leaves, holidays, '2026-10-20')[0]
        .workdays,
    ).toBe(0)
  })
  it('counts a half day, a remote day and a recorded absence', () => {
    const rows = attendanceSummary(
      ['u'],
      '2026-10-12',
      '2026-10-14',
      [
        rec({ userId: 'u', date: '2026-10-12', status: 'HALF_DAY', totalWorkMinutes: 200 }),
        rec({ userId: 'u', date: '2026-10-13', status: 'REMOTE', totalWorkMinutes: 480 }),
        rec({ userId: 'u', date: '2026-10-14', status: 'ABSENT', checkInAt: null }),
      ],
      [],
      [],
      '2026-10-20',
    )
    expect(rows[0]).toMatchObject({
      workdays: 3,
      halfDays: 1,
      remote: 1,
      absent: 1,
      rate: 67,
      hours: 11.33,
      averageHours: 5.67,
    })
  })
})

describe('the exception report', () => {
  it('lists late arrivals, corrections waiting and days never checked out of, newest first', () => {
    const rows = exceptionRows(USERS, '2026-10-12', '2026-10-20', records, leaves, holidays, '2026-10-20')
    expect(rows.map((r) => [r.date, r.userId, r.kind])).toEqual([
      ['2026-10-20', 'user_014', 'LATE'],
      ['2026-10-14', 'user_014', 'PENDING_CORRECTION'],
      ['2026-10-14', 'user_014', 'MISSING_CHECKOUT'],
      ['2026-10-13', 'user_014', 'LATE'],
    ])
  })
  it('lists a past working day with no record, but not leave, a holiday, a weekend or today', () => {
    const rows = exceptionRows(['user_013'], '2026-10-30', '2026-11-27', [], leaves, holidays, '2026-11-10')
    const days = rows.map((r) => r.date)
    expect(days).toContain('2026-11-02')
    expect(days).not.toContain('2026-11-04')
    expect(days).not.toContain('2026-11-07')
    expect(days).not.toContain('2026-11-10')
    expect(days).not.toContain('2026-11-26')
    expect(rows.every((r) => r.kind === 'NO_RECORD')).toBe(true)
  })
  it('lists an absence and a half day', () => {
    const rows = exceptionRows(
      ['u'],
      '2026-10-12',
      '2026-10-13',
      [
        rec({ id: 'a', userId: 'u', date: '2026-10-12', status: 'ABSENT', checkInAt: null }),
        rec({
          id: 'b',
          userId: 'u',
          date: '2026-10-13',
          status: 'HALF_DAY',
          totalWorkMinutes: 200,
          checkOutAt: '2026-10-13T19:00:00Z',
        }),
      ],
      [],
      [],
      '2026-10-20',
    )
    expect(rows.map((r) => r.kind)).toEqual(['HALF_DAY', 'ABSENT'])
    expect(rows[0].detail).toBe('Worked 3h 20m')
  })
})

describe('the forms', () => {
  const mark = (over: Partial<MarkInput> = {}): MarkInput => ({
    userId: 'user_012',
    date: '2026-10-19',
    status: 'PRESENT',
    checkIn: '15:00',
    checkOut: '23:00',
    breakMinutes: '30',
    remarks: '',
    reason: 'Forgot to clock in',
    ...over,
  })
  const issues = (r: {
    success: boolean
    error?: { issues: Array<{ path: PropertyKey[]; message: string }> }
  }) => (r.success ? [] : (r.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`))

  it('accepts a day entered by hand', () => {
    expect(issues(markSchema.safeParse(mark()))).toEqual([])
    expect(
      issues(markSchema.safeParse(mark({ status: 'LEAVE', checkIn: '', checkOut: '', breakMinutes: '' }))),
    ).toEqual([])
  })
  it('needs the person, a reason and, for a day at work, a check-in', () => {
    expect(issues(markSchema.safeParse(mark({ userId: '' })))).toContain('userId: Choose the person')
    expect(issues(markSchema.safeParse(mark({ reason: '  ' })))).toContain(
      'reason: Say why you are changing it',
    )
    expect(issues(markSchema.safeParse(mark({ checkIn: '', checkOut: '' })))).toContain(
      'checkIn: Enter the check-in time',
    )
    expect(issues(markSchema.safeParse(mark({ status: 'ABSENT', checkIn: '', checkOut: '' })))).toEqual([])
    expect(
      issues(markSchema.safeParse(mark({ checkIn: '', checkOut: '23:00', status: 'ABSENT' }))),
    ).toContain('checkIn: Enter the check-in time too')
  })
  it('checks the times, and that the breaks fit in the day', () => {
    expect(issues(markSchema.safeParse(mark({ checkIn: '25:00' })))).toContain('checkIn: Use the form 15:00')
    expect(issues(markSchema.safeParse(mark({ checkOut: '14:00' })))).toContain(
      'checkOut: Check-out must be after check-in',
    )
    expect(issues(markSchema.safeParse(mark({ checkOut: '15:00' })))).toContain(
      'checkOut: Check-out must be after check-in',
    )
    expect(issues(markSchema.safeParse(mark({ breakMinutes: '480' })))).toContain(
      'breakMinutes: The breaks are longer than the day',
    )
    expect(issues(markSchema.safeParse(mark({ breakMinutes: '-5' })))).toContain(
      'breakMinutes: Use whole minutes, 0 to 480',
    )
    expect(issues(markSchema.safeParse(mark({ breakMinutes: '600' })))).toContain(
      'breakMinutes: Use whole minutes, 0 to 480',
    )
  })

  it('needs a reason and one thing to change for a correction request, and keeps only what was filled in', () => {
    expect(issues(requestSchema.safeParse({ status: '', checkIn: '', checkOut: '', reason: 'x' }))).toContain(
      'status: Change at least one thing',
    )
    expect(
      issues(requestSchema.safeParse({ status: '', checkIn: '', checkOut: '23:50', reason: ' ' })),
    ).toContain('reason: Say why you need the correction')
    const ok = requestSchema.parse({ status: 'REMOTE', checkIn: '', checkOut: '23:50', reason: 'Forgot' })
    expect(requestedValues('2026-10-14', ok)).toEqual({
      status: 'REMOTE',
      checkOutAt: '2026-10-14T23:50:00Z',
    })
  })

  it('checks a leave: a person, and the last day not before the first', () => {
    expect(
      issues(
        leaveSchema.safeParse({
          userId: 'u',
          leaveType: 'SICK',
          startDate: '2026-11-05',
          endDate: '2026-11-03',
        }),
      ),
    ).toContain('endDate: The last day cannot be before the first')
    expect(
      issues(
        leaveSchema.safeParse({
          userId: '',
          leaveType: 'SICK',
          startDate: '2026-11-05',
          endDate: '2026-11-05',
        }),
      ),
    ).toContain('userId: Choose the person')
    expect(
      issues(
        leaveSchema.safeParse({
          userId: 'u',
          leaveType: 'OTHER',
          startDate: '2026-11-05',
          endDate: '2026-11-05',
        }),
      ).length,
    ).toBeGreaterThan(0)
    expect(
      issues(
        leaveSchema.safeParse({
          userId: 'u',
          leaveType: 'SICK',
          startDate: '2026-11-05',
          endDate: '2026-11-05',
        }),
      ),
    ).toEqual([])
  })
  it('checks a holiday: a name and a day', () => {
    expect(issues(holidaySchema.safeParse({ name: ' ', date: '2026-12-25' }))).toContain(
      'name: Name the holiday',
    )
    expect(issues(holidaySchema.safeParse({ name: 'Christmas', date: '25/12' }))).toContain(
      'date: Choose the day',
    )
    expect(issues(holidaySchema.safeParse({ name: 'Christmas', date: '2026-12-25' }))).toEqual([])
  })
})
