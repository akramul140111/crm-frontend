import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ALLOWANCES,
  allowanceDefaults,
  allowanceSchema,
  applicationProblem,
  applicationSchema,
  approveSchema,
  balanceOf,
  canCancel,
  canDecide,
  canEdit,
  countByStatus,
  daysInYear,
  denySchema,
  leaveApplications,
  leaveTimeline,
  type ApplicationInput,
  type LeaveApplication,
} from '@/features/team-admin/attendance/leave-model'
import { makeInitialAttendanceState } from '@/redux/team-admin/attendance-slice'

const sample = makeInitialAttendanceState()
const of = (tenantId: string) => ({
  requests: sample.requests.filter((r) => r.tenantId === tenantId),
  leaves: sample.leaves.filter((l) => l.tenantId === tenantId),
  holidays: sample.holidays.filter((h) => h.tenantId === tenantId),
})
const { requests, leaves, holidays } = of('tenant_001')
const apps = leaveApplications(requests, leaves, holidays)
const app = (id: string) => apps.find((a) => a.id === id) as LeaveApplication

describe('the list of applications', () => {
  it('has every request, newest first, with the working days of each', () => {
    expect(apps).toHaveLength(requests.length)
    expect(apps.map((a) => a.appliedAt)).toEqual([...apps.map((a) => a.appliedAt)].sort().reverse())
    // 2026-11-26 is a holiday of the organization, so that week is four working days, and five where it is not
    expect(app('leave_request_001')).toMatchObject({
      source: 'REQUEST',
      status: 'PENDING',
      days: 4,
      reason: 'Family trip over the Thanksgiving week',
    })
    expect(leaveApplications([requests[0]], [], [])[0].days).toBe(5)
  })

  it('shows leave nobody applied for as an approved application marked by HR', () => {
    const t4 = of('tenant_004')
    const list = leaveApplications(t4.requests, t4.leaves, t4.holidays)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      id: 'leave_003',
      source: 'MARKED',
      status: 'APPROVED',
      reason: null,
      decidedByUserId: list[0].appliedByUserId,
      leaveId: 'leave_003',
    })
  })

  it('does not list a leave twice: the one an application made is that application', () => {
    expect(apps.filter((a) => a.leaveId === 'leave_004')).toHaveLength(1)
    expect(app('leave_request_004').source).toBe('REQUEST')
    expect(apps.some((a) => a.id === 'leave_004')).toBe(false)
  })

  it('counts the applications in each status', () => {
    expect(countByStatus(apps)).toEqual({ ALL: 5, PENDING: 2, APPROVED: 1, DENIED: 1, CANCELLED: 1 })
    expect(countByStatus([])).toEqual({ ALL: 0, PENDING: 0, APPROVED: 0, DENIED: 0, CANCELLED: 0 })
  })
})

describe('what happened to an application', () => {
  it('tells a waiting one in one step', () => {
    expect(leaveTimeline(app('leave_request_001')).map((e) => e.label)).toEqual(['Applied'])
  })

  it('tells an approved one and a denied one with who decided, when and what they said', () => {
    const approved = leaveTimeline(app('leave_request_004'))
    expect(approved.map((e) => e.label)).toEqual(['Applied', 'Approved'])
    expect(approved[1]).toMatchObject({ userId: 'user_011', tone: 'success', note: 'Enjoy the trip.' })
    const denied = leaveTimeline(app('leave_request_003'))
    expect(denied.map((e) => e.label)).toEqual(['Applied', 'Denied'])
    expect(denied[1]).toMatchObject({ userId: 'user_010', tone: 'danger' })
    expect(denied[1].note).toMatch(/January 5/)
  })

  it('tells a cancelled one, and a cancelled approved one keeps its approval', () => {
    expect(leaveTimeline(app('leave_request_005')).map((e) => e.label)).toEqual(['Applied', 'Cancelled'])
    const was = {
      ...app('leave_request_004'),
      status: 'CANCELLED' as const,
      cancelledAt: '2026-10-25T10:00:00Z',
      cancelledByUserId: 'user_010',
    }
    expect(leaveTimeline(was).map((e) => e.label)).toEqual(['Applied', 'Approved', 'Cancelled'])
  })

  it('tells leave that was marked as marked, not applied for', () => {
    const t4 = of('tenant_004')
    const [marked] = leaveApplications(t4.requests, t4.leaves, t4.holidays)
    expect(leaveTimeline(marked).map((e) => e.label)).toEqual(['Marked as leave'])
  })
})

describe('the days of a year', () => {
  it('counts only working days, and a leave across New Year counts in both years', () => {
    const across = { startDate: '2026-12-28', endDate: '2027-01-05' }
    expect(daysInYear(across, 2026, [])).toBe(4)
    expect(daysInYear(across, 2027, [])).toBe(3)
    expect(daysInYear(across, 2027, [{ date: '2027-01-01' }])).toBe(2)
    expect(daysInYear(across, 2025, [])).toBe(0)
  })
})

describe('the balances', () => {
  it('use approved leave, hold back what waits, and leave the rest', () => {
    const rows = balanceOf(apps, holidays, 'user_013', 2026, DEFAULT_ALLOWANCES)
    expect(rows.find((r) => r.leaveType === 'VACATION')).toEqual({
      leaveType: 'VACATION',
      allowance: 15,
      used: 3,
      pending: 0,
      left: 12,
    })
    const noah = balanceOf(apps, holidays, 'user_015', 2026, DEFAULT_ALLOWANCES)
    expect(noah.find((r) => r.leaveType === 'VACATION')).toMatchObject({ used: 0, pending: 4, left: 11 })
  })

  it('count neither denied nor cancelled leave', () => {
    const sofia = balanceOf(apps, holidays, 'user_012', 2026, DEFAULT_ALLOWANCES)
    expect(sofia.every((r) => r.used === 0 && r.pending === 0)).toBe(true)
    const jordan = balanceOf(apps, holidays, 'user_011', 2026, DEFAULT_ALLOWANCES)
    expect(jordan.every((r) => r.used === 0 && r.pending === 0)).toBe(true)
  })

  it('are for one year and one person, with every type listed', () => {
    const rows = balanceOf(apps, holidays, 'user_013', 2027, DEFAULT_ALLOWANCES)
    expect(rows.map((r) => r.leaveType)).toEqual(['SICK', 'PERSONAL', 'VACATION'])
    expect(rows.every((r) => r.used === 0)).toBe(true)
  })

  it('leave an application out of its own count, so it can be changed', () => {
    const rows = balanceOf(apps, holidays, 'user_015', 2026, DEFAULT_ALLOWANCES, 'leave_request_001')
    expect(rows.find((r) => r.leaveType === 'VACATION')).toMatchObject({ pending: 0, left: 15 })
  })

  it('can go below zero when leave was marked past an allowance that was cut', () => {
    const rows = balanceOf(apps, holidays, 'user_013', 2026, { ...DEFAULT_ALLOWANCES, VACATION: 1 })
    expect(rows.find((r) => r.leaveType === 'VACATION')?.left).toBe(-2)
  })
})

describe('what may be asked for', () => {
  const ask = (over: Partial<Parameters<typeof applicationProblem>[0]> = {}) =>
    applicationProblem({
      userId: 'user_012',
      leaveType: 'SICK',
      startDate: '2026-12-08',
      endDate: '2026-12-09',
      apps,
      leaves,
      holidays,
      allowances: DEFAULT_ALLOWANCES,
      ...over,
    })

  it('is fine when there is room', () => {
    expect(ask()).toBeNull()
  })

  it('says when there is no working day in it', () => {
    expect(ask({ startDate: '2026-12-12', endDate: '2026-12-13' })).toMatch(/no working day/)
    expect(ask({ startDate: '2026-11-26', endDate: '2026-11-26' })).toMatch(/no working day/)
  })

  it('says when the person already has leave on those days, or an application waiting', () => {
    expect(ask({ userId: 'user_013', startDate: '2026-11-05', endDate: '2026-11-06' })).toMatch(
      /already has leave/,
    )
    expect(ask({ userId: 'user_015', startDate: '2026-11-27', endDate: '2026-11-27' })).toMatch(
      /application waiting/,
    )
    expect(ask({ userId: 'user_011', startDate: '2026-11-05', endDate: '2026-11-06' })).toBeNull()
  })

  it('does not count the application being changed against itself', () => {
    expect(
      ask({
        userId: 'user_015',
        startDate: '2026-11-24',
        endDate: '2026-11-25',
        exceptId: 'leave_request_001',
      }),
    ).toBeNull()
    expect(
      ask({
        userId: 'user_013',
        startDate: '2026-11-03',
        endDate: '2026-11-05',
        exceptId: 'leave_request_004',
      }),
    ).toBeNull()
  })

  it('says how much is left when it takes more than the year allows', () => {
    const message = ask({ leaveType: 'PERSONAL', startDate: '2026-12-01', endDate: '2026-12-08' })
    expect(message).toBe('Not enough personal leave left in 2026: 5 working days left, and this takes 6.')
    expect(ask({ leaveType: 'PERSONAL', startDate: '2026-12-01', endDate: '2026-12-07' })).toBeNull()
    expect(
      ask({
        userId: 'user_015',
        leaveType: 'VACATION',
        startDate: '2026-12-01',
        endDate: '2026-12-11',
        allowances: { ...DEFAULT_ALLOWANCES, VACATION: 4 },
      }),
    ).toMatch(/Not enough vacation leave left in 2026: 0 working days left/)
  })

  it('says one day, not one days', () => {
    // Liam has used three of four vacation days, so one is left
    expect(
      ask({
        userId: 'user_013',
        leaveType: 'VACATION',
        startDate: '2026-12-01',
        endDate: '2026-12-08',
        allowances: { ...DEFAULT_ALLOWANCES, VACATION: 4 },
      }),
    ).toBe('Not enough vacation leave left in 2026: 1 working day left, and this takes 6.')
    expect(
      ask({
        leaveType: 'SICK',
        startDate: '2026-12-01',
        endDate: '2026-12-03',
        allowances: { ...DEFAULT_ALLOWANCES, SICK: 2 },
      }),
    ).toBe('Not enough sick leave left in 2026: 2 working days left, and this takes 3.')
  })

  it('checks each year a leave across New Year falls in', () => {
    // 29 to 31 December are three working days of 2026, and 1 and 4 January are two of 2027 (1 January is not a holiday here)
    const across = {
      userId: 'user_012',
      leaveType: 'VACATION' as const,
      startDate: '2026-12-29',
      endDate: '2027-01-04',
    }
    expect(ask({ ...across, allowances: { ...DEFAULT_ALLOWANCES, VACATION: 2 } })).toMatch(
      /in 2026: 2 working days left, and this takes 3/,
    )
    expect(ask({ ...across, allowances: { ...DEFAULT_ALLOWANCES, VACATION: 3 } })).toBeNull()
  })
})

describe('who may do what to an application', () => {
  it('lets only an application that waits be changed', () => {
    expect(canEdit(app('leave_request_001'))).toBe(true)
    for (const id of ['leave_request_003', 'leave_request_004', 'leave_request_005'])
      expect(canEdit(app(id)), id).toBe(false)
    expect(canEdit({ source: 'MARKED', status: 'APPROVED' })).toBe(false)
  })

  it('lets only an application that waits be decided, and never by the person it is for', () => {
    expect(canDecide(app('leave_request_001'), 'user_010')).toBe(true)
    expect(canDecide(app('leave_request_001'), 'user_015')).toBe(false)
    expect(canDecide(app('leave_request_004'), 'user_010')).toBe(false)
    expect(canDecide({ source: 'MARKED', status: 'PENDING', userId: 'user_012' }, 'user_010')).toBe(false)
  })

  it('lets an application that waits, or an approved one that has not started, be cancelled', () => {
    expect(canCancel(app('leave_request_001'), '2026-10-21')).toBe(true)
    expect(canCancel(app('leave_request_004'), '2026-10-21')).toBe(true)
    expect(canCancel(app('leave_request_004'), '2026-11-03')).toBe(false)
    expect(canCancel(app('leave_request_004'), '2026-11-09')).toBe(false)
    expect(canCancel(app('leave_request_003'), '2026-10-21')).toBe(false)
    expect(canCancel(app('leave_request_005'), '2026-10-21')).toBe(false)
    expect(canCancel({ source: 'MARKED', status: 'APPROVED', startDate: '2027-01-01' }, '2026-10-21')).toBe(
      false,
    )
  })
})

describe('the forms', () => {
  const valid: ApplicationInput = {
    userId: 'user_012',
    leaveType: 'VACATION',
    startDate: '2026-12-01',
    endDate: '2026-12-03',
    reason: 'Visiting family',
  }
  const messages = (patch: Partial<ApplicationInput>) => {
    const r = applicationSchema.safeParse({ ...valid, ...patch })
    return r.success ? [] : r.error.issues.map((i) => i.message)
  }

  it('takes a complete application, and one day', () => {
    expect(messages({})).toEqual([])
    expect(messages({ endDate: '2026-12-01' })).toEqual([])
  })

  it.each([
    [{ userId: '' }, 'Choose the person'],
    [{ startDate: '' }, 'Choose the first day'],
    [{ endDate: '2026-02-30' }, 'Choose the last day'],
    [{ endDate: '2026-11-30' }, 'The last day cannot be before the first'],
    [{ reason: '' }, 'Say why, in at least 5 characters'],
    [{ reason: 'Trip' }, 'Say why, in at least 5 characters'],
    [{ reason: 'x'.repeat(301) }, 'Use 300 characters or fewer'],
  ] as [Partial<ApplicationInput>, string][])('refuses %o', (patch, message) => {
    expect(messages(patch)).toContain(message)
  })

  it('needs a reason to deny, and not to approve', () => {
    expect(approveSchema.safeParse({ note: '' }).success).toBe(true)
    expect(denySchema.safeParse({ note: '' }).success).toBe(false)
    expect(denySchema.safeParse({ note: 'no' }).success).toBe(false)
    expect(denySchema.safeParse({ note: 'Peak season' }).success).toBe(true)
    expect(denySchema.safeParse({ note: 'x'.repeat(301) }).success).toBe(false)
  })

  it('takes whole days from 0 to 60 for each allowance', () => {
    const ok = { VACATION: '15', SICK: '10', PERSONAL: '0' }
    expect(allowanceSchema.safeParse(ok).success).toBe(true)
    expect(allowanceSchema.safeParse({ ...ok, VACATION: '60' }).success).toBe(true)
    for (const bad of ['', '61', '-1', '2.5', 'ten'])
      expect(allowanceSchema.safeParse({ ...ok, SICK: bad }).success, bad).toBe(false)
    expect(allowanceDefaults(DEFAULT_ALLOWANCES)).toEqual({ VACATION: '15', SICK: '10', PERSONAL: '5' })
  })
})
