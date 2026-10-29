import { z } from 'zod'
import { copyName, nextRecordId, sameName } from '@/features/super-admin/pipeline-builder/shared/records'
import {
  copyStages,
  stagesSchema,
  stageToForm,
  type StageFormValues,
} from '@/features/super-admin/pipeline-builder/shared/stage-form'
import type { CrmModule } from '@/lib/crm-module'
import {
  PIPELINE_STATUSES,
  PIPELINE_TYPES,
  type Pipeline,
  type PipelineTemplate,
} from '@/mocks/pipeline-builder/types'

export interface PipelineSummary {
  total: number
  active: number
  inactive: number
  draft: number
  /** Customers that have at least one pipeline. */
  customers: number
}

export function summarizePipelines(pipelines: readonly Pipeline[]): PipelineSummary {
  return {
    total: pipelines.length,
    active: pipelines.filter((p) => p.status === 'ACTIVE').length,
    inactive: pipelines.filter((p) => p.status === 'INACTIVE').length,
    draft: pipelines.filter((p) => p.status === 'DRAFT').length,
    customers: new Set(pipelines.map((p) => p.tenantId)).size,
  }
}

/** The name of the template a pipeline was made from, or its id when the template is gone. */
export const templateNameOf = (templates: readonly PipelineTemplate[], templateId: string) =>
  templates.find((t) => t.id === templateId)?.name ?? templateId

/** A customer cannot have two pipelines with the same name (different customers can). */
export const pipelineNameTaken = (
  pipelines: readonly Pipeline[],
  tenantId: string,
  name: string,
  exceptId?: string,
) => pipelines.some((p) => p.id !== exceptId && p.tenantId === tenantId && sameName(p.name, name))

export const pipelineSchema = z.object({
  name: z.string().trim().min(1, 'Enter a pipeline name').max(80, 'Use 80 characters or fewer'),
  description: z.string().trim().min(1, 'Describe the pipeline').max(300, 'Use 300 characters or fewer'),
  tenantId: z.string().min(1, 'Choose a customer'),
  templateId: z.string().min(1, 'Choose a template'),
  pipelineType: z.enum(PIPELINE_TYPES, { error: 'Choose a type' }),
  status: z.enum(PIPELINE_STATUSES),
  stages: stagesSchema,
})
export type PipelineFormValues = z.infer<typeof pipelineSchema>
export type PipelineFormInput = z.input<typeof pipelineSchema>

export const emptyPipelineForm = (crm: CrmModule): PipelineFormInput => ({
  name: '',
  description: '',
  tenantId: '',
  templateId: '',
  pipelineType: crm === 'mortgage' ? 'PURCHASE' : 'BUYER',
  status: 'DRAFT',
  stages: [],
})

export const pipelineToForm = (pipeline: Pipeline): PipelineFormInput => ({
  name: pipeline.name,
  description: pipeline.description,
  tenantId: pipeline.tenantId,
  templateId: pipeline.templateId,
  pipelineType: pipeline.pipelineType,
  status: pipeline.status,
  stages: pipeline.stages.map(stageToForm),
})

/** The stages of a template as form rows for a new pipeline: the same stages, each to get an id of its own. */
export const stagesFromTemplate = (template: PipelineTemplate): StageFormValues[] =>
  template.stages.map((stage) => ({ ...stageToForm(stage), stageId: '' }))

/** A copy of a pipeline for the same customer and template: a draft of version 1 with its own ids. */
export function duplicatePipeline(
  pipeline: Pipeline,
  pipelines: readonly Pipeline[],
  actorUserId: string,
  at: string,
): Pipeline {
  const id = nextRecordId(
    'pipe',
    pipeline.crm,
    pipelines.map((p) => p.id),
  )
  return {
    ...structuredClone(pipeline),
    id,
    name: copyName(
      pipeline.name,
      pipelines.filter((p) => p.tenantId === pipeline.tenantId).map((p) => p.name),
    ),
    status: 'DRAFT',
    version: 1,
    isLocked: false,
    stages: copyStages(pipeline.stages, id),
    createdByUserId: actorUserId,
    createdAt: at,
    updatedAt: at,
  }
}
