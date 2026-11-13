'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  BanIcon,
  CalendarCheck2Icon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  Trash2Icon,
  VideoIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { CheckboxGroupField, SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { fullName } from '@/features/team-admin/people/people-data'
import {
  PROVIDER_LABEL,
  connectedIntegration,
  meetingWhen,
  whenText,
} from '@/features/team-admin/tasks/team-comms-model'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { dateOf } from '@/features/team-admin/tasks/task-model'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  meetingDeleted,
  meetingEdited,
  meetingScheduled,
  meetingStatusChanged,
  selectTeamComms,
  type Meeting,
  type MeetingProvider,
  type MeetingStatus,
} from '@/redux/team-admin/team-comms-slice'

const PAGE_SIZE = 8
const STATUS_TONE: Record<MeetingStatus, StatusTone> = {
  SCHEDULED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
}
const STATUS_LABEL: Record<MeetingStatus, string> = {
  SCHEDULED: 'Scheduled',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const schema = z
  .object({
    title: z.string().trim().min(1, 'Enter a title').max(100, 'Keep the title to 100 characters or fewer'),
    provider: z.enum(['ZOOM', 'GOOGLE_MEET']),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'),
    start: z.string().regex(TIME, 'Use the form 15:30'),
    end: z.string().regex(TIME, 'Use the form 16:15'),
    attendeeUserIds: z.array(z.string()).min(1, 'Choose at least one attendee'),
  })
  .superRefine((v, ctx) => {
    if (TIME.test(v.start) && TIME.test(v.end) && v.end <= v.start)
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'The meeting must end after it starts' })
  })
type Input = z.input<typeof schema>
type Values = z.output<typeof schema>

function MeetingDialog({
  scope,
  meeting,
  open,
  onOpenChange,
}: {
  scope: TenantTasks
  meeting: Meeting | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const form = useForm<Input, unknown, Values>({
    resolver: zodResolver(schema),
    values: meeting
      ? {
          title: meeting.title,
          provider: meeting.provider,
          date: meeting.startsAt.slice(0, 10),
          start: meeting.startsAt.slice(11, 16),
          end: meeting.endsAt.slice(11, 16),
          attendeeUserIds: meeting.attendeeUserIds,
        }
      : {
          title: '',
          provider: 'ZOOM',
          date: dateOf(scope.now),
          start: '15:00',
          end: '15:45',
          attendeeUserIds: [],
        },
  })
  const provider = useWatch({ control: form.control, name: 'provider' }) as MeetingProvider
  const connected = connectedIntegration(people.tenantId, provider)
  const attendees = people.users.filter(
    (u) => u.status === 'ACTIVE' && u.id !== (meeting?.organizerUserId ?? people.actorId),
  )

  const submit = (v: Values) => {
    const fields = {
      title: v.title,
      provider: v.provider,
      startsAt: `${v.date}T${v.start}:00Z`,
      endsAt: `${v.date}T${v.end}:00Z`,
      attendeeUserIds: v.attendeeUserIds,
      integrationConfigurationId: connectedIntegration(people.tenantId, v.provider),
    }
    if (meeting) {
      dispatch(meetingEdited({ id: meeting.id, fields }))
      notify.success('Meeting updated', `${v.title} was changed in this session only.`)
    } else {
      dispatch(meetingScheduled({ tenantId: people.tenantId, fields, byUserId: people.actorId }))
      notify.success('Meeting scheduled', 'The join link is made up: no Zoom or Meet account is called.')
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{meeting ? 'Edit meeting' : 'Schedule a meeting'}</DialogTitle>
          <DialogDescription>
            Pick the people and a time (UTC). The meeting gets a join link for the call provider.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Meeting">
          <FieldGroup>
            <TextField control={form.control} name="title" label="Title" />
            <SelectField
              control={form.control}
              name="provider"
              label="Call provider"
              options={[
                { value: 'ZOOM', label: 'Zoom' },
                { value: 'GOOGLE_MEET', label: 'Google Meet' },
              ]}
            />
            {!connected && (
              <Alert>
                <VideoIcon aria-hidden />
                <AlertTitle>{PROVIDER_LABEL[provider]} is not connected</AlertTitle>
                <AlertDescription>
                  Your organization has not connected {PROVIDER_LABEL[provider]}, so the link is a
                  placeholder.
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField control={form.control} name="date" label="Date" type="date" />
              <TextField control={form.control} name="start" label="Starts (UTC)" />
              <TextField control={form.control} name="end" label="Ends (UTC)" />
            </div>
            <CheckboxGroupField
              control={form.control}
              name="attendeeUserIds"
              label="Attendees"
              options={attendees.map((u) => ({ value: u.id, label: fullName(u) }))}
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{meeting ? 'Save meeting' : 'Schedule meeting'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The meetings of the organization with their call provider, time, people and join link. */
export function MeetingsView({ scope }: { scope: TenantTasks }) {
  const dispatch = useAppDispatch()
  const { people, nameOf, now } = scope
  const canManage = people.can('team:update')
  const state = useAppSelector(selectTeamComms)
  const [form, setForm] = useState<{ meeting: Meeting | null } | null>(null)
  const [toDelete, setToDelete] = useState<Meeting | null>(null)
  const meetings = useMemo(
    () => state.meetings.filter((m) => m.tenantId === people.tenantId),
    [state.meetings, people.tenantId],
  )
  const table = useTableState({
    rows: meetings,
    searchText: (m) => `${m.title} ${nameOf(m.organizerUserId)} ${m.attendeeUserIds.map(nameOf).join(' ')}`,
    filterPredicates: {
      status: (m: Meeting, v: string) => m.status === v,
      provider: (m: Meeting, v: string) => m.provider === v,
      when: (m: Meeting, v: string) => meetingWhen(m, now) === v,
    },
    initialFilters: { status: ALL, provider: ALL, when: ALL },
    sortValues: { title: (m: Meeting) => m.title, when: (m: Meeting) => Date.parse(m.startsAt) },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const upcoming = meetings.filter((m) => meetingWhen(m, now) === 'UPCOMING')
  const week = upcoming.filter((m) => Date.parse(m.startsAt) - now < 7 * 86_400_000)
  const set = (m: Meeting, status: MeetingStatus, message: string) => {
    dispatch(meetingStatusChanged({ id: m.id, status }))
    notify.success(message, `${m.title} was changed in this session only.`)
  }
  const menuFor = (m: Meeting): RowAction[] => {
    if (!canManage) return []
    const actions: RowAction[] = []
    if (m.status === 'SCHEDULED') {
      actions.push({ label: 'Edit', icon: PencilIcon, onSelect: () => setForm({ meeting: m }) })
      actions.push({
        label: 'Mark completed',
        icon: CheckCircle2Icon,
        onSelect: () => set(m, 'COMPLETED', 'Meeting completed'),
      })
      actions.push({
        label: 'Cancel meeting',
        icon: BanIcon,
        onSelect: () => set(m, 'CANCELLED', 'Meeting cancelled'),
      })
    } else {
      actions.push({
        label: 'Put back on the calendar',
        icon: RotateCcwIcon,
        onSelect: () => set(m, 'SCHEDULED', 'Meeting scheduled again'),
      })
    }
    actions.push({
      label: 'Delete',
      icon: Trash2Icon,
      destructive: true,
      separated: true,
      onSelect: () => setToDelete(m),
    })
    return actions
  }

  const columns: Column<Meeting>[] = [
    {
      id: 'title',
      header: 'Meeting',
      sortable: true,
      cell: (m) => (
        <span className="flex flex-col">
          <span className="font-medium">{m.title}</span>
          <span className="text-muted-foreground text-xs">Organized by {nameOf(m.organizerUserId)}</span>
        </span>
      ),
    },
    {
      id: 'when',
      header: 'When',
      sortable: true,
      cell: (m) => <span className="whitespace-nowrap">{whenText(m.startsAt, m.endsAt)}</span>,
    },
    {
      id: 'provider',
      header: 'Call',
      hideBelow: 'md',
      cell: (m) => (
        <span className="flex flex-col">
          {PROVIDER_LABEL[m.provider]}
          <span className="text-muted-foreground text-xs">
            {m.integrationConfigurationId ? 'Connected' : 'Not connected'}
          </span>
        </span>
      ),
    },
    {
      id: 'people',
      header: 'Attendees',
      hideBelow: 'lg',
      cell: (m) => (
        <span
          className="text-muted-foreground max-w-56 truncate text-sm"
          title={m.attendeeUserIds.map(nameOf).join(', ')}
        >
          {m.attendeeUserIds.length} · {m.attendeeUserIds.map(nameOf).join(', ')}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (m) => <StatusBadge tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</StatusBadge>,
    },
    {
      id: 'join',
      header: 'Join',
      cell: (m) =>
        m.status === 'CANCELLED' ? (
          <span className="text-muted-foreground text-xs">Cancelled</span>
        ) : (
          <a
            href={m.joinUrl}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
            aria-label={`Join ${m.title}`}
          >
            <ExternalLinkIcon data-icon="inline-start" aria-hidden />
            Join
          </a>
        ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (m) => (menuFor(m).length > 0 ? <RowActionsMenu label={m.title} actions={menuFor(m)} /> : null),
    },
  ]
  const { result } = table

  return (
    <div className="flex flex-col gap-6">
      <StatGrid>
        <StatCard
          label="Upcoming"
          value={upcoming.length}
          hint="Scheduled and not over"
          icon={CalendarClockIcon}
        />
        <StatCard
          label="In the next 7 days"
          value={week.length}
          hint="Coming up soon"
          icon={CalendarCheck2Icon}
        />
        <StatCard
          label="Completed"
          value={meetings.filter((m) => m.status === 'COMPLETED').length}
          hint="Held"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Cancelled"
          value={meetings.filter((m) => m.status === 'CANCELLED').length}
          hint="Did not happen"
          icon={BanIcon}
        />
      </StatGrid>

      {canManage && (
        <div>
          <Button onClick={() => setForm({ meeting: null })}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Schedule meeting
          </Button>
        </div>
      )}

      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search meetings"
        searchPlaceholder="Search by title or person"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="When"
          value={table.filters.when}
          onValueChange={(v) => table.setFilter('when', v)}
          allLabel="Upcoming and past"
          options={[
            { value: 'UPCOMING', label: 'Upcoming' },
            { value: 'PAST', label: 'Past' },
          ]}
        />
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={(Object.keys(STATUS_LABEL) as MeetingStatus[]).map((s) => ({
            value: s,
            label: STATUS_LABEL[s],
          }))}
        />
        <FilterSelect
          label="Call provider"
          value={table.filters.provider}
          onValueChange={(v) => table.setFilter('provider', v)}
          allLabel="Any provider"
          options={[
            { value: 'ZOOM', label: 'Zoom' },
            { value: 'GOOGLE_MEET', label: 'Google Meet' },
          ]}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(m) => m.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Meetings"
        empty={
          <EmptyResults
            icon={VideoIcon}
            title={meetings.length === 0 ? 'No meetings yet' : 'No meetings match'}
            description={
              meetings.length === 0
                ? 'Meetings you schedule with your team appear here.'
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
        noun="meetings"
        onPageChange={table.setPage}
      />

      <MeetingDialog
        scope={scope}
        meeting={form?.meeting ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this meeting?"
        description="It is removed from the calendar in this session."
        confirmLabel="Delete meeting"
        destructive
        onConfirm={() => toDelete && dispatch(meetingDeleted({ id: toDelete.id }))}
      />
    </div>
  )
}
