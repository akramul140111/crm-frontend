import { LayoutDashboardIcon } from 'lucide-react'
import type { TeamAdminAccess } from '@/features/team-admin/navigation/access'
import { billingSection } from '@/features/team-admin/navigation/sections/billing'
import { communicationsSection } from '@/features/team-admin/navigation/sections/communications'
import { hrAttendanceSection } from '@/features/team-admin/navigation/sections/hr-attendance'
import { leadsCrmSection } from '@/features/team-admin/navigation/sections/leads-crm'
import { organizationSettingsSection } from '@/features/team-admin/navigation/sections/organization-settings'
import { outreachComplianceSection } from '@/features/team-admin/navigation/sections/outreach-compliance'
import { partnersLendersSection } from '@/features/team-admin/navigation/sections/partners-lenders'
import { pipelinesAutomationSection } from '@/features/team-admin/navigation/sections/pipelines-automation'
import { reportsAuditSection } from '@/features/team-admin/navigation/sections/reports-audit'
import { supportSection } from '@/features/team-admin/navigation/sections/support'
import { tasksCollaborationSection } from '@/features/team-admin/navigation/sections/tasks-collaboration'
import { usersTeamsSection } from '@/features/team-admin/navigation/sections/users-teams'
import { TEAM_ADMIN_BASE, TEAM_ADMIN_HOME, splitCrmPath } from '@/features/team-admin/navigation/paths'
import type { TeamAdminNavGroup, TeamAdminNavItem } from '@/features/team-admin/navigation/types'
import { isItemInCrm } from '@/features/super-admin/navigation/visibility'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'

/** The Dashboard: the landing page, above the sections, shown to every tenant user. */
export const TEAM_ADMIN_HOME_ITEM: TeamAdminNavItem = {
  label: 'Dashboard',
  href: TEAM_ADMIN_HOME,
  visibility: 'PRODUCT_SPECIFIC',
  icon: LayoutDashboardIcon,
  description: 'How the account is doing today for the selected CRM.',
  source: '7.1 Dashboards by role; 1.2 Tier C reports and analytics',
  permission: null,
}

/**
 * Team Admin (tenant admin) navigation, in sidebar order: the people of the account first (Users & Teams, right after
 * the Dashboard), then the daily work (leads, communication, tasks), then how work is set up (pipelines), then the back
 * office (HR, partners, reports, billing, support).
 * Platform-wide controls (tenants, white-label partners, platform billing, AI models, global compliance) are the Super
 * Admin's and are not here. Each section lives in `sections/`; every item names its PDF section in `source`, its CRM
 * `visibility`, the `permission` that shows it, and the `modules` it depends on.
 */
export const TEAM_ADMIN_NAV: readonly TeamAdminNavGroup[] = [
  usersTeamsSection,
  leadsCrmSection,
  communicationsSection,
  outreachComplianceSection,
  tasksCollaborationSection,
  pipelinesAutomationSection,
  hrAttendanceSection,
  partnersLendersSection,
  reportsAuditSection,
  billingSection,
  organizationSettingsSection,
  supportSection,
]

/**
 * Whether the item is shown for this access. With no access, every item is (used for the static page list). An item
 * with a permission needs it; an item with modules needs at least one of them switched on for the tenant.
 */
export function isItemAccessible(item: TeamAdminNavItem, access?: TeamAdminAccess): boolean {
  if (!access) return true
  if (item.permission !== null && !access.permissions.has(item.permission)) return false
  if (item.modules && !item.modules.some((id) => access.modules.has(id))) return false
  return true
}

const isItemShown = (item: TeamAdminNavItem, crm: CrmModule, access?: TeamAdminAccess) =>
  isItemInCrm(item, crm) && isItemAccessible(item, access)

/** The Dashboard item when this access may see it. */
export function teamAdminHomeFor(crm: CrmModule, access?: TeamAdminAccess): TeamAdminNavItem | null {
  return isItemShown(TEAM_ADMIN_HOME_ITEM, crm, access) ? TEAM_ADMIN_HOME_ITEM : null
}

/** Groups and items visible for the selected CRM and access. A group with no visible item is left out. */
export function teamAdminNavFor(crm: CrmModule, access?: TeamAdminAccess): TeamAdminNavGroup[] {
  return TEAM_ADMIN_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => isItemShown(item, crm, access)),
  })).filter((group) => group.items.length > 0)
}

/** Whether `pathname` (with or without the CRM in it) is the page `href`, or inside it. */
export function isActivePath(pathname: string, href: string): boolean {
  const { path } = splitCrmPath(pathname)
  return path === href || path.startsWith(`${href}/`)
}

export interface TeamAdminNavMatch {
  group: TeamAdminNavGroup | null
  item: TeamAdminNavItem
}

/** The group and item for a path (used for the active highlight and the breadcrumb), or null. The Dashboard has no group. */
export function findNavMatch(pathname: string): TeamAdminNavMatch | null {
  if (isActivePath(pathname, TEAM_ADMIN_HOME_ITEM.href)) return { group: null, item: TEAM_ADMIN_HOME_ITEM }
  for (const group of TEAM_ADMIN_NAV) {
    const item = group.items.find((i) => isActivePath(pathname, i.href))
    if (item) return { group, item }
  }
  return null
}

/** `{ crm, slug }` URL segments after `/team-admin` for every page of every CRM, for `generateStaticParams`. */
export const NAV_PAGE_PARAMS: readonly { crm: CrmModule; slug: string[] }[] = CRM_MODULES.flatMap((crm) =>
  [TEAM_ADMIN_HOME_ITEM, ...TEAM_ADMIN_NAV.flatMap((g) => g.items)]
    .filter((i) => isItemInCrm(i, crm))
    .map((i) => ({ crm, slug: i.href.slice(TEAM_ADMIN_BASE.length + 1).split('/') })),
)
