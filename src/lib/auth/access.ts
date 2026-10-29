import { areaOf, homeFor, type AppRole } from '@/lib/auth/roles'

export type AccessDecision = { action: 'next' } | { action: 'redirect'; to: string }

const NEXT: AccessDecision = { action: 'next' }

/**
 * The route guard, kept free of Next.js types so it is easy to test. `role` is the signed-in user's
 * role (null when signed out). `search` is the query string including the leading `?`.
 *
 * - Signed out on a protected path: go to /login and come back afterwards.
 * - Signed in on another role's area: go to your own dashboard.
 * - Signed in on /login: go to your own dashboard.
 */
export function decideAccess(pathname: string, role: AppRole | null, search = ''): AccessDecision {
  if (pathname === '/login') return role ? { action: 'redirect', to: homeFor(role) } : NEXT

  const area = areaOf(pathname)
  if (!area) return NEXT
  if (!role) return { action: 'redirect', to: `/login?next=${encodeURIComponent(pathname + search)}` }
  return area === role ? NEXT : { action: 'redirect', to: homeFor(role) }
}
