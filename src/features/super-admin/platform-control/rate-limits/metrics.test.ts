import { describe, expect, it } from 'vitest'
import {
  UNIT_SECONDS,
  eventsInLast24h,
  formatLimit,
  formatWindow,
  isViolation,
  summarizePolicies,
  utilizationLevel,
  utilizationPct,
  violationsByPolicy,
  violationsPerHour,
} from '@/features/super-admin/platform-control/rate-limits/metrics'
import {
  emptyPolicyForm,
  nextPolicyId,
  policyNameTaken,
  policySchema,
  policyToForm,
} from '@/features/super-admin/platform-control/rate-limits/policy-form'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import {
  mortgageRateLimitEvents,
  mortgageRateLimitPolicies,
  realtorRateLimitEvents,
  realtorRateLimitPolicies,
} from '@/mocks/platform-control/rate-limits'
import type { RateLimitEvent, RateLimitPolicy } from '@/mocks/platform-control/types'

const policy = (over: Partial<RateLimitPolicy> = {}): RateLimitPolicy => ({
  ...mortgageRateLimitPolicies[0],
  ...over,
})
const event = (over: Partial<RateLimitEvent> = {}): RateLimitEvent => ({
  ...mortgageRateLimitEvents[0],
  ...over,
})
const minutesAgo = (m: number) => new Date(MOCK_NOW - m * 60_000).toISOString()

describe('formatting', () => {
  it('writes a window and a limit in words', () => {
    expect(formatWindow({ value: 1, unit: 'MINUTE' })).toBe('1 minute')
    expect(formatWindow({ value: 15, unit: 'MINUTE' })).toBe('15 minutes')
    expect(formatLimit({ limit: 600, window: { value: 1, unit: 'MINUTE' } })).toBe('600 per minute')
    expect(formatLimit({ limit: 5, window: { value: 15, unit: 'MINUTE' } })).toBe('5 per 15 minutes')
    expect(formatLimit({ limit: 1234, window: { value: 1, unit: 'HOUR' } })).toBe('1,234 per hour')
  })

  it('knows how long each unit is', () => {
    expect(UNIT_SECONDS).toEqual({ SECOND: 1, MINUTE: 60, HOUR: 3600, DAY: 86_400 })
  })
})

describe('utilization', () => {
  it('is requests as a percentage of the limit, and can pass 100', () => {
    expect(utilizationPct({ currentRequests: 318, limit: 600 })).toBeCloseTo(53)
    expect(utilizationPct({ currentRequests: 0, limit: 10 })).toBe(0)
    expect(utilizationPct({ currentRequests: 15, limit: 10 })).toBe(150)
  })

  it('is 0 for a limit of 0 instead of dividing by zero', () => {
    expect(utilizationPct({ currentRequests: 5, limit: 0 })).toBe(0)
  })

  it.each([
    [0, 'normal'],
    [79.9, 'normal'],
    [80, 'high'],
    [94.9, 'high'],
    [95, 'critical'],
    [140, 'critical'],
  ] as const)('calls %s%% %s', (pct, level) => {
    expect(utilizationLevel(pct)).toBe(level)
  })
})

describe('violations', () => {
  it('count blocked and throttled requests, not warnings', () => {
    expect(isViolation(event({ action: 'BLOCKED' }))).toBe(true)
    expect(isViolation(event({ action: 'THROTTLED' }))).toBe(true)
    expect(isViolation(event({ action: 'WARNED' }))).toBe(false)
  })

  it('look at the last 24 hours before the sample moment only', () => {
    const events = [
      event({ id: 'a', occurredAt: minutesAgo(5) }),
      event({ id: 'b', occurredAt: minutesAgo(24 * 60 - 1) }),
      event({ id: 'c', occurredAt: minutesAgo(24 * 60 + 1) }),
      event({ id: 'd', occurredAt: new Date(MOCK_NOW + 60_000).toISOString() }),
    ]
    expect(eventsInLast24h(events).map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('are counted per policy', () => {
    const events = [
      event({ policyId: 'p1', occurredAt: minutesAgo(10) }),
      event({ policyId: 'p1', occurredAt: minutesAgo(20), action: 'THROTTLED' }),
      event({ policyId: 'p2', occurredAt: minutesAgo(30) }),
      event({ policyId: 'p2', occurredAt: minutesAgo(40), action: 'WARNED' }),
    ]
    expect(violationsByPolicy(events)).toEqual({ p1: 2, p2: 1 })
  })
})

describe('summarizePolicies', () => {
  it('counts policies, active policies and the requests of the active ones', () => {
    const policies = [
      policy({ id: 'a', status: 'ACTIVE', requests24h: 100 }),
      policy({ id: 'b', status: 'ACTIVE', requests24h: 50 }),
      policy({ id: 'c', status: 'DISABLED', requests24h: 999 }),
    ]
    expect(summarizePolicies(policies, [])).toMatchObject({
      totalPolicies: 3,
      activePolicies: 2,
      requests24h: 150,
    })
  })

  it('counts only violations of its own policies in the last 24 hours', () => {
    const policies = [policy({ id: 'a' })]
    const events = [
      event({ policyId: 'a', occurredAt: minutesAgo(10) }),
      event({ policyId: 'a', occurredAt: minutesAgo(30), action: 'WARNED' }),
      event({ policyId: 'other', occurredAt: minutesAgo(10) }),
      event({ policyId: 'a', occurredAt: minutesAgo(48 * 60) }),
    ]
    expect(summarizePolicies(policies, events).violations24h).toBe(1)
  })

  it('averages the utilization of active policies only', () => {
    const policies = [
      policy({ id: 'a', limit: 100, currentRequests: 50 }),
      policy({ id: 'b', limit: 100, currentRequests: 100 }),
      policy({ id: 'c', status: 'DISABLED', limit: 100, currentRequests: 0 }),
    ]
    expect(summarizePolicies(policies, []).averageUtilization).toBe(75)
  })

  it('is all zeros with no policies', () => {
    expect(summarizePolicies([], [])).toEqual({
      totalPolicies: 0,
      activePolicies: 0,
      requests24h: 0,
      violations24h: 0,
      averageUtilization: 0,
    })
  })

  it.each([
    ['mortgage', mortgageRateLimitPolicies, mortgageRateLimitEvents],
    ['realtor', realtorRateLimitPolicies, realtorRateLimitEvents],
  ] as const)('matches the chart and the table for the %s sample data', (_crm, policies, events) => {
    const summary = summarizePolicies(policies, events)
    const buckets = violationsPerHour(events)
    expect(buckets.reduce((sum, b) => sum + b.violations, 0)).toBe(summary.violations24h)
    expect(Object.values(violationsByPolicy(events)).reduce((a, b) => a + b, 0)).toBe(summary.violations24h)
    expect(summary.activePolicies).toBe(policies.filter((p) => p.status === 'ACTIVE').length)
  })
})

describe('violationsPerHour', () => {
  it('has 24 hourly buckets, oldest first, labelled with the hour', () => {
    const buckets = violationsPerHour([])
    expect(buckets).toHaveLength(24)
    expect(buckets[0].hoursAgo).toBe(23)
    expect(buckets[23].hoursAgo).toBe(0)
    expect(buckets[23].label).toBe('15:00') // the hour before 16:00 UTC
    expect(buckets.every((b) => b.violations === 0)).toBe(true)
  })

  it('puts an event in the bucket of the hour it happened in', () => {
    const buckets = violationsPerHour([
      event({ occurredAt: minutesAgo(30) }),
      event({ occurredAt: minutesAgo(90) }),
    ])
    expect(buckets.find((b) => b.hoursAgo === 0)?.violations).toBe(1)
    expect(buckets.find((b) => b.hoursAgo === 1)?.violations).toBe(1)
  })

  it('leaves warnings out', () => {
    const buckets = violationsPerHour([event({ occurredAt: minutesAgo(30), action: 'WARNED' })])
    expect(buckets.every((b) => b.violations === 0)).toBe(true)
  })
})

describe('policySchema', () => {
  const valid = policyToForm(mortgageRateLimitPolicies[0])

  it('accepts an existing policy’s values', () => {
    expect(policySchema.safeParse(valid).success).toBe(true)
  })

  it('accepts the form’s starting values once named', () => {
    expect(
      policySchema.safeParse({ ...emptyPolicyForm, name: 'My policy', resource: 'GET /api/v1/x' }).success,
    ).toBe(true)
  })

  it.each([
    ['name', 'ab', 'Enter a name of at least 3 characters'],
    ['name', 'x'.repeat(61), 'Use 60 characters or fewer'],
    ['resource', '', 'Enter the resource this policy covers'],
    ['limit', '0', 'The limit must be at least 1'],
    ['limit', '-5', 'The limit must be a whole number'],
    ['limit', '1.5', 'The limit must be a whole number'],
    ['limit', 'lots', 'The limit must be a whole number'],
    ['limit', '1000001', 'The limit must be 1,000,000 or less'],
    ['windowValue', '0', 'The window must be at least 1'],
    ['windowValue', '1001', 'The window must be 1,000 or less'],
  ])('rejects %s = %j', (field, value, message) => {
    const result = policySchema.safeParse({ ...valid, [field]: value })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.message)).toContain(message)
  })

  it('rejects a scope or unit that does not exist', () => {
    expect(policySchema.safeParse({ ...valid, scope: 'GALAXY' }).success).toBe(false)
    expect(policySchema.safeParse({ ...valid, windowUnit: 'WEEK' }).success).toBe(false)
  })

  it('trims the name', () => {
    const result = policySchema.parse({ ...valid, name: '  Padded name  ' })
    expect(result.name).toBe('Padded name')
  })
})

describe('policy helpers', () => {
  it('makes a form from a policy, with the status as an on/off value', () => {
    expect(policyToForm(policy({ status: 'DISABLED' })).enabled).toBe(false)
    expect(policyToForm(policy({ status: 'ACTIVE' })).enabled).toBe(true)
    expect(policyToForm(policy({ limit: 600 })).limit).toBe('600')
  })

  it('gives the next id of each CRM its own prefix', () => {
    expect(nextPolicyId('mortgage', mortgageRateLimitPolicies)).toBe('rl_mtg_011')
    expect(nextPolicyId('realtor', realtorRateLimitPolicies)).toBe('rl_rlt_011')
    expect(nextPolicyId('mortgage', [])).toBe('rl_mtg_001')
  })

  it('finds a name another policy already uses, ignoring case', () => {
    expect(policyNameTaken(mortgageRateLimitPolicies, 'sign-in ATTEMPTS')).toBe(true)
    expect(policyNameTaken(mortgageRateLimitPolicies, 'Brand new name')).toBe(false)
  })

  it('lets a policy keep its own name', () => {
    const own = mortgageRateLimitPolicies[1]
    expect(policyNameTaken(mortgageRateLimitPolicies, own.name, own.id)).toBe(false)
  })
})
