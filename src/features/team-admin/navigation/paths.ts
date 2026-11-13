import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'

export const TEAM_ADMIN_BASE = '/team-admin'
/** The dashboard's page path. The real URL has the CRM in it: see `crmPath`. */
export const TEAM_ADMIN_HOME = `${TEAM_ADMIN_BASE}/dashboard`

const CRM_IN_PATH = new RegExp(`^${TEAM_ADMIN_BASE}/(${CRM_MODULES.join('|')})(?=/|$)`)

/**
 * Like the Super Admin, a Team Admin works in one CRM at a time, so each CRM has its own URLs:
 * `/team-admin/mortgage/leads` and `/team-admin/realtor/leads`. Splits a URL path into its CRM (null when it has none)
 * and the page path without it, which is how the items in the navigation are written (`/team-admin/leads`).
 */
export function splitCrmPath(pathname: string): { crm: CrmModule | null; path: string } {
  const match = CRM_IN_PATH.exec(pathname)
  if (!match) return { crm: null, path: pathname }
  return { crm: match[1] as CrmModule, path: `${TEAM_ADMIN_BASE}${pathname.slice(match[0].length)}` }
}

/** The real URL of a page for a CRM: `/team-admin/leads` becomes `/team-admin/realtor/leads`. */
export function crmPath(crm: CrmModule, href: string): string {
  if (href !== TEAM_ADMIN_BASE && !href.startsWith(`${TEAM_ADMIN_BASE}/`)) return href
  return `${TEAM_ADMIN_BASE}/${crm}${href.slice(TEAM_ADMIN_BASE.length)}`
}
