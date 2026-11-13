const DAY = 86_400_000

/**
 * How many of the moments fall in each of the last `buckets` periods of `days` days, ending at `nowMs`, oldest first. A
 * moment after `nowMs` or before the first period is not counted.
 */
export function bucketCounts(
  moments: readonly string[],
  nowMs: number,
  buckets: number,
  days: number,
): number[] {
  const size = days * DAY
  const counts = Array.from({ length: buckets }, () => 0)
  for (const at of moments) {
    const t = Date.parse(at)
    if (!Number.isFinite(t) || t > nowMs) continue
    const age = Math.floor((nowMs - t) / size)
    if (age < buckets) counts[buckets - 1 - age] += 1
  }
  return counts
}

/**
 * The change from one period to the next in percent, to one decimal, or null when there is nothing to compare with: no
 * earlier figure (a rise from nothing has no percent), or neither period had anything.
 */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

/** The sum of a list of numbers. */
export const sum = (values: readonly number[]) => values.reduce((n, v) => n + v, 0)

/** What a stat card needs to draw its chart and its change: the chart's values, and how the last four weeks compare with the four before. */
export interface CardTrend {
  spark?: number[]
  trend?: { value: number; label: string; lowerIsBetter?: boolean }
}

/**
 * The chart and the change for a stat card, worked out from when things happened: how many a week over the last eight
 * weeks, and the last four weeks against the four before. Nothing is drawn when nothing happened in the eight weeks, and
 * no change is shown when the four weeks before had nothing to compare with.
 */
export function trendProps(
  moments: readonly string[],
  nowMs: number,
  options: { lowerIsBetter?: boolean } = {},
): CardTrend {
  const weekly = bucketCounts(moments, nowMs, 8, 7)
  if (sum(weekly) === 0) return {}
  const change = percentChange(sum(weekly.slice(4)), sum(weekly.slice(0, 4)))
  return {
    spark: weekly,
    trend:
      change === null
        ? undefined
        : { value: change, label: 'vs the 4 weeks before', lowerIsBetter: options.lowerIsBetter },
  }
}
