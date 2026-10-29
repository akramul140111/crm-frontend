/**
 * Role to dashboard routing for the mock login. Only the three roles that have a dashboard in this
 * stage are listed; every other role is rejected at login until its dashboard is built.
 * Source: features PDF, 1.2 (Tier A Super Admin, Tier B White Label Admin, Tier C Team Admin).
 */
export const APP_ROLES = ['super-admin', 'white-label-admin', 'team-admin'] as const
export type AppRole = (typeof APP_ROLES)[number]

const ROLE_BY_ROLE_ID: Record<string, AppRole> = {
  role_super_admin: 'super-admin',
  role_white_label_admin: 'white-label-admin',
  role_team_admin: 'team-admin',
}

/** URL prefix of each role's area. A role may only open paths under its own prefix. */
export const ROLE_BASE_PATH: Record<AppRole, string> = {
  'super-admin': '/super-admin',
  'white-label-admin': '/white-label',
  'team-admin': '/team-admin',
}

export const ROLE_LABEL: Record<AppRole, string> = {
  'super-admin': 'Super Admin',
  'white-label-admin': 'White Label Admin',
  'team-admin': 'Team Admin',
}

/** The mock role id (`role_super_admin`, ...) as an app role, or null when that role has no dashboard yet. */
export function appRoleFor(roleId: string | null | undefined): AppRole | null {
  return (roleId && ROLE_BY_ROLE_ID[roleId]) || null
}

/** Where each role lands after login. The Super Admin starts in the Mortgage CRM, which has its own URLs. */
const ROLE_HOME_PATH: Record<AppRole, string> = {
  'super-admin': '/super-admin/mortgage/dashboard',
  'white-label-admin': '/white-label/dashboard',
  'team-admin': '/team-admin/dashboard',
}

export function homeFor(role: AppRole): string {
  return ROLE_HOME_PATH[role]
}

/** Which role's area a path belongs to, or null for public paths. */
export function areaOf(pathname: string): AppRole | null {
  return (
    APP_ROLES.find((r) => pathname === ROLE_BASE_PATH[r] || pathname.startsWith(`${ROLE_BASE_PATH[r]}/`)) ??
    null
  )
}

/**
 * Where to send a user after login. Honours `?next=` only when it is a same-site path inside the
 * user's own area, so it can neither open redirect nor land someone on another role's pages.
 */
export function postLoginPath(role: AppRole, next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return homeFor(role)
  const pathname = next.split(/[?#]/)[0]
  if (pathname.split('/').includes('..')) return homeFor(role)
  return areaOf(pathname) === role ? next : homeFor(role)
}
