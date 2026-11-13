import { describe, expect, it } from 'vitest'
import {
  describeChanges,
  leadsByStage,
  leadsInPipeline,
  removalProblem,
  removedStages,
  summarizeChanges,
  tasksOfStage,
} from '@/features/team-admin/automation/pipeline-model'
import type { StageTask } from '@/features/team-admin/automation/automation-types'
import type { PipelineStage } from '@/mocks/pipeline-builder/types'

const stage = (id: string, name: string, over: Partial<PipelineStage> = {}): PipelineStage => ({
  id,
  name,
  probabilityPercent: 10,
  category: 'OPEN',
  slaDays: 5,
  stuckAfterDays: 10,
  requiredFields: [],
  mappedMilestone: null,
  ...over,
})
const base = {
  name: 'Purchase',
  description: 'Home loans',
  pipelineType: 'PURCHASE' as const,
  status: 'ACTIVE' as const,
  stages: [
    stage('s1', 'New'),
    stage('s2', 'Processing'),
    stage('s3', 'Closed', { category: 'WON', slaDays: null, stuckAfterDays: null }),
  ],
}
const lead = (pipelineId: string, stageId: string, status = 'NEW') =>
  ({ pipelineId, stageId, status }) as never

describe('leadsByStage', () => {
  const leads = [
    lead('p', 's1'),
    lead('p', 's1'),
    lead('p', 's2'),
    lead('other', 's1'),
    lead('p', 's1', 'MERGED'),
  ]
  it('counts the leads in each stage of a pipeline, leaving out merged ones and other pipelines', () => {
    expect(Object.fromEntries(leadsByStage(leads, 'p'))).toEqual({ s1: 2, s2: 1 })
    expect(leadsByStage(leads, 'none').size).toBe(0)
    expect(leadsByStage([], 'p').size).toBe(0)
  })
  it('counts the leads of a pipeline', () => {
    expect(leadsInPipeline(leads, 'p')).toBe(3)
    expect(leadsInPipeline(leads, 'none')).toBe(0)
  })
})

describe('removing stages', () => {
  const leads = [lead('p', 's2'), lead('p', 's2'), lead('p', 's3')]
  const automations = [
    { pipelineId: 'p', stageId: 's3' },
    { pipelineId: 'q', stageId: 's3' },
  ]
  it('finds the stages a change takes out, with the leads and automations still in them', () => {
    const removals = removedStages(base.stages, new Set(['s1']), 'p', leads, automations)
    expect(removals.map((r) => [r.stage.id, r.leads, r.automations])).toEqual([
      ['s2', 2, 0],
      ['s3', 1, 1],
    ])
  })
  it('says why they cannot go, and is silent when they are empty', () => {
    const removals = removedStages(base.stages, new Set(['s1']), 'p', leads, automations)
    expect(removalProblem(removals)).toBe(
      '“Processing” still has 2 leads; “Closed” still has 1 lead and 1 automation. Move the leads and change the automations first.',
    )
    expect(removalProblem(removedStages(base.stages, new Set(['s1']), 'p', [], []))).toBeNull()
    expect(
      removalProblem(removedStages(base.stages, new Set(['s1', 's2', 's3']), 'p', leads, automations)),
    ).toBeNull()
  })
})

describe('describeChanges', () => {
  it('says nothing changed when nothing did', () => {
    expect(describeChanges(base, structuredClone(base))).toEqual([])
    expect(summarizeChanges([])).toBe('Saved with no visible change')
  })
  it('describes changes to the pipeline itself', () => {
    const changes = describeChanges(base, {
      ...base,
      name: 'Purchases',
      description: 'New words',
      pipelineType: 'REFINANCE',
      status: 'INACTIVE',
    })
    expect(changes.map((c) => c.summary)).toEqual([
      'Renamed the pipeline “Purchase” to “Purchases”',
      'Changed the description',
      'Type PURCHASE → REFINANCE',
      'Status ACTIVE → INACTIVE',
    ])
    expect(changes[0].previous).toEqual({ name: 'Purchase' })
  })
  it('describes added, removed, renamed and reordered stages', () => {
    const next = {
      ...base,
      stages: [base.stages[1], base.stages[0], stage('s9', 'Funding')],
    }
    const text = describeChanges(base, next).map((c) => c.summary)
    expect(text).toEqual(['Removed the stage “Closed”', 'Added the stage “Funding”', 'Reordered the stages'])
    const renamed = describeChanges(base, {
      ...base,
      stages: [{ ...base.stages[0], name: 'Intake' }, base.stages[1], base.stages[2]],
    })
    expect(renamed.map((c) => c.summary)).toEqual(['Renamed “New” to “Intake”'])
  })
  it('describes changes to a stage: chance, SLA, stuck limit, kind and required fields', () => {
    const next = {
      ...base,
      stages: [
        {
          ...base.stages[0],
          probabilityPercent: 35,
          slaDays: 7,
          stuckAfterDays: null,
          category: 'POST_CLOSE' as const,
          requiredFields: ['loanAmount'],
        },
        base.stages[1],
        { ...base.stages[2], slaDays: 3 },
      ],
    }
    expect(describeChanges(base, next).map((c) => c.summary)).toEqual([
      'New probability 10% → 35%',
      'New SLA 5 days → 7 days',
      'New stuck after 10 days → never',
      'New kind OPEN → POST_CLOSE',
      'New required fields changed',
      'Closed SLA no limit → 3 days',
    ])
  })
  it('joins several changes into one line', () => {
    expect(
      summarizeChanges([
        { summary: 'A', previous: {} },
        { summary: 'B', previous: {} },
      ]),
    ).toBe('A; B')
  })
})

describe('tasksOfStage', () => {
  const task = (id: string, title: string, isMandatory: boolean, stageId = 's1'): StageTask => ({
    id,
    pipelineId: 'p',
    stageId,
    tenantId: 't',
    title,
    taskTypeId: 'x',
    isMandatory,
    dueOffsetHours: 24,
    assigneeRoleId: 'r',
  })
  it('lists the tasks of a stage, required ones first and then by title', () => {
    const tasks = [
      task('1', 'Zeta', false),
      task('2', 'Alpha', false),
      task('3', 'Mid', true),
      task('4', 'Other stage', true, 's2'),
    ]
    expect(tasksOfStage(tasks, 'p', 's1').map((t) => t.title)).toEqual(['Mid', 'Alpha', 'Zeta'])
    expect(tasksOfStage(tasks, 'q', 's1')).toEqual([])
  })
})
