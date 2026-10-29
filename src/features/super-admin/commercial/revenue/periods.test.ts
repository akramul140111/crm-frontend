import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PERIOD,
  PERIOD_LABEL,
  REVENUE_PERIODS,
  currentWindow,
  periodBuckets,
  periodLabel,
  previousWindow,
} from '@/features/super-admin/commercial/revenue/periods'

const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString()
// Tuesday 20 October 2026, 16:00 UTC: the sample moment.
const NOW = Date.parse('2026-10-20T16:00:00Z')

describe('the periods', () => {
  it('are daily, weekly, monthly and yearly, and monthly is the default', () => {
    expect(REVENUE_PERIODS).toEqual(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'])
    expect(DEFAULT_PERIOD).toBe('MONTHLY')
    expect(Object.values(PERIOD_LABEL)).toEqual(['Daily', 'Weekly', 'Monthly', 'Yearly'])
  })
})

describe('currentWindow', () => {
  it('starts the day at midnight', () => {
    expect(iso(currentWindow('DAILY', NOW).start)).toBe('2026-10-20T00:00:00.000Z')
  })

  it('starts the week on the Monday', () => {
    expect(iso(currentWindow('WEEKLY', NOW).start)).toBe('2026-10-19T00:00:00.000Z')
    // On a Monday itself, and on a Sunday (which belongs to the week before).
    expect(iso(currentWindow('WEEKLY', Date.parse('2026-10-19T08:00:00Z')).start)).toBe(
      '2026-10-19T00:00:00.000Z',
    )
    expect(iso(currentWindow('WEEKLY', Date.parse('2026-10-25T23:59:00Z')).start)).toBe(
      '2026-10-19T00:00:00.000Z',
    )
    expect(iso(currentWindow('WEEKLY', Date.parse('2026-10-18T12:00:00Z')).start)).toBe(
      '2026-10-12T00:00:00.000Z',
    )
  })

  it('starts the month on the first and the year on 1 January', () => {
    expect(iso(currentWindow('MONTHLY', NOW).start)).toBe('2026-10-01T00:00:00.000Z')
    expect(iso(currentWindow('YEARLY', NOW).start)).toBe('2026-01-01T00:00:00.000Z')
  })

  it('runs up to the moment, not to the end of the period', () => {
    for (const period of REVENUE_PERIODS) expect(currentWindow(period, NOW).end).toBe(NOW)
  })

  it('names the period', () => {
    expect(currentWindow('DAILY', NOW).label).toBe('Oct 20, 2026')
    expect(currentWindow('WEEKLY', NOW).label).toBe('Oct 19 – Oct 25, 2026')
    expect(currentWindow('MONTHLY', NOW).label).toBe('Oct 2026')
    expect(currentWindow('YEARLY', NOW).label).toBe('2026')
  })
})

describe('previousWindow', () => {
  it('is yesterday, last week, last month and last year', () => {
    expect(previousWindow('DAILY', NOW).label).toBe('Oct 19, 2026')
    expect(previousWindow('WEEKLY', NOW).label).toBe('Oct 12 – Oct 18, 2026')
    expect(previousWindow('MONTHLY', NOW).label).toBe('Sep 2026')
    expect(previousWindow('YEARLY', NOW).label).toBe('2025')
  })

  it('is cut to the same length as the current period so far, so the comparison is fair', () => {
    for (const period of REVENUE_PERIODS) {
      const current = currentWindow(period, NOW)
      const previous = previousWindow(period, NOW)
      expect(previous.end - previous.start).toBe(NOW - current.start)
    }
  })

  it('ends before the current period starts, even in a short month', () => {
    // 31 March is 30 days into March; the month before has only 28 days.
    const march = Date.parse('2026-03-31T12:00:00Z')
    const previous = previousWindow('MONTHLY', march)
    expect(previous.end).toBeLessThan(currentWindow('MONTHLY', march).start)
    expect(iso(previous.start)).toBe('2026-02-01T00:00:00.000Z')
  })

  it('goes back over a year end', () => {
    const january = Date.parse('2027-01-10T12:00:00Z')
    expect(previousWindow('MONTHLY', january).label).toBe('Dec 2026')
    expect(previousWindow('YEARLY', january).label).toBe('2026')
    expect(iso(previousWindow('WEEKLY', Date.parse('2027-01-01T12:00:00Z')).start)).toBe(
      '2026-12-21T00:00:00.000Z',
    )
  })
})

describe('periodBuckets', () => {
  it('has the last 14 days for the daily view, one day each', () => {
    const buckets = periodBuckets('DAILY', NOW)
    expect(buckets).toHaveLength(14)
    expect(buckets[0].label).toBe('Oct 7')
    expect(buckets.at(-1)?.label).toBe('Oct 20')
    for (const b of buckets.slice(0, -1)) expect(b.end - b.start).toBe(DAY - 1)
  })

  it('has the last 12 weeks for the weekly view, starting on Mondays', () => {
    const buckets = periodBuckets('WEEKLY', NOW)
    expect(buckets).toHaveLength(12)
    for (const b of buckets) expect(new Date(b.start).getUTCDay()).toBe(1)
    expect(buckets.at(-1)?.label).toBe('Oct 19')
  })

  it('has the last 12 months for the monthly view', () => {
    const buckets = periodBuckets('MONTHLY', NOW)
    expect(buckets).toHaveLength(12)
    expect(buckets[0].label).toBe('Nov 2025')
    expect(buckets.at(-1)?.label).toBe('Oct 2026')
  })

  it('has last year and this year, both up to today’s date, for the yearly view', () => {
    const buckets = periodBuckets('YEARLY', NOW)
    expect(buckets.map((b) => b.label)).toEqual(['2025 (to Oct 20)', '2026 (to Oct 20)'])
    expect(buckets[0].end - buckets[0].start).toBe(buckets[1].end - buckets[1].start)
  })

  it('has buckets that follow each other without a gap or an overlap, ending at the moment', () => {
    for (const period of ['DAILY', 'WEEKLY', 'MONTHLY'] as const) {
      const buckets = periodBuckets(period, NOW)
      for (let i = 1; i < buckets.length; i += 1) expect(buckets[i].start).toBe(buckets[i - 1].end + 1)
      expect(buckets.at(-1)?.end).toBe(NOW)
    }
  })
})

describe('periodLabel', () => {
  it('does not depend on the time zone of the machine', () => {
    expect(periodLabel('DAILY', Date.parse('2026-01-01T00:00:00Z'))).toBe('Jan 1, 2026')
    expect(periodLabel('YEARLY', Date.parse('2026-01-01T00:00:00Z'))).toBe('2026')
  })
})
