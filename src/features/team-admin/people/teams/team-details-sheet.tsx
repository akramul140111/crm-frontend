'use client'

import { PencilIcon, PlusIcon, PowerIcon, UserMinusIcon, UserPlusIcon } from 'lucide-react'
import { useState } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import {
  TEAM_TYPE_LABEL,
  descendantIds,
  fullName,
  membersOf,
  nameOfTeam,
} from '@/features/team-admin/people/people-data'
import { UserCell } from '@/features/team-admin/people/people-ui'
import type { TeamUnit } from '@/features/team-admin/people/types'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppDispatch } from '@/redux/hooks'
import { teamMemberAdded, teamMemberRemoved, teamStatusChanged } from '@/redux/team-admin/people-slice'

/** One team or branch: who leads it, what sits under it, and who is in it. Members can be added and removed here. */
export function TeamDetailsSheet({
  team,
  scope,
  onClose,
  onEdit,
  onAddChild,
}: {
  team: TeamUnit | null
  scope: TenantPeople
  onClose: () => void
  onEdit: (team: TeamUnit) => void
  onAddChild: (team: TeamUnit) => void
}) {
  return (
    <Sheet open={team !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
        {team && <Details key={team.id} team={team} scope={scope} onEdit={onEdit} onAddChild={onAddChild} />}
      </SheetContent>
    </Sheet>
  )
}

function Details({
  team,
  scope,
  onEdit,
  onAddChild,
}: {
  team: TeamUnit
  scope: TenantPeople
  onEdit: (team: TeamUnit) => void
  onAddChild: (team: TeamUnit) => void
}) {
  const dispatch = useAppDispatch()
  const [toAdd, setToAdd] = useState(ALL)
  const { users, teams, memberships } = scope

  const members = membersOf(memberships, team.id)
    .map((m) => ({ membership: m, user: users.find((u) => u.id === m.userId) }))
    .flatMap((entry) => (entry.user ? [{ membership: entry.membership, user: entry.user }] : []))
    .sort(
      (a, b) => Number(b.membership.roleInTeam === 'MANAGER') - Number(a.membership.roleInTeam === 'MANAGER'),
    )
  const memberIds = new Set(members.map((m) => m.user.id))
  const candidates = users.filter((u) => u.status === 'ACTIVE' && !memberIds.has(u.id))
  const manager = users.find((u) => u.id === team.managerUserId)
  const children = teams.filter((t) => t.parentTeamId === team.id)
  const canEdit = scope.can('team:update')
  const hasActiveChild = [...descendantIds(teams, team.id)].some(
    (id) => id !== team.id && teams.find((t) => t.id === id)?.status === 'ACTIVE',
  )

  return (
    <>
      <SheetHeader>
        <SheetTitle>{team.name}</SheetTitle>
        <SheetDescription>{TEAM_TYPE_LABEL[team.teamType]}</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-6 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={team.status === 'ACTIVE' ? 'success' : 'neutral'}>
            {team.status === 'ACTIVE' ? 'Active' : 'Inactive'}
          </StatusBadge>
          <Badge variant="outline">
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </Badge>
        </div>
        <DetailList
          items={[
            { label: 'Manager', value: manager ? fullName(manager) : null },
            {
              label: 'Sits under',
              value: team.parentTeamId ? nameOfTeam(teams, team.parentTeamId) : 'Top level',
            },
            { label: 'Created', value: formatDate(team.createdAt) },
            { label: 'Sub-units', value: String(children.length) },
          ]}
        />

        {children.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby="team-children">
            <h2 id="team-children" className="text-base">
              Under {team.name}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {children.map((child) => (
                <li key={child.id}>
                  <Badge variant="secondary">
                    {child.name} · {TEAM_TYPE_LABEL[child.teamType]}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="flex flex-col gap-3" aria-labelledby="team-members">
          <h2 id="team-members" className="text-base">
            Members
          </h2>
          {canEdit && team.status === 'ACTIVE' && (
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                label="Add a member"
                value={toAdd}
                onValueChange={setToAdd}
                allLabel="Choose a person"
                options={candidates.map((u) => ({ value: u.id, label: fullName(u) }))}
              />
              <Button
                size="sm"
                disabled={toAdd === ALL}
                onClick={() => {
                  const user = users.find((u) => u.id === toAdd)
                  dispatch(teamMemberAdded({ teamId: team.id, userId: toAdd }))
                  if (user)
                    notify.success(
                      'Member added',
                      `${fullName(user)} joined ${team.name} in this session only.`,
                    )
                  setToAdd(ALL)
                }}
              >
                <UserPlusIcon data-icon="inline-start" aria-hidden />
                Add
              </Button>
            </div>
          )}
          {members.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nobody is in this team yet.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {members.map(({ membership, user }) => (
                <li key={user.id} className="flex items-center justify-between gap-3 py-2">
                  <UserCell user={user} />
                  <div className="flex shrink-0 items-center gap-2">
                    {membership.roleInTeam === 'MANAGER' && <Badge variant="secondary">Manager</Badge>}
                    {canEdit && membership.roleInTeam !== 'MANAGER' && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${fullName(user)} from ${team.name}`}
                        onClick={() => {
                          dispatch(teamMemberRemoved({ teamId: team.id, userId: user.id }))
                          notify.success(
                            'Member removed',
                            `${fullName(user)} left ${team.name} in this session only.`,
                          )
                        }}
                      >
                        <UserMinusIcon aria-hidden />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button variant="outline" onClick={() => onEdit(team)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit
            </Button>
          )}
          {scope.can('team:create') && team.status === 'ACTIVE' && (
            <Button variant="outline" onClick={() => onAddChild(team)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add sub-unit
            </Button>
          )}
          {canEdit && (
            <Button
              variant="outline"
              disabled={team.status === 'ACTIVE' && hasActiveChild}
              onClick={() => {
                const next = team.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                dispatch(teamStatusChanged({ id: team.id, status: next }))
                notify.success(
                  next === 'ACTIVE' ? 'Team reactivated' : 'Team deactivated',
                  `${team.name} was ${next === 'ACTIVE' ? 'reactivated' : 'deactivated'} in this session only.`,
                )
              }}
            >
              <PowerIcon data-icon="inline-start" aria-hidden />
              {team.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
            </Button>
          )}
        </div>
        {canEdit && team.status === 'ACTIVE' && hasActiveChild && (
          <p className="text-muted-foreground text-xs">
            Deactivate the units under {team.name} first. A unit cannot be switched off while others sit
            inside it.
          </p>
        )}
      </div>
    </>
  )
}
