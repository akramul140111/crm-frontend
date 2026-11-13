'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { CirclePlayIcon, PencilIcon, PlusIcon, PowerIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { fullName } from '@/features/team-admin/people/people-data'
import { dateOf, describeRule, isScheduled, ruleFrom, WEEKDAYS } from '@/features/team-admin/tasks/task-model'
import type { RecurringSchedule, TaskRecord } from '@/features/team-admin/tasks/task-types'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { scheduleDeleted, scheduleRun, scheduleSaved, scheduleToggled } from '@/redux/team-admin/tasks-slice'

const schema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Keep the title to 120 characters or fewer'),
  kind: z.enum(['WEEKLY', 'MONTHLY']),
  weekday: z.string(),
  monthDay: z.coerce
    .number({ error: 'Enter a day of the month' })
    .int('Use a whole number')
    .min(1, 'Use 1 to 28')
    .max(28, 'Use 1 to 28'),
  assignedUserId: z.string().min(1, 'Choose who it goes to'),
  taskTypeId: z.string().min(1, 'Choose a task type'),
  nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the first date'),
})
type FormInput = z.input<typeof schema>
type FormValues = z.output<typeof schema>

const ruleParts = (rule: string): { kind: 'WEEKLY' | 'MONTHLY'; weekday: string; monthDay: number } => {
  const parts = Object.fromEntries(rule.split(';').map((p) => p.split('=') as [string, string]))
  return {
    kind: parts.FREQ === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY',
    weekday: parts.BYDAY ?? 'MO',
    monthDay: Number(parts.BYMONTHDAY ?? 1),
  }
}

function ScheduleDialog({
  scope,
  schedule,
  open,
  onOpenChange,
}: {
  scope: TenantTasks
  schedule: RecurringSchedule | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    values: schedule
      ? {
          title: schedule.title,
          ...ruleParts(schedule.recurrenceRule),
          assignedUserId: schedule.assignedUserId,
          taskTypeId: schedule.taskTypeId,
          nextRunDate: schedule.nextRunDate,
        }
      : {
          title: '',
          kind: 'WEEKLY',
          weekday: 'MO',
          monthDay: 1,
          assignedUserId: '',
          taskTypeId: '',
          nextRunDate: dateOf(scope.now),
        },
  })
  const kind = useWatch({ control: form.control, name: 'kind' })
  const submit = (v: FormValues) => {
    dispatch(
      scheduleSaved({
        id: schedule?.id ?? null,
        tenantId: people.tenantId,
        title: v.title,
        recurrenceRule: ruleFrom(v.kind, v.kind === 'WEEKLY' ? v.weekday : String(v.monthDay)),
        assignedUserId: v.assignedUserId,
        taskTypeId: v.taskTypeId,
        origin: schedule?.origin ?? (people.crm === 'mortgage' ? 'MORTGAGE' : 'REALTOR'),
        nextRunDate: v.nextRunDate,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      schedule ? 'Schedule updated' : 'Schedule created',
      `${v.title} is saved in this session only.`,
    )
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{schedule ? 'Edit schedule' : 'New recurring task'}</DialogTitle>
          <DialogDescription>
            Each time it runs it makes a task for the person, hidden from them until the day before it is due.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label="Recurring task"
        >
          <FieldGroup>
            <TextField control={form.control} name="title" label="Title" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="kind"
                label="Repeats"
                options={[
                  { value: 'WEEKLY', label: 'Every week' },
                  { value: 'MONTHLY', label: 'Every month' },
                ]}
              />
              {kind === 'WEEKLY' ? (
                <SelectField control={form.control} name="weekday" label="On" options={WEEKDAYS} />
              ) : (
                <TextField
                  control={form.control}
                  name="monthDay"
                  label="Day of the month"
                  type="number"
                  description="1 to 28, so every month has it"
                />
              )}
            </div>
            <SelectField
              control={form.control}
              name="assignedUserId"
              label="Goes to"
              options={people.users
                .filter((u) => u.status === 'ACTIVE')
                .map((u) => ({ value: u.id, label: fullName(u) }))}
            />
            <SelectField
              control={form.control}
              name="taskTypeId"
              label="Task type"
              options={scope.types.filter((t) => t.isActive).map((t) => ({ value: t.id, label: t.name }))}
            />
            <TextField control={form.control} name="nextRunDate" label="Next date" type="date" />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{schedule ? 'Save schedule' : 'Create schedule'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The recurring schedules of the organization, and the scheduled tasks they have made that are still hidden. */
export function RecurringView({ scope, onOpen }: { scope: TenantTasks; onOpen: (task: TaskRecord) => void }) {
  const dispatch = useAppDispatch()
  const { people, nameOf, now } = scope
  const canCreate = people.can('task:create')
  const canUpdate = people.can('task:update')
  const canDelete = people.can('task:delete')
  const [editing, setEditing] = useState<RecurringSchedule | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [toDelete, setToDelete] = useState<RecurringSchedule | null>(null)
  const hidden = scope.tasks.filter(
    (t) => isScheduled(t, now) && t.status !== 'CANCELLED' && t.status !== 'COMPLETED',
  )
  const typeName = (id: string) => scope.types.find((t) => t.id === id)?.name ?? 'Task'

  const actionsFor = (s: RecurringSchedule): RowAction[] => {
    const actions: RowAction[] = []
    if (canCreate && s.isActive)
      actions.push({
        label: 'Make the next task',
        icon: CirclePlayIcon,
        onSelect: () => {
          dispatch(
            scheduleRun({
              id: s.id,
              teamId: scope.teamOf(s.assignedUserId),
              byUserId: people.actorId,
              at: communicationNowIso(),
            }),
          )
          notify.success(
            'Task made',
            `${s.title} was made for ${nameOf(s.assignedUserId)}, hidden until the day before.`,
          )
        },
      })
    if (canUpdate) {
      actions.push({
        label: 'Edit',
        icon: PencilIcon,
        onSelect: () => {
          setEditing(s)
          setFormOpen(true)
        },
      })
      actions.push({
        label: s.isActive ? 'Switch off' : 'Switch on',
        icon: PowerIcon,
        onSelect: () => dispatch(scheduleToggled({ id: s.id })),
      })
    }
    if (canDelete)
      actions.push({
        label: 'Delete',
        icon: Trash2Icon,
        destructive: true,
        separated: true,
        onSelect: () => setToDelete(s),
      })
    return actions
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Recurring tasks</CardTitle>
          <CardDescription>
            Work that comes round every week or month. Each run makes a task that stays hidden from its
            assignee until the day before.
          </CardDescription>
          {canCreate && (
            <div className="pt-2">
              <Button
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                <PlusIcon data-icon="inline-start" aria-hidden />
                New recurring task
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Recurring schedules"
            rows={scope.schedules}
            getKey={(s) => s.id}
            empty="No recurring tasks yet."
            columns={[
              { header: 'Task', cell: (s) => <span className="font-medium">{s.title}</span> },
              { header: 'Repeats', cell: (s) => describeRule(s.recurrenceRule) },
              { header: 'Goes to', cell: (s) => nameOf(s.assignedUserId) },
              { header: 'Type', cell: (s) => typeName(s.taskTypeId) },
              { header: 'Next', cell: (s) => formatDate(s.nextRunDate) },
              {
                header: 'Status',
                cell: (s) => (
                  <StatusBadge tone={s.isActive ? 'success' : 'neutral'}>
                    {s.isActive ? 'On' : 'Off'}
                  </StatusBadge>
                ),
              },
              { header: 'Made by', cell: (s) => `${nameOf(s.createdByUserId)}, ${formatDate(s.createdAt)}` },
              {
                header: 'Action',
                className: 'w-16',
                cell: (s) =>
                  actionsFor(s).length > 0 ? (
                    <RowActionsMenu label={s.title} actions={actionsFor(s)} />
                  ) : null,
              },
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Scheduled tasks</CardTitle>
          <CardDescription>
            Tasks that exist but are hidden from their assignee until their day comes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Scheduled tasks"
            rows={hidden}
            getKey={(t) => t.id}
            empty="Nothing is waiting to appear."
            columns={[
              {
                header: 'Task',
                cell: (t) => (
                  <button
                    type="button"
                    className="text-primary font-medium underline-offset-4 hover:underline"
                    onClick={() => onOpen(t)}
                  >
                    {t.title}
                  </button>
                ),
              },
              { header: 'Goes to', cell: (t) => nameOf(t.assignedUserId) },
              { header: 'Appears', cell: (t) => (t.visibleFrom ? formatDateTime(t.visibleFrom) : 'Now') },
              { header: 'Due', cell: (t) => formatDate(t.dueAt) },
            ]}
          />
        </CardContent>
      </Card>

      <ScheduleDialog scope={scope} schedule={editing} open={formOpen} onOpenChange={setFormOpen} />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this schedule?"
        description="It stops making tasks. The tasks it already made stay."
        confirmLabel="Delete schedule"
        destructive
        onConfirm={() => toDelete && dispatch(scheduleDeleted({ id: toDelete.id }))}
      />
    </div>
  )
}
