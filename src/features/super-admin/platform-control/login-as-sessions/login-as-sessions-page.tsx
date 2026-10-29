'use client'

import {
  CircleCheckIcon,
  ClockAlertIcon,
  EyeIcon,
  OctagonXIcon,
  ShieldAlertIcon,
  TriangleAlertIcon,
  UserCogIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { SessionDetailsSheet } from '@/features/super-admin/platform-control/login-as-sessions/session-details-sheet'
import {
  SessionStatusBadge,
  sessionStatusLabel,
} from '@/features/super-admin/platform-control/login-as-sessions/session-status-badge'
import {
  formatSessionDuration,
  needsAttention,
  targetName,
  sessionDurationSeconds,
  summarizeSessions,
} from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import { platformCrumbs } from '@/features/super-admin/platform-control/shared/crumbs'
import { MOCK_NOW, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { tenantName, userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import { LOGIN_AS_STATUSES, type LoginAsSession } from '@/mocks/platform-control/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectLoginAsSessions, sessionEnded } from '@/redux/platform-control/login-as-slice'

const PAGE_SIZE = 6
const DAY_MS = 86_400_000

type Filters = { status: string; admin: string; target: string; range: string }
const INITIAL_FILTERS: Filters = { status: ALL, admin: ALL, target: ALL, range: ALL }

const searchText = (s: LoginAsSession) =>
  `${s.id} ${userName(s.adminUserId)} ${targetName(s)} ${tenantName(s.targetTenantId)} ${s.reason} ${s.supportTicketId ?? ''}`

const sortValues = {
  id: (s: LoginAsSession) => s.id,
  admin: (s: LoginAsSession) => userName(s.adminUserId),
  target: (s: LoginAsSession) => targetName(s),
  started: (s: LoginAsSession) => s.startedAt,
  duration: (s: LoginAsSession) => sessionDurationSeconds(s),
  status: (s: LoginAsSession) => s.status,
}

const filterPredicates = {
  status: (s: LoginAsSession, value: string) => s.status === value,
  admin: (s: LoginAsSession, value: string) => s.adminUserId === value,
  target: (s: LoginAsSession, value: string) => s.targetUserId === value,
  range: (s: LoginAsSession, value: string) => Date.parse(s.startedAt) >= MOCK_NOW - Number(value) * DAY_MS,
}

const uniqueOptions = (ids: readonly string[]) =>
  [...new Set(ids)]
    .map((id) => ({ value: id, label: userName(id) }))
    .sort((a, b) => a.label.localeCompare(b.label))

/**
 * Login As sessions of one CRM, as a record. The page lists and explains sessions; it has no way to start
 * one or sign in as anyone. The one action is ending a session that is still active, and that only changes
 * this page's sample data.
 */
export function LoginAsSessionsPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const sessions = useAppSelector((state) => selectLoginAsSessions(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toEnd, setToEnd] = useState<LoginAsSession | null>(null)

  const summary = useMemo(() => summarizeSessions(sessions), [sessions])
  const table = useTableState({
    rows: sessions,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'started', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const adminOptions = useMemo(() => uniqueOptions(sessions.map((s) => s.adminUserId)), [sessions])
  const targetOptions = useMemo(
    () =>
      [
        ...new Map(
          sessions.map((s) => [s.targetUserId, { value: s.targetUserId, label: targetName(s) }]),
        ).values(),
      ].sort((a, b) => a.label.localeCompare(b.label)),
    [sessions],
  )
  // The details panel reads the session from the store, so it shows an ended session right after the change.
  const selected = sessions.find((s) => s.id === selectedId) ?? null

  const endSession = (session: LoginAsSession) => {
    dispatch(
      sessionEnded({ crm, id: session.id, endedAt: new Date().toISOString(), endedByUserId: actingUserId }),
    )
    notify.success(
      'Session ended',
      `${session.id} was ended in this session only. No real session was affected.`,
    )
  }

  const columns: Column<LoginAsSession>[] = [
    {
      id: 'id',
      header: 'Session',
      sortable: true,
      cell: (session) => (
        <button
          type="button"
          className="text-primary font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => setSelectedId(session.id)}
        >
          {session.id}
        </button>
      ),
    },
    {
      id: 'admin',
      header: 'Administrator',
      sortable: true,
      cell: (session) => userName(session.adminUserId),
    },
    {
      id: 'target',
      header: 'Target user',
      sortable: true,
      cell: (session) => (
        <div className="flex min-w-36 flex-col">
          <span>{targetName(session)}</span>
          <span className="text-muted-foreground text-xs">{tenantName(session.targetTenantId)}</span>
        </div>
      ),
    },
    { id: 'crm', header: 'CRM', hideBelow: '2xl', cell: (session) => <CrmBadge crm={session.crm} /> },
    {
      id: 'started',
      header: 'Started',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (session) => formatDateTime(session.startedAt),
    },
    {
      id: 'ended',
      header: 'Ended',
      hideBelow: '2xl',
      className: 'whitespace-nowrap',
      cell: (session) => (session.endedAt ? formatDateTime(session.endedAt) : 'Still active'),
    },
    {
      id: 'duration',
      header: 'Duration',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (session) => formatSessionDuration(session),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (session) => (
        <div className="flex flex-col items-start gap-1">
          <SessionStatusBadge status={session.status} />
          {needsAttention(session) && (
            <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
              <TriangleAlertIcon className="size-3" aria-hidden />
              Needs attention
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'reason',
      header: 'Reason',
      hideBelow: 'lg',
      cell: (session) => (
        <div className="flex max-w-52 flex-col">
          <span className="truncate" title={session.reason}>
            {session.reason}
          </span>
          <span className="text-muted-foreground text-xs">
            {session.supportTicketId ?? 'No ticket linked'}
          </span>
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (session) => (
        <RowActionsMenu
          label={session.id}
          actions={[
            { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(session.id) },
            ...(session.status === 'ACTIVE'
              ? [
                  {
                    label: 'End session',
                    icon: OctagonXIcon,
                    destructive: true,
                    separated: true,
                    onSelect: () => setToEnd(session),
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ]

  const { result } = table
  const crmLabel = crmOption(crm).label

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Login As Sessions"
        description={`Sessions in which an administrator used Login As for a ${crmLabel} user, with who, when and why. Sessions of the other CRM are never listed here.`}
        crumbs={platformCrumbs(crm, 'Login As Sessions')}
        badge={<CrmBadge crm={crm} />}
      />
      <Alert>
        <ShieldAlertIcon aria-hidden />
        <AlertTitle>A record, not a way in</AlertTitle>
        <AlertDescription>
          Login As is a sensitive feature. This page only shows what happened. It cannot start a session or
          sign anyone in as another user.
        </AlertDescription>
      </Alert>

      <StatGrid>
        <StatCard label="Active sessions" value={summary.active} hint="Open right now" icon={UserCogIcon} />
        <StatCard
          label="Completed"
          value={summary.completed}
          hint="Ended normally or by an administrator"
          icon={CircleCheckIcon}
        />
        <StatCard label="Expired" value={summary.expired} hint="Ran out of time" icon={ClockAlertIcon} />
        <StatCard
          label="Needs attention"
          value={summary.attention}
          hint="No ticket, very long or many actions"
          icon={TriangleAlertIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Sessions</CardTitle>
          <CardDescription>
            Search and filter the {crmLabel} Login As sessions. Open one to see its details.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search sessions"
            searchPlaceholder="Search by session, person or reason"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(value) => table.setFilter('status', value)}
              allLabel="All statuses"
              options={LOGIN_AS_STATUSES.map((status) => ({
                value: status,
                label: sessionStatusLabel(status),
              }))}
            />
            <FilterSelect
              label="Administrator"
              value={table.filters.admin}
              onValueChange={(value) => table.setFilter('admin', value)}
              allLabel="All administrators"
              options={adminOptions}
            />
            <FilterSelect
              label="Target user"
              value={table.filters.target}
              onValueChange={(value) => table.setFilter('target', value)}
              allLabel="All target users"
              options={targetOptions}
            />
            <FilterSelect
              label="Started"
              value={table.filters.range}
              onValueChange={(value) => table.setFilter('range', value)}
              allLabel="Any date"
              options={[
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(session) => session.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`${crmLabel} Login As sessions`}
            empty={
              <EmptyResults
                title="No sessions match"
                description={
                  table.isFiltered
                    ? 'Nothing matches the search and filters. Try fewer filters.'
                    : `No Login As sessions have been recorded for the ${crmLabel}.`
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
            noun="sessions"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <SessionDetailsSheet
        session={selected}
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        onEnd={setToEnd}
      />
      <ConfirmDialog
        open={toEnd !== null}
        onOpenChange={(open) => !open && setToEnd(null)}
        title="End this session?"
        description={
          <>
            {toEnd && `${userName(toEnd.adminUserId)}’s Login As session for ${targetName(toEnd)}`} will be
            marked as ended by you. Sample data: no real session exists, so nothing is signed out.
          </>
        }
        confirmLabel="End session"
        destructive
        onConfirm={() => toEnd && endSession(toEnd)}
      />
    </div>
  )
}
