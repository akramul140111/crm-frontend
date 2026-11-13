import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a lead source's own page: `/team-admin/<crm>/lead-sources/<id>`. */
export const sourceHref = (crm: CrmModule, sourceId: string) =>
  crmPath(crm, `/team-admin/lead-sources/${sourceId}`)
