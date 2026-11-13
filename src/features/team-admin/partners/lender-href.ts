import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a lender's own page: `/team-admin/<crm>/lenders/<id>`. Only the Mortgage CRM has lenders. */
export const lenderHref = (crm: CrmModule, lenderId: string) =>
  crmPath(crm, `/team-admin/lenders/${lenderId}`)
