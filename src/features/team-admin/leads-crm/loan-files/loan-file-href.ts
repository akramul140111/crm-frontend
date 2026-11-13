import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a loan file's own page: `/team-admin/<crm>/loan-files/<id>`. */
export const loanFileHref = (crm: CrmModule, loanId: string) =>
  crmPath(crm, `/team-admin/loan-files/${loanId}`)
