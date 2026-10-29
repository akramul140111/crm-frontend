import { addonsSection } from '@/features/super-admin/navigation/sections/addons'
import { aiSection } from '@/features/super-admin/navigation/sections/ai'
import { commercialSection } from '@/features/super-admin/navigation/sections/commercial'
import { communicationSection } from '@/features/super-admin/navigation/sections/communication'
import { complianceSection } from '@/features/super-admin/navigation/sections/compliance'
import { infrastructureSection } from '@/features/super-admin/navigation/sections/infrastructure'
import { pipelineBuilderSection } from '@/features/super-admin/navigation/sections/pipeline-builder'
import { platformSection } from '@/features/super-admin/navigation/sections/platform'
import { supportSection } from '@/features/super-admin/navigation/sections/support'
import { tenantsSection } from '@/features/super-admin/navigation/sections/tenants'
import { whiteLabelSection } from '@/features/super-admin/navigation/sections/white-label'
import { SUPER_ADMIN_BASE, splitCrmPath } from '@/features/super-admin/navigation/paths'
import type { NavGroup, NavItem } from '@/features/super-admin/navigation/types'
import { isItemInCrm } from '@/features/super-admin/navigation/visibility'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'

/**
 * Super Admin navigation, in sidebar order. Sections and items follow the structure agreed for the Super
 * Admin, checked against the features PDF ("Features of Mortgage and Real Estate CRM V2.pdf"); each
 * section lives in `sections/`, and every item names its PDF section in `source` and its CRM
 * `visibility` (common, product specific, or one CRM only).
 */
export const SUPER_ADMIN_NAV: readonly NavGroup[] = [
  platformSection,
  commercialSection,
  pipelineBuilderSection,
  communicationSection,
  tenantsSection,
  whiteLabelSection,
  addonsSection,
  aiSection,
  complianceSection,
  supportSection,
  infrastructureSection,
]

/** Groups and items visible for the selected CRM. A group with no visible item is left out. */
export function navForCrm(crm: CrmModule): NavGroup[] {
  return SUPER_ADMIN_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => isItemInCrm(item, crm)),
  })).filter((group) => group.items.length > 0)
}

/** Whether `pathname` (with or without the CRM in it) is the page `href`, or inside it. */
export function isActivePath(pathname: string, href: string): boolean {
  const { path } = splitCrmPath(pathname)
  return path === href || path.startsWith(`${href}/`)
}

export interface NavMatch {
  group: NavGroup
  item: NavItem
}

/** The group and item for a path (used for the active highlight and the breadcrumb), or null. */
export function findNavMatch(pathname: string): NavMatch | null {
  for (const group of SUPER_ADMIN_NAV) {
    const item = group.items.find((i) => isActivePath(pathname, i.href))
    if (item) return { group, item }
  }
  return null
}

/** `{ crm, slug }` URL segments after `/super-admin` for every page of every CRM, for `generateStaticParams`. */
export const NAV_PAGE_PARAMS: readonly { crm: CrmModule; slug: string[] }[] = CRM_MODULES.flatMap((crm) =>
  SUPER_ADMIN_NAV.flatMap((g) =>
    g.items
      .filter((i) => isItemInCrm(i, crm))
      .map((i) => ({ crm, slug: i.href.slice(SUPER_ADMIN_BASE.length + 1).split('/') })),
  ),
)
