import { describe, expect, it } from 'vitest'
import { pipelineName, stageName, stagesOf } from '@/features/team-admin/leads-crm/leads-data'
import { makeStageLookup } from '@/features/team-admin/leads-crm/stage-lookup'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'
import { realtorPipelines } from '@/mocks/pipeline-builder/realtor-pipelines'
import type { Pipeline } from '@/mocks/pipeline-builder/types'

const pipelines: Pipeline[] = [...mortgagePipelines, ...realtorPipelines]
const lookup = makeStageLookup(pipelines)

describe('makeStageLookup', () => {
  it('gives the same names and stages as the sample data for the sample pipelines', () => {
    // The lead pages used to read the sample; the pipelines they now read must start out the same.
    const checked = pipelines.filter((p) => stagesOf(p.id).length > 0)
    expect(checked.length).toBeGreaterThan(0)
    for (const p of checked) {
      expect(lookup.stagesOf(p.id), p.id).toEqual(stagesOf(p.id))
      expect(lookup.pipelineName(p.id), p.id).toBe(pipelineName(p.id))
      for (const s of stagesOf(p.id)) expect(lookup.stageName(s.id), s.id).toBe(stageName(s.id))
    }
  })

  it('shows a stage under the name it has now', () => {
    const [first] = mortgagePipelines
    const renamed: Pipeline = {
      ...first,
      stages: first.stages.map((s, i) => (i === 0 ? { ...s, name: 'Brand new name' } : s)),
    }
    const live = makeStageLookup([renamed])
    expect(live.stageName(first.stages[0].id)).toBe('Brand new name')
    expect(live.stagesOf(first.id)[0].name).toBe('Brand new name')
  })

  it('lists a stage added to a pipeline, in its place', () => {
    const [first] = mortgagePipelines
    const added: Pipeline = {
      ...first,
      stages: [...first.stages, { ...first.stages[0], id: 'stage_new', name: 'Added stage' }],
    }
    const stages = makeStageLookup([added]).stagesOf(first.id)
    expect(stages.at(-1)).toMatchObject({
      id: 'stage_new',
      name: 'Added stage',
      order: first.stages.length + 1,
    })
  })

  it('says "No stage" and "Pipeline" for ones that are gone, and for no id', () => {
    expect(lookup.stageName('gone')).toBe('No stage')
    expect(lookup.stageName(null)).toBe('No stage')
    expect(lookup.stageName(undefined)).toBe('No stage')
    expect(lookup.pipelineName('gone')).toBe('Pipeline')
    expect(lookup.pipelineName(null)).toBe('Pipeline')
    expect(lookup.stagesOf('gone')).toEqual([])
  })

  it('has nothing for no pipelines', () => {
    const empty = makeStageLookup([])
    expect(empty.stagesOf('x')).toEqual([])
    expect(empty.stageName('x')).toBe('No stage')
  })
})
