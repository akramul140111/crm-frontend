'use client'

import {
  CheckIcon,
  CoffeeIcon,
  LogInIcon,
  LogOutIcon,
  PlayIcon,
  TimerIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  CAPTURE_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  breakMinutesOf,
  breakSecondsOf,
  clockHms,
  clockText,
  currentBreakSeconds,
  describeCorrection,
  durationText,
  holidayOn,
  leaveOn,
  workedSeconds,
  workedSoFar,
} from '@/features/team-admin/attendance/attendance-model'
import type {
  AttendanceCorrection,
  AttendanceRecord,
  CorrectionStatus,
} from '@/features/team-admin/attendance/attendance-types'
import type { TenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { communicationNow, communicationNowIso } from '@/redux/communication/clock'
import { cn } from '@/lib/utils'
import { useAppDispatch } from '@/redux/hooks'
import {
  breakEnded,
  breakStarted,
  clockedIn,
  clockedOut,
  correctionDecided,
} from '@/redux/team-admin/attendance-slice'

/** "Now" for a timer: it moves every second while the day is open, and stands still otherwise. */
function useSecondClock(running: boolean, fallback: number): number {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [running])
  return running ? communicationNow() : fallback
}

/** A timer shown as hours, minutes and seconds. It says nothing out loud each second: the line above it carries the news. */
function TimerTile({
  label,
  value,
  note,
  running,
  tone = 'work',
  icon: Icon,
}: {
  label: string
  value: string
  note?: string
  running: boolean
  tone?: 'work' | 'break'
  icon: LucideIcon
}) {
  return (
    <div
      className={cn(
        'bg-card flex min-w-44 flex-1 items-center gap-3 rounded-xl border px-4 py-3 shadow-xs',
        tone === 'break' && running && 'border-info/50 bg-info/5',
      )}
      data-slot="timer-tile"
      data-running={running || undefined}
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg',
          tone === 'break' ? 'bg-info/10 text-info' : 'bg-primary/10 text-primary',
        )}
      >
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase">
          {label}
          {running && (
            <span
              aria-hidden
              className={cn(
                'size-1.5 rounded-full motion-safe:animate-pulse',
                tone === 'break' ? 'bg-info' : 'bg-success',
              )}
            />
          )}
        </p>
        <p
          role="timer"
          aria-label={label}
          aria-live="off"
          className="text-2xl leading-tight font-semibold tracking-tight tabular-nums"
        >
          {value}
        </p>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
    </div>
  )
}

/**
 * The signed-in person's own day: clock in (on site or remote), start and end a break, and clock out. While the day is
 * open a timer counts the time worked and, during a break, a second one counts the break, each to the second. A day of
 * leave or a holiday says so instead. Needs permission to create attendance, which every role that clocks in has.
 */
export function MyClockCard({ scope }: { scope: TenantAttendance }) {
  const dispatch = useAppDispatch()
  const { people, today } = scope
  const remoteId = useId()
  const [remote, setRemote] = useState(false)
  const me = people.users.find((u) => u.id === people.actorId)
  const record = scope.records.find((r) => r.userId === people.actorId && r.date === today) ?? null
  const holiday = holidayOn(scope.holidays, today)
  const leave = leaveOn(scope.leaves, people.actorId, today)
  const canClock = people.can('attendance:create')
  const open = record !== null && record.checkInAt !== null && record.checkOutAt === null
  const onBreak = open && record.breaks.some((b) => b.end === null)
  const now = useSecondClock(open, scope.now)
  const at = () => communicationNowIso()

  const worked = record ? workedSeconds(record, now) : null
  const sinceBreak = record ? currentBreakSeconds(record.breaks, now) : null
  const breakTotal = record ? breakSecondsOf(record.breaks, now) : 0

  let line = 'You have not clocked in today.'
  if (record?.checkOutAt) line = `Day finished. You worked ${durationText(record.totalWorkMinutes)}.`
  else if (onBreak)
    line = `On a break since ${clockText(record?.breaks.find((b) => b.end === null)?.start ?? null)} UTC.`
  else if (open)
    line = `Clocked in at ${clockText(record.checkInAt)} UTC. ${durationText(workedSoFar(record, now))} worked so far.`
  else if (holiday) line = `Today is a holiday: ${holiday.name}.`
  else if (leave) line = 'You are on leave today.'

  return (
    <Card data-slot="my-clock" className="overflow-hidden py-0">
      <div className="from-primary/10 via-primary/5 flex flex-col gap-5 bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-base">Your day</h2>
            {record && (
              <StatusBadge tone={STATUS_TONE[record.status]}>{STATUS_LABEL[record.status]}</StatusBadge>
            )}
          </div>
          <p className="text-muted-foreground max-w-prose text-sm" aria-live="polite">
            {line}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 lg:justify-end">
          <TimerTile
            label="Worked today"
            value={worked === null ? '--:--:--' : clockHms(worked)}
            note={
              record?.checkInAt
                ? `Since ${clockText(record.checkInAt)} UTC, breaks taken off`
                : 'Starts when you clock in'
            }
            running={open && !onBreak}
            icon={TimerIcon}
          />
          <TimerTile
            label={onBreak ? 'On break' : 'Breaks today'}
            value={clockHms(onBreak ? (sinceBreak ?? 0) : breakTotal)}
            note={
              record && record.breaks.length > 0
                ? `${record.breaks.length} ${record.breaks.length === 1 ? 'break' : 'breaks'}, ${clockHms(breakTotal)} in all`
                : 'No break yet'
            }
            running={onBreak}
            tone="break"
            icon={CoffeeIcon}
          />
        </div>
      </div>
      <CardContent className="flex flex-wrap items-center gap-3 border-t py-3">
        {canClock && !record && !holiday && !leave && (
          <>
            <Button
              onClick={() =>
                dispatch(
                  clockedIn({
                    tenantId: people.tenantId,
                    userId: people.actorId,
                    roleId: people.actorRoleId,
                    teamId: me?.primaryTeamId ?? null,
                    captureMode: 'WEB_APP',
                    remote,
                    at: at(),
                  }),
                )
              }
            >
              <LogInIcon data-icon="inline-start" aria-hidden />
              Clock in
            </Button>
            <label htmlFor={remoteId} className="flex items-center gap-2 text-sm">
              <Checkbox id={remoteId} checked={remote} onCheckedChange={(v) => setRemote(Boolean(v))} />
              Working remotely today
            </label>
          </>
        )}
        {canClock && open && record && !onBreak && (
          <Button variant="outline" onClick={() => dispatch(breakStarted({ id: record.id, at: at() }))}>
            <CoffeeIcon data-icon="inline-start" aria-hidden />
            Start break
          </Button>
        )}
        {canClock && open && record && onBreak && (
          <Button variant="outline" onClick={() => dispatch(breakEnded({ id: record.id, at: at() }))}>
            <PlayIcon data-icon="inline-start" aria-hidden />
            End break
          </Button>
        )}
        {canClock && open && record && (
          <Button
            onClick={() => {
              dispatch(clockedOut({ id: record.id, at: at() }))
              notify.success('Clocked out', 'Your day is recorded in this session only.')
            }}
          >
            <LogOutIcon data-icon="inline-start" aria-hidden />
            Clock out
          </Button>
        )}
        {!canClock && <p className="text-muted-foreground text-sm">Your role cannot clock in here.</p>}
        {record && record.breaks.length > 0 && (
          <ul className="flex flex-wrap items-center gap-2 lg:ml-auto" aria-label="Breaks today">
            {record.breaks.map((b, i) => (
              <li key={i}>
                <Badge
                  variant={b.end === null ? 'default' : 'secondary'}
                  className="font-normal tabular-nums"
                >
                  <CoffeeIcon aria-hidden data-icon="inline-start" />
                  {clockText(b.start)}
                  {' - '}
                  {b.end ? `${clockText(b.end)} (${durationText(breakMinutesOf([b]))})` : 'now'}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/** One day of one person: the times, each break, the totals and every correction asked for it. */
export function RecordSheet({
  scope,
  record,
  onClose,
}: {
  scope: TenantAttendance
  record: AttendanceRecord | null
  onClose: () => void
}) {
  return (
    <Sheet open={record !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
        {record && <SheetBody scope={scope} record={record} />}
      </SheetContent>
    </Sheet>
  )
}

function SheetBody({ scope, record }: { scope: TenantAttendance; record: AttendanceRecord }) {
  const corrections = scope.corrections
    .filter((c) => c.attendanceRecordId === record.id)
    .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
  return (
    <>
      <SheetHeader>
        <SheetTitle>{scope.nameOf(record.userId)}</SheetTitle>
        <SheetDescription>
          {record.date} · {scope.teamNameOf(record.teamId)}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-6 px-4 pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={STATUS_TONE[record.status]}>{STATUS_LABEL[record.status]}</StatusBadge>
          <Badge variant="outline">{CAPTURE_LABEL[record.captureMode]}</Badge>
        </div>
        <FieldGrid
          className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
          items={[
            { label: 'Check-in', value: record.checkInAt ? `${clockText(record.checkInAt)} UTC` : null },
            { label: 'Check-out', value: record.checkOutAt ? `${clockText(record.checkOutAt)} UTC` : null },
            { label: 'Breaks', value: durationText(record.breakMinutes) },
            {
              label: 'Worked',
              value:
                record.totalWorkMinutes === null ? 'Not finished' : durationText(record.totalWorkMinutes),
            },
            { label: 'Remarks', value: record.remarks },
            {
              label: 'Approved by',
              value: record.approverUserId ? scope.nameOf(record.approverUserId) : null,
            },
          ]}
        />
        <section className="flex flex-col gap-3" aria-labelledby="attendance-breaks">
          <h3 id="attendance-breaks" className="text-sm font-semibold">
            Breaks
          </h3>
          <MiniTable
            caption="Breaks"
            rows={record.breaks}
            getKey={(b) => b.start}
            empty="No breaks were recorded."
            columns={[
              { header: 'From', cell: (b) => `${clockText(b.start)} UTC` },
              { header: 'To', cell: (b) => (b.end ? `${clockText(b.end)} UTC` : 'Still on break') },
              {
                header: 'Length',
                cell: (b) => durationText(breakMinutesOf([b], scope.now)),
                className: 'tabular-nums',
              },
            ]}
          />
        </section>
        <section className="flex flex-col gap-3" aria-labelledby="attendance-corrections">
          <h3 id="attendance-corrections" className="text-sm font-semibold">
            Corrections
          </h3>
          <MiniTable
            caption="Corrections of this day"
            rows={corrections}
            getKey={(c) => c.id}
            empty="No correction has been asked for this day."
            columns={[
              {
                header: 'Change',
                cell: (c) => (
                  <span className="flex flex-col">
                    {describeCorrection(c).map((line) => (
                      <span key={line}>{line}</span>
                    ))}
                    <span className="text-muted-foreground text-xs">{c.reason}</span>
                  </span>
                ),
              },
              { header: 'By', cell: (c) => scope.nameOf(c.requestedByUserId) },
              { header: 'Result', cell: (c) => <CorrectionBadge status={c.status} /> },
            ]}
          />
        </section>
      </div>
    </>
  )
}

const CORRECTION_TONE: Record<CorrectionStatus, StatusTone> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
}
const CORRECTION_LABEL: Record<CorrectionStatus, string> = {
  PENDING: 'Waiting',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}
export const CorrectionBadge = ({ status }: { status: CorrectionStatus }) => (
  <StatusBadge tone={CORRECTION_TONE[status]}>{CORRECTION_LABEL[status]}</StatusBadge>
)

interface CorrectionRow {
  c: AttendanceCorrection
  record: AttendanceRecord | undefined
}

/**
 * The corrections people asked for, with what each changes and why. Someone with the right to approve decides them; nobody
 * decides their own.
 */
export function CorrectionsView({
  scope,
  onOpen,
}: {
  scope: TenantAttendance
  onOpen: (record: AttendanceRecord) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const canApprove = people.can('attendance:approve')
  const rows = useMemo<CorrectionRow[]>(
    () =>
      scope.corrections.map((c) => ({ c, record: scope.records.find((r) => r.id === c.attendanceRecordId) })),
    [scope.corrections, scope.records],
  )
  const table = useTableState({
    rows,
    searchText: ({ c, record }) =>
      `${scope.nameOf(c.requestedByUserId)} ${c.reason} ${record?.date ?? ''} ${describeCorrection(c).join(' ')}`,
    filterPredicates: { status: ({ c }: CorrectionRow, v: string) => c.status === v },
    initialFilters: { status: ALL },
    sortValues: { requested: ({ c }: CorrectionRow) => Date.parse(c.requestedAt) },
    initialSort: { columnId: 'requested', direction: 'desc' },
    pageSize: 8,
  })
  const { result } = table
  const decide = (c: AttendanceCorrection, decision: 'APPROVED' | 'REJECTED') => {
    dispatch(correctionDecided({ id: c.id, decision, byUserId: people.actorId, at: communicationNowIso() }))
    notify.success(
      decision === 'APPROVED' ? 'Correction approved' : 'Correction rejected',
      `${scope.nameOf(c.requestedByUserId)}'s day was updated in this session only.`,
    )
  }
  const columns: Column<CorrectionRow>[] = [
    {
      id: 'person',
      header: 'Person',
      cell: ({ c, record }) => (
        <button
          type="button"
          className="flex min-w-0 flex-col text-left"
          disabled={!record}
          onClick={() => record && onOpen(record)}
        >
          <span className="text-primary font-medium underline-offset-4 hover:underline">
            {scope.nameOf(c.requestedByUserId)}
          </span>
          <span className="text-muted-foreground text-xs">{record?.date ?? 'The day is gone'}</span>
        </button>
      ),
    },
    {
      id: 'changes',
      header: 'Change',
      cell: ({ c }) => (
        <span className="flex flex-col">
          {describeCorrection(c).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      ),
    },
    {
      id: 'reason',
      header: 'Reason',
      hideBelow: 'md',
      className: 'text-muted-foreground',
      cell: ({ c }) => c.reason,
    },
    { id: 'status', header: 'Status', cell: ({ c }) => <CorrectionBadge status={c.status} /> },
    {
      id: 'requested',
      header: 'Asked',
      sortable: true,
      hideBelow: 'xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: ({ c }) => formatDateTime(c.requestedAt),
    },
    {
      id: 'approver',
      header: 'Decided by',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: ({ c }) =>
        c.status === 'PENDING'
          ? `Waiting for ${scope.nameOf(c.approverUserId)}`
          : `${scope.nameOf(c.approverUserId)}, ${formatDateTime(c.decidedAt)}`,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-24 text-center',
      cell: ({ c }) =>
        c.status === 'PENDING' && canApprove && c.requestedByUserId !== people.actorId ? (
          <RowActionsMenu
            label={`correction of ${scope.nameOf(c.requestedByUserId)}`}
            actions={[
              { label: 'Approve', icon: CheckIcon, onSelect: () => decide(c, 'APPROVED') },
              { label: 'Reject', icon: XIcon, destructive: true, onSelect: () => decide(c, 'REJECTED') },
            ]}
          />
        ) : c.status === 'PENDING' && c.requestedByUserId === people.actorId ? (
          <span className="text-muted-foreground text-xs">Yours</span>
        ) : null,
    },
  ]
  return (
    <>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search corrections"
        searchPlaceholder="Search by person, reason or day"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={Object.entries(CORRECTION_LABEL).map(([value, label]) => ({ value, label }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={({ c }) => c.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Attendance corrections"
        empty={
          <EmptyResults
            title={rows.length === 0 ? 'No corrections yet' : 'No corrections match'}
            description={
              rows.length === 0
                ? 'When someone asks to correct a day, it appears here for approval.'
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
        noun="corrections"
        onPageChange={table.setPage}
      />
    </>
  )
}
