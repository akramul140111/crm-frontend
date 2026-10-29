import { z } from 'zod'
import { copyName, nextRecordId, sameName } from '@/features/super-admin/pipeline-builder/shared/records'
import {
  copyStages,
  newStageForm,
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

export interface TemplateSummary {
  total: number
  active: number
  inactive: number
  draft: number
  /** Templates that at least one pipeline was made from. */
  inUse: number
}

export function summarizeTemplates(
  templates: readonly PipelineTemplate[],
  pipelines: readonly Pipeline[],
): TemplateSummary {
  const used = new Set(pipelines.map((p) => p.templateId))
  return {
    total: templates.length,
    active: templates.filter((t) => t.status === 'ACTIVE').length,
    inactive: templates.filter((t) => t.status === 'INACTIVE').length,
    draft: templates.filter((t) => t.status === 'DRAFT').length,
    inUse: templates.filter((t) => used.has(t.id)).length,
  }
}

/** The pipelines that were made from a template. */
export const pipelinesFrom = (pipelines: readonly Pipeline[], templateId: string) =>
  pipelines.filter((p) => p.templateId === templateId)

export const templateNameTaken = (templates: readonly PipelineTemplate[], name: string, exceptId?: string) =>
  templates.some((t) => t.id !== exceptId && sameName(t.name, name))

export const templateSchema = z.object({
  name: z.string().trim().min(1, 'Enter a template name').max(80, 'Use 80 characters or fewer'),
  description: z.string().trim().min(1, 'Describe the template').max(300, 'Use 300 characters or fewer'),
  pipelineType: z.enum(PIPELINE_TYPES, { error: 'Choose a category' }),
  status: z.enum(PIPELINE_STATUSES),
  stages: stagesSchema,
})
export type TemplateFormValues = z.infer<typeof templateSchema>
export type TemplateFormInput = z.input<typeof templateSchema>

/** A new template starts with the first and the last stage of every documented pipeline; the rest is added. */
export const starterStages = (): StageFormValues[] => [
  { ...newStageForm(), name: 'New Lead', probabilityPercent: '5', slaDays: '1', stuckAfterDays: '2' },
  { ...newStageForm(), name: 'Closed', probabilityPercent: '100', category: 'WON' },
]

export const emptyTemplateForm = (crm: CrmModule): TemplateFormInput => ({
  name: '',
  description: '',
  pipelineType: crm === 'mortgage' ? 'PURCHASE' : 'BUYER',
  status: 'DRAFT',
  stages: starterStages(),
})

export const templateToForm = (template: PipelineTemplate): TemplateFormInput => ({
  name: template.name,
  description: template.description,
  pipelineType: template.pipelineType,
  status: template.status,
  stages: template.stages.map(stageToForm),
})

/** A copy of a template for the same CRM: a draft of version 1 with its own ids, owned by the platform and pushed to no one. */
export function duplicateTemplate(
  template: PipelineTemplate,
  templates: readonly PipelineTemplate[],
  actorUserId: string,
  at: string,
): PipelineTemplate {
  const id = nextRecordId(
    'tpl',
    template.crm,
    templates.map((t) => t.id),
  )
  return {
    ...structuredClone(template),
    id,
    scope: 'SYSTEM',
    resellerId: null,
    name: copyName(
      template.name,
      templates.map((t) => t.name),
    ),
    status: 'DRAFT',
    version: 1,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: [],
    sourceTemplateId: template.id,
    stages: copyStages(template.stages, id),
    createdByUserId: actorUserId,
    createdAt: at,
    updatedAt: at,
  }
}
