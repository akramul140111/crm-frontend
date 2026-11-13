import { describe, expect, it } from 'vitest'
import {
  daysText,
  pipelineLeadRows,
  pipelineTotals,
  stageStats,
} from '@/features/team-admin/automation/pipeline-detail-data'
import type { StageTask } from '@/features/team-admin/automation/automation-types'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { Pipeline, PipelineStage } from '@/mocks/pipeline-builder/types'

const stage = (id: string, patch: Partial<PipelineStage> = {}): PipelineStage => ({
  id,
  name: id.toUpperCase(),
  probabilityPercent: 50,
  category: 'OPEN',
  slaDays: 10,
  stuckAfterDays: 20,
  requiredFields: [],
  mappedMilestone: null,
  ...patch,
})
const pipeline = {
  id: 'p1',
  stages: [
    stage('s1', { probabilityPercent: 20 }),
    stage('s2', { probabilityPercent: 80 }),
    stage('s3', { slaDays: null }),
  ],
} as unknown as Pipeline
const lead = (id: string, patch: Partial<LeadRecord> = {}): LeadRecord =>
  ({
    id,
    pipelineId: 'p1',
    stageId: 's1',
    status: 'NEW',
    daysInStage: 1,
    isStuck: false,
    estimatedValue: 1000,
    contactName: id,
    ...patch,
  }) as LeadRecord

const leads = [
  lead('a', { daysInStage: 2 }), // on time
  lead('b', { daysInStage: 9 }), // 90 percent of 10 days: nearly late
  lead('c', { daysInStage: 12 }), // past the limit
  lead('d', { stageId: 's2', daysInStage: 25 }), // stuck (25 >= 20)
  lead('e', { stageId: 's2', status: 'CONVERTED', estimatedValue: 5000 }), // finished: never late, not open
  lead('f', { stageId: 's3', daysInStage: 400, estimatedValue: null }), // stage with no limit
  lead('g', { status: 'MERGED' }), // a merged duplicate is left out
  lead('h', { pipelineId: 'other' }), // another pipeline
]

describe('pipelineLeadRows', () => {
  it('keeps the pipeline’s own leads, leaves merged ones out, and orders by stage then longest-waiting', () => {
    const rows = pipelineLeadRows(pipeline, leads)
    expect(rows.map((r) => r.lead.id)).toEqual(['c', 'b', 'a', 'd', 'e', 'f'])
    expect(rows.map((r) => r.place)).toEqual([1, 1, 1, 2, 2, 3])
  })

  it('works out the time-limit state of each lead', () => {
    const sla = Object.fromEntries(pipelineLeadRows(pipeline, leads).map((r) => [r.lead.id, r.sla]))
    expect(sla).toEqual({ a: null, b: 'APPROACHING', c: 'PAST', d: 'STUCK', e: null, f: null })
  })

  it('gives a lead in a removed stage place 0 and no stage', () => {
    const [row] = pipelineLeadRows(pipeline, [lead('x', { stageId: 'gone' })])
    expect(row).toMatchObject({ place: 0, stage: undefined, sla: null })
  })

  it('returns nothing for no leads', () => {
    expect(pipelineLeadRows(pipeline, [])).toEqual([])
  })
})

describe('stageStats', () => {
  const rows = pipelineLeadRows(pipeline, leads)
  const tasks = [
    { pipelineId: 'p1', stageId: 's1', isMandatory: true },
    { pipelineId: 'p1', stageId: 's1', isMandatory: false },
    { pipelineId: 'p2', stageId: 's1', isMandatory: true },
  ] as StageTask[]
  const stats = stageStats(pipeline, rows, tasks, [
    { pipelineId: 'p1', stageId: 's2' },
    { pipelineId: 'p1', stageId: 's2' },
    { pipelineId: 'other', stageId: 's2' },
  ])

  it('counts leads, open value and health for each stage', () => {
    expect(stats.map((s) => [s.stage.id, s.leads, s.value, s.approaching, s.past, s.stuck])).toEqual([
      ['s1', 3, 3000, 1, 1, 0],
      ['s2', 2, 1000, 0, 0, 1],
      ['s3', 1, 0, 0, 0, 0],
    ])
  })

  it('averages the days in a stage, and has no average for an empty one', () => {
    expect(stats[0].averageDays).toBeCloseTo((2 + 9 + 12) / 3, 1)
    const empty = stageStats(pipeline, [], [], [])
    expect(empty.every((s) => s.averageDays === null && s.share === 0)).toBe(true)
  })

  it('counts only this pipeline’s tasks and automations', () => {
    expect([stats[0].tasks, stats[0].requiredTasks]).toEqual([2, 1])
    expect(stats[1].automations).toBe(2)
    expect(stats[2].automations).toBe(0)
  })

  it('sizes the bar against the busiest stage', () => {
    expect(stats.map((s) => s.share)).toEqual([1, 2 / 3, 1 / 3])
  })
})

describe('pipelineTotals', () => {
  it('counts every lead, the open ones, their value and the forecast by chance to close', () => {
    const t = pipelineTotals(pipelineLeadRows(pipeline, leads))
    expect(t.leads).toBe(6)
    expect(t.open).toBe(5)
    expect(t.openValue).toBe(4000)
    // a, b, c at 20 percent of 1000, d at 80 percent of 1000, f has no value.
    expect(t.forecast).toBe(600 + 800)
  })

  it('splits the open leads by health, and counts the late ones', () => {
    const t = pipelineTotals(pipelineLeadRows(pipeline, leads))
    expect([t.onTrack, t.approaching, t.past, t.stuck, t.late]).toEqual([2, 1, 1, 1, 2])
    expect(t.onTrack + t.approaching + t.past + t.stuck).toBe(t.open)
  })

  it('is all zeroes for a pipeline with no leads', () => {
    expect(pipelineTotals([])).toEqual({
      leads: 0,
      open: 0,
      openValue: 0,
      forecast: 0,
      onTrack: 0,
      approaching: 0,
      past: 0,
      stuck: 0,
      late: 0,
    })
  })
})

describe('daysText', () => {
  it('writes days, one day, and the words for no limit', () => {
    expect(daysText(5, 'No limit')).toBe('5 days')
    expect(daysText(1, 'No limit')).toBe('1 day')
    expect(daysText(null, 'No limit')).toBe('No limit')
    expect(daysText(0, 'No limit')).toBe('0 days')
  })
})
