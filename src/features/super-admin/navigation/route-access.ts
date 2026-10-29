import { crmOption, isSelectable } from '@/features/super-admin/crm/crm-options'
import { findNavMatch, type NavMatch } from '@/features/super-admin/navigation/nav-config'
import { SUPER_ADMIN_BASE } from '@/features/super-admin/navigation/paths'
import { isItemInCrm } from '@/features/super-admin/navigation/visibility'
import { isCrmModule, type CrmModule } from '@/lib/crm-module'

/**
 * The route-level check for every page under `/super-admin/<crm>/...`, so a page is not reachable just by
 * typing its URL. It returns the page, or null (the caller shows "not found") when the CRM is unknown or
 * suspended in the module catalog, the path is not in the navigation, or the page belongs only to the
 * other CRM (for example Mortgage Data under Realtor CRM). Who may open the Super Admin area at all is
 * decided before this, by `src/proxy.ts`.
 */
export function resolveCrmPage(crm: string, slug: readonly string[]): (NavMatch & { crm: CrmModule }) | null {
  if (!isCrmModule(crm) || !isSelectable(crmOption(crm))) return null
  const match = findNavMatch(`${SUPER_ADMIN_BASE}/${slug.join('/')}`)
  if (!match || !isItemInCrm(match.item, crm)) return null
  return { ...match, crm }
}
