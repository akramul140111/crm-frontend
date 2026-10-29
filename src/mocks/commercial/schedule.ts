import type { RuleFrequency } from '@/mocks/commercial/types'

const DAY = 86_400_000

/**
 * When a scheduled rule next runs after `from`: the next time the run hour comes round for a daily rule, the
 * next Monday for a weekly rule, and the first of the next month for a monthly rule. A rule that runs on an
 * event has no schedule. Times are UTC.
 */
export function nextRunAfter(
  rule: { frequency: RuleFrequency; runHourUtc: number },
  from: number,
): string | null {
  if (rule.frequency === 'ON_EVENT') return null
  const start = new Date(from)
  const todayAtHour = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
    rule.runHourUtc,
  )
  let next: number
  if (rule.frequency === 'DAILY') {
    next = todayAtHour > from ? todayAtHour : todayAtHour + DAY
  } else if (rule.frequency === 'WEEKLY') {
    next = todayAtHour > from ? todayAtHour : todayAtHour + DAY
    while (new Date(next).getUTCDay() !== 1) next += DAY
  } else {
    next = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1, rule.runHourUtc)
  }
  return new Date(next).toISOString().replace('.000Z', 'Z')
}
