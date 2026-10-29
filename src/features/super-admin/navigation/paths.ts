import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'

export const SUPER_ADMIN_BASE = '/super-admin'
/** The dashboard's page path. The real URL has the CRM in it: see `crmPath`. */
export const SUPER_ADMIN_HOME = `${SUPER_ADMIN_BASE}/dashboard`

const CRM_IN_PATH = new RegExp(`^${SUPER_ADMIN_BASE}/(${CRM_MODULES.join('|')})(?=/|$)`)

/**
 * Each CRM has its own URLs: `/super-admin/mortgage/invoices` and `/super-admin/realtor/invoices`.
 * Splits a URL path into its CRM (null when it has none) and the page path without it, which is how
 * the items in the navigation are written (`/super-admin/invoices`).
 */
export function splitCrmPath(pathname: string): { crm: CrmModule | null; path: string } {
  const match = CRM_IN_PATH.exec(pathname)
  if (!match) return { crm: null, path: pathname }
  return { crm: match[1] as CrmModule, path: `${SUPER_ADMIN_BASE}${pathname.slice(match[0].length)}` }
}

/** The real URL of a page for a CRM: `/super-admin/invoices` becomes `/super-admin/realtor/invoices`. */
export function crmPath(crm: CrmModule, href: string): string {
  if (href !== SUPER_ADMIN_BASE && !href.startsWith(`${SUPER_ADMIN_BASE}/`)) return href
  return `${SUPER_ADMIN_BASE}/${crm}${href.slice(SUPER_ADMIN_BASE.length)}`
}
