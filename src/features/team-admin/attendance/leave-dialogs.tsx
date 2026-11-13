'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { CheckIcon, PencilIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { DetailList } from '@/components/admin/detail-list'
import { DetailsDialog } from '@/components/admin/details-dialog'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { LEAVE_LABEL, leaveDays } from '@/features/team-admin/attendance/attendance-model'
import { LEAVE_TYPES } from '@/features/team-admin/attendance/attendance-types'
import {
  REQUEST_STATUS_LABEL,
  REQUEST_STATUS_TONE,
  allowanceDefaults,
  allowanceSchema,
  applicationSchema,
  approveSchema,
  balanceOf,
  canCancel,
  canDecide,
  canEdit,
  daysInYear,
  denySchema,
  leaveTimeline,
  type AllowanceInput,
  type AllowanceValues,
  type ApplicationInput,
  type ApplicationValues,
  type DecisionInput,
  type LeaveApplication,
} from '@/features/team-admin/attendance/leave-model'
import type { LeaveActions } from '@/features/team-admin/attendance/use-leave-actions'
import type { TenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import { fullName } from '@/features/team-admin/people/people-data'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const range = (a: Pick<LeaveApplication, 'startDate' | 'endDate'>) =>
  a.startDate === a.endDate
    ? formatDate(`${a.startDate}T00:00:00Z`)
    : `${formatDate(`${a.startDate}T00:00:00Z`)} to ${formatDate(`${a.endDate}T00:00:00Z`)}`
const daysText = (n: number) => `${n} working ${n === 1 ? 'day' : 'days'}`

interface DialogBase {
  scope: TenantAttendance
  actions: LeaveActions
  open: boolean
  onOpenChange: (open: boolean) => void
}

// --- Apply, or change an application that waits -----------------------------------------------------------------------------

/** The form to apply for leave, or to change an application that is still waiting. */
export function ApplicationDialog({
  application,
  ...props
}: DialogBase & { application: LeaveApplication | null }) {
  const { open, onOpenChange } = props
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{application ? 'Change leave application' : 'New leave application'}</DialogTitle>
          <DialogDescription>
            Choose the person, the kind of leave, the days and why. Weekends and holidays are not counted. It
            waits for a decision.
          </DialogDescription>
        </DialogHeader>
        {open && <ApplicationForm key={application?.id ?? 'new'} application={application} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function ApplicationForm({
  scope,
  actions,
  application,
  onOpenChange,
}: DialogBase & { application: LeaveApplication | null }) {
  const [error, setError] = useState<string | null>(null)
  const me = scope.staff.find((u) => u.id === scope.people.actorId)
  const form = useForm<ApplicationInput, unknown, ApplicationValues>({
    resolver: zodResolver(applicationSchema),
    defaultValues: application
      ? {
          userId: application.userId,
          leaveType: application.leaveType,
          startDate: application.startDate,
          endDate: application.endDate,
          reason: application.reason ?? '',
        }
      : {
          userId: me?.id ?? '',
          leaveType: 'VACATION',
          startDate: scope.today,
          endDate: scope.today,
          reason: '',
        },
  })
  const [userId, leaveType, startDate, endDate] = useWatch({
    control: form.control,
    name: ['userId', 'leaveType', 'startDate', 'endDate'],
  })
  const ready = DATE.test(startDate) && DATE.test(endDate) && endDate >= startDate
  const days = ready ? leaveDays({ startDate, endDate }, scope.holidays) : null
  const problem =
    ready && userId ? actions.problem({ userId, leaveType, startDate, endDate }, application?.id) : null
  const year = Number(startDate.slice(0, 4))
  const row =
    ready && userId
      ? balanceOf(scope.applications, scope.holidays, userId, year, scope.allowances, application?.id).find(
          (b) => b.leaveType === leaveType,
        )
      : undefined

  const submit = (v: ApplicationValues) => {
    const result = application ? actions.edit(application, v) : actions.apply(v)
    if (result.ok) onOpenChange(false)
    else setError(result.error)
  }

  return (
    <form
      onSubmit={form.handleSubmit(submit)}
      noValidate
      className="grid gap-4"
      aria-label={application ? 'Change leave application' : 'Leave application'}
    >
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
        <TextareaField
          control={form.control}
          name="reason"
          label="Reason"
          description="Up to 300 characters."
          rows={3}
        />
      </FieldGroup>
      <div className="bg-muted/50 rounded-lg p-3 text-sm" aria-live="polite">
        {days === null ? (
          <p className="text-muted-foreground">Choose the days.</p>
        ) : (
          <>
            <p className="font-medium">{daysText(days)}</p>
            {row && (
              <p className="text-muted-foreground">
                {LEAVE_LABEL[leaveType]} leave in {year}: {row.allowance} a year, {row.used} used,{' '}
                {row.pending} waiting. {Math.max(0, row.left)} left
                {days > 0 && row.left - days >= 0 ? `, ${row.left - days} after this.` : '.'}
              </p>
            )}
          </>
        )}
      </div>
      {(problem || error) && (
        <Alert variant="destructive">
          <AlertDescription>{error ?? problem}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={Boolean(problem)}>
          {application ? 'Save changes' : 'Send application'}
        </Button>
      </DialogFooter>
    </form>
  )
}

// --- Approve or deny ----------------------------------------------------------------------------------------------------

/** Approves or denies an application that waits. A denial needs a reason; an approval can carry a note. */
export function DecisionDialog({
  app,
  decision,
  ...props
}: DialogBase & { app: LeaveApplication | null; decision: 'APPROVED' | 'DENIED' }) {
  const { open, onOpenChange } = props
  const approve = decision === 'APPROVED'
  return (
    <Dialog open={open && app !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{approve ? 'Approve leave' : 'Deny leave'}</DialogTitle>
          <DialogDescription>
            {app
              ? approve
                ? 'Approving makes the leave: the days stop counting against attendance.'
                : 'The person is told nothing from here; the reason you give is kept on the application.'
              : ''}
          </DialogDescription>
        </DialogHeader>
        {open && app && <DecisionForm key={app.id + decision} app={app} decision={decision} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function DecisionForm({
  scope,
  actions,
  app,
  decision,
  onOpenChange,
}: DialogBase & { app: LeaveApplication; decision: 'APPROVED' | 'DENIED' }) {
  const [error, setError] = useState<string | null>(null)
  const approve = decision === 'APPROVED'
  const form = useForm<DecisionInput, unknown, { note: string }>({
    resolver: zodResolver(approve ? approveSchema : denySchema),
    defaultValues: { note: '' },
  })
  // an approval is checked against the days and the allowance as they are now
  const problem = approve ? actions.problem(app, app.id) : null
  const own = !canDecide(app, scope.people.actorId)
  const submit = (v: { note: string }) => {
    const result = actions.decide(app, decision, v.note)
    if (result.ok) onOpenChange(false)
    else setError(result.error)
  }
  return (
    <form
      onSubmit={form.handleSubmit(submit)}
      noValidate
      className="grid gap-4"
      aria-label={approve ? 'Approve leave' : 'Deny leave'}
    >
      <DetailList
        items={[
          { label: 'Person', value: scope.nameOf(app.userId) },
          { label: 'Type', value: LEAVE_LABEL[app.leaveType] },
          { label: 'Days', value: range(app) },
          { label: 'Working days', value: app.days },
          { label: 'Reason', value: app.reason ?? 'None' },
        ]}
      />
      <TextareaField
        control={form.control}
        name="note"
        label={approve ? 'Note (optional)' : 'Why is it denied?'}
        rows={3}
      />
      {(problem || error || own) && (
        <Alert variant="destructive">
          <AlertDescription>
            {error ?? (own ? 'You cannot decide your own application. Another admin has to.' : problem)}
          </AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant={approve ? 'default' : 'destructive'}
          disabled={Boolean(problem) || own}
        >
          {approve ? 'Approve leave' : 'Deny leave'}
        </Button>
      </DialogFooter>
    </form>
  )
}

// --- Details --------------------------------------------------------------------------------------------------------------

/**
 * One application in full: who, which days, why, where it stands, everything that happened to it, what it does to the
 * person's balance, and who else is away or waiting on the same days, which is what a decision needs. A person who may
 * can approve, deny, change or cancel it from here.
 */
export function ApplicationDetailsDialog({
  app,
  onApprove,
  onDeny,
  onEdit,
  onCancel,
  ...frame
}: DialogBase & {
  app: LeaveApplication | null
  onApprove: (app: LeaveApplication) => void
  onDeny: (app: LeaveApplication) => void
  onEdit: (app: LeaveApplication) => void
  onCancel: (app: LeaveApplication) => void
}) {
  const { scope, actions } = frame
  if (!app) return null
  const year = Number(app.startDate.slice(0, 4))
  const balance = balanceOf(
    scope.applications,
    scope.holidays,
    app.userId,
    year,
    scope.allowances,
    app.id,
  ).find((b) => b.leaveType === app.leaveType)
  const thisYear = daysInYear(app, year, scope.holidays)
  const overlaps = scope.applications.filter(
    (a) =>
      a.id !== app.id &&
      a.userId !== app.userId &&
      (a.status === 'APPROVED' || a.status === 'PENDING') &&
      a.startDate <= app.endDate &&
      app.startDate <= a.endDate,
  )
  const decide = actions.mayDecide && canDecide(app, scope.people.actorId)
  const edit = actions.mayManage && canEdit(app)
  const cancel = actions.mayManage && canCancel(app, scope.today)
  return (
    <DetailsDialog
      open={frame.open}
      onOpenChange={frame.onOpenChange}
      title={
        <>
          <span>
            {scope.nameOf(app.userId)}: {LEAVE_LABEL[app.leaveType].toLowerCase()} leave
          </span>
          <StatusBadge tone={REQUEST_STATUS_TONE[app.status]}>{REQUEST_STATUS_LABEL[app.status]}</StatusBadge>
        </>
      }
      description={`${range(app)} · ${daysText(app.days)}`}
      footer={
        <>
          {cancel && (
            <Button variant="outline" onClick={() => onCancel(app)}>
              <XIcon data-icon="inline-start" aria-hidden />
              Cancel application
            </Button>
          )}
          {edit && (
            <Button variant="outline" onClick={() => onEdit(app)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Change
            </Button>
          )}
          {decide && (
            <>
              <Button variant="outline" onClick={() => onDeny(app)}>
                Deny
              </Button>
              <Button onClick={() => onApprove(app)}>
                <CheckIcon data-icon="inline-start" aria-hidden />
                Approve
              </Button>
            </>
          )}
        </>
      }
    >
      <DetailList
        items={[
          {
            label: app.source === 'REQUEST' ? 'Application ID' : 'Leave ID',
            value: <span className="font-mono text-xs">{app.id}</span>,
          },
          { label: 'Person', value: scope.nameOf(app.userId) },
          { label: 'Type', value: LEAVE_LABEL[app.leaveType] },
          { label: 'Status', value: REQUEST_STATUS_LABEL[app.status] },
          { label: 'First day', value: formatDate(`${app.startDate}T00:00:00Z`) },
          { label: 'Last day', value: formatDate(`${app.endDate}T00:00:00Z`) },
          { label: 'Working days', value: app.days },
          {
            label: 'How it was made',
            value: app.source === 'REQUEST' ? 'Applied for' : 'Marked as leave by HR',
          },
          { label: 'Reason', value: app.reason ?? 'None given' },
        ]}
      />

      <DetailsSection title="What happened">
        <ol className="flex flex-col gap-2" aria-label="History of this application">
          {leaveTimeline(app).map((e) => (
            <li key={e.key} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
              <StatusBadge tone={e.tone}>{e.label}</StatusBadge>
              <span className="flex min-w-0 flex-col">
                <span>
                  {e.userId ? scope.nameOf(e.userId) : 'Nobody recorded'}
                  {e.at ? ` · ${formatDateTime(e.at)}` : ''}
                </span>
                {e.note && <span className="text-muted-foreground break-words">{e.note}</span>}
              </span>
            </li>
          ))}
        </ol>
      </DetailsSection>

      {balance && (
        <DetailsSection title={`${LEAVE_LABEL[app.leaveType]} leave in ${year}`}>
          <DetailList
            items={[
              { label: 'Allowed a year', value: `${balance.allowance} working days` },
              { label: 'Used (approved)', value: balance.used },
              { label: 'Waiting for a decision (others)', value: balance.pending },
              {
                label: app.status === 'DENIED' || app.status === 'CANCELLED' ? 'Left' : 'Left after this',
                value:
                  app.status === 'DENIED' || app.status === 'CANCELLED'
                    ? balance.left
                    : balance.left - thisYear,
              },
            ]}
          />
        </DetailsSection>
      )}

      <DetailsSection title="Others on the same days">
        {overlaps.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nobody else is away or waiting on these days.</p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Others on the same days">
            {overlaps.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{scope.nameOf(o.userId)}</span>
                  <span className="text-muted-foreground text-xs">
                    {LEAVE_LABEL[o.leaveType]} · {range(o)}
                  </span>
                </span>
                <Badge variant={o.status === 'APPROVED' ? 'secondary' : 'outline'}>
                  {o.status === 'APPROVED' ? 'Away' : 'Waiting'}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </DetailsSection>

      {app.status === 'PENDING' && actions.mayDecide && app.userId === scope.people.actorId && (
        <Alert>
          <AlertDescription>This application is yours, so another admin has to decide it.</AlertDescription>
        </Alert>
      )}
    </DetailsDialog>
  )
}

// --- Allowances --------------------------------------------------------------------------------------------------------------

/** Sets the working days of leave a year for each type. */
export function AllowancesDialog({ scope, actions, open, onOpenChange }: DialogBase) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Leave allowances</DialogTitle>
          <DialogDescription>
            The working days of leave each person has a year, for each type. An application that takes more
            than is left is refused. Leave already approved is not changed.
          </DialogDescription>
        </DialogHeader>
        {open && <AllowancesForm scope={scope} actions={actions} open={open} onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  )
}

function AllowancesForm({ scope, actions, onOpenChange }: DialogBase) {
  const [error, setError] = useState<string | null>(null)
  const form = useForm<AllowanceInput, unknown, AllowanceValues>({
    resolver: zodResolver(allowanceSchema),
    defaultValues: allowanceDefaults(scope.allowances),
  })
  const submit = (v: AllowanceValues) => {
    const result = actions.setAllowances(v)
    if (result.ok) onOpenChange(false)
    else setError(result.error)
  }
  return (
    <form
      onSubmit={form.handleSubmit(submit)}
      noValidate
      className="grid gap-4"
      aria-label="Leave allowances"
    >
      <FieldGroup>
        {LEAVE_TYPES.map((t) => (
          <TextField
            key={t}
            control={form.control}
            name={t}
            label={`${LEAVE_LABEL[t]} leave (working days a year)`}
            inputMode="numeric"
          />
        ))}
      </FieldGroup>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit">Save allowances</Button>
      </DialogFooter>
    </form>
  )
}
