import { findNavMatch, type TeamAdminNavMatch } from '@/features/team-admin/navigation/nav-config'
import { TEAM_ADMIN_BASE } from '@/features/team-admin/navigation/paths'
import { isItemInCrm } from '@/features/super-admin/navigation/visibility'
import { isCrmModule, type CrmModule } from '@/lib/crm-module'

/**
 * The route-level check for every page under `/team-admin/<crm>/...`, so a page is not reachable just by typing its URL.
 * It returns the page, or null (the caller shows "not found") when the CRM is unknown, the path is not in the navigation,
 * or the page belongs only to the other CRM (for example Loan Files under the Realtor CRM). Which CRMs, permissions and
 * modules the signed-in user has is checked in the browser by `TeamAdminAccessGate`, which needs the session.
 */
export function resolveTeamAdminPage(
  crm: string,
  slug: readonly string[],
): (TeamAdminNavMatch & { crm: CrmModule }) | null {
  if (!isCrmModule(crm)) return null
  const match = findNavMatch(`${TEAM_ADMIN_BASE}/${slug.join('/')}`)
  if (!match || !isItemInCrm(match.item, crm)) return null
  return { ...match, crm }
}
