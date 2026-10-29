import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { RateLimitEvent, RateLimitPolicy, RateLimitUnit } from '@/mocks/platform-control/types'

const HOUR_MS = 3_600_000

export const UNIT_SECONDS: Record<RateLimitUnit, number> = { SECOND: 1, MINUTE: 60, HOUR: 3600, DAY: 86_400 }
const UNIT_LABEL: Record<RateLimitUnit, [one: string, many: string]> = {
  SECOND: ['second', 'seconds'],
  MINUTE: ['minute', 'minutes'],
  HOUR: ['hour', 'hours'],
  DAY: ['day', 'days'],
}

/** "1 minute" or "15 minutes". */
export function formatWindow(window: RateLimitPolicy['window']): string {
  const [one, many] = UNIT_LABEL[window.unit]
  return `${window.value} ${window.value === 1 ? one : many}`
}

/** "600 per minute" or "5 per 15 minutes". */
export function formatLimit(policy: Pick<RateLimitPolicy, 'limit' | 'window'>): string {
  const { limit, window } = policy
  const per = window.value === 1 ? UNIT_LABEL[window.unit][0] : formatWindow(window)
  return `${limit.toLocaleString('en-US')} per ${per}`
}

/** How full the current window is, as a percentage that can pass 100 when requests are over the limit. */
export function utilizationPct(policy: Pick<RateLimitPolicy, 'currentRequests' | 'limit'>): number {
  if (policy.limit <= 0) return 0
  return (policy.currentRequests / policy.limit) * 100
}

export type UtilizationLevel = 'normal' | 'high' | 'critical'

/** 80% and over is high, 95% and over is critical, matching the advance credit alert levels. */
export function utilizationLevel(pct: number): UtilizationLevel {
  if (pct >= 95) return 'critical'
  if (pct >= 80) return 'high'
  return 'normal'
}

/** A violation is a request that was blocked or slowed down. A warning is only a notice. */
export const isViolation = (event: RateLimitEvent) => event.action !== 'WARNED'

/** Events in the 24 hours up to the moment the sample data was taken. */
export function eventsInLast24h(events: readonly RateLimitEvent[], now = MOCK_NOW): RateLimitEvent[] {
  return events.filter((event) => {
    const age = now - Date.parse(event.occurredAt)
    return age >= 0 && age <= 24 * HOUR_MS
  })
}

export interface RateLimitSummary {
  totalPolicies: number
  activePolicies: number
  /** Requests processed in the last 24 hours across the active policies. */
  requests24h: number
  /** Blocked or throttled requests in the last 24 hours. */
  violations24h: number
  /** The average utilization of the active policies, as a percentage. */
  averageUtilization: number
}

/** The summary cards are worked out from the same policies and events the table and charts show. */
export function summarizePolicies(
  policies: readonly RateLimitPolicy[],
  events: readonly RateLimitEvent[],
  now = MOCK_NOW,
): RateLimitSummary {
  const active = policies.filter((policy) => policy.status === 'ACTIVE')
  const ids = new Set(policies.map((policy) => policy.id))
  const recent = eventsInLast24h(events, now).filter((event) => ids.has(event.policyId) && isViolation(event))
  return {
    totalPolicies: policies.length,
    activePolicies: active.length,
    requests24h: active.reduce((sum, policy) => sum + policy.requests24h, 0),
    violations24h: recent.length,
    averageUtilization: active.length
      ? active.reduce((sum, policy) => sum + utilizationPct(policy), 0) / active.length
      : 0,
  }
}

/** Violations in the last 24 hours for each policy id. */
export function violationsByPolicy(
  events: readonly RateLimitEvent[],
  now = MOCK_NOW,
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const event of eventsInLast24h(events, now)) {
    if (isViolation(event)) counts[event.policyId] = (counts[event.policyId] ?? 0) + 1
  }
  return counts
}

export interface HourBucket {
  /** Hours before the sample moment, 23 for the oldest bucket and 0 for the latest. */
  hoursAgo: number
  label: string
  violations: number
}

/** Violations per hour for the last 24 hours, oldest first, for the chart. */
export function violationsPerHour(events: readonly RateLimitEvent[], now = MOCK_NOW): HourBucket[] {
  const buckets: HourBucket[] = Array.from({ length: 24 }, (_, index) => {
    const hoursAgo = 23 - index
    const start = new Date(now - (hoursAgo + 1) * HOUR_MS)
    return { hoursAgo, label: `${String(start.getUTCHours()).padStart(2, '0')}:00`, violations: 0 }
  })
  for (const event of eventsInLast24h(events, now)) {
    if (!isViolation(event)) continue
    const hoursAgo = Math.floor((now - Date.parse(event.occurredAt)) / HOUR_MS)
    const bucket = buckets.find((b) => b.hoursAgo === Math.min(hoursAgo, 23))
    if (bucket) bucket.violations += 1
  }
  return buckets
}
