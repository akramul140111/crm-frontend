'use client'

import { CheckIcon, EyeIcon, PencilIcon, PlaneIcon, SettingsIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { LEAVE_LABEL } from '@/features/team-admin/attendance/attendance-model'
import {
  LEAVE_REQUEST_STATUSES,
  LEAVE_TYPES,
  type LeaveRecord,
  type LeaveRequestStatus,
} from '@/features/team-admin/attendance/attendance-types'
import {
  ApplicationDetailsDialog,
  DecisionDialog,
  AllowancesDialog,
} from '@/features/team-admin/attendance/leave-dialogs'
import {
  REQUEST_STATUS_LABEL,
  REQUEST_STATUS_TONE,
  balanceOf,
  canCancel,
  canDecide,
  canEdit,
  countByStatus,
  type LeaveApplication,
} from '@/features/team-admin/attendance/leave-model'
import type { LeaveActions } from '@/features/team-admin/attendance/use-leave-actions'
import type { TenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { ShareBar } from '@/features/team-admin/outreach/detail-ui'
import { fullName } from '@/features/team-admin/people/people-data'

const PAGE_SIZE = 10
type Tab = 'ALL' | LeaveRequestStatus
const TABS: readonly { value: Tab; label: string }[] = [
  { value: 'ALL', label: 'All applications' },
  ...LEAVE_REQUEST_STATUSES.map((s) => ({ value: s, label: REQUEST_STATUS_LABEL[s] })),
]
type When = 'NOW' | 'UPCOMING' | 'PAST'
const WHEN_LABEL: Record<When, string> = { NOW: 'Away now', UPCOMING: 'Upcoming', PAST: 'Past' }
const whenOf = (a: Pick<LeaveApplication, 'startDate' | 'endDate'>, today: string): When =>
  a.endDate < today ? 'PAST' : a.startDate > today ? 'UPCOMING' : 'NOW'
const dates = (a: Pick<LeaveApplication, 'startDate' | 'endDate'>) =>
  a.startDate === a.endDate
    ? formatDate(`${a.startDate}T00:00:00Z`)
    : `${formatDate(`${a.startDate}T00:00:00Z`)} to ${formatDate(`${a.endDate}T00:00:00Z`)}`

/**
 * Every leave application of the organization, by status: all of them, those waiting, approved, denied and cancelled. Leave
 * an admin marked directly is listed as approved. Each row opens in full, and a person who may can approve or deny it, change
 * it, cancel it or delete it.
 */
export function LeaveApplicationsView({
  scope,
  actions,
  onEditApplication,
  onEditMarked,
}: {
  scope: TenantAttendance
  actions: LeaveActions
  onEditApplication: (app: LeaveApplication) => void
  onEditMarked: (leave: LeaveRecord) => void
}) {
  const { today } = scope
  const [tab, setTab] = useState<Tab>('ALL')
  const [viewing, setViewing] = useState<LeaveApplication | null>(null)
  const [deciding, setDeciding] = useState<{ app: LeaveApplication; decision: 'APPROVED' | 'DENIED' } | null>(
    null,
  )
  const [cancelling, setCancelling] = useState<LeaveApplication | null>(null)
  const [deleting, setDeleting] = useState<LeaveApplication | null>(null)
  const counts = useMemo(() => countByStatus(scope.applications), [scope.applications])
  const inTab = useMemo(
    () => (tab === 'ALL' ? scope.applications : scope.applications.filter((a) => a.status === tab)),
    [scope.applications, tab],
  )
  const table = useTableState({
    rows: inTab,
    searchText: (a: LeaveApplication) =>
      `${scope.nameOf(a.userId)} ${LEAVE_LABEL[a.leaveType]} ${a.reason ?? ''}`,
    filterPredicates: {
      person: (a: LeaveApplication, v: string) => a.userId === v,
      type: (a: LeaveApplication, v: string) => a.leaveType === v,
      when: (a: LeaveApplication, v: string) => whenOf(a, today) === v,
    },
    initialFilters: { person: ALL, type: ALL, when: ALL },
    sortValues: {
      person: (a: LeaveApplication) => scope.nameOf(a.userId),
      start: (a: LeaveApplication) => a.startDate,
      applied: (a: LeaveApplication) => Date.parse(a.appliedAt),
    },
    initialSort: { columnId: 'applied', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table

  const leaveOf = (a: LeaveApplication) => scope.leaves.find((l) => l.id === a.leaveId) ?? null
  const menuFor = (a: LeaveApplication): RowAction[] => {
    const out: RowAction[] = [{ label: 'View details', icon: EyeIcon, onSelect: () => setViewing(a) }]
    if (actions.mayDecide && canDecide(a, scope.people.actorId)) {
      out.push({
        label: 'Approve',
        icon: CheckIcon,
        separated: true,
        onSelect: () => setDeciding({ app: a, decision: 'APPROVED' }),
      })
      out.push({ label: 'Deny', icon: XIcon, onSelect: () => setDeciding({ app: a, decision: 'DENIED' }) })
    }
    if (actions.mayManage && canEdit(a))
      out.push({ label: 'Change', icon: PencilIcon, onSelect: () => onEditApplication(a) })
    if (actions.mayManage && a.source === 'MARKED') {
      const leave = leaveOf(a)
      if (leave) out.push({ label: 'Edit leave', icon: PencilIcon, onSelect: () => onEditMarked(leave) })
    }
    if (actions.mayManage && canCancel(a, today))
      out.push({
        label: 'Cancel application',
        icon: XIcon,
        destructive: true,
        separated: true,
        onSelect: () => setCancelling(a),
      })
    if (actions.mayManage && a.source === 'MARKED')
      out.push({
        label: 'Delete leave',
        icon: Trash2Icon,
        destructive: true,
        separated: true,
        onSelect: () => setDeleting(a),
      })
    return out
  }

  const columns: Column<LeaveApplication>[] = [
    {
      id: 'person',
      header: 'Person',
      sortable: true,
      cell: (a) => (
        <button type="button" className="flex min-w-0 flex-col text-left" onClick={() => setViewing(a)}>
          <span className="text-primary font-medium underline-offset-4 hover:underline">
            {scope.nameOf(a.userId)}
          </span>
          <span className="text-muted-foreground text-xs">
            {a.source === 'MARKED' ? 'Marked by HR' : `Applied by ${scope.nameOf(a.appliedByUserId)}`}
          </span>
        </button>
      ),
    },
    { id: 'type', header: 'Type', cell: (a) => <Badge variant="outline">{LEAVE_LABEL[a.leaveType]}</Badge> },
    {
      id: 'start',
      header: 'Days',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (a) => (
        <span className="flex flex-col">
          <span>{dates(a)}</span>
          <span className="text-muted-foreground text-xs">
            {a.days} working {a.days === 1 ? 'day' : 'days'}
          </span>
        </span>
      ),
    },
    {
      id: 'reason',
      header: 'Reason',
      hideBelow: 'lg',
      className: 'max-w-64 whitespace-normal',
      cell: (a) => <span className="line-clamp-2">{a.reason ?? '-'}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (a) => (
        <StatusBadge tone={REQUEST_STATUS_TONE[a.status]}>{REQUEST_STATUS_LABEL[a.status]}</StatusBadge>
      ),
    },
    {
      id: 'applied',
      header: 'Applied',
      sortable: true,
      hideBelow: 'xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (a) => formatDate(a.appliedAt),
    },
    {
      id: 'decided',
      header: 'Decided by',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (a) =>
        a.decidedByUserId && a.decidedAt
          ? `${scope.nameOf(a.decidedByUserId)}, ${formatDate(a.decidedAt)}`
          : '-',
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (a) => (
        <RowActionsMenu label={`${scope.nameOf(a.userId)}'s leave application`} actions={menuFor(a)} />
      ),
    },
  ]

  return (
    <>
      <div className="overflow-x-auto pb-1">
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as Tab)
            table.setPage(1)
          }}
        >
          <TabsList aria-label="Leave applications by status">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
                <span className="ml-1.5 text-xs tabular-nums">{counts[t.value]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div>
        <ExportButton
          rows={table.filteredRows}
          filename="leave-applications.csv"
          columns={[
            { header: 'Person', value: (a: LeaveApplication) => scope.nameOf(a.userId) },
            { header: 'Type', value: (a: LeaveApplication) => LEAVE_LABEL[a.leaveType] },
            { header: 'First day', value: (a: LeaveApplication) => a.startDate },
            { header: 'Last day', value: (a: LeaveApplication) => a.endDate },
            { header: 'Working days', value: (a: LeaveApplication) => a.days },
            { header: 'Status', value: (a: LeaveApplication) => REQUEST_STATUS_LABEL[a.status] },
            { header: 'Reason', value: (a: LeaveApplication) => a.reason ?? '' },
            { header: 'Applied by', value: (a: LeaveApplication) => scope.nameOf(a.appliedByUserId) },
            { header: 'Applied', value: (a: LeaveApplication) => a.appliedAt.slice(0, 10) },
            {
              header: 'Decided by',
              value: (a: LeaveApplication) => (a.decidedByUserId ? scope.nameOf(a.decidedByUserId) : ''),
            },
            { header: 'Decision note', value: (a: LeaveApplication) => a.decisionNote ?? '' },
          ]}
        />
      </div>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search leave"
        searchPlaceholder="Search by person, type or reason"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Person"
          value={table.filters.person}
          onValueChange={(v) => table.setFilter('person', v)}
          allLabel="Everyone"
          options={scope.staff.map((u) => ({ value: u.id, label: fullName(u) }))}
        />
        <FilterSelect
          label="Type"
          value={table.filters.type}
          onValueChange={(v) => table.setFilter('type', v)}
          allLabel="Any type"
          options={LEAVE_TYPES.map((t) => ({ value: t, label: LEAVE_LABEL[t] }))}
        />
        <FilterSelect
          label="When"
          value={table.filters.when}
          onValueChange={(v) => table.setFilter('when', v)}
          allLabel="Past and coming"
          options={(Object.keys(WHEN_LABEL) as When[]).map((w) => ({ value: w, label: WHEN_LABEL[w] }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(a) => a.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Leave applications"
        empty={
          <EmptyResults
            icon={PlaneIcon}
            title={inTab.length === 0 ? 'No applications here' : 'No applications match'}
            description={
              inTab.length === 0
                ? tab === 'ALL'
                  ? 'Leave applied for or marked for the team appears here.'
                  : `No application is ${REQUEST_STATUS_LABEL[tab as LeaveRequestStatus].toLowerCase()}.`
                : 'Nothing matches the search and filters.'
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
        noun="applications"
        onPageChange={table.setPage}
      />

      <ApplicationDetailsDialog
        scope={scope}
        actions={actions}
        app={viewing}
        open={viewing !== null}
        onOpenChange={(o) => !o && setViewing(null)}
        onApprove={(app) => {
          setViewing(null)
          setDeciding({ app, decision: 'APPROVED' })
        }}
        onDeny={(app) => {
          setViewing(null)
          setDeciding({ app, decision: 'DENIED' })
        }}
        onEdit={(app) => {
          setViewing(null)
          onEditApplication(app)
        }}
        onCancel={(app) => {
          setViewing(null)
          setCancelling(app)
        }}
      />
      <DecisionDialog
        scope={scope}
        actions={actions}
        app={deciding?.app ?? null}
        decision={deciding?.decision ?? 'APPROVED'}
        open={deciding !== null}
        onOpenChange={(o) => !o && setDeciding(null)}
      />
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title="Cancel this application?"
        description={
          cancelling?.status === 'APPROVED'
            ? 'The leave is taken away: the days count against attendance again.'
            : 'The application is closed and the days are not held back for it any more.'
        }
        confirmLabel="Cancel application"
        destructive
        onConfirm={() => cancelling && actions.cancel(cancelling)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this leave?"
        description="The days stop counting as leave. A day the person already has a record for keeps its record."
        confirmLabel="Delete leave"
        destructive
        onConfirm={() => {
          const leave = deleting && leaveOf(deleting)
          if (leave) actions.removeMarked(leave)
        }}
      />
    </>
  )
}

/**
 * Each person's leave balance for a year: for every type, how many working days are left, how many were used (approved) and
 * how many wait for a decision, against the allowance. An admin can change the allowances.
 */
export function BalancesView({ scope, actions }: { scope: TenantAttendance; actions: LeaveActions }) {
  const thisYear = Number(scope.today.slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const [editing, setEditing] = useState(false)
  const rows = useMemo(
    () =>
      scope.staff.map((u) => ({
        user: u,
        balances: balanceOf(scope.applications, scope.holidays, u.id, year, scope.allowances),
      })),
    [scope.staff, scope.applications, scope.holidays, scope.allowances, year],
  )
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterSelect
          label="Year"
          value={String(year)}
          onValueChange={(v) => setYear(Number(v))}
          options={[thisYear - 1, thisYear, thisYear + 1].map((y) => ({
            value: String(y),
            label: String(y),
          }))}
        />
        {actions.mayManage && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <SettingsIcon data-icon="inline-start" aria-hidden />
            Set allowances
          </Button>
        )}
      </div>
      <p className="text-muted-foreground text-sm">
        Working days of leave in {year}. Approved leave is used; an application that waits is held back so two
        applications cannot take the same days. Weekends and holidays are not counted.
      </p>
      <MiniTable
        caption="Leave balances"
        rows={rows}
        getKey={(r) => r.user.id}
        empty="There is nobody to show."
        columns={[
          { header: 'Person', cell: (r) => <span className="font-medium">{fullName(r.user)}</span> },
          ...LEAVE_TYPES.map((t) => ({
            header: LEAVE_LABEL[t],
            cell: (r: (typeof rows)[number]) => {
              const b = r.balances.find((x) => x.leaveType === t)
              if (!b) return null
              const share =
                b.allowance === 0
                  ? 100
                  : Math.min(100, Math.round(((b.used + b.pending) / b.allowance) * 100))
              return (
                <span className="flex min-w-32 flex-col gap-1">
                  <span className={`font-medium tabular-nums ${b.left < 0 ? 'text-destructive' : ''}`}>
                    {b.left} left
                  </span>
                  <ShareBar value={share} className={b.left < 0 ? 'bg-destructive' : undefined} />
                  <span className="text-muted-foreground text-xs">
                    {b.used} used · {b.pending} waiting · {b.allowance} a year
                  </span>
                </span>
              )
            },
          })),
        ]}
      />
      <AllowancesDialog scope={scope} actions={actions} open={editing} onOpenChange={setEditing} />
    </>
  )
}
