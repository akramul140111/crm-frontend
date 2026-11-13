'use client'

import { effectiveGrants } from '@/features/team-admin/people/roles-model'
import { useEffect, useMemo } from 'react'
import { rolesOfTenant } from '@/features/team-admin/people/roles-model'
import type {
  Invitation,
  Membership,
  RoleGrant,
  SeatPool,
  TeamRole,
  TeamUnit,
  TeamUser,
} from '@/features/team-admin/people/types'
import type { TeamAdminAccess } from '@/features/team-admin/navigation/access'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { useTeamAdminCrm, useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'
import type { Crumb } from '@/components/admin/page-header'
import type { CrmModule } from '@/lib/crm-module'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { actorSet } from '@/redux/team-admin/actor-slice'
import { selectPeople } from '@/redux/team-admin/people-slice'

/** Everything a Users & Teams page needs: who is looking, in which CRM, and the records of their own organization. */
export interface TenantPeople {
  tenantId: string
  tenantName: string
  /** The signed-in Team Admin. */
  actorId: string
  actorRoleId: string
  crm: CrmModule
  access: TeamAdminAccess
  can: (permission: string) => boolean
  users: TeamUser[]
  teams: TeamUnit[]
  memberships: Membership[]
  invitations: Invitation[]
  /** The roles this organization can give: the preset roles and its own. */
  roles: TeamRole[]
  grants: RoleGrant[]
  seats: SeatPool[]
}

/** The people of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantPeople(): TenantPeople | null {
  const session = useTeamAdminSession()
  const people = useAppSelector(selectPeople)
  const access = session.status === 'ready' ? session.access : null
  const crm = useTeamAdminCrm(access)
  const tenantId = session.status === 'ready' ? session.user.tenantId : null
  const actorId = session.status === 'ready' ? session.user.id : null
  const actorRoleId = session.status === 'ready' ? session.user.roleId : null
  const dispatch = useAppDispatch()

  // Tells the store who is acting, so it can refuse a change this person's role does not allow.
  useEffect(() => {
    if (actorId && actorRoleId && tenantId)
      dispatch(actorSet({ userId: actorId, roleId: actorRoleId, tenantId }))
  }, [dispatch, actorId, actorRoleId, tenantId])

  return useMemo(() => {
    if (session.status !== 'ready' || !tenantId || !crm) return null
    const inTenant = <T extends { tenantId: string | null }>(items: readonly T[]) =>
      items.filter((item) => item.tenantId === tenantId)
    const roles = rolesOfTenant(people.roles, tenantId)
    const roleIds = new Set(roles.map((r) => r.id))
    return {
      tenantId,
      tenantName: session.tenantName,
      actorId: session.user.id,
      actorRoleId: session.user.roleId,
      crm,
      access: session.access,
      can: (permission: string) => session.access.permissions.has(permission),
      users: inTenant(people.users),
      teams: inTenant(people.teams),
      memberships: inTenant(people.memberships),
      invitations: inTenant(people.invitations),
      roles,
      // The platform's permissions with this organization's own changes to the presets put over them.
      grants: effectiveGrants(
        people.grants.filter((g) => roleIds.has(g.roleId)),
        tenantId,
      ),
      seats: inTenant(people.seats),
    }
  }, [session, people, tenantId, crm])
}

/** Breadcrumbs of a Users & Teams page: Team Admin, the section, and the page. */
export const peopleCrumbs = (crm: CrmModule, page: string): Crumb[] => [
  { label: 'Team Admin', href: crmPath(crm, '/team-admin/dashboard') },
  { label: 'Users & Teams' },
  { label: page },
]
