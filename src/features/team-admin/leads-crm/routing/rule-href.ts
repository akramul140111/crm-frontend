import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a routing rule's own page: `/team-admin/<crm>/lead-routing/<id>`. */
export const ruleHref = (crm: CrmModule, ruleId: string) => crmPath(crm, `/team-admin/lead-routing/${ruleId}`)
