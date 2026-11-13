import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a pipeline's own page: `/team-admin/<crm>/pipelines/<id>`. */
export const pipelineHref = (crm: CrmModule, pipelineId: string) =>
  crmPath(crm, `/team-admin/pipelines/${pipelineId}`)
