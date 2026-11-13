import type { NavGroup, NavItem } from '@/features/super-admin/navigation/types'

/**
 * One item of the Team Admin / Tenant Admin sidebar. It has the shape of a Super Admin item (label, page path, icon,
 * description, PDF source, and which CRM it belongs to) and adds what decides whether a particular user sees it.
 */
export interface TeamAdminNavItem extends NavItem {
  /**
   * The permission the user needs to see the item, as `resource:action` (the keys of `permissions.json`, for example
   * `lead:read`). `null` means every user of the tenant, because the feature has no permission of its own.
   */
  permission: string | null
  /**
   * Module ids (`modules.json`). When set, the item shows only if the tenant has at least one of them switched on:
   * an add-on or optional module that the tenant may not have bought.
   */
  modules?: readonly string[]
}

export interface TeamAdminNavGroup extends Omit<NavGroup, 'items'> {
  items: readonly TeamAdminNavItem[]
}
