import type { LucideIcon } from 'lucide-react'

/**
 * Which CRM a menu item belongs to.
 * - `COMMON`: one page for the whole platform, listed in both CRMs.
 * - `PRODUCT_SPECIFIC`: listed in both CRMs, but its data, settings and actions belong to the selected CRM.
 * - `MORTGAGE_ONLY` / `REALTOR_ONLY`: exists in one CRM and is hidden (and not found) in the other.
 */
export type NavVisibility = 'COMMON' | 'PRODUCT_SPECIFIC' | 'MORTGAGE_ONLY' | 'REALTOR_ONLY'

export interface NavItem {
  label: string
  /** The page path without the CRM (`/super-admin/invoices`). The real URL adds it: see `crmPath`. */
  href: string
  icon: LucideIcon
  /** One line shown on the placeholder page until the real page is built. */
  description: string
  /** PDF section the item comes from. */
  source: string
  visibility: NavVisibility
}

export interface NavGroup {
  id: string
  label: string
  icon: LucideIcon
  items: readonly NavItem[]
}
