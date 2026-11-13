import { describe, expect, it } from 'vitest'
import {
  commissionByPerson,
  commissionTotals,
  goalProgress,
  inPipeline,
  inRange,
  isCurrent,
  percent,
  projectionOf,
  rangeOf,
  rollUp,
  stageForecast,
  teamPerformance,
  usd,
  usd2,
  windowOfGoal,
  type LeadDeal,
  type PerfLead,
} from '@/features/team-admin/reports/report-model'
import { commissionRecords } from '@/mocks/modules/financial-governance'
import { leadActivities, leads as sampleLeads } from '@/mocks/modules/lead-management'
import { mortgageLoans } from '@/mocks/modules/mortgage-crm'
import { revenueProjections, reportResults } from '@/mocks/modules/dashboard-reporting'
import { pipelineStages } from '@/mocks/modules/pipeline-workflow'
import { transactions } from '@/mocks/modules/offers-transactions'
import { makeInitialReportsState } from '@/redux/team-admin/reports-slice'

const TODAY = '2026-10-20'
const chance = new Map<string, number>(pipelineStages.map((s) => [s.id, s.probabilityPercent]))
const probability = (id: string) => chance.get(id) ?? 0
const perf = (tenantId: string): PerfLead[] =>
  sampleLeads
    .filter((l) => l.tenantId === tenantId)
    .map((l) => ({
      id: l.id,
      status: l.status,
      primaryAgentUserId: l.primaryAgentUserId,
      teamId: l.teamId,
      stageId: l.stageId,
      estimatedRevenue: l.estimatedRevenue ?? null,
      firstResponseMinutes: l.firstResponseMinutes ?? null,
    }))
const dealsOf = (tenantId: string): Map<string, LeadDeal> => {
  const map = new Map<string, LeadDeal>()
  for (const l of mortgageLoans.filter((x) => x.tenantId === tenantId && x.leadId)) {
    const closed = l.status === 'CLOSED'
    map.set(l.leadId as string, {
      closed,
      stopped: l.status === 'WITHDRAWN' || l.status === 'DENIED',
      closedAt: closed ? l.closedAt : null,
    })
  }
  for (const t of transactions.filter((x) => x.tenantId === tenantId && x.leadId)) {
    const closed = t.status === 'CLOSED'
    map.set(t.leadId as string, { closed, stopped: false, closedAt: closed ? t.actualClosingDate : null })
  }
  return map
}
const goals = makeInitialReportsState().goals

describe('money and percent', () => {
  it('writes dollars and percents', () => {
    expect(usd(45000)).toBe('$45,000')
    expect(usd2(770.5)).toBe('$770.50')
    expect(percent(12.345)).toBe('12.3%')
    expect(percent(null)).toBe('-')
    expect(percent(0)).toBe('0%')
  })
})

describe('periods', () => {
  it('gives the first and last day of each period', () => {
    expect(rangeOf('MONTH', TODAY)).toEqual({ from: '2026-10-01', to: TODAY })
    expect(rangeOf('LAST_MONTH', TODAY)).toEqual({ from: '2026-09-01', to: '2026-09-30' })
    expect(rangeOf('LAST_MONTH', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(rangeOf('QUARTER', TODAY)).toEqual({ from: '2026-10-01', to: TODAY })
    expect(rangeOf('QUARTER', '2026-08-02')).toEqual({ from: '2026-07-01', to: '2026-08-02' })
    expect(rangeOf('YTD', TODAY)).toEqual({ from: '2026-01-01', to: TODAY })
    expect(rangeOf('ALL', TODAY).to).toBe(TODAY)
  })
  it('tells whether a moment is in a range, both ends included', () => {
    const r = { from: '2026-10-01', to: '2026-10-20' }
    expect(inRange('2026-10-01T00:00:00Z', r)).toBe(true)
    expect(inRange('2026-10-20T23:59:00Z', r)).toBe(true)
    expect(inRange('2026-09-30T23:59:00Z', r)).toBe(false)
    expect(inRange('2026-10-21T00:00:00Z', r)).toBe(false)
    expect(inRange(null, r)).toBe(false)
  })
})

describe('the projection matches the sample’s own figures', () => {
  it('works out closed and projected revenue and units for every goal of the sample', () => {
    const t = ['tenant_001', 'tenant_002', 'tenant_003', 'tenant_004']
    for (const tenantId of t) {
      for (const goal of goals.filter((g) => g.tenantId === tenantId)) {
        const sample = revenueProjections.find((p) => p.goalId === goal.id)!
        const p = goalProgress(goal, perf(tenantId), dealsOf(tenantId), probability, TODAY)
        expect([goal.id, p.projection.closedRevenue, p.projection.closedUnits]).toEqual([
          goal.id,
          sample.closedRevenue,
          sample.closedUnits,
        ])
        expect([goal.id, p.projection.projectedRevenue, p.projection.projectedUnits]).toEqual([
          goal.id,
          sample.projectedRevenue,
          sample.projectedUnits,
        ])
        expect([goal.id, p.achievement]).toEqual([goal.id, sample.goalAchievementPercent])
        expect([goal.id, p.remaining]).toEqual([goal.id, sample.remainingToGoal])
        expect(p.projection.pipelineCount).toBe(sample.activePipelineCount)
      }
    }
  })
  it('lists the same leads in the pipeline as the sample', () => {
    const sample = revenueProjections.find((p) => p.id === 'revenue_projection_001')!
    const p = projectionOf(
      perf('tenant_001'),
      dealsOf('tenant_001'),
      probability,
      { type: 'COMPANY', teamId: null, userId: null },
      { from: '2026-01-01', to: TODAY },
    )
    expect([...p.pipelineLeadIds].sort()).toEqual([...sample.pipelineLeadIds].sort())
    expect(p.closedLeadIds).toEqual(sample.closedDealIds.map(() => 'lead_005'))
  })
})

describe('the pipeline', () => {
  const lead = (over: Partial<PerfLead>): PerfLead => ({
    id: 'l',
    status: 'NEW',
    primaryAgentUserId: 'u',
    teamId: 't',
    stageId: 'stage_033',
    estimatedRevenue: 1000,
    firstResponseMinutes: null,
    ...over,
  })
  it('holds a lead that is worked, and leaves out a lost, merged or finished one', () => {
    const deals = new Map<string, LeadDeal>([
      ['closed', { closed: true, stopped: false, closedAt: '2026-08-01T00:00:00Z' }],
      ['stopped', { closed: false, stopped: true, closedAt: null }],
      ['open', { closed: false, stopped: false, closedAt: null }],
    ])
    expect(inPipeline(lead({}), deals)).toBe(true)
    expect(inPipeline(lead({ id: 'open' }), deals)).toBe(true)
    expect(inPipeline(lead({ id: 'closed' }), deals)).toBe(false)
    expect(inPipeline(lead({ id: 'stopped' }), deals)).toBe(false)
    expect(inPipeline(lead({ status: 'DEAD' }), deals)).toBe(false)
    expect(inPipeline(lead({ status: 'MERGED' }), deals)).toBe(false)
  })
  it('weights each lead by the chance to close of its stage, for the company, a team or a person', () => {
    const leads = [
      lead({ id: 'a', stageId: 'stage_033', estimatedRevenue: 1000, primaryAgentUserId: 'u1', teamId: 't1' }),
      lead({ id: 'b', stageId: 'stage_039', estimatedRevenue: 2000, primaryAgentUserId: 'u2', teamId: 't1' }),
      lead({ id: 'c', stageId: 'stage_033', estimatedRevenue: null, primaryAgentUserId: 'u2', teamId: 't2' }),
    ]
    const r = { from: '2026-01-01', to: TODAY }
    const all = projectionOf(
      leads,
      new Map(),
      probability,
      { type: 'COMPANY', teamId: null, userId: null },
      r,
    )
    const p33 = probability('stage_033') / 100
    const p39 = probability('stage_039') / 100
    expect(all.projectedRevenue).toBeCloseTo(1000 * p33 + 2000 * p39, 2)
    expect(all.projectedUnits).toBeCloseTo(2 * p33 + p39, 2)
    expect(all.pipelineCount).toBe(3)
    expect(
      projectionOf(leads, new Map(), probability, { type: 'TEAM', teamId: 't1', userId: null }, r)
        .pipelineCount,
    ).toBe(2)
    expect(
      projectionOf(leads, new Map(), probability, { type: 'INDIVIDUAL', teamId: null, userId: 'u2' }, r)
        .pipelineCount,
    ).toBe(2)
    expect(
      projectionOf(leads, new Map(), probability, { type: 'INDIVIDUAL', teamId: null, userId: 'nobody' }, r)
        .projectedRevenue,
    ).toBe(0)
  })
  it('counts a deal as closed only inside the window', () => {
    const leads = [lead({ id: 'a', estimatedRevenue: 500 })]
    const deals = new Map<string, LeadDeal>([
      ['a', { closed: true, stopped: false, closedAt: '2026-09-15T00:00:00Z' }],
    ])
    const scope = { type: 'COMPANY' as const, teamId: null, userId: null }
    expect(
      projectionOf(leads, deals, probability, scope, { from: '2026-09-01', to: '2026-09-30' }),
    ).toMatchObject({ closedRevenue: 500, closedUnits: 1 })
    expect(projectionOf(leads, deals, probability, scope, { from: '2026-10-01', to: TODAY })).toMatchObject({
      closedRevenue: 0,
      closedUnits: 0,
    })
  })
  it('groups the open pipeline by stage, leaving out empty stages', () => {
    const leads = [
      lead({ id: 'a', stageId: 'stage_033', estimatedRevenue: 1000 }),
      lead({ id: 'b', stageId: 'stage_033', estimatedRevenue: 500 }),
      lead({ id: 'c', stageId: 'stage_039', status: 'DEAD' }),
    ]
    const rows = stageForecast(
      leads,
      new Map(),
      [
        { id: 'stage_033', name: 'New Lead' },
        { id: 'stage_039', name: 'Clear to Close' },
      ],
      probability,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      name: 'New Lead',
      leads: 2,
      revenue: 1500,
      weighted: 1500 * (probability('stage_033') / 100),
    })
  })
})

describe('goal progress', () => {
  const goal = goals.find((g) => g.id === 'production_goal_001')!
  it('works out the window, the achievement and what is left, and clamps what is left at nothing', () => {
    expect(windowOfGoal(goal, TODAY)).toEqual({ from: '2026-01-01', to: TODAY })
    expect(windowOfGoal(goal, '2027-03-01')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(isCurrent(goal, TODAY)).toBe(true)
    expect(isCurrent(goal, '2027-01-01')).toBe(false)
    const p = goalProgress(goal, perf('tenant_001'), dealsOf('tenant_001'), probability, TODAY)
    expect(p).toMatchObject({ achievement: 6.84, remaining: 41920, unitsRemaining: 14 })
    expect(p.forecastAchievement).toBeCloseTo(((3080 + 9485.5) / 45000) * 100, 1)
    const small = goalProgress(
      { ...goal, revenueGoal: 1000, unitsGoal: 0 },
      perf('tenant_001'),
      dealsOf('tenant_001'),
      probability,
      TODAY,
    )
    expect(small.remaining).toBe(0)
    expect(small.unitsRemaining).toBe(0)
  })
})

describe('team performance', () => {
  const rows = teamPerformance(
    ['user_012', 'user_013', 'user_999'],
    perf('tenant_001'),
    leadActivities.filter((a) => a.tenantId === 'tenant_001'),
    dealsOf('tenant_001'),
    rangeOf('ALL', TODAY),
  )
  it('matches the sample report for response time and outbound activity', () => {
    const sample = reportResults.find((r) => r.id === 'report_result_019')!.rows as Array<{
      userId: string
      avgFirstResponseMinutes: number
      outboundActivities: number
      conversionRatePercent: number
    }>
    for (const s of sample) {
      const r = rows.find((x) => x.userId === s.userId)!
      expect(r.avgFirstResponse).toBe(s.avgFirstResponseMinutes)
      expect(r.outbound).toBe(s.outboundActivities)
    }
    expect(rows[0].conversion).toBe(50)
  })
  it('counts leads without merged duplicates, calls, emails and texts, and the deals closed in the period', () => {
    expect(rows[0]).toMatchObject({
      userId: 'user_012',
      leads: 8,
      converted: 4,
      calls: 13,
      emails: 12,
      texts: 6,
      outbound: 31,
      appointments: 6,
      dealsClosed: 1,
      revenueClosed: 3080,
    })
    expect(rows[1]).toMatchObject({ userId: 'user_013', leads: 6, converted: 3, conversion: 50 })
    expect(rows[2]).toMatchObject({
      leads: 0,
      conversion: null,
      avgFirstResponse: null,
      outbound: 0,
      revenueClosed: 0,
    })
  })
  it('counts activity only inside the period', () => {
    const month = teamPerformance(
      ['user_012'],
      perf('tenant_001'),
      leadActivities.filter((a) => a.tenantId === 'tenant_001'),
      dealsOf('tenant_001'),
      rangeOf('MONTH', TODAY),
    )[0]
    expect(month.outbound).toBeLessThan(31)
    expect(month.dealsClosed).toBe(0)
    expect(month.leads).toBe(8)
  })
  it('rolls up a group: sums, and the conversion over all their leads', () => {
    const all = rollUp(rows)
    expect(all).toMatchObject({
      leads: 14,
      converted: 7,
      conversion: 50,
      outbound: 55,
      dealsClosed: 1,
      revenueClosed: 3080,
    })
    expect(all.avgFirstResponse).toBeCloseTo(245.5, 1)
    expect(rollUp([])).toMatchObject({ leads: 0, conversion: null, avgFirstResponse: null, outbound: 0 })
  })
})

describe('commissions', () => {
  const t1 = commissionRecords.filter((c) => c.tenantId === 'tenant_001')
  it('adds what is paid, projected and earned, and the total', () => {
    expect(commissionTotals(t1)).toMatchObject({ paid: 4158, projected: 19335, total: 23493 })
    expect(commissionTotals([])).toEqual({ paid: 0, projected: 0, earned: 0, total: 0 })
    expect(
      commissionTotals([
        { amount: 10.1, status: 'PAID' },
        { amount: 0.2, status: 'PAID' },
        { amount: 5, status: 'EARNED' },
      ]),
    ).toEqual({ paid: 10.3, projected: 0, earned: 5, total: 15.3 })
  })
  it('lists each person’s commission, leaving out what is paid out to partners', () => {
    const rows = commissionByPerson(t1)
    expect(rows.map((r) => r.userId).sort()).toEqual(['user_011', 'user_012', 'user_013'])
    expect(rows.find((r) => r.userId === 'user_012')).toMatchObject({
      paid: 3080,
      projected: 15640,
    })
  })
})
