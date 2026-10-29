import type { CrmModule } from '@/lib/crm-module'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'
import { mortgageTemplates } from '@/mocks/pipeline-builder/mortgage-templates'
import { realtorPipelines } from '@/mocks/pipeline-builder/realtor-pipelines'
import { realtorTemplates } from '@/mocks/pipeline-builder/realtor-templates'
import type { Pipeline, PipelineTemplate } from '@/mocks/pipeline-builder/types'

/** Everything the Pipeline Builder pages keep for one CRM product. */
export interface CrmPipelineBuilderData {
  templates: PipelineTemplate[]
  pipelines: Pipeline[]
}

/** A deep copy, so a store never shares a record, or a stage, with another store or product. */
const copy = <T extends object>(rows: readonly T[]): T[] => rows.map((row) => structuredClone(row))

/** A fresh copy of one product's templates and pipelines. */
export function initialCrmPipelineBuilderData(crm: CrmModule): CrmPipelineBuilderData {
  return crm === 'mortgage'
    ? { templates: copy(mortgageTemplates), pipelines: copy(mortgagePipelines) }
    : { templates: copy(realtorTemplates), pipelines: copy(realtorPipelines) }
}
