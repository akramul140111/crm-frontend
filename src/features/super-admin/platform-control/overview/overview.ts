import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import {
  crmsOfTenant,
  roleName,
  tenantName,
  userName,
} from '@/features/super-admin/platform-control/shared/lookups'
import {
  summarizeRouting,
  type RoutingSummary,
} from '@/features/super-admin/platform-control/call-routing/routing'
import {
  summarizePolicies,
  utilizationPct,
  type RateLimitSummary,
} from '@/features/super-admin/platform-control/rate-limits/metrics'
import {
  summarizeSessions,
  type SessionSummary,
} from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import type { PlatformTeam, PlatformUser } from '@/features/super-admin/platform-control/users-teams/types'
import type { CrmModule } from '@/lib/crm-module'
import { auditLogs } from '@/mocks/modules/compliance'
import { userSessions } from '@/mocks/modules/users-roles-permissions'
import type {
  LoginAsSession,
  RateLimitEvent,
  RateLimitPolicy,
  RoutingEvent,
  RoutingOutcome,
  RoutingRule,
} from '@/mocks/platform-control/types'

export const OVERVIEW_RANGES = [7, 30, 90] as const
export type OverviewRange = (typeof OVERVIEW_RANGES)[number]

const DAY_MS = 86_400_000

export interface OverviewInput {
  crm: CrmModule
  rangeDays: OverviewRange
  users: readonly PlatformUser[]
  teams: readonly PlatformTeam[]
  policies: readonly RateLimitPolicy[]
  rateLimitEvents: readonly RateLimitEvent[]
  loginAsSessions: readonly LoginAsSession[]
  routingRules: readonly RoutingRule[]
  routingEvents: readonly RoutingEvent[]
  now?: number
}

export interface LoginPoint {
  label: string
  logins: number
}

export interface ActivityItem {
  id: string
  at: string
  title: string
  actor: string
  place: string
}

export interface RecentLogin {
  id: string
  user: string
  place: string
  device: string
  status: string
  at: string
}

export interface OverviewData {
  users: {
    total: number
    active: number
    /** Suspended and deactivated accounts. */
    inactive: number
    invited: number
    byRole: Array<{ role: string; count: number }>
  }
  teams: { total: number; active: number; members: number }
  logins: {
    /** Sessions started in the chosen range. */
    total: number
    /** Sessions still active at the sample moment. */
    activeNow: number
    /** Sessions that expired or were forced to log out. */
    endedEarly: number
    series: LoginPoint[]
    recent: RecentLogin[]
  }
  rateLimits: RateLimitSummary & { topPolicies: Array<{ id: string; name: string; utilization: number }> }
  routing: RoutingSummary & { outcomes: Array<{ outcome: RoutingOutcome; count: number }> }
  loginAs: SessionSummary
  activity: ActivityItem[]
}

/** The users who can work in this CRM. Platform staff can work in both. */
export const usersInCrm = (users: readonly PlatformUser[], crm: CrmModule) =>
  users.filter((user) => user.crms.includes(crm))

const dayLabel = (time: number) => new Date(time).toISOString().slice(5, 10)

/** Logins per day for up to 30 days, per week beyond that. Oldest first. */
function loginSeries(times: readonly number[], rangeDays: number, now: number): LoginPoint[] {
  const bucketDays = rangeDays > 30 ? 7 : 1
  const buckets = Math.ceil(rangeDays / bucketDays)
  const points: LoginPoint[] = Array.from({ length: buckets }, (_, index) => {
    const startsAt = now - (buckets - index) * bucketDays * DAY_MS
    return { label: dayLabel(startsAt + DAY_MS), logins: 0 }
  })
  for (const time of times) {
    const age = now - time
    if (age < 0 || age > rangeDays * DAY_MS) continue
    const index = buckets - 1 - Math.floor(age / (bucketDays * DAY_MS))
    if (points[index]) points[index].logins += 1
  }
  return points
}

/** Everything the Overview page shows for one CRM, worked out from the pages' own data. */
export function computeOverview(input: OverviewInput): OverviewData {
  const { crm, rangeDays, now = MOCK_NOW } = input
  const since = now - rangeDays * DAY_MS
  const crmUsers = usersInCrm(input.users, crm)
  const crmUserIds = new Set(crmUsers.map((user) => user.id))
  const crmTeams = input.teams.filter((team) => team.crm === crm)

  const roleCounts = new Map<string, number>()
  for (const user of crmUsers) roleCounts.set(user.roleId, (roleCounts.get(user.roleId) ?? 0) + 1)

  const sessions = userSessions.filter((session) => crmUserIds.has(session.userId))
  const inRange = sessions.filter((session) => {
    const started = Date.parse(session.startedAt)
    return started >= since && started <= now
  })

  const outcomes = new Map<RoutingOutcome, number>()
  const routingIds = new Set(input.routingRules.map((rule) => rule.id))
  for (const event of input.routingEvents) {
    if (!routingIds.has(event.ruleId)) continue
    outcomes.set(event.outcome, (outcomes.get(event.outcome) ?? 0) + 1)
  }

  const activePolicies = input.policies.filter((policy) => policy.status === 'ACTIVE')

  return {
    users: {
      total: crmUsers.length,
      active: crmUsers.filter((u) => u.status === 'ACTIVE').length,
      inactive: crmUsers.filter((u) => u.status === 'SUSPENDED' || u.status === 'DEACTIVATED').length,
      invited: crmUsers.filter((u) => u.status === 'INVITED').length,
      byRole: [...roleCounts.entries()]
        .map(([roleId, count]) => ({ role: roleName(roleId), count }))
        .sort((a, b) => b.count - a.count || a.role.localeCompare(b.role)),
    },
    teams: {
      total: crmTeams.length,
      active: crmTeams.filter((t) => t.status === 'ACTIVE').length,
      members: new Set(crmTeams.flatMap((t) => t.memberIds)).size,
    },
    logins: {
      total: inRange.length,
      activeNow: sessions.filter((s) => s.status === 'ACTIVE').length,
      endedEarly: inRange.filter((s) => s.status === 'EXPIRED' || s.status === 'FORCED_LOGOUT').length,
      series: loginSeries(
        sessions.map((s) => Date.parse(s.startedAt)),
        rangeDays,
        now,
      ),
      recent: [...inRange]
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 6)
        .map((session) => ({
          id: session.id,
          user: userName(session.userId),
          place: tenantName(session.tenantId),
          device: humanize(session.device),
          status: humanize(session.status),
          at: session.startedAt,
        })),
    },
    rateLimits: {
      ...summarizePolicies(input.policies, input.rateLimitEvents, now),
      topPolicies: activePolicies
        .map((policy) => ({ id: policy.id, name: policy.name, utilization: utilizationPct(policy) }))
        .sort((a, b) => b.utilization - a.utilization)
        .slice(0, 5),
    },
    routing: {
      ...summarizeRouting(input.routingRules, input.routingEvents, now),
      outcomes: [...outcomes.entries()].map(([outcome, count]) => ({ outcome, count })),
    },
    loginAs: summarizeSessions(input.loginAsSessions, now),
    activity: auditLogs
      .filter((log) => {
        const at = Date.parse(log.occurredAt)
        return at >= since && at <= now && crmsOfTenant(log.tenantId).includes(crm)
      })
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, 8)
      .map((log) => ({
        id: log.id,
        at: log.occurredAt,
        title: humanize(log.action),
        actor: log.actorUserId ? userName(log.actorUserId) : 'System',
        place: tenantName(log.tenantId),
      })),
  }
}
