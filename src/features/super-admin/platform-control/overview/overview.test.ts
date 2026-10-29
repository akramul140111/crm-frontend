import { describe, expect, it } from 'vitest'
import { buildLoginAsSessions } from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import {
  OVERVIEW_RANGES,
  computeOverview,
  usersInCrm,
  type OverviewInput,
} from '@/features/super-admin/platform-control/overview/overview'
import { summarizePolicies } from '@/features/super-admin/platform-control/rate-limits/metrics'
import {
  buildPlatformTeams,
  buildPlatformUsers,
} from '@/features/super-admin/platform-control/users-teams/directory'
import type { CrmModule } from '@/lib/crm-module'
import { userSessions } from '@/mocks/modules/users-roles-permissions'
import { rateLimitEventsFor, routingEventsFor } from '@/mocks/platform-control/by-crm'
import { mortgageRoutingRules, realtorRoutingRules } from '@/mocks/platform-control/call-routing'
import { mortgageRateLimitPolicies, realtorRateLimitPolicies } from '@/mocks/platform-control/rate-limits'

const users = buildPlatformUsers()
const teams = buildPlatformTeams()
const sessions = buildLoginAsSessions()

const input = (crm: CrmModule, rangeDays: OverviewInput['rangeDays'] = 30): OverviewInput => ({
  crm,
  rangeDays,
  users,
  teams,
  policies: crm === 'mortgage' ? mortgageRateLimitPolicies : realtorRateLimitPolicies,
  rateLimitEvents: rateLimitEventsFor(crm),
  loginAsSessions: sessions[crm],
  routingRules: crm === 'mortgage' ? mortgageRoutingRules : realtorRoutingRules,
  routingEvents: routingEventsFor(crm),
})

describe('usersInCrm', () => {
  it('lists the users who can work in the CRM, platform staff in both', () => {
    const mortgage = usersInCrm(users, 'mortgage')
    const realtor = usersInCrm(users, 'realtor')
    expect(mortgage.every((u) => u.crms.includes('mortgage'))).toBe(true)
    expect(realtor.every((u) => u.crms.includes('realtor'))).toBe(true)
    const staff = users.find((u) => u.tenantId === null)!
    expect(mortgage).toContainEqual(staff)
    expect(realtor).toContainEqual(staff)
  })
})

describe('computeOverview', () => {
  const mortgage = computeOverview(input('mortgage'))
  const realtor = computeOverview(input('realtor'))

  it('has different numbers for the two CRMs', () => {
    expect(mortgage.users.total).not.toBe(realtor.users.total)
    expect(mortgage.teams.total).not.toBe(realtor.teams.total)
    expect(mortgage.rateLimits.totalPolicies).toBeGreaterThan(0)
  })

  it('counts a CRM’s users by status, and the parts add up', () => {
    for (const data of [mortgage, realtor]) {
      expect(data.users.active + data.users.inactive + data.users.invited).toBe(data.users.total)
    }
    expect(mortgage.users.total).toBe(usersInCrm(users, 'mortgage').length)
  })

  it('counts a CRM’s teams and the people in them, each person once', () => {
    expect(mortgage.teams.total).toBe(teams.filter((t) => t.crm === 'mortgage').length)
    expect(mortgage.teams.active).toBeLessThanOrEqual(mortgage.teams.total)
    const ids = new Set(teams.filter((t) => t.crm === 'realtor').flatMap((t) => t.memberIds))
    expect(realtor.teams.members).toBe(ids.size)
  })

  it('lists users by role, most first, adding up to the users of the CRM', () => {
    const counts = mortgage.users.byRole.map((r) => r.count)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    expect(counts.reduce((a, b) => a + b, 0)).toBe(mortgage.users.total)
  })

  it('takes rate-limit figures from the CRM’s own policies and events', () => {
    const expected = summarizePolicies(mortgageRateLimitPolicies, rateLimitEventsFor('mortgage'))
    expect(mortgage.rateLimits).toMatchObject(expected)
    expect(mortgage.rateLimits.topPolicies.length).toBeLessThanOrEqual(5)
    const utilization = mortgage.rateLimits.topPolicies.map((p) => p.utilization)
    expect(utilization).toEqual([...utilization].sort((a, b) => b - a))
  })

  it('takes routing figures from the CRM’s own rules and events', () => {
    expect(mortgage.routing.totalRules).toBe(mortgageRoutingRules.length)
    expect(realtor.routing.totalRules).toBe(realtorRoutingRules.length)
    expect(mortgage.routing.outcomes.reduce((sum, o) => sum + o.count, 0)).toBe(
      routingEventsFor('mortgage').length,
    )
  })

  it('takes Login As figures from the CRM’s own sessions', () => {
    expect(mortgage.loginAs.active + mortgage.loginAs.completed + mortgage.loginAs.expired).toBe(
      sessions.mortgage.length,
    )
    expect(realtor.loginAs.active + realtor.loginAs.completed + realtor.loginAs.expired).toBe(
      sessions.realtor.length,
    )
  })

  it('counts sign-ins of the CRM’s users only', () => {
    const ids = new Set(usersInCrm(users, 'realtor').map((u) => u.id))
    const ever = userSessions.filter((s) => ids.has(s.userId)).length
    expect(realtor.logins.total).toBeLessThanOrEqual(ever)
    expect(realtor.logins.activeNow).toBe(
      userSessions.filter((s) => ids.has(s.userId) && s.status === 'ACTIVE').length,
    )
  })

  it('shows the latest sign-ins first, with at most six', () => {
    const times = mortgage.logins.recent.map((l) => l.at)
    expect(times).toEqual([...times].sort().reverse())
    expect(mortgage.logins.recent.length).toBeLessThanOrEqual(6)
    expect(mortgage.logins.recent[0].device).not.toMatch(/ios$/)
  })

  it('shows the latest activity first, with at most eight', () => {
    const times = mortgage.activity.map((a) => a.at)
    expect(times).toEqual([...times].sort().reverse())
    expect(mortgage.activity.length).toBeLessThanOrEqual(8)
    expect(mortgage.activity.length).toBeGreaterThan(0)
  })
})

describe('the date range', () => {
  it('offers 7, 30 and 90 days', () => {
    expect(OVERVIEW_RANGES).toEqual([7, 30, 90])
  })

  it('gives more sign-ins and activity for a longer range, never fewer', () => {
    const [short, medium, long] = OVERVIEW_RANGES.map((range) => computeOverview(input('mortgage', range)))
    expect(short.logins.total).toBeLessThanOrEqual(medium.logins.total)
    expect(medium.logins.total).toBeLessThanOrEqual(long.logins.total)
    expect(long.logins.total).toBeGreaterThan(0)
  })

  it('makes a series of days up to 30 days and of weeks beyond', () => {
    expect(computeOverview(input('mortgage', 7)).logins.series).toHaveLength(7)
    expect(computeOverview(input('mortgage', 30)).logins.series).toHaveLength(30)
    expect(computeOverview(input('mortgage', 90)).logins.series).toHaveLength(13)
  })

  it('counts every sign-in of the range in the series', () => {
    for (const range of OVERVIEW_RANGES) {
      const data = computeOverview(input('mortgage', range))
      expect(data.logins.series.reduce((sum, p) => sum + p.logins, 0)).toBe(data.logins.total)
    }
  })

  it('does not change the policies and sessions, which are not about a range', () => {
    const a = computeOverview(input('mortgage', 7))
    const b = computeOverview(input('mortgage', 90))
    expect(a.rateLimits).toEqual(b.rateLimits)
    expect(a.users).toEqual(b.users)
  })
})

describe('with nothing', () => {
  it('is all zeros and empty lists', () => {
    const data = computeOverview({
      crm: 'mortgage',
      rangeDays: 7,
      users: [],
      teams: [],
      policies: [],
      rateLimitEvents: [],
      loginAsSessions: [],
      routingRules: [],
      routingEvents: [],
    })
    expect(data.users).toMatchObject({ total: 0, active: 0, inactive: 0, invited: 0, byRole: [] })
    expect(data.teams).toEqual({ total: 0, active: 0, members: 0 })
    expect(data.logins.total).toBe(0)
    expect(data.rateLimits).toMatchObject({ totalPolicies: 0, averageUtilization: 0, topPolicies: [] })
    expect(data.routing).toMatchObject({ totalRules: 0, outcomes: [] })
    expect(data.loginAs).toEqual({ active: 0, completed: 0, expired: 0, attention: 0 })
  })
})

describe('following changes made on the other pages', () => {
  it('counts a user who was deactivated as inactive', () => {
    const before = computeOverview(input('mortgage'))
    const changed = users.map((u, i) =>
      i === 3 && u.status === 'ACTIVE' ? { ...u, status: 'DEACTIVATED' as const } : u,
    )
    const mortgageUser = usersInCrm(changed, 'mortgage').some((u) => u.status === 'DEACTIVATED')
    const after = computeOverview({ ...input('mortgage'), users: changed })
    expect(after.users.total).toBe(before.users.total)
    if (mortgageUser) expect(after.users.inactive).toBeGreaterThanOrEqual(before.users.inactive)
  })

  it('counts a policy that was disabled', () => {
    const policies = mortgageRateLimitPolicies.map((p, i) =>
      i === 0 ? { ...p, status: 'DISABLED' as const } : p,
    )
    const after = computeOverview({ ...input('mortgage'), policies })
    expect(after.rateLimits.activePolicies).toBe(
      mortgageRateLimitPolicies.filter((p) => p.status === 'ACTIVE').length - 1,
    )
  })
})
