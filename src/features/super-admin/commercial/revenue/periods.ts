import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'

export const REVENUE_PERIODS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const
export type RevenuePeriod = (typeof REVENUE_PERIODS)[number]

/** Monthly is the default, as the brief asks and as the page already worked by month. */
export const DEFAULT_PERIOD: RevenuePeriod = 'MONTHLY'

export const PERIOD_LABEL: Record<RevenuePeriod, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  YEARLY: 'Yearly',
}

/** "today", "this week", "this month", "this year": what the current period is called. */
export const PERIOD_CURRENT: Record<RevenuePeriod, string> = {
  DAILY: 'today',
  WEEKLY: 'this week',
  MONTHLY: 'this month',
  YEARLY: 'this year',
}

/** "yesterday", "last week", "last month", "last year". */
export const PERIOD_PREVIOUS: Record<RevenuePeriod, string> = {
  DAILY: 'yesterday',
  WEEKLY: 'last week',
  MONTHLY: 'last month',
  YEARLY: 'last year',
}

const DAY = 86_400_000

const SHORT_DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const LONG_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
const MONTH_YEAR = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' })

const startOfDay = (ms: number) => ms - (((ms % DAY) + DAY) % DAY)
/** The Monday on or before a moment, at 00:00 UTC. */
const startOfWeek = (ms: number) => {
  const day = startOfDay(ms)
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY
}
const startOfMonth = (ms: number) => {
  const d = new Date(ms)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}
const startOfYear = (ms: number) => Date.UTC(new Date(ms).getUTCFullYear(), 0, 1)

const START_OF: Record<RevenuePeriod, (ms: number) => number> = {
  DAILY: startOfDay,
  WEEKLY: startOfWeek,
  MONTHLY: startOfMonth,
  YEARLY: startOfYear,
}

/** The start of the period before the one that starts at `start`. */
function previousStart(period: RevenuePeriod, start: number): number {
  const d = new Date(start)
  if (period === 'DAILY') return start - DAY
  if (period === 'WEEKLY') return start - 7 * DAY
  if (period === 'MONTHLY') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)
  return Date.UTC(d.getUTCFullYear() - 1, 0, 1)
}

/** The period's name for a person: "Oct 20, 2026", "Oct 19 – Oct 25, 2026", "Oct 2026" or "2026". */
export function periodLabel(period: RevenuePeriod, start: number): string {
  if (period === 'DAILY') return LONG_DATE.format(start)
  if (period === 'WEEKLY') return `${SHORT_DATE.format(start)} – ${LONG_DATE.format(start + 6 * DAY)}`
  if (period === 'MONTHLY') return MONTH_YEAR.format(start)
  return String(new Date(start).getUTCFullYear())
}

/** A span of time, from `start` to `end`, both included. */
export interface PeriodWindow {
  start: number
  end: number
  label: string
}

/** The current period, from its start up to the sample moment. */
export function currentWindow(period: RevenuePeriod, now = MOCK_NOW): PeriodWindow {
  const start = START_OF[period](now)
  return { start, end: now, label: periodLabel(period, start) }
}

/**
 * The previous equivalent period, cut to the same length as the current one so far. A month that is 20 days
 * old is compared with the first 20 days of the month before, not with the whole of it, so growth is fair.
 */
export function previousWindow(period: RevenuePeriod, now = MOCK_NOW): PeriodWindow {
  const current = currentWindow(period, now)
  const start = previousStart(period, current.start)
  return {
    start,
    end: Math.min(start + (now - current.start), current.start - 1),
    label: periodLabel(period, start),
  }
}

export interface PeriodBucket {
  key: string
  label: string
  start: number
  end: number
}

/**
 * The slices a chart shows for a period: the last 14 days, the last 12 weeks, the last 12 months, or last
 * year and this year (each up to today's date, so the two are comparable).
 */
export function periodBuckets(period: RevenuePeriod, now = MOCK_NOW): PeriodBucket[] {
  const current = currentWindow(period, now)
  if (period === 'YEARLY') {
    const previous = previousWindow('YEARLY', now)
    const to = SHORT_DATE.format(now)
    return [
      {
        key: periodLabel('YEARLY', previous.start),
        label: `${periodLabel('YEARLY', previous.start)} (to ${to})`,
        start: previous.start,
        end: previous.end,
      },
      {
        key: periodLabel('YEARLY', current.start),
        label: `${periodLabel('YEARLY', current.start)} (to ${to})`,
        start: current.start,
        end: now,
      },
    ]
  }
  const count = period === 'DAILY' ? 14 : 12
  const starts: number[] = [current.start]
  while (starts.length < count) starts.unshift(previousStart(period, starts[0]))
  return starts.map((start, index) => {
    const next = index === starts.length - 1 ? Infinity : starts[index + 1]
    const label = period === 'MONTHLY' ? MONTH_YEAR.format(start) : SHORT_DATE.format(start)
    return {
      key: new Date(start).toISOString().slice(0, 10),
      label,
      start,
      end: Math.min(next - 1, now),
    }
  })
}
