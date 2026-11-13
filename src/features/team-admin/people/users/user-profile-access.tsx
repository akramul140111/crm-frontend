'use client'

import { BanIcon, CheckIcon, ExternalLinkIcon, PencilIcon, ShieldIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmPath } from '@/features/team-admin/navigation/paths'
import {
  allowedKeys,
  dataScopeLabel,
  describeRolePermissions,
  isEditableRole,
  mainScope,
  restrictedKeys,
} from '@/features/team-admin/people/roles-model'
import type { TeamRole, TeamUser } from '@/features/team-admin/people/types'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'

/**
 * What the person's role lets them do, read only: how many permissions it allows and restricts, how far it reaches, and
 * every resource it touches grouped by area. The role itself is changed on the Roles & Permissions page, and the person's
 * role is changed by editing the member.
 */
export function UserProfileAccess({
  scope,
  user,
  role,
  onChangeRole,
}: {
  scope: TenantPeople
  user: TeamUser
  role: TeamRole | undefined
  onChangeRole?: () => void
}) {
  const allowed = useMemo(() => allowedKeys(scope.grants, user.roleId).size, [scope.grants, user.roleId])
  const restricted = useMemo(
    () => restrictedKeys(scope.grants, user.roleId).size,
    [scope.grants, user.roleId],
  )
  const groups = useMemo(
    () => describeRolePermissions(scope.grants, user.roleId),
    [scope.grants, user.roleId],
  )
  const reach = mainScope(scope.grants, user.roleId)
  // Changing what the role can do is done in the role's own page, for a role this person may change.
  const canEditRole = scope.can('role:update') && role !== undefined && isEditableRole(role, scope.tenantId)

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {role?.name ?? 'Unknown role'}
            {role && (
              <Badge variant={role.isPreset ? 'secondary' : 'outline'}>
                {role.isPreset ? 'Preset' : 'Custom'}
              </Badge>
            )}
          </CardTitle>
          <CardDescription>{role?.description || 'No description for this role.'}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <StatGrid className="sm:grid-cols-3 xl:grid-cols-3">
            <StatCard label="Allowed" value={allowed} hint="Permissions the role has" icon={CheckIcon} />
            <StatCard
              label="Restricted"
              value={restricted}
              hint="Blocked even if allowed elsewhere"
              icon={BanIcon}
            />
            <StatCard
              label="Reach"
              value={<span className="text-base">{dataScopeLabel(reach)}</span>}
              hint="Whose records it can touch"
              icon={ShieldIcon}
            />
          </StatGrid>
          <div className="flex flex-wrap gap-2">
            {scope.can('role:read') && role && (
              <Link
                href={crmPath(scope.crm, `/team-admin/roles-permissions?role=${role.id}`)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <ExternalLinkIcon data-icon="inline-start" aria-hidden />
                Open Roles &amp; Permissions
              </Link>
            )}
            {onChangeRole && (
              <Button variant="outline" size="sm" onClick={onChangeRole}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Change role
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle>What this role can do</CardTitle>
              <CardDescription>
                Each resource with the actions allowed (green) and restricted (red).
              </CardDescription>
            </div>
            {role && canEditRole && (
              <Link
                href={crmPath(scope.crm, `/team-admin/roles-permissions?role=${role.id}`)}
                className={buttonVariants({ size: 'sm' })}
              >
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit permissions
              </Link>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {groups.length === 0 ? (
            <EmptyResults
              icon={ShieldIcon}
              title="No permissions"
              description="This role has no permissions allowed or restricted."
            />
          ) : (
            groups.map((group) => (
              <section key={group.module} aria-labelledby={`access-${group.module}`}>
                <h3 id={`access-${group.module}`} className="mb-2 text-base">
                  {group.label}
                </h3>
                <ul className="flex flex-col divide-y rounded-xl border">
                  {group.rows.map((row) => (
                    <li
                      key={row.resource}
                      className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center"
                    >
                      <span className="w-48 shrink-0 text-sm font-medium">{row.label}</span>
                      <span className="flex flex-wrap gap-1.5">
                        {row.allowed.map((action) => (
                          <Badge key={`a-${action}`} className="bg-success/15 text-success gap-1">
                            <CheckIcon aria-hidden />
                            {action}
                          </Badge>
                        ))}
                        {row.restricted.map((action) => (
                          <Badge key={`r-${action}`} variant="destructive" className="gap-1">
                            <BanIcon aria-hidden />
                            {action} (restricted)
                          </Badge>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
