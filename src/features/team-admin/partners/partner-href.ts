import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of a referral partner's own page: `/team-admin/<crm>/referral-partners/<id>`. */
export const partnerHref = (crm: CrmModule, partnerId: string) =>
  crmPath(crm, `/team-admin/referral-partners/${partnerId}`)
