import { describe, expect, it } from 'vitest'
import {
  breakSecondsOf,
  clockHms,
  currentBreakSeconds,
  workedSeconds,
  workedSoFar,
} from '@/features/team-admin/attendance/attendance-model'

const T = (hhmmss: string) => Date.parse(`2026-10-20T${hhmmss}Z`)
const open = (over: Partial<Parameters<typeof workedSeconds>[0]> = {}) => ({
  checkInAt: '2026-10-20T15:00:00Z',
  checkOutAt: null,
  breaks: [],
  totalWorkMinutes: null,
  ...over,
})

describe('clockHms', () => {
  it('writes hours, minutes and seconds with two digits each', () => {
    expect(clockHms(0)).toBe('00:00:00')
    expect(clockHms(9)).toBe('00:00:09')
    expect(clockHms(75)).toBe('00:01:15')
    expect(clockHms(3600)).toBe('01:00:00')
    expect(clockHms(7 * 3600 + 42 * 60 + 15)).toBe('07:42:15')
  })

  it('goes past a day without wrapping, and drops a fraction of a second', () => {
    expect(clockHms(100 * 3600)).toBe('100:00:00')
    expect(clockHms(59.9)).toBe('00:00:59')
  })

  it('is never negative and never NaN', () => {
    expect(clockHms(-5)).toBe('00:00:00')
    expect(clockHms(Number.NaN)).toBe('00:00:00')
    expect(clockHms(Number.POSITIVE_INFINITY)).toBe('00:00:00')
  })
})

describe('the breaks in seconds', () => {
  it('adds the breaks that have ended', () => {
    expect(
      breakSecondsOf(
        [
          { start: '2026-10-20T16:00:00Z', end: '2026-10-20T16:15:00Z' },
          { start: '2026-10-20T18:00:00Z', end: '2026-10-20T18:00:30Z' },
        ],
        T('20:00:00'),
      ),
    ).toBe(15 * 60 + 30)
  })

  it('counts a break that is still going up to now', () => {
    expect(breakSecondsOf([{ start: '2026-10-20T16:00:00Z', end: null }], T('16:12:40'))).toBe(12 * 60 + 40)
  })

  it('is zero without a break, and never negative for a break that starts in the future', () => {
    expect(breakSecondsOf([], T('16:00:00'))).toBe(0)
    expect(breakSecondsOf([{ start: '2026-10-20T17:00:00Z', end: null }], T('16:00:00'))).toBe(0)
  })

  it('tells how long the break that is going has gone, and nothing when none is', () => {
    const breaks = [
      { start: '2026-10-20T16:00:00Z', end: '2026-10-20T16:15:00Z' },
      { start: '2026-10-20T17:00:00Z', end: null },
    ]
    expect(currentBreakSeconds(breaks, T('17:00:42'))).toBe(42)
    expect(currentBreakSeconds(breaks.slice(0, 1), T('17:00:42'))).toBeNull()
    expect(currentBreakSeconds([], T('17:00:42'))).toBeNull()
    expect(currentBreakSeconds([{ start: '2026-10-20T18:00:00Z', end: null }], T('17:00:00'))).toBe(0)
  })
})

describe('the seconds worked', () => {
  it('counts from check-in to now while the day is open', () => {
    expect(workedSeconds(open(), T('15:00:00'))).toBe(0)
    expect(workedSeconds(open(), T('15:00:07'))).toBe(7)
    expect(workedSeconds(open(), T('17:30:00'))).toBe(2.5 * 3600)
  })

  it('takes the breaks that ended off', () => {
    // two hours since check-in, less a break of half an hour
    const record = open({ breaks: [{ start: '2026-10-20T16:00:00Z', end: '2026-10-20T16:30:00Z' }] })
    expect(workedSeconds(record, T('17:00:00'))).toBe(2 * 3600 - 30 * 60)
  })

  it('stops counting while a break is going, and starts again when it ends', () => {
    const onBreak = open({ breaks: [{ start: '2026-10-20T16:00:00Z', end: null }] })
    expect(workedSeconds(onBreak, T('16:00:00'))).toBe(3600)
    expect(workedSeconds(onBreak, T('16:30:00'))).toBe(3600)
    expect(workedSeconds(onBreak, T('18:00:00'))).toBe(3600)
    const back = open({ breaks: [{ start: '2026-10-20T16:00:00Z', end: '2026-10-20T16:30:00Z' }] })
    expect(workedSeconds(back, T('16:30:00'))).toBe(3600)
    expect(workedSeconds(back, T('16:31:00'))).toBe(3660)
  })

  it('is the recorded total once the day is finished, whatever time it is now', () => {
    const done = open({ checkOutAt: '2026-10-20T23:00:00Z', totalWorkMinutes: 470 })
    expect(workedSeconds(done, T('23:30:00'))).toBe(470 * 60)
    expect(workedSeconds(done, T('15:00:00'))).toBe(470 * 60)
  })

  it('runs to the check-out of a finished day that has no recorded total', () => {
    const done = open({ checkOutAt: '2026-10-20T17:00:00Z' })
    expect(workedSeconds(done, T('23:59:59'))).toBe(2 * 3600)
  })

  it('is null before a check-in, and never negative when now is before it', () => {
    expect(workedSeconds(open({ checkInAt: null }), T('16:00:00'))).toBeNull()
    expect(workedSeconds(open(), T('14:00:00'))).toBe(0)
  })

  it('agrees with the minutes the board shows, to the minute', () => {
    // 15:00 to 17:40 is 160 minutes, less a break of 20
    const record = open({ breaks: [{ start: '2026-10-20T16:00:00Z', end: '2026-10-20T16:20:00Z' }] })
    const seconds = workedSeconds(record, T('17:40:00')) as number
    expect(Math.floor(seconds / 60)).toBe(140)
    expect(workedSoFar(record, T('17:40:00'))).toBe(140)
  })
})
