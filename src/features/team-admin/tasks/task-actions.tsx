'use client'

import { useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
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
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { fullName } from '@/features/team-admin/people/people-data'
import { snoozeUntil } from '@/features/team-admin/tasks/task-model'
import type { SnoozeOption, TaskRecord } from '@/features/team-admin/tasks/task-types'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { taskCompleted, taskReassigned, taskSnoozed } from '@/redux/team-admin/tasks-slice'

interface DialogProps {
  scope: TenantTasks
  task: TaskRecord
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Finishes a task, with a note about how it was done. The note is kept as the completion note and as a comment. */
export function CompleteDialog({ scope, task, open, onOpenChange }: DialogProps) {
  const dispatch = useAppDispatch()
  const [note, setNote] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Complete this task</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="completion-note">Completion note (optional)</FieldLabel>
          <Textarea id="completion-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              dispatch(
                taskCompleted({
                  id: task.id,
                  note,
                  byUserId: scope.people.actorId,
                  at: communicationNowIso(),
                }),
              )
              notify.success('Task completed', `${task.title} is done.`)
              setNote('')
              onOpenChange(false)
            }}
          >
            Complete task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const SNOOZE_OPTIONS: ReadonlyArray<{ value: SnoozeOption; label: string }> = [
  { value: 'LATER_TODAY', label: 'Later today (in 3 hours)' },
  { value: 'TOMORROW', label: 'Tomorrow at 09:00' },
  { value: 'NEXT_BUSINESS_DAY', label: 'Next business day at 09:00' },
  { value: 'CUSTOM', label: 'Pick a date and time' },
]

/** Hides a task until a later time. It comes back on its own, or can be brought back at once. */
export function SnoozeDialog({ scope, task, open, onOpenChange }: DialogProps) {
  const dispatch = useAppDispatch()
  const [option, setOption] = useState<SnoozeOption>('TOMORROW')
  const [custom, setCustom] = useState('')
  const until = snoozeUntil(option, scope.now, custom ? `${custom}:00Z` : undefined)
  const valid = until !== null && Date.parse(until) > scope.now
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Snooze this task</DialogTitle>
          <DialogDescription>It leaves the working views until then. {task.title}</DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Snooze until"
          value={option}
          onValueChange={(v) => setOption(v as SnoozeOption)}
          options={SNOOZE_OPTIONS}
        />
        {option === 'CUSTOM' && (
          <Field>
            <FieldLabel htmlFor="snooze-at">Date and time (UTC)</FieldLabel>
            <Input
              id="snooze-at"
              type="datetime-local"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </Field>
        )}
        <p className="text-muted-foreground text-sm">
          {valid ? `It will come back ${formatDateTime(until)}.` : 'Choose a time in the future.'}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              if (!until) return
              dispatch(
                taskSnoozed({
                  id: task.id,
                  option,
                  until,
                  byUserId: scope.people.actorId,
                  at: communicationNowIso(),
                }),
              )
              notify.success('Task snoozed', `${task.title} is hidden until ${formatDateTime(until)}.`)
              onOpenChange(false)
            }}
          >
            Snooze
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const TEAM = '__team__'

/** Gives a task to someone else, or back to the team. The change is kept in the task's assignment history. */
export function ReassignDialog({ scope, task, open, onOpenChange }: DialogProps) {
  const dispatch = useAppDispatch()
  const [who, setWho] = useState(task.assignedUserId ?? TEAM)
  const people = scope.people.users.filter((u) => u.status === 'ACTIVE')
  const next = who === TEAM ? null : who
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reassign this task</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Assign to"
          value={who}
          onValueChange={setWho}
          options={[
            { value: TEAM, label: 'Unassigned (the team)' },
            ...people.map((u) => ({ value: u.id, label: fullName(u) })),
          ]}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={next === task.assignedUserId}
            onClick={() => {
              dispatch(
                taskReassigned({
                  id: task.id,
                  toUserId: next,
                  toTeamId: scope.teamOf(next),
                  byUserId: scope.people.actorId,
                  at: communicationNowIso(),
                }),
              )
              notify.success('Task reassigned', `${task.title} now belongs to ${scope.nameOf(next)}.`)
              onOpenChange(false)
            }}
          >
            Reassign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
