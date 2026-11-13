'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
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
import {
  MANUAL_STATUSES,
  STATUS_LABEL,
  clockText,
  markSchema,
  requestSchema,
  requestedValues,
  timeIso,
  type MarkInput,
  type MarkValues,
  type RequestInput,
  type RequestValues,
} from '@/features/team-admin/attendance/attendance-model'
import type { AttendanceRecord } from '@/features/team-admin/attendance/attendance-types'
import type { TenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import { fullName } from '@/features/team-admin/people/people-data'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { attendanceMarked, correctionRequested } from '@/redux/team-admin/attendance-slice'

const statusOptions = MANUAL_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))

/**
 * Gives a person's day by hand (an admin): a day that has no record, or the correction of one that has. A correction is
 * written down as an approved request with the reason, so the day keeps a trail.
 */
export function MarkAttendanceDialog({
  scope,
  record,
  userId,
  date,
  open,
  onOpenChange,
}: {
  scope: TenantAttendance
  /** The record to correct, or null for a day that has none. */
  record: AttendanceRecord | null
  /** The person and the day to start from, for a day with no record. */
  userId?: string
  date?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{record ? 'Correct attendance' : 'Mark attendance'}</DialogTitle>
          <DialogDescription>
            {record
              ? 'Change the day as it was recorded. The change is kept with your reason.'
              : 'Enter a day by hand for someone who did not clock in. Times are UTC.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <MarkForm
            key={record?.id ?? `${userId ?? ''}-${date ?? ''}`}
            scope={scope}
            record={record}
            userId={userId}
            date={date}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function MarkForm({
  scope,
  record,
  userId,
  date,
  onDone,
}: {
  scope: TenantAttendance
  record: AttendanceRecord | null
  userId?: string
  date?: string
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const form = useForm<MarkInput, unknown, MarkValues>({
    resolver: zodResolver(markSchema),
    defaultValues: record
      ? {
          userId: record.userId,
          date: record.date,
          status:
            record.status === 'ON_BREAK' ||
            record.status === 'BACK_FROM_BREAK' ||
            record.status === 'MANUAL_CORRECTION_PENDING'
              ? 'PRESENT'
              : record.status,
          checkIn: clockText(record.checkInAt),
          checkOut: clockText(record.checkOutAt),
          breakMinutes: String(record.breakMinutes),
          remarks: record.remarks ?? '',
          reason: '',
        }
      : {
          userId: userId ?? '',
          date: date ?? scope.today,
          status: 'PRESENT',
          checkIn: '15:00',
          checkOut: '',
          breakMinutes: '0',
          remarks: '',
          reason: '',
        },
  })
  const submit = (v: MarkValues) => {
    const user = people.users.find((u) => u.id === v.userId)
    const existing = scope.records.find((r) => r.userId === v.userId && r.date === v.date)
    if (!record && existing) {
      form.setError('date', { message: 'This person already has a record for this day: correct it instead' })
      return
    }
    dispatch(
      attendanceMarked({
        tenantId: people.tenantId,
        userId: v.userId,
        roleId: user?.roleId ?? '',
        teamId: user?.primaryTeamId ?? null,
        date: v.date,
        fields: {
          status: v.status,
          checkInAt: v.checkIn === '' ? null : timeIso(v.date, v.checkIn),
          checkOutAt: v.checkOut === '' ? null : timeIso(v.date, v.checkOut),
          breakMinutes: v.breakMinutes === '' ? 0 : Number(v.breakMinutes),
          remarks: v.remarks === '' ? null : v.remarks,
        },
        reason: v.reason,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      record ? 'Attendance corrected' : 'Attendance marked',
      `${scope.nameOf(v.userId)}, ${v.date}: changed in this session only.`,
    )
    onDone()
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Attendance">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="userId"
            label="Person"
            disabled={record !== null || userId !== undefined}
            options={scope.staff.map((u) => ({ value: u.id, label: fullName(u) }))}
          />
          <TextField control={form.control} name="date" label="Day" type="date" disabled={record !== null} />
        </div>
        <SelectField control={form.control} name="status" label="Status" options={statusOptions} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            control={form.control}
            name="checkIn"
            label="Check-in (UTC)"
            description="Such as 15:00"
          />
          <TextField
            control={form.control}
            name="checkOut"
            label="Check-out (UTC)"
            description="Empty if still in"
          />
          <TextField
            control={form.control}
            name="breakMinutes"
            label="Breaks (minutes)"
            inputMode="numeric"
          />
        </div>
        <TextareaField control={form.control} name="remarks" label="Remarks (optional)" rows={2} />
        <TextareaField control={form.control} name="reason" label="Reason for this entry" rows={2} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{record ? 'Save correction' : 'Mark attendance'}</Button>
      </DialogFooter>
    </form>
  )
}

const NO_CHANGE = ''

/** A person asks for a correction to their own day. It waits for someone else to approve it. */
export function RequestCorrectionDialog({
  scope,
  record,
  open,
  onOpenChange,
}: {
  scope: TenantAttendance
  record: AttendanceRecord
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const approverId = scope.approverFor(record.userId)
  const form = useForm<RequestInput, unknown, RequestValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: { status: NO_CHANGE, checkIn: '', checkOut: '', reason: '' },
  })
  const submit = (v: RequestValues) => {
    dispatch(
      correctionRequested({
        recordId: record.id,
        tenantId: scope.people.tenantId,
        byUserId: scope.people.actorId,
        approverUserId: approverId,
        reason: v.reason,
        requested: requestedValues(record.date, v),
        at: communicationNowIso(),
      }),
    )
    notify.success('Correction requested', `${scope.nameOf(approverId)} will decide it.`)
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request a correction</DialogTitle>
          <DialogDescription>
            {record.date}: fill in only what should change. {scope.nameOf(approverId)} approves it, and the
            day shows as “correction pending” until they do.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label="Correction request"
        >
          <FieldGroup>
            <SelectField
              control={form.control}
              name="status"
              label="Status"
              placeholder="No change"
              options={[{ value: NO_CHANGE, label: 'No change' }, ...statusOptions]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="checkIn"
                label="Check-in (UTC)"
                description={`Now ${clockText(record.checkInAt) || 'none'}`}
              />
              <TextField
                control={form.control}
                name="checkOut"
                label="Check-out (UTC)"
                description={`Now ${clockText(record.checkOutAt) || 'none'}`}
              />
            </div>
            <TextareaField control={form.control} name="reason" label="Reason" rows={3} />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Send request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
