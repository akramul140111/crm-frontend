import type { GoalPeriod, GoalScope, ProductionGoal } from '@/redux/team-admin/reports-slice'

const DAY = 86_400_000
const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places

export const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
export const usd2 = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n)
export const percent = (n: number | null) => (n === null ? '-' : `${round(n, 1)}%`)

// --- Periods ---------------------------------------------------------------------------------------------------------

export type PeriodKind = 'MONTH' | 'LAST_MONTH' | 'QUARTER' | 'YTD' | 'ALL'
export const PERIOD_LABEL: Record<PeriodKind, string> = {
  MONTH: 'This month',
  LAST_MONTH: 'Last month',
  QUARTER: 'This quarter',
  YTD: 'Year to date',
  ALL: 'All time',
}

export interface DateRange {
  from: string
  to: string
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** The first and last day of a period, for a date (the last day is the date itself while the period is still going). */
export function rangeOf(kind: PeriodKind, today: string): DateRange {
  const [y, m] = today.split('-').map(Number)
  switch (kind) {
    case 'MONTH':
      return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today }
    case 'LAST_MONTH': {
      const start = Date.UTC(y, m - 2, 1)
      return { from: iso(start), to: iso(Date.UTC(y, m - 1, 1) - DAY) }
    }
    case 'QUARTER': {
      const q = Math.floor((m - 1) / 3) * 3
      return { from: iso(Date.UTC(y, q, 1)), to: today }
    }
    case 'YTD':
      return { from: `${y}-01-01`, to: today }
    default:
      return { from: '2000-01-01', to: today }
  }
}

export const inRange = (at: string | null | undefined, r: DateRange) =>
  !!at && at.slice(0, 10) >= r.from && at.slice(0, 10) <= r.to

// --- Team performance ------------------------------------------------------------------------------------------------

export interface PerfLead {
  id: string
  status: string
  primaryAgentUserId: string | null
  teamId: string | null
  stageId: string
  estimatedRevenue: number | null
  firstResponseMinutes: number | null
}

export interface PerfActivity {
  leadId: string
  actorUserId: string | null
  activityType: string
  occurredAt: string
}

/** What a deal a lead became is worth knowing: whether it closed (and when), and whether it stopped. */
export interface LeadDeal {
  closed: boolean
  stopped: boolean
  closedAt: string | null
}

export interface PerfRow {
  userId: string
  /** Leads the person owns, merged duplicates left out. */
  leads: number
  converted: number
  /** Whole percent of their leads that converted, or null when they have none. */
  conversion: number | null
  /** Average minutes to a first response over the leads that have one. */
  avgFirstResponse: number | null
  calls: number
  emails: number
  texts: number
  /** Calls, emails and texts the person made in the period. */
  outbound: number
  appointments: number
  dealsClosed: number
  revenueClosed: number
}

const OUTBOUND = new Set(['CALL', 'EMAIL', 'SMS'])

/**
 * The team performance report (7.3): for each person, their response time, their outbound activity in the period, how many of
 * their leads converted, and the deals they closed in the period. Activity and closed deals follow the period; leads and
 * conversion are over all the person's leads.
 */
export function teamPerformance(
  userIds: readonly string[],
  leads: readonly PerfLead[],
  activities: readonly PerfActivity[],
  deals: ReadonlyMap<string, LeadDeal>,
  range: DateRange,
): PerfRow[] {
  return userIds.map((userId) => {
    const own = leads.filter((l) => l.primaryAgentUserId === userId && l.status !== 'MERGED')
    const converted = own.filter((l) => l.status === 'CONVERTED').length
    const times = own.map((l) => l.firstResponseMinutes).filter((m): m is number => m !== null)
    const mine = activities.filter((a) => a.actorUserId === userId && inRange(a.occurredAt, range))
    const count = (type: string) => mine.filter((a) => a.activityType === type).length
    const closed = own.filter((l) => {
      const d = deals.get(l.id)
      return d?.closed && inRange(d.closedAt, range)
    })
    return {
      userId,
      leads: own.length,
      converted,
      conversion: own.length === 0 ? null : round((converted / own.length) * 100),
      avgFirstResponse: times.length === 0 ? null : round(times.reduce((n, m) => n + m, 0) / times.length, 1),
      calls: count('CALL'),
      emails: count('EMAIL'),
      texts: count('SMS'),
      outbound: mine.filter((a) => OUTBOUND.has(a.activityType)).length,
      appointments: count('APPOINTMENT'),
      dealsClosed: closed.length,
      revenueClosed: round(closed.reduce((n, l) => n + (l.estimatedRevenue ?? 0), 0)),
    }
  })
}

/** The same figures for a group of people: sums, with the averages weighted by the leads they are over. */
export function rollUp(rows: readonly PerfRow[]): Omit<PerfRow, 'userId'> {
  const sum = (pick: (r: PerfRow) => number) => rows.reduce((n, r) => n + pick(r), 0)
  const withTime = rows.filter((r) => r.avgFirstResponse !== null)
  const leads = sum((r) => r.leads)
  const converted = sum((r) => r.converted)
  return {
    leads,
    converted,
    conversion: leads === 0 ? null : round((converted / leads) * 100),
    avgFirstResponse:
      withTime.length === 0
        ? null
        : round(withTime.reduce((n, r) => n + (r.avgFirstResponse as number), 0) / withTime.length, 1),
    calls: sum((r) => r.calls),
    emails: sum((r) => r.emails),
    texts: sum((r) => r.texts),
    outbound: sum((r) => r.outbound),
    appointments: sum((r) => r.appointments),
    dealsClosed: sum((r) => r.dealsClosed),
    revenueClosed: round(sum((r) => r.revenueClosed)),
  }
}

// --- Goals, projections and forecast ----------------------------------------------------------------------------------

export interface Scope {
  type: GoalScope
  teamId: string | null
  userId: string | null
}

export const scopeOfGoal = (g: Pick<ProductionGoal, 'scopeType' | 'teamId' | 'userId'>): Scope => ({
  type: g.scopeType,
  teamId: g.teamId,
  userId: g.userId,
})

const inScope = (l: Pick<PerfLead, 'teamId' | 'primaryAgentUserId'>, s: Scope) =>
  s.type === 'COMPANY' || (s.type === 'TEAM' ? l.teamId === s.teamId : l.primaryAgentUserId === s.userId)

export interface Projection {
  closedRevenue: number
  closedUnits: number
  /** What the open pipeline is expected to bring: each lead's revenue times the chance to close of its stage. */
  projectedRevenue: number
  projectedUnits: number
  pipelineCount: number
  closedLeadIds: string[]
  pipelineLeadIds: string[]
}

/** A lead is in the pipeline while it is worked: not lost or merged, and its deal has not closed or stopped. */
export function inPipeline(
  lead: Pick<PerfLead, 'status' | 'id'>,
  deals: ReadonlyMap<string, LeadDeal>,
): boolean {
  if (lead.status === 'DEAD' || lead.status === 'MERGED') return false
  const d = deals.get(lead.id)
  return !d || (!d.closed && !d.stopped)
}

/**
 * The closed against the projected of the documentation (7.4): the revenue and units of the deals that closed in the window,
 * and the weighted revenue and units of what is still open, for the company, a team or a person.
 */
export function projectionOf(
  leads: readonly PerfLead[],
  deals: ReadonlyMap<string, LeadDeal>,
  probability: (stageId: string) => number,
  scope: Scope,
  range: DateRange,
): Projection {
  const own = leads.filter((l) => inScope(l, scope))
  const closed = own.filter((l) => {
    const d = deals.get(l.id)
    return d?.closed && inRange(d.closedAt, range)
  })
  const open = own.filter((l) => inPipeline(l, deals))
  const weight = (l: PerfLead) => probability(l.stageId) / 100
  return {
    closedRevenue: round(closed.reduce((n, l) => n + (l.estimatedRevenue ?? 0), 0)),
    closedUnits: closed.length,
    projectedRevenue: round(open.reduce((n, l) => n + (l.estimatedRevenue ?? 0) * weight(l), 0)),
    projectedUnits: round(open.reduce((n, l) => n + weight(l), 0)),
    pipelineCount: open.length,
    closedLeadIds: closed.map((l) => l.id),
    pipelineLeadIds: open.map((l) => l.id),
  }
}

export interface GoalProgress {
  goal: ProductionGoal
  window: DateRange
  projection: Projection
  /** Whole-and-hundredths percent of the revenue goal closed. */
  achievement: number
  remaining: number
  unitsRemaining: number
  /** What closed plus what is projected comes to, as a percent of the goal. */
  forecastAchievement: number
}

/** The days a goal counts: from its first day to its last, or to today while it is still going. */
export const windowOfGoal = (
  g: Pick<ProductionGoal, 'periodStart' | 'periodEnd'>,
  today: string,
): DateRange => ({
  from: g.periodStart,
  to: g.periodEnd < today ? g.periodEnd : today,
})

/** True while a goal's period includes the day. */
export const isCurrent = (g: Pick<ProductionGoal, 'periodStart' | 'periodEnd'>, today: string) =>
  g.periodStart <= today && today <= g.periodEnd

export function goalProgress(
  goal: ProductionGoal,
  leads: readonly PerfLead[],
  deals: ReadonlyMap<string, LeadDeal>,
  probability: (stageId: string) => number,
  today: string,
): GoalProgress {
  const window = windowOfGoal(goal, today)
  const projection = projectionOf(leads, deals, probability, scopeOfGoal(goal), window)
  return {
    goal,
    window,
    projection,
    achievement: round((projection.closedRevenue / goal.revenueGoal) * 100),
    remaining: Math.max(0, round(goal.revenueGoal - projection.closedRevenue)),
    unitsRemaining: Math.max(0, goal.unitsGoal - projection.closedUnits),
    forecastAchievement: round(
      ((projection.closedRevenue + projection.projectedRevenue) / goal.revenueGoal) * 100,
    ),
  }
}

export const PERIOD_WORD: Record<GoalPeriod, string> = { YEARLY: 'Year to date', MONTHLY: 'Month to date' }

export interface StageForecast {
  stageId: string
  name: string
  probability: number
  leads: number
  revenue: number
  weighted: number
}

/** The open pipeline by stage: how many leads, what they could bring, and what they are expected to bring. */
export function stageForecast(
  leads: readonly PerfLead[],
  deals: ReadonlyMap<string, LeadDeal>,
  stages: ReadonlyArray<{ id: string; name: string }>,
  probability: (stageId: string) => number,
): StageForecast[] {
  return stages
    .map((s) => {
      const here = leads.filter((l) => l.stageId === s.id && inPipeline(l, deals))
      const revenue = here.reduce((n, l) => n + (l.estimatedRevenue ?? 0), 0)
      return {
        stageId: s.id,
        name: s.name,
        probability: probability(s.id),
        leads: here.length,
        revenue: round(revenue),
        weighted: round(revenue * (probability(s.id) / 100)),
      }
    })
    .filter((r) => r.leads > 0)
}

// --- Commission and production ---------------------------------------------------------------------------------------

export interface CommissionLike {
  userId: string | null
  partnerId: string | null
  commissionType: string
  amount: number
  status: string
  period: string
}

export interface CommissionTotals {
  paid: number
  projected: number
  earned: number
  total: number
}

export function commissionTotals(
  rows: readonly Pick<CommissionLike, 'amount' | 'status'>[],
): CommissionTotals {
  const sum = (s: string) => round(rows.filter((r) => r.status === s).reduce((n, r) => n + r.amount, 0))
  return {
    paid: sum('PAID'),
    projected: sum('PROJECTED'),
    earned: sum('EARNED'),
    total: round(rows.reduce((n, r) => n + r.amount, 0)),
  }
}

/** The people's own commissions (not what is paid out to partners) with what is paid and what is still projected. */
export function commissionByPerson(
  rows: readonly CommissionLike[],
): Array<{ userId: string } & CommissionTotals> {
  const ids = [...new Set(rows.filter((r) => r.userId !== null).map((r) => r.userId as string))]
  return ids.map((userId) => ({ userId, ...commissionTotals(rows.filter((r) => r.userId === userId)) }))
}
