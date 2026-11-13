'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  CalendarDaysIcon,
  CalendarHeartIcon,
  CalendarRangeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PartyPopperIcon,
  PencilIcon,
  PlaneIcon,
  PlusIcon,
  ScaleIcon,
  Trash2Icon,
  UserRoundXIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import {
  LEAVE_LABEL,
  datesBetween,
  holidayOn,
  holidaySchema,
  isWeekend,
  leaveDays,
  leaveOverlaps,
  leaveSchema,
  type HolidayInput,
  type HolidayValues,
  type LeaveInput,
  type LeaveValues,
} from '@/features/team-admin/attendance/attendance-model'
import { hrCrumbs } from '@/features/team-admin/attendance/attendance-page'
import {
  LEAVE_TYPES,
  type Holiday,
  type LeaveRecord,
} from '@/features/team-admin/attendance/attendance-types'
import {
  useTenantAttendance,
  type TenantAttendance,
} from '@/features/team-admin/attendance/use-tenant-attendance'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { ApplicationDialog } from '@/features/team-admin/attendance/leave-dialogs'
import { BalancesView, LeaveApplicationsView } from '@/features/team-admin/attendance/leave-applications-view'
import { useLeaveActions } from '@/features/team-admin/attendance/use-leave-actions'
import type { LeaveApplication } from '@/features/team-admin/attendance/leave-model'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { fullName } from '@/features/team-admin/people/people-data'
import { monthGrid } from '@/features/team-admin/tasks/task-model'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { holidayDeleted, holidayMarked, leaveMarked } from '@/redux/team-admin/attendance-slice'

const PAGE_SIZE = 10
const VIEWS: readonly ViewOption[] = [
  { value: 'leave', label: 'Leave', icon: PlaneIcon },
  { value: 'balances', label: 'Balances', icon: ScaleIcon },
  { value: 'holidays', label: 'Holidays', icon: PartyPopperIcon },
  { value: 'calendar', label: 'Calendar', icon: CalendarDaysIcon },
]
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

type When = 'NOW' | 'UPCOMING' | 'PAST'
const whenOf = (l: Pick<LeaveRecord, 'startDate' | 'endDate'>, today: string): When =>
  l.endDate < today ? 'PAST' : l.startDate > today ? 'UPCOMING' : 'NOW'

/**
 * The leave marked for the team and the holidays of the organization, as lists and on a month calendar. Marking, changing and
 * removing need permission to update attendance (HR admin and manager controls).
 */
export function LeaveHolidaysPage() {
  const scope = useTenantAttendance()
  if (!scope) return <ComingSoonSkeleton />
  return <LeaveView scope={scope} />
}

function LeaveView({ scope }: { scope: TenantAttendance }) {
  const { people, today } = scope
  const view = useView(VIEWS)
  const canManage = people.can('attendance:update')
  const actions = useLeaveActions(scope)
  const [applyForm, setApplyForm] = useState<{ application: LeaveApplication | null } | null>(null)
  const [leaveForm, setLeaveForm] = useState<{
    leave: LeaveRecord | null
    userId?: string
    date?: string
  } | null>(null)
  const [holidayForm, setHolidayForm] = useState<{ holiday: Holiday | null; date?: string } | null>(null)
  const month = today.slice(0, 7)
  const stats = useMemo(() => {
    const monthDays = scope.leaves.reduce(
      (n, l) =>
        n +
        datesBetween(l.startDate, l.endDate).filter(
          (d) => d.startsWith(month) && !isWeekend(d) && !holidayOn(scope.holidays, d),
        ).length,
      0,
    )
    return {
      now: scope.leaves.filter((l) => whenOf(l, today) === 'NOW').length,
      waiting: scope.requests.filter((r) => r.status === 'PENDING').length,
      monthDays,
      holidays: scope.holidays.filter((h) => h.date >= today).length,
    }
  }, [scope.leaves, scope.requests, scope.holidays, today, month])

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/leave-holidays')}
        label="Leave views"
      />
      <PageHeader
        title="Leave & Holidays"
        description={`Leave applications, who is away at ${people.tenantName} and which days the office is closed. Leave and holidays are not counted against anyone's attendance.`}
        crumbs={hrCrumbs(scope, 'Leave & Holidays')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          (actions.mayApply || canManage) && (
            <div className="flex flex-wrap gap-2">
              {actions.mayApply && (
                <Button onClick={() => setApplyForm({ application: null })}>
                  <PlusIcon data-icon="inline-start" aria-hidden />
                  New leave application
                </Button>
              )}
              {canManage && (
                <>
                  <Button variant="outline" onClick={() => setLeaveForm({ leave: null })}>
                    <PlaneIcon data-icon="inline-start" aria-hidden />
                    Mark leave
                  </Button>
                  <Button variant="outline" onClick={() => setHolidayForm({ holiday: null })}>
                    <PartyPopperIcon data-icon="inline-start" aria-hidden />
                    Mark holiday
                  </Button>
                </>
              )}
            </div>
          )
        }
      />
      <StatGrid>
        <StatCard
          label="Waiting for a decision"
          value={stats.waiting}
          hint="Applications to approve or deny"
          icon={CalendarRangeIcon}
          valueClassName={stats.waiting > 0 ? 'text-warning' : undefined}
        />
        <StatCard label="On leave now" value={stats.now} hint="Away today" icon={UserRoundXIcon} />
        <StatCard
          label="Leave days this month"
          value={stats.monthDays}
          hint="Working days of leave"
          icon={PlaneIcon}
        />
        <StatCard
          label="Holidays ahead"
          value={stats.holidays}
          hint="From today on"
          icon={CalendarHeartIcon}
        />
      </StatGrid>

      {view === 'leave' && (
        <LeaveApplicationsView
          scope={scope}
          actions={actions}
          onEditApplication={(application) => setApplyForm({ application })}
          onEditMarked={(leave) => setLeaveForm({ leave })}
        />
      )}
      {view === 'balances' && <BalancesView scope={scope} actions={actions} />}
      {view === 'holidays' && (
        <HolidaysTable
          scope={scope}
          canManage={canManage}
          onEdit={(holiday) => setHolidayForm({ holiday })}
        />
      )}
      {view === 'calendar' && (
        <MonthCalendar
          scope={scope}
          onPickDay={
            canManage
              ? (date) => setHolidayForm({ holiday: holidayOn(scope.holidays, date) ?? null, date })
              : undefined
          }
        />
      )}

      <ApplicationDialog
        scope={scope}
        actions={actions}
        application={applyForm?.application ?? null}
        open={applyForm !== null}
        onOpenChange={(o) => !o && setApplyForm(null)}
      />
      <LeaveDialog
        scope={scope}
        leave={leaveForm?.leave ?? null}
        open={leaveForm !== null}
        onOpenChange={(o) => !o && setLeaveForm(null)}
      />
      <HolidayDialog
        scope={scope}
        holiday={holidayForm?.holiday ?? null}
        date={holidayForm?.date}
        open={holidayForm !== null}
        onOpenChange={(o) => !o && setHolidayForm(null)}
      />
    </div>
  )
}

// --- Mark leave ---------------------------------------------------------------------------------------------------------

function LeaveDialog({
  scope,
  leave,
  open,
  onOpenChange,
}: {
  scope: TenantAttendance
  leave: LeaveRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{leave ? 'Edit leave' : 'Mark leave'}</DialogTitle>
          <DialogDescription>
            Choose the person, the kind of leave and the first and last day. Weekends and holidays are not
            counted.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <LeaveForm
            key={leave?.id ?? 'new'}
            scope={scope}
            leave={leave}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function LeaveForm({
  scope,
  leave,
  onDone,
}: {
  scope: TenantAttendance
  leave: LeaveRecord | null
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const form = useForm<LeaveInput, unknown, LeaveValues>({
    resolver: zodResolver(leaveSchema),
    defaultValues: leave
      ? {
          userId: leave.userId,
          leaveType: leave.leaveType,
          startDate: leave.startDate,
          endDate: leave.endDate,
        }
      : { userId: '', leaveType: 'VACATION', startDate: scope.today, endDate: scope.today },
  })
  const start = useWatch({ control: form.control, name: 'startDate' })
  const end = useWatch({ control: form.control, name: 'endDate' })
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && end >= start
  const days = valid ? leaveDays({ startDate: start, endDate: end }, scope.holidays) : null
  const submit = (v: LeaveValues) => {
    if (leaveOverlaps(scope.leaves, v.userId, v.startDate, v.endDate, leave?.id)) {
      form.setError('startDate', {
        message: `${scope.nameOf(v.userId)} already has leave on some of these days`,
      })
      return
    }
    dispatch(
      leaveMarked({
        id: leave?.id ?? null,
        tenantId: people.tenantId,
        userId: v.userId,
        leaveType: v.leaveType,
        startDate: v.startDate,
        endDate: v.endDate,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      leave ? 'Leave updated' : 'Leave marked',
      `${scope.nameOf(v.userId)}: changed in this session only.`,
    )
    onDone()
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Leave">
      <FieldGroup>
        <SelectField
          control={form.control}
          name="userId"
          label="Person"
          options={scope.staff.map((u) => ({ value: u.id, label: fullName(u) }))}
        />
        <SelectField
          control={form.control}
          name="leaveType"
          label="Type"
          options={LEAVE_TYPES.map((t) => ({ value: t, label: LEAVE_LABEL[t] }))}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={form.control} name="startDate" label="First day" type="date" />
          <TextField control={form.control} name="endDate" label="Last day" type="date" />
        </div>
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {days === null ? 'Choose the days.' : `${days} working ${days === 1 ? 'day' : 'days'} of leave.`}
        </p>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{leave ? 'Save leave' : 'Mark leave'}</Button>
      </DialogFooter>
    </form>
  )
}

// --- Holidays -----------------------------------------------------------------------------------------------------

function HolidaysTable({
  scope,
  canManage,
  onEdit,
}: {
  scope: TenantAttendance
  canManage: boolean
  onEdit: (holiday: Holiday) => void
}) {
  const dispatch = useAppDispatch()
  const { people, today } = scope
  const [toDelete, setToDelete] = useState<Holiday | null>(null)
  const table = useTableState({
    rows: scope.holidays,
    searchText: (h: Holiday) => `${h.name} ${h.date}`,
    filterPredicates: {
      when: (h: Holiday, v: string) => (v === 'upcoming' ? h.date >= today : h.date < today),
    },
    initialFilters: { when: ALL },
    sortValues: { date: (h: Holiday) => h.date, name: (h: Holiday) => h.name },
    initialSort: { columnId: 'date', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const columns: Column<Holiday>[] = [
    {
      id: 'date',
      header: 'Day',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (h) => formatDate(`${h.date}T00:00:00Z`),
    },
    {
      id: 'name',
      header: 'Holiday',
      sortable: true,
      cell: (h) => <span className="font-medium">{h.name}</span>,
    },
    {
      id: 'in',
      header: 'When',
      hideBelow: 'md',
      cell: (h) => {
        const gap = Math.round(
          (Date.parse(`${h.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
        )
        return (
          <StatusBadge tone={gap < 0 ? 'neutral' : gap === 0 ? 'info' : 'warning'}>
            {gap < 0 ? 'Past' : gap === 0 ? 'Today' : `In ${gap} ${gap === 1 ? 'day' : 'days'}`}
          </StatusBadge>
        )
      },
    },
    {
      id: 'by',
      header: 'Marked by',
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (h) => scope.nameOf(h.markedByUserId),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (h) =>
        canManage ? (
          <RowActionsMenu
            label={h.name}
            actions={[
              { label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(h) },
              {
                label: 'Delete',
                icon: Trash2Icon,
                destructive: true,
                separated: true,
                onSelect: () => setToDelete(h),
              },
            ]}
          />
        ) : null,
    },
  ]
  return (
    <>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search holidays"
        searchPlaceholder="Search by name or day"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="When"
          value={table.filters.when}
          onValueChange={(v) => table.setFilter('when', v)}
          allLabel="Past and coming"
          options={[
            { value: 'upcoming', label: 'Coming up' },
            { value: 'past', label: 'Past' },
          ]}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(h) => h.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Holidays"
        empty={
          <EmptyResults
            icon={PartyPopperIcon}
            title={scope.holidays.length === 0 ? 'No holidays marked' : 'No holidays match'}
            description={
              scope.holidays.length === 0
                ? 'Days the office is closed appear here.'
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
        noun="holidays"
        onPageChange={table.setPage}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this holiday?"
        description="The day becomes a working day again for the reports."
        confirmLabel="Delete holiday"
        destructive
        onConfirm={() => {
          if (!toDelete) return
          dispatch(holidayDeleted({ id: toDelete.id, tenantId: people.tenantId }))
          notify.success('Holiday deleted', `${toDelete.name} is gone from this session.`)
        }}
      />
    </>
  )
}

function HolidayDialog({
  scope,
  holiday,
  date,
  open,
  onOpenChange,
}: {
  scope: TenantAttendance
  holiday: Holiday | null
  date?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{holiday ? 'Edit holiday' : 'Mark holiday'}</DialogTitle>
          <DialogDescription>
            The office is closed that day. It is not counted against anyone, and an organization has one
            holiday a day.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <HolidayForm
            key={holiday?.id ?? `new-${date ?? ''}`}
            scope={scope}
            holiday={holiday}
            date={date}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function HolidayForm({
  scope,
  holiday,
  date,
  onDone,
}: {
  scope: TenantAttendance
  holiday: Holiday | null
  date?: string
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const form = useForm<HolidayInput, unknown, HolidayValues>({
    resolver: zodResolver(holidaySchema),
    defaultValues: { name: holiday?.name ?? '', date: holiday?.date ?? date ?? scope.today },
  })
  const submit = (v: HolidayValues) => {
    if (scope.holidays.some((h) => h.id !== holiday?.id && h.date === v.date)) {
      form.setError('date', { message: 'This day is already a holiday' })
      return
    }
    dispatch(
      holidayMarked({
        id: holiday?.id ?? null,
        tenantId: scope.people.tenantId,
        name: v.name,
        date: v.date,
        byUserId: scope.people.actorId,
      }),
    )
    notify.success(
      holiday ? 'Holiday updated' : 'Holiday marked',
      `${v.name} was saved in this session only.`,
    )
    onDone()
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Holiday">
      <FieldGroup>
        <TextField control={form.control} name="name" label="Holiday" autoComplete="off" />
        <TextField control={form.control} name="date" label="Day" type="date" />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{holiday ? 'Save holiday' : 'Mark holiday'}</Button>
      </DialogFooter>
    </form>
  )
}

// --- Calendar -----------------------------------------------------------------------------------------------------

/** A month with each holiday and each person on leave. Someone who may mark holidays can click a day to mark or change one. */
function MonthCalendar({
  scope,
  onPickDay,
}: {
  scope: TenantAttendance
  onPickDay?: (date: string) => void
}) {
  const [cursor, setCursor] = useState(() => ({
    year: Number(scope.today.slice(0, 4)),
    month: Number(scope.today.slice(5, 7)) - 1,
  }))
  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])
  const move = (delta: number) =>
    setCursor((c) => {
      const d = new Date(Date.UTC(c.year, c.month + delta, 1))
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() }
    })
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold" aria-live="polite">
            {MONTHS[cursor.month]} {cursor.year}
          </h3>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => move(-1)}>
              <ChevronLeftIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setCursor({
                  year: Number(scope.today.slice(0, 4)),
                  month: Number(scope.today.slice(5, 7)) - 1,
                })
              }
            >
              Today
            </Button>
            <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => move(1)}>
              <ChevronRightIcon aria-hidden />
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table
            className="w-full min-w-[44rem] table-fixed border-collapse text-sm"
            aria-label="Leave and holiday calendar"
          >
            <thead>
              <tr>
                {WEEKDAYS.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className="text-muted-foreground p-2 text-left text-xs font-medium uppercase"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, wi) => (
                <tr key={wi}>
                  {week.map((date, di) => {
                    if (!date) return <td key={di} className="bg-muted/30 border p-2" />
                    const holiday = holidayOn(scope.holidays, date)
                    const away = scope.leaves.filter((l) => l.startDate <= date && date <= l.endDate)
                    const waiting = scope.requests.filter(
                      (r) => r.status === 'PENDING' && r.startDate <= date && date <= r.endDate,
                    )
                    const weekend = isWeekend(date)
                    return (
                      <td
                        key={date}
                        className={`group h-24 border p-1.5 align-top ${weekend ? 'bg-muted/30' : ''} ${date === scope.today ? 'ring-primary ring-2 ring-inset' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-xs font-medium tabular-nums">
                            {Number(date.slice(8, 10))}
                          </span>
                          {onPickDay && (
                            <button
                              type="button"
                              className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 opacity-0 transition-opacity group-hover:opacity-100 hover:underline focus-visible:opacity-100"
                              aria-label={`${holiday ? 'Change holiday on' : 'Mark holiday on'} ${date}`}
                              onClick={() => onPickDay(date)}
                            >
                              {holiday ? 'Edit' : 'Holiday'}
                            </button>
                          )}
                        </div>
                        <div className="mt-1 flex flex-col gap-1">
                          {holiday && (
                            <span
                              className="bg-warning/15 text-foreground truncate rounded px-1 text-xs font-medium"
                              title={holiday.name}
                            >
                              {holiday.name}
                            </span>
                          )}
                          {away.slice(0, 2).map((l) => (
                            <span
                              key={l.id}
                              className="bg-primary/10 text-primary truncate rounded px-1 text-xs"
                              title={`${scope.nameOf(l.userId)}: ${LEAVE_LABEL[l.leaveType]}`}
                            >
                              {scope.nameOf(l.userId)}
                            </span>
                          ))}
                          {away.length > 2 && (
                            <span className="text-muted-foreground text-xs">+{away.length - 2} more</span>
                          )}
                          {!isWeekend(date) &&
                            waiting.slice(0, 2).map((r) => (
                              <span
                                key={r.id}
                                className="text-muted-foreground truncate rounded border border-dashed px-1 text-xs"
                                title={`${scope.nameOf(r.userId)}: ${LEAVE_LABEL[r.leaveType]}, waiting for a decision`}
                              >
                                {scope.nameOf(r.userId)} (waiting)
                              </span>
                            ))}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
