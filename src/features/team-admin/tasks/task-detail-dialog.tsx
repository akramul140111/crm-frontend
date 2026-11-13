'use client'

import {
  AlarmClockIcon,
  AlarmClockOffIcon,
  ArrowUpRightIcon,
  BanIcon,
  CheckCircle2Icon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  RotateCcwIcon,
  Trash2Icon,
  UserRoundCogIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { formatAgo, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { CompleteDialog, ReassignDialog, SnoozeDialog } from '@/features/team-admin/tasks/task-actions'
import {
  MODULE_LABEL,
  ORIGIN_LABEL,
  describeRule,
  displayStatus,
  isOpenStatus,
  isScheduled,
  isSnoozed,
} from '@/features/team-admin/tasks/task-model'
import { PriorityBadge, TaskStatusBadge } from '@/features/team-admin/tasks/task-ui'
import type { TaskRecord } from '@/features/team-admin/tasks/task-types'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import {
  attachmentAdded,
  commentAdded,
  taskCancelled,
  taskDeleted,
  taskEscalated,
  taskReopened,
  taskSnoozeCleared,
  taskStatusChanged,
} from '@/redux/team-admin/tasks-slice'

type Action = 'complete' | 'snooze' | 'reassign' | 'cancel' | 'delete' | null

/**
 * One task for a person to work: its details, the actions that fit its status (each with its permission), the comments and
 * attachments, who it has been given to, and everything that has happened to it.
 */
export function TaskDetailDialog({
  scope,
  taskId,
  onClose,
  onEdit,
}: {
  scope: TenantTasks
  taskId: string | null
  onClose: () => void
  onEdit: (task: TaskRecord) => void
}) {
  const task = scope.tasks.find((t) => t.id === taskId) ?? null
  return (
    <Dialog open={task !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        {task && <Body key={task.id} scope={scope} task={task} onClose={onClose} onEdit={onEdit} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({
  scope,
  task,
  onClose,
  onEdit,
}: {
  scope: TenantTasks
  task: TaskRecord
  onClose: () => void
  onEdit: (task: TaskRecord) => void
}) {
  const dispatch = useAppDispatch()
  const { people, nameOf, now } = scope
  const [dialog, setDialog] = useState<Action>(null)
  const [comment, setComment] = useState('')
  const [internal, setInternal] = useState(false)
  const status = displayStatus(task, now)
  const canUpdate = people.can('task:update')
  const canAssign = people.can('task:assign')
  const canDelete = people.can('task:delete')
  const open = isOpenStatus(task.status)
  const type = scope.types.find((t) => t.id === task.taskTypeId)
  const schedule = scope.schedules.find((s) => s.id === task.recurrenceScheduleId)
  const stamp = () => ({ id: task.id, byUserId: people.actorId, at: communicationNowIso() })
  const comments = scope.comments
    .filter((c) => c.taskId === task.id)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const attachments = scope.attachments.filter((a) => a.taskId === task.id)
  const assignments = scope.assignments
    .filter((a) => a.taskId === task.id)
    .sort((a, b) => Date.parse(b.assignedAt) - Date.parse(a.assignedAt))
  const history = scope.history
    .filter((h) => h.taskId === task.id)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  const canRemove = task.createdBy === 'USER' && (task.status === 'NEW' || task.status === 'CANCELLED')
  const is = (s: TaskRecord['status']) => task.status === s

  return (
    <>
      <DialogHeader className="pr-8">
        <DialogTitle>{task.title}</DialogTitle>
        <DialogDescription>
          {type?.name ?? 'Task'} · {ORIGIN_LABEL[task.origin] ?? humanize(task.origin)}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2">
          <TaskStatusBadge status={status} labels={scope.statusLabels} />
          <PriorityBadge priority={task.priorityLabel} score={task.priorityScore} />
          {task.isMandatoryForStageExit && <Badge variant="outline">Needed to leave its stage</Badge>}
          {isScheduled(task, now) && <Badge variant="outline">Scheduled</Badge>}
          {isSnoozed(task, now) && <Badge variant="outline">Snoozed</Badge>}
        </div>
        <Separator />
        {task.description && <p className="text-sm break-words whitespace-pre-wrap">{task.description}</p>}

        {(canUpdate || canAssign || canDelete) && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Task actions">
            {canUpdate && open && task.status !== 'IN_PROGRESS' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => dispatch(taskStatusChanged({ ...stamp(), status: 'IN_PROGRESS' }))}
              >
                <PlayCircleIcon data-icon="inline-start" aria-hidden />
                Start
              </Button>
            )}
            {canUpdate && open && task.status !== 'WAITING' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => dispatch(taskStatusChanged({ ...stamp(), status: 'WAITING' }))}
              >
                <PauseCircleIcon data-icon="inline-start" aria-hidden />
                Mark waiting
              </Button>
            )}
            {canUpdate && open && (
              <Button size="sm" onClick={() => setDialog('complete')}>
                <CheckCircle2Icon data-icon="inline-start" aria-hidden />
                Complete
              </Button>
            )}
            {canUpdate && open && (
              <Button size="sm" variant="outline" onClick={() => setDialog('snooze')}>
                <AlarmClockIcon data-icon="inline-start" aria-hidden />
                Snooze
              </Button>
            )}
            {canUpdate && task.snoozedUntil && (
              <Button size="sm" variant="outline" onClick={() => dispatch(taskSnoozeCleared(stamp()))}>
                <AlarmClockOffIcon data-icon="inline-start" aria-hidden />
                Bring back now
              </Button>
            )}
            {canAssign && open && (
              <Button size="sm" variant="outline" onClick={() => setDialog('reassign')}>
                <UserRoundCogIcon data-icon="inline-start" aria-hidden />
                Reassign
              </Button>
            )}
            {canUpdate && open && (
              <Button size="sm" variant="outline" onClick={() => onEdit(task)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit
              </Button>
            )}
            {canUpdate && open && !is('ESCALATED') && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  dispatch(taskEscalated(stamp()))
                  notify.success('Task escalated', 'It is marked escalated for follow-up.')
                }}
              >
                <ArrowUpRightIcon data-icon="inline-start" aria-hidden />
                Escalate
              </Button>
            )}
            {canUpdate && (is('COMPLETED') || is('CANCELLED')) && (
              <Button size="sm" variant="outline" onClick={() => dispatch(taskReopened(stamp()))}>
                <RotateCcwIcon data-icon="inline-start" aria-hidden />
                Reopen
              </Button>
            )}
            {canUpdate && open && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setDialog('cancel')}
              >
                <BanIcon data-icon="inline-start" aria-hidden />
                Cancel task
              </Button>
            )}
            {canDelete && canRemove && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setDialog('delete')}
              >
                <Trash2Icon data-icon="inline-start" aria-hidden />
                Delete
              </Button>
            )}
          </div>
        )}

        <FieldGrid
          className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
          items={[
            { label: 'Assigned to', value: nameOf(task.assignedUserId) },
            {
              label: 'Team',
              value: people.teams.find((t) => t.id === task.assignedTeamId)?.name ?? 'Not set',
            },
            { label: 'Due', value: `${formatDateTime(task.dueAt)}` },
            { label: 'Area', value: MODULE_LABEL[task.relatedModule] },
            {
              label: 'Linked record',
              value:
                task.relatedEntityType === 'LEAD' && task.relatedEntityId ? (
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={leadHref(people.crm, task.relatedEntityId)}
                  >
                    Lead {task.relatedEntityId}
                  </Link>
                ) : task.relatedEntityId ? (
                  `${humanize(task.relatedEntityType ?? 'Record')} ${task.relatedEntityId}`
                ) : null,
            },
            { label: 'Work happens in', value: task.linkedFeaturePath },
            {
              label: 'Created',
              value: `${formatDateTime(task.createdAt)} by ${task.createdBy === 'USER' ? nameOf(task.createdByUserId) : humanize(task.createdBy)}`,
            },
            { label: 'Last changed', value: formatAgo(task.updatedAt, now) },
            {
              label: 'Repeats',
              value: schedule ? `${describeRule(schedule.recurrenceRule)} (${schedule.title})` : null,
            },
            { label: 'Shown from', value: task.visibleFrom ? formatDateTime(task.visibleFrom) : null },
            {
              label: 'Snoozed until',
              value: task.snoozedUntil
                ? `${formatDateTime(task.snoozedUntil)} (${humanize(task.snoozeOption ?? 'CUSTOM')})`
                : null,
            },
            { label: 'Escalated', value: task.escalatedAt ? formatDateTime(task.escalatedAt) : null },
            {
              label: 'Completed',
              value: task.completedAt
                ? `${formatDateTime(task.completedAt)} by ${nameOf(task.completedByUserId)}, ${task.completedVia === 'FEATURE' ? 'in its feature' : 'from the task'}`
                : null,
            },
            { label: 'Completion note', value: task.completionNote },
          ]}
        />

        <section className="flex flex-col gap-3" aria-labelledby="task-comments">
          <h3 id="task-comments" className="text-sm font-semibold">
            Comments & notes
          </h3>
          {comments.length === 0 ? (
            <p className="text-muted-foreground text-sm">No comments yet.</p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Comments">
              {comments.map((c) => (
                <li key={c.id} className="bg-muted/50 flex flex-col gap-1 rounded-lg p-3 text-sm">
                  <span className="break-words whitespace-pre-wrap">{c.body}</span>
                  <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                    {nameOf(c.authorUserId)} · {formatAgo(c.createdAt, now)}
                    {c.isInternalNote && <Badge variant="outline">Internal note</Badge>}
                    {c.isCompletionNote && <Badge variant="outline">Completion note</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {canUpdate && (
            <div className="flex flex-col gap-2">
              <Textarea
                aria-label="Add a comment"
                rows={2}
                placeholder="Write a comment for the team"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={internal}
                    onCheckedChange={(v) => setInternal(Boolean(v))}
                    aria-label="Internal note"
                  />
                  Internal note
                </label>
                <Button
                  size="sm"
                  disabled={comment.trim() === ''}
                  onClick={() => {
                    dispatch(
                      commentAdded({
                        taskId: task.id,
                        body: comment,
                        internal,
                        byUserId: people.actorId,
                        at: communicationNowIso(),
                      }),
                    )
                    setComment('')
                    setInternal(false)
                  }}
                >
                  Add comment
                </Button>
              </div>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="task-files">
          <h3 id="task-files" className="text-sm font-semibold">
            Attachments
          </h3>
          {attachments.length === 0 ? (
            <p className="text-muted-foreground text-sm">No files attached.</p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border" aria-label="Attachments">
              {attachments.map((a) => (
                <li key={a.id} className="flex flex-col gap-0.5 p-3 text-sm">
                  <span className="font-medium break-all">{a.fileName}</span>
                  <span className="text-muted-foreground text-xs">
                    {a.mimeType} · {nameOf(a.uploadedByUserId)} · {formatAgo(a.uploadedAt, now)}
                    {a.loanDocumentId ? ' · Linked to a loan document' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {canUpdate && (
            <Input
              type="file"
              aria-label="Attach a file"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                dispatch(
                  attachmentAdded({
                    taskId: task.id,
                    fileName: file.name,
                    mimeType: file.type || 'application/octet-stream',
                    byUserId: people.actorId,
                    at: communicationNowIso(),
                  }),
                )
                notify.success('File attached', 'Only its name is kept: the sample stores no files.')
                e.target.value = ''
              }}
            />
          )}
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="task-assignments">
          <h3 id="task-assignments" className="text-sm font-semibold">
            Who has had it
          </h3>
          <MiniTable
            caption="Assignment history"
            rows={assignments}
            getKey={(a) => a.id}
            empty="Not assigned yet."
            columns={[
              { header: 'Given to', cell: (a) => <span className="font-medium">{nameOf(a.toUserId)}</span> },
              { header: 'How', cell: (a) => humanize(a.assignmentType) },
              { header: 'By', cell: (a) => (a.assignedByUserId ? nameOf(a.assignedByUserId) : 'The system') },
              { header: 'When', cell: (a) => formatAgo(a.assignedAt, now) },
            ]}
          />
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="task-history">
          <h3 id="task-history" className="text-sm font-semibold">
            History
          </h3>
          {history.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nothing has been recorded yet.</p>
          ) : (
            <ol className="flex flex-col divide-y" aria-label="Task history">
              {history.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{humanize(h.event)}</span>
                    <span className="text-muted-foreground text-xs break-words">
                      {h.actorUserId ? nameOf(h.actorUserId) : 'The system'}
                      {Object.keys(h.details).length > 0 ? ` · ${JSON.stringify(h.details)}` : ''}
                    </span>
                  </span>
                  <time dateTime={h.occurredAt} className="text-muted-foreground shrink-0 text-xs">
                    {formatAgo(h.occurredAt, now)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <CompleteDialog
        scope={scope}
        task={task}
        open={dialog === 'complete'}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <SnoozeDialog
        scope={scope}
        task={task}
        open={dialog === 'snooze'}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <ReassignDialog
        scope={scope}
        task={task}
        open={dialog === 'reassign'}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Cancel this task?"
        description="A cancelled task leaves the working views. You can reopen it later."
        confirmLabel="Cancel task"
        destructive
        onConfirm={() => dispatch(taskCancelled(stamp()))}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Delete this task?"
        description="The task and its comments, files and history are removed. This cannot be undone."
        confirmLabel="Delete task"
        destructive
        onConfirm={() => {
          dispatch(taskDeleted({ id: task.id }))
          notify.success('Task deleted', 'It is gone from this session.')
          onClose()
        }}
      />
    </>
  )
}
