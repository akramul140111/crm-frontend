'use client'

import { trendProps } from '@/lib/trend'
import { communicationNow } from '@/redux/communication/clock'
import {
  BanIcon,
  MailIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SendIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UserXIcon,
  UsersIcon,
  EyeIcon,
  PauseCircleIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatAgo } from '@/features/super-admin/platform-control/shared/format'
import {
  LICENSE_LABEL,
  USER_STATUS_LABEL,
  fullName,
  nameOfTeam,
  seatSummaries,
} from '@/features/team-admin/people/people-data'
import { SeatsPanel, UserCell, UserStatusBadge } from '@/features/team-admin/people/people-ui'
import { nameOfRole } from '@/features/team-admin/people/roles-model'
import type { TeamUser, UserStatus } from '@/features/team-admin/people/types'
import { EditUserDialog, InviteUserDialog } from '@/features/team-admin/people/user-forms'
import {
  peopleCrumbs,
  useTenantPeople,
  type TenantPeople,
} from '@/features/team-admin/people/use-tenant-people'
import { useUserActions } from '@/features/team-admin/people/users/use-user-actions'
import { crmPath } from '@/features/team-admin/navigation/paths'

const PAGE_SIZE = 10

type Filters = { role: string; team: string; status: string; access: string }
const INITIAL_FILTERS: Filters = { role: ALL, team: ALL, status: ALL, access: ALL }

const filterPredicates = {
  role: (user: TeamUser, value: string) => user.roleId === value,
  team: (user: TeamUser, value: string) => user.primaryTeamId === value,
  status: (user: TeamUser, value: string) => user.status === value,
  access: (user: TeamUser, value: string) => user.licenseType === value,
}

/** Every user of the organization: who they are, what they can do, where they sit and whether they can sign in. */
export function UsersPage() {
  const scope = useTenantPeople()
  if (!scope) return <ComingSoonSkeleton />
  return <UsersView scope={scope} />
}

function UsersView({ scope }: { scope: TenantPeople }) {
  const router = useRouter()
  const { users, teams, roles, invitations } = scope
  const [editing, setEditing] = useState<TeamUser | null>(null)
  const [inviting, setInviting] = useState(false)
  const userActions = useUserActions(scope)
  const profileHref = (user: TeamUser) => crmPath(scope.crm, `/team-admin/users/${user.id}`)

  const teamName = (id: string | null) => nameOfTeam(teams, id)
  const seats = useMemo(
    () => seatSummaries(scope.seats, users, scope.tenantId),
    [scope.seats, users, scope.tenantId],
  )
  const counts = useMemo(() => {
    const by = (status: UserStatus) => users.filter((u) => u.status === status).length
    return {
      active: by('ACTIVE'),
      invited: by('INVITED'),
      suspended: by('SUSPENDED'),
      deactivated: by('DEACTIVATED'),
    }
  }, [users])

  const sortValues = useMemo(
    () => ({
      name: (u: TeamUser) => fullName(u),
      role: (u: TeamUser) => nameOfRole(roles, u.roleId),
      team: (u: TeamUser) => nameOfTeam(teams, u.primaryTeamId),
      status: (u: TeamUser) => USER_STATUS_LABEL[u.status],
      lastLogin: (u: TeamUser) => (u.lastLoginAt ? Date.parse(u.lastLoginAt) : 0),
    }),
    [roles, teams],
  )

  const table = useTableState({
    rows: users,
    searchText: (u) =>
      `${fullName(u)} ${u.email} ${u.title} ${nameOfRole(roles, u.roleId)} ${teamName(u.primaryTeamId)}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const columns: Column<TeamUser>[] = [
    {
      id: 'name',
      header: 'User',
      sortable: true,
      cell: (user) => (
        <Link
          href={profileHref(user)}
          className="hover:bg-muted/60 -m-1 block rounded-lg p-1 text-left"
          aria-label={`View ${fullName(user)}`}
        >
          <UserCell user={user} />
        </Link>
      ),
    },
    { id: 'role', header: 'Role', sortable: true, cell: (user) => nameOfRole(roles, user.roleId) },
    {
      id: 'team',
      header: 'Team',
      sortable: true,
      hideBelow: 'md',
      cell: (user) => teamName(user.primaryTeamId),
    },
    {
      id: 'access',
      header: 'CRM access',
      hideBelow: 'lg',
      cell: (user) => <Badge variant="outline">{LICENSE_LABEL[user.licenseType]}</Badge>,
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (user) => <UserStatusBadge status={user.status} />,
    },
    {
      id: 'lastLogin',
      header: 'Last sign-in',
      sortable: true,
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (user) => (user.lastLoginAt ? formatAgo(user.lastLoginAt) : 'Never'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (user) => {
        const actions: RowAction[] = [
          { label: 'View profile', icon: EyeIcon, onSelect: () => router.push(profileHref(user)) },
        ]
        if (scope.can('user:update')) {
          actions.push({ label: 'Edit user', icon: PencilIcon, onSelect: () => setEditing(user) })
        }
        const invitation = invitations.find((i) => i.userId === user.id && i.status === 'SENT')
        if (scope.can('user:create') && user.status === 'INVITED' && invitation) {
          actions.push({
            label: 'Resend invitation',
            icon: SendIcon,
            onSelect: () => userActions.resendInvitation(user),
          })
        }
        if (scope.can('user:update')) {
          if (user.status === 'ACTIVE') {
            actions.push({
              label: 'Suspend',
              icon: PauseCircleIcon,
              separated: true,
              onSelect: () => userActions.requestStatus(user, 'SUSPENDED'),
            })
          }
          if (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED') {
            actions.push({
              label: 'Reactivate',
              icon: RotateCcwIcon,
              separated: true,
              onSelect: () => userActions.requestStatus(user, 'ACTIVE'),
            })
          }
        }
        if (scope.can('user:delete') && user.status !== 'DEACTIVATED') {
          actions.push({
            label: 'Deactivate',
            icon: UserXIcon,
            destructive: true,
            separated: true,
            onSelect: () => userActions.requestStatus(user, 'DEACTIVATED'),
          })
        }
        return <RowActionsMenu label={fullName(user)} actions={actions} />
      },
    },
  ]

  const { result } = table
  const roleOptions = roles
    .filter((r) => users.some((u) => u.roleId === r.id))
    .map((r) => ({ value: r.id, label: r.name }))
  const teamOptions = teams.map((t) => ({ value: t.id, label: t.name }))

  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.crm}>
      <PageHeader
        title="Users"
        description={`Everyone in ${scope.tenantName}: their role, team, CRM access and whether they can sign in.`}
        crumbs={peopleCrumbs(scope.crm, 'Users')}
        badge={<Badge variant="secondary">{crmOption(scope.crm).label}</Badge>}
        actions={
          <>
            <ExportButton
              rows={table.filteredRows}
              filename="users.csv"
              columns={[
                { header: 'Name', value: (u) => fullName(u) },
                { header: 'Email', value: (u) => u.email },
                { header: 'Role', value: (u) => nameOfRole(roles, u.roleId) },
                { header: 'Team', value: (u) => teamName(u.primaryTeamId) },
                { header: 'CRM access', value: (u) => LICENSE_LABEL[u.licenseType] },
                { header: 'Status', value: (u) => USER_STATUS_LABEL[u.status] },
              ]}
            />
            {scope.can('user:create') && (
              <Button onClick={() => setInviting(true)}>
                <UserPlusIcon data-icon="inline-start" aria-hidden />
                Add user
              </Button>
            )}
          </>
        }
      >
        <SeatsPanel seats={seats} />
      </PageHeader>

      <StatGrid>
        <StatCard
          label="Total users"
          value={users.length}
          hint={`${teams.length} teams and branches`}
          icon={UsersIcon}
          {...trendProps(
            users.map((u) => u.createdAt),
            communicationNow(),
          )}
        />
        <StatCard label="Active" value={counts.active} hint="Can sign in today" icon={UserCheckIcon} />
        <StatCard label="Invited" value={counts.invited} hint="Have not joined yet" icon={MailIcon} />
        <StatCard
          label="Suspended or deactivated"
          value={counts.suspended + counts.deactivated}
          hint={`${counts.suspended} suspended, ${counts.deactivated} deactivated`}
          icon={UserMinusIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>All users</CardTitle>
          <CardDescription>
            Open a user to see their teams and details. Suspending keeps the seat; deactivating frees it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search users"
            searchPlaceholder="Search by name, email or role"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Role"
              value={table.filters.role}
              onValueChange={(v) => table.setFilter('role', v)}
              allLabel="All roles"
              options={roleOptions}
            />
            <FilterSelect
              label="Team"
              value={table.filters.team}
              onValueChange={(v) => table.setFilter('team', v)}
              allLabel="All teams"
              options={teamOptions}
            />
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={Object.entries(USER_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
            />
            {scope.access.crms.length > 1 && (
              <FilterSelect
                label="CRM access"
                value={table.filters.access}
                onValueChange={(v) => table.setFilter('access', v)}
                allLabel="All access"
                options={Object.entries(LICENSE_LABEL).map(([value, label]) => ({ value, label }))}
              />
            )}
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(user) => user.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Users"
            empty={
              <EmptyResults
                icon={BanIcon}
                title={users.length === 0 ? 'No users yet' : 'No users match'}
                description={
                  users.length === 0
                    ? 'Add the first person to your account.'
                    : 'Nothing matches the search and filters. Try fewer filters.'
                }
                onReset={table.isFiltered ? table.reset : undefined}
                action={
                  users.length === 0 && scope.can('user:create') ? (
                    <Button size="sm" onClick={() => setInviting(true)}>
                      <PlusIcon data-icon="inline-start" aria-hidden />
                      Add user
                    </Button>
                  ) : undefined
                }
              />
            }
          />
          <TablePagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            from={result.from}
            to={result.to}
            noun="users"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <InviteUserDialog open={inviting} onOpenChange={setInviting} scope={scope} mode="add" />
      <EditUserDialog user={editing} onOpenChange={(open) => !open && setEditing(null)} scope={scope} />

      {userActions.dialogs}
    </div>
  )
}
