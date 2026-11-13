import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a lead's own page: `/team-admin/<crm>/leads/<id>`. */
export const leadHref = (crm: CrmModule, leadId: string) => crmPath(crm, `/team-admin/leads/${leadId}`)
