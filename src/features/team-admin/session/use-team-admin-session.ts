'use client'

import { usePathname } from 'next/navigation'
import { useMemo } from 'react'
import { teamAdminAccessFor, type TeamAdminAccess } from '@/features/team-admin/navigation/access'
import { splitCrmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'
import type { SessionUser } from '@/lib/auth/mock-users'
import { tenants } from '@/mocks/modules/tenant-management'
import { useGetSessionQuery } from '@/redux/auth/auth-api'
import { useAppSelector } from '@/redux/hooks'
import { selectOrganization } from '@/redux/team-admin/organization-slice'

/**
 * Who is looking at the Team Admin area, and what they may see. It is read from the signed-in session (the same
 * one the account menu uses): the role and tenant on the session decide the permissions, the enabled modules and
 * the CRMs. Nothing is assumed about the user before the session has loaded.
 */
export type TeamAdminSession =
  | { status: 'loading' }
  /** No session (it expired, or the request failed): the user has to sign in again. */
  | { status: 'unauthenticated' }
  /** Signed in with a role that does not belong to this area. The route guard normally stops this earlier. */
  | { status: 'forbidden'; user: SessionUser }
  | { status: 'ready'; user: SessionUser; tenantName: string; access: TeamAdminAccess }

export function useTeamAdminSession(): TeamAdminSession {
  const { data, isError } = useGetSessionQuery()
  const user = data?.user ?? null
  // The name the organization gave itself on its profile, when it changed it.
  const profiles = useAppSelector(selectOrganization).profiles

  return useMemo<TeamAdminSession>(() => {
    if (!user) return isError ? { status: 'unauthenticated' } : { status: 'loading' }
    if (user.role !== 'team-admin') return { status: 'forbidden', user }
    const tenantName =
      (user.tenantId ? profiles[user.tenantId]?.name : undefined) ??
      tenants.find((t) => t.id === user.tenantId)?.name ??
      'Your organization'
    return {
      status: 'ready',
      user,
      tenantName,
      access: teamAdminAccessFor({ roleId: user.roleId, tenantId: user.tenantId }),
    }
  }, [user, isError, profiles])
}

/**
 * The CRM the Team Admin is in: the one in the URL when the organization has it, else the organization's first CRM. Each
 * Team Admin works in one CRM (Mortgage or Realtor), so there is no switch. Null while there is no CRM to be in (loading,
 * or the organization has none on).
 */
export function resolveTeamAdminCrm(
  access: TeamAdminAccess | null,
  urlCrm: CrmModule | null,
): CrmModule | null {
  if (!access) return null
  if (urlCrm && access.crms.includes(urlCrm)) return urlCrm
  return access.crms[0] ?? null
}

export function useTeamAdminCrm(access: TeamAdminAccess | null): CrmModule | null {
  const urlCrm = splitCrmPath(usePathname()).crm
  return resolveTeamAdminCrm(access, urlCrm)
}
