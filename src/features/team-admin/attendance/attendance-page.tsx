'use client'

import {
  BadgeCheckIcon,
  CalendarCheck2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  ClockAlertIcon,
  ClockIcon,
  EyeIcon,
  ListIcon,
  PencilIcon,
  PlaneIcon,
  SendIcon,
  UserRoundCheckIcon,
  UserRoundPlusIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { initials } from '@/features/super-admin/platform-control/shared/format'
import { cn } from '@/lib/utils'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  MarkAttendanceDialog,
  RequestCorrectionDialog,
} from '@/features/team-admin/attendance/attendance-dialogs'
import {
  ATTENDANCE_STATUSES,
  CAPTURE_MODES,
  type AttendanceRecord,
} from '@/features/team-admin/attendance/attendance-types'
import {
  CAPTURE_LABEL,
  DAY_LABEL,
  DAY_TONE,
  STATUS_LABEL,
  addDays,
  boardRows,
  clockText,
  durationText,
  summarizeBoard,
  type BoardRow,
  type DayStatus,
} from '@/features/team-admin/attendance/attendance-model'
import { CorrectionsView, MyClockCard, RecordSheet } from '@/features/team-admin/attendance/attendance-parts'
import {
  useTenantAttendance,
  type TenantAttendance,
} from '@/features/team-admin/attendance/use-tenant-attendance'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'
import type { TeamUser } from '@/features/team-admin/people/types'
import { fullName } from '@/features/team-admin/people/people-data'

const PAGE_SIZE = 10
const VIEWS: readonly ViewOption[] = [
  { value: 'daily', label: 'Daily', icon: UserRoundCheckIcon },
  { value: 'records', label: 'Records', icon: ListIcon },
  { value: 'corrections', label: 'Corrections', icon: ClipboardCheckIcon },
]

/** The crumbs of an HR & Attendance page. */
export const hrCrumbs = (scope: TenantAttendance, page: string) => [
  ...peopleCrumbs(scope.people.crm, page).slice(0, 1),
  { label: 'HR & Attendance' },
  { label: page },
]

type Dialog =
  | { kind: 'mark'; record: AttendanceRecord | null; userId?: string; date?: string }
  | { kind: 'request'; record: AttendanceRecord }

/**
 * The team's attendance: the day board (who is in, late, on a break, away), a clock for the signed-in person, the records
 * of any range, and the corrections people asked for. Someone with the right can enter or correct a day by hand.
 */
export function AttendancePage() {
  const scope = useTenantAttendance()
  if (!scope) return <ComingSoonSkeleton />
  return <AttendanceView scope={scope} />
}

function AttendanceView({ scope }: { scope: TenantAttendance }) {
  const { people } = scope
  const view = useView(VIEWS)
  const [openRecord, setOpenRecord] = useState<AttendanceRecord | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const canUpdate = people.can('attendance:update')
  const canCreate = people.can('attendance:create')

  const today = useMemo(
    () =>
      summarizeBoard(
        boardRows(scope.staff, scope.today, scope.records, scope.leaves, scope.holidays, scope.now),
      ),
    [scope],
  )
  const waiting = scope.corrections.filter((c) => c.status === 'PENDING').length

  /** The actions a day offers: see it, correct it or request a correction, or enter it when there is no record. */
  const menuFor = (
    record: AttendanceRecord | null,
    user: Pick<TeamUser, 'id'>,
    date: string,
  ): RowAction[] => {
    const actions: RowAction[] = []
    if (record) actions.push({ label: 'Open', icon: EyeIcon, onSelect: () => setOpenRecord(record) })
    if (record && canUpdate)
      actions.push({
        label: 'Correct',
        icon: PencilIcon,
        onSelect: () => setDialog({ kind: 'mark', record }),
      })
    const pending =
      record && scope.corrections.some((c) => c.attendanceRecordId === record.id && c.status === 'PENDING')
    if (record && canCreate && record.userId === people.actorId && !pending)
      actions.push({
        label: 'Request a correction',
        icon: SendIcon,
        onSelect: () => setDialog({ kind: 'request', record }),
      })
    if (!record && canUpdate)
      actions.push({
        label: 'Mark attendance',
        icon: UserRoundPlusIcon,
        onSelect: () => setDialog({ kind: 'mark', record: null, userId: user.id, date }),
      })
    return actions
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/attendance')}
        label="Attendance views"
      />
      <PageHeader
        title="Attendance"
        description={`Who is in at ${people.tenantName}: clock in and out, breaks, the daily status of each person, and the corrections waiting for approval.`}
        crumbs={hrCrumbs(scope, 'Attendance')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canUpdate && (
            <Button onClick={() => setDialog({ kind: 'mark', record: null })}>
              <UserRoundPlusIcon data-icon="inline-start" aria-hidden />
              Mark attendance
            </Button>
          )
        }
      />
      <StatGrid>
        <StatCard
          label="In today"
          value={`${today.in} of ${today.total}`}
          hint="Clocked in, on site or remote"
          icon={UserRoundCheckIcon}
        />
        <StatCard
          label="Late today"
          value={today.late}
          hint="Checked in after the first ten minutes"
          icon={ClockAlertIcon}
          valueClassName={today.late > 0 ? 'text-warning' : undefined}
        />
        <StatCard label="Away today" value={today.away} hint="Leave, a holiday or absent" icon={PlaneIcon} />
        <StatCard
          label="Corrections waiting"
          value={waiting}
          hint="Asked for and not decided"
          icon={BadgeCheckIcon}
          valueClassName={waiting > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      {view === 'daily' && <DailyView scope={scope} menuFor={menuFor} onOpen={setOpenRecord} />}
      {view === 'records' && <RecordsView scope={scope} menuFor={menuFor} onOpen={setOpenRecord} />}
      {view === 'corrections' && <CorrectionsView scope={scope} onOpen={setOpenRecord} />}

      <RecordSheet scope={scope} record={openRecord} onClose={() => setOpenRecord(null)} />
      <MarkAttendanceDialog
        scope={scope}
        record={dialog?.kind === 'mark' ? dialog.record : null}
        userId={dialog?.kind === 'mark' ? dialog.userId : undefined}
        date={dialog?.kind === 'mark' ? dialog.date : undefined}
        open={dialog?.kind === 'mark'}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      {dialog?.kind === 'request' && (
        <RequestCorrectionDialog
          scope={scope}
          record={dialog.record}
          open
          onOpenChange={(o) => !o && setDialog(null)}
        />
      )}
    </div>
  )
}

type MenuFor = (record: AttendanceRecord | null, user: Pick<TeamUser, 'id'>, date: string) => RowAction[]

// --- Daily --------------------------------------------------------------------------------------------------------

function DailyView({
  scope,
  menuFor,
  onOpen,
}: {
  scope: TenantAttendance
  menuFor: MenuFor
  onOpen: (record: AttendanceRecord) => void
}) {
  const [date, setDate] = useState(scope.today)
  const rows = useMemo(
    () => boardRows(scope.staff, date, scope.records, scope.leaves, scope.holidays, scope.now),
    [scope, date],
  )
  const table = useTableState({
    rows,
    searchText: (r: BoardRow<TeamUser>) => fullName(r.user),
    filterPredicates: {
      status: (r: BoardRow<TeamUser>, v: string) => r.status === v,
      person: (r: BoardRow<TeamUser>, v: string) => r.user.id === v,
    },
    initialFilters: { status: ALL, person: ALL },
    sortValues: {
      person: (r: BoardRow<TeamUser>) => fullName(r.user),
      worked: (r: BoardRow<TeamUser>) => r.worked ?? -1,
    },
    initialSort: { columnId: 'person', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const columns: Column<BoardRow<TeamUser>>[] = [
    {
      id: 'person',
      header: 'Person',
      sortable: true,
      cell: (r) => {
        const team = (
          <span className="text-muted-foreground text-xs">{scope.teamNameOf(r.user.primaryTeamId)}</span>
        )
        const record = r.record
        const avatar = (
          <Avatar className="size-9">
            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
              {initials(fullName(r.user))}
            </AvatarFallback>
          </Avatar>
        )
        return record ? (
          <button
            type="button"
            className="flex min-w-0 items-center gap-3 text-left"
            onClick={() => onOpen(record)}
          >
            {avatar}
            <span className="flex min-w-0 flex-col">
              <span className="text-primary font-medium underline-offset-4 hover:underline">
                {fullName(r.user)}
              </span>
              {team}
            </span>
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-3">
            {avatar}
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">{fullName(r.user)}</span>
              {team}
            </span>
          </span>
        )
      },
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <StatusBadge tone={DAY_TONE[r.status]}>{DAY_LABEL[r.status]}</StatusBadge>,
    },
    {
      id: 'in',
      header: 'Check-in',
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (r) => (r.record?.checkInAt ? `${clockText(r.record.checkInAt)} UTC` : '-'),
    },
    {
      id: 'out',
      header: 'Check-out',
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => (r.record?.checkOutAt ? `${clockText(r.record.checkOutAt)} UTC` : '-'),
    },
    {
      id: 'breaks',
      header: 'Breaks',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (r) => (r.record ? durationText(r.record.breakMinutes) : '-'),
    },
    {
      id: 'worked',
      header: 'Worked',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (r) => {
        if (r.worked === null) return '-'
        const open = r.record !== null && r.record.checkInAt !== null && r.record.checkOutAt === null
        const onBreak = open && (r.record?.breaks.some((b) => b.end === null) ?? false)
        return (
          <span className="flex items-center gap-2">
            {open && (
              <span
                aria-hidden
                title={onBreak ? 'On a break' : 'Working now'}
                className={cn(
                  'size-2 shrink-0 rounded-full motion-safe:animate-pulse',
                  onBreak ? 'bg-info' : 'bg-success',
                )}
              />
            )}
            {durationText(r.worked)}
            {open && <span className="sr-only">{onBreak ? ', on a break' : ', working now'}</span>}
          </span>
        )
      },
    },
    {
      id: 'capture',
      header: 'Captured',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (r) => (r.record ? CAPTURE_LABEL[r.record.captureMode] : '-'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => {
        const actions = menuFor(r.record, r.user, date)
        return actions.length > 0 ? <RowActionsMenu label={fullName(r.user)} actions={actions} /> : null
      },
    },
  ]
  const statuses: DayStatus[] = [...ATTENDANCE_STATUSES, 'NOT_IN', 'DAY_OFF']
  return (
    <>
      <MyClockCard scope={scope} />
      <div className="flex flex-wrap items-end gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous day"
          onClick={() => setDate(addDays(date, -1))}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Field className="w-44">
          <FieldLabel htmlFor="attendance-day">Day</FieldLabel>
          <Input
            id="attendance-day"
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </Field>
        <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>
          <ChevronRightIcon aria-hidden />
        </Button>
        <Button variant="outline" disabled={date === scope.today} onClick={() => setDate(scope.today)}>
          <CalendarCheck2Icon data-icon="inline-start" aria-hidden />
          Today
        </Button>
      </div>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search people"
        searchPlaceholder="Search by name"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={statuses.map((s) => ({ value: s, label: DAY_LABEL[s] }))}
        />
        <FilterSelect
          label="Person"
          value={table.filters.person}
          onValueChange={(v) => table.setFilter('person', v)}
          allLabel="Everyone"
          options={scope.staff.map((u) => ({ value: u.id, label: fullName(u) }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(r) => r.user.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption={`Attendance on ${date}`}
        empty={
          <EmptyResults
            icon={ClockIcon}
            title={rows.length === 0 ? 'Nobody to show' : 'Nobody matches'}
            description={
              rows.length === 0
                ? 'There are no active people in this organization.'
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
        noun="people"
        onPageChange={table.setPage}
      />
    </>
  )
}

// --- Records ------------------------------------------------------------------------------------------------------

function RecordsView({
  scope,
  menuFor,
  onOpen,
}: {
  scope: TenantAttendance
  menuFor: MenuFor
  onOpen: (record: AttendanceRecord) => void
}) {
  const [from, setFrom] = useState(addDays(scope.today, -13))
  const [to, setTo] = useState(scope.today)
  const canExport = scope.people.can('attendance:export')
  const inRange = useMemo(
    () => scope.records.filter((r) => r.date >= from && r.date <= to),
    [scope.records, from, to],
  )
  const table = useTableState({
    rows: inRange,
    searchText: (r: AttendanceRecord) => `${scope.nameOf(r.userId)} ${r.remarks ?? ''} ${r.date}`,
    filterPredicates: {
      person: (r: AttendanceRecord, v: string) => r.userId === v,
      status: (r: AttendanceRecord, v: string) => r.status === v,
      capture: (r: AttendanceRecord, v: string) => r.captureMode === v,
    },
    initialFilters: { person: ALL, status: ALL, capture: ALL },
    sortValues: {
      date: (r: AttendanceRecord) => r.date,
      person: (r: AttendanceRecord) => scope.nameOf(r.userId),
      worked: (r: AttendanceRecord) => r.totalWorkMinutes ?? -1,
    },
    initialSort: { columnId: 'date', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const user = (r: AttendanceRecord) => ({ id: r.userId })
  const columns: Column<AttendanceRecord>[] = [
    {
      id: 'date',
      header: 'Day',
      sortable: true,
      className: 'whitespace-nowrap tabular-nums',
      cell: (r) => r.date,
    },
    {
      id: 'person',
      header: 'Person',
      sortable: true,
      cell: (r) => (
        <button type="button" className="flex min-w-0 flex-col text-left" onClick={() => onOpen(r)}>
          <span className="text-primary font-medium underline-offset-4 hover:underline">
            {scope.nameOf(r.userId)}
          </span>
          <span className="text-muted-foreground text-xs">{scope.teamNameOf(r.teamId)}</span>
        </button>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <StatusBadge tone={DAY_TONE[r.status]}>{STATUS_LABEL[r.status]}</StatusBadge>,
    },
    {
      id: 'in',
      header: 'Check-in',
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (r) => (r.checkInAt ? clockText(r.checkInAt) : '-'),
    },
    {
      id: 'out',
      header: 'Check-out',
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => (r.checkOutAt ? clockText(r.checkOutAt) : '-'),
    },
    {
      id: 'breaks',
      header: 'Breaks',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (r) => durationText(r.breakMinutes),
    },
    {
      id: 'worked',
      header: 'Worked',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (r) => durationText(r.totalWorkMinutes),
    },
    {
      id: 'capture',
      header: 'Captured',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (r) => CAPTURE_LABEL[r.captureMode],
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={`${scope.nameOf(r.userId)} on ${r.date}`}
          actions={menuFor(r, user(r), r.date)}
        />
      ),
    },
  ]
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-44">
          <FieldLabel htmlFor="records-from">From</FieldLabel>
          <Input
            id="records-from"
            type="date"
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        </Field>
        <Field className="w-44">
          <FieldLabel htmlFor="records-to">To</FieldLabel>
          <Input
            id="records-to"
            type="date"
            value={to}
            onChange={(e) => e.target.value && setTo(e.target.value)}
          />
        </Field>
        {canExport && (
          <ExportButton
            rows={table.filteredRows}
            filename={`attendance-${from}-to-${to}.csv`}
            columns={[
              { header: 'Day', value: (r: AttendanceRecord) => r.date },
              { header: 'Person', value: (r: AttendanceRecord) => scope.nameOf(r.userId) },
              { header: 'Team', value: (r: AttendanceRecord) => scope.teamNameOf(r.teamId) },
              { header: 'Status', value: (r: AttendanceRecord) => STATUS_LABEL[r.status] },
              { header: 'Check-in (UTC)', value: (r: AttendanceRecord) => clockText(r.checkInAt) },
              { header: 'Check-out (UTC)', value: (r: AttendanceRecord) => clockText(r.checkOutAt) },
              { header: 'Break minutes', value: (r: AttendanceRecord) => r.breakMinutes },
              { header: 'Worked minutes', value: (r: AttendanceRecord) => r.totalWorkMinutes ?? '' },
              { header: 'Captured', value: (r: AttendanceRecord) => CAPTURE_LABEL[r.captureMode] },
              { header: 'Remarks', value: (r: AttendanceRecord) => r.remarks ?? '' },
            ]}
          />
        )}
      </div>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search records"
        searchPlaceholder="Search by person, day or remark"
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
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={ATTENDANCE_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
        />
        <FilterSelect
          label="Captured"
          value={table.filters.capture}
          onValueChange={(v) => table.setFilter('capture', v)}
          allLabel="Any way"
          options={CAPTURE_MODES.map((m) => ({ value: m, label: CAPTURE_LABEL[m] }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(r) => r.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Attendance records"
        empty={
          <EmptyResults
            icon={ClockIcon}
            title={inRange.length === 0 ? 'No records in these days' : 'No records match'}
            description={
              inRange.length === 0
                ? 'Choose other days, or mark attendance by hand.'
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
        noun="records"
        onPageChange={table.setPage}
      />
    </>
  )
}
