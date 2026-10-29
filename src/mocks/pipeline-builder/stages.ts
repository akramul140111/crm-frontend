import { pipelineStages } from '@/mocks/modules/pipeline-workflow'
import type { PipelineStage, StageCategory } from '@/mocks/pipeline-builder/types'

/**
 * The stages the generated pipeline data (`15-pipeline-workflow/pipeline-stages.json`) gives a pipeline, in
 * order. The Pipeline Builder starts from them so its stage names, probabilities and SLAs are the documented
 * ones (features PDF 1.7 and 2.2).
 */
export function stagesOf(pipelineId: string): PipelineStage[] {
  return pipelineStages
    .filter((s) => s.pipelineId === pipelineId)
    .sort((a, b) => a.order - b.order)
    .map((s) => ({
      id: s.id,
      name: s.name,
      probabilityPercent: s.probabilityPercent,
      category: s.stageCategory as StageCategory,
      slaDays: s.slaDays,
      stuckAfterDays: s.stuckAfterDays,
      requiredFields: [...s.requiredFields],
      mappedMilestone: s.mappedMilestone,
    }))
}

/** The same stages under new ids, so a new record never shares a stage id with another. */
export const restage = (prefix: string, stages: readonly PipelineStage[]): PipelineStage[] =>
  stages.map((s, index) => ({ ...s, id: `${prefix}_s${index + 1}`, requiredFields: [...s.requiredFields] }))
