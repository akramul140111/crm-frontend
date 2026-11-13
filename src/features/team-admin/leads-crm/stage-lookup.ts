import type { StageOption } from '@/features/team-admin/leads-crm/leads-data'
import type { Pipeline } from '@/mocks/pipeline-builder/types'

/** The names and stages of the pipelines as they are now, so a stage renamed or added on the Pipelines page shows on the lead pages. */
export interface StageLookup {
  /** The name of a stage, or "No stage" when it is gone. */
  stageName: (stageId: string | null | undefined) => string
  /** The name of a pipeline, or "Pipeline" when it is gone. */
  pipelineName: (pipelineId: string | null | undefined) => string
  /** The stages of a pipeline in order; none for a pipeline that is gone. */
  stagesOf: (pipelineId: string) => StageOption[]
}

/** Builds the lookup from the pipelines of a CRM. */
export function makeStageLookup(pipelines: readonly Pipeline[]): StageLookup {
  const stageNames = new Map<string, string>()
  for (const pipeline of pipelines) for (const stage of pipeline.stages) stageNames.set(stage.id, stage.name)
  return {
    stageName: (id) => (id ? (stageNames.get(id) ?? 'No stage') : 'No stage'),
    pipelineName: (id) => pipelines.find((p) => p.id === id)?.name ?? 'Pipeline',
    stagesOf: (pipelineId) =>
      (pipelines.find((p) => p.id === pipelineId)?.stages ?? []).map((stage, index) => ({
        id: stage.id,
        name: stage.name,
        order: index + 1,
        category: stage.category,
        slaDays: stage.slaDays,
        stuckAfterDays: stage.stuckAfterDays,
      })),
  }
}
