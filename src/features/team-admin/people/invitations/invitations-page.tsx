'use client'

import {
  CheckCircle2Icon,
  ClockIcon,
  HourglassIcon,
  MailIcon,
  SendIcon,
  UserPlusIcon,
  XCircleIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { INVITATION_STATUS_LABEL, fullName, invitationStatus } from '@/features/team-admin/people/people-data'
import { InvitationStatusBadge } from '@/features/team-admin/people/people-ui'
import { nameOfRole } from '@/features/team-admin/people/roles-model'
import type { Invitation, InvitationStatus } from '@/features/team-admin/people/types'
import { InviteUserDialog } from '@/features/team-admin/people/user-forms'
import {
  peopleCrumbs,
  useTenantPeople,
  type TenantPeople,
} from '@/features/team-admin/people/use-tenant-people'
import { useAppDispatch } from '@/redux/hooks'
import { invitationResent, invitationRevoked } from '@/redux/team-admin/people-slice'

const PAGE_SIZE = 10

/** An invitation with the status it reads as now: an open one past its end date is expired. */
interface Row extends Invitation {
  effective: InvitationStatus
}

type Filters = { status: string; kind: string }
const INITIAL_FILTERS: Filters = { status: ALL, kind: ALL }
const filterPredicates = {
  status: (row: Row, value: string) => row.effective === value,
  kind: (row: Row, value: string) => row.kind === value,
}

const KIND_LABEL = { TEAM_MEMBER: 'Team member', PORTAL: 'Customer portal' } as const

/** The invitations the organization sent: to colleagues who join the account, and to customers and partners. */
export function InvitationsPage() {
  const scope = useTenantPeople()
  if (!scope) return <ComingSoonSkeleton />
  return <InvitationsView scope={scope} />
}

function InvitationsView({ scope }: { scope: TenantPeople }) {
  const dispatch = useAppDispatch()
  const [inviting, setInviting] = useState(false)
  const [revoking, setRevoking] = useState<Row | null>(null)

  const rows = useMemo<Row[]>(
    () =>
      scope.invitations
        .map((i) => ({ ...i, effective: invitationStatus(i) }))
        .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)),
    [scope.invitations],
  )
  const count = (status: InvitationStatus) => rows.filter((r) => r.effective === status).length

  const inviter = (row: Row) => {
    const user = scope.users.find((u) => u.id === row.invitedByUserId)
    return user ? fullName(user) : 'Unknown'
  }
  const what = (row: Row) =>
    row.kind === 'TEAM_MEMBER' && row.roleId ? nameOfRole(scope.roles, row.roleId) : (row.portalType ?? '')

  const sortValues = useMemo(
    () => ({
      invitee: (r: Row) => r.name ?? r.email,
      kind: (r: Row) => KIND_LABEL[r.kind],
      sent: (r: Row) => Date.parse(r.sentAt),
      expires: (r: Row) => (r.expiresAt ? Date.parse(r.expiresAt) : Number.MAX_SAFE_INTEGER),
      status: (r: Row) => INVITATION_STATUS_LABEL[r.effective],
    }),
    [],
  )

  const table = useTableState({
    rows,
    searchText: (r) => `${r.name ?? ''} ${r.email} ${what(r)} ${inviter(r)}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'sent', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })

  const resend = (row: Row) => {
    dispatch(invitationResent(row.id))
    notify.success(
      'Invitation resent',
      `${row.name ?? row.email} has a fresh 7-day invitation. No email was sent.`,
    )
  }

  const columns: Column<Row>[] = [
    {
      id: 'invitee',
      header: 'Invitee',
      sortable: true,
      cell: (row) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{row.name ?? row.email}</span>
          {row.name && <span className="text-muted-foreground truncate text-xs">{row.email}</span>}
        </div>
      ),
    },
    {
      id: 'kind',
      header: 'Type',
      sortable: true,
      hideBelow: 'sm',
      cell: (row) => <Badge variant="outline">{KIND_LABEL[row.kind]}</Badge>,
    },
    { id: 'what', header: 'Role or access', hideBelow: 'md', cell: (row) => what(row) },
    {
      id: 'by',
      header: 'Invited by',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (row) => inviter(row),
    },
    {
      id: 'sent',
      header: 'Sent',
      sortable: true,
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (row) => formatDate(row.sentAt),
    },
    {
      id: 'expires',
      header: 'Expires',
      sortable: true,
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (row) => (row.expiresAt ? formatDate(row.expiresAt) : 'No end date'),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (row) => <InvitationStatusBadge status={row.effective} />,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (row) => {
        const actions: RowAction[] = []
        if (scope.can('user:create') && (row.effective === 'SENT' || row.effective === 'EXPIRED')) {
          actions.push({ label: 'Resend', icon: SendIcon, onSelect: () => resend(row) })
        }
        if (scope.can('user:update') && row.effective === 'SENT') {
          actions.push({
            label: 'Revoke',
            icon: XCircleIcon,
            destructive: true,
            separated: actions.length > 0,
            onSelect: () => setRevoking(row),
          })
        }
        return actions.length === 0 ? (
          <span className="text-muted-foreground text-xs">None</span>
        ) : (
          <RowActionsMenu label={row.name ?? row.email} actions={actions} />
        )
      },
    },
  ]

  const { result } = table

  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.crm}>
      <PageHeader
        title="Invitations"
        description="Invite people to your account and follow each invitation until it is accepted, expires or is revoked."
        crumbs={peopleCrumbs(scope.crm, 'Invitations')}
        badge={<Badge variant="secondary">{crmOption(scope.crm).label}</Badge>}
        actions={
          <>
            <ExportButton
              rows={table.filteredRows}
              filename="invitations.csv"
              columns={[
                { header: 'Invitee', value: (r) => r.name ?? r.email },
                { header: 'Email', value: (r) => r.email },
                { header: 'Type', value: (r) => KIND_LABEL[r.kind] },
                { header: 'Role or access', value: (r) => what(r) },
                { header: 'Sent', value: (r) => r.sentAt },
                { header: 'Expires', value: (r) => r.expiresAt ?? '' },
                { header: 'Status', value: (r) => INVITATION_STATUS_LABEL[r.effective] },
              ]}
            />
            {scope.can('user:create') && (
              <Button onClick={() => setInviting(true)}>
                <UserPlusIcon data-icon="inline-start" aria-hidden />
                Invite user
              </Button>
            )}
          </>
        }
      />

      <StatGrid>
        <StatCard label="Pending" value={count('SENT')} hint="Waiting to be accepted" icon={HourglassIcon} />
        <StatCard
          label="Accepted"
          value={count('ACCEPTED')}
          hint="Joined or signed in"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Expired"
          value={count('EXPIRED')}
          hint={count('EXPIRED') > 0 ? 'Resend to give a fresh link' : 'None past their end date'}
          icon={ClockIcon}
          valueClassName={count('EXPIRED') > 0 ? 'text-warning' : undefined}
        />
        <StatCard label="Revoked" value={count('REVOKED')} hint="Cancelled by an admin" icon={XCircleIcon} />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>All invitations</CardTitle>
          <CardDescription>
            Invitations to colleagues last 7 days. Resending gives a fresh 7 days; revoking cancels the link.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search invitations"
            searchPlaceholder="Search by name, email or role"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={Object.entries(INVITATION_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <FilterSelect
              label="Type"
              value={table.filters.kind}
              onValueChange={(v) => table.setFilter('kind', v)}
              allLabel="All types"
              options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(row) => row.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Invitations"
            empty={
              <EmptyResults
                icon={MailIcon}
                title={rows.length === 0 ? 'No invitations yet' : 'No invitations match'}
                description={
                  rows.length === 0
                    ? 'Invite a colleague to see the invitation here.'
                    : 'Nothing matches the search and filters. Try fewer filters.'
                }
                onReset={table.isFiltered ? table.reset : undefined}
              />
            }
          />
          <TablePagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            from={result.from}
            to={result.to}
            noun="invitations"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <InviteUserDialog open={inviting} onOpenChange={setInviting} scope={scope} />

      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title="Revoke this invitation?"
        description={
          revoking?.kind === 'TEAM_MEMBER' ? (
            <>
              The link to {revoking.name ?? revoking.email} stops working, their account is removed, and the
              seat they held is freed. Sample data: nothing is saved beyond this tab.
            </>
          ) : (
            <>The link to {revoking?.email} stops working. They can be invited again later.</>
          )
        }
        confirmLabel="Revoke invitation"
        destructive
        onConfirm={() => {
          if (!revoking) return
          dispatch(invitationRevoked(revoking.id))
          notify.success(
            'Invitation revoked',
            `${revoking.name ?? revoking.email} was revoked in this session only.`,
          )
        }}
      />
    </div>
  )
}
