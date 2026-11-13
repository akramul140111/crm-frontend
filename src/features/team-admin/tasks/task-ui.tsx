import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { formatAgo, formatDate } from '@/features/super-admin/platform-control/shared/format'
import { PRIORITY_LABEL, displayStatus, statusLabel } from '@/features/team-admin/tasks/task-model'
import type { Priority, TaskRecord, TaskStatus } from '@/features/team-admin/tasks/task-types'
import { cn } from '@/lib/utils'

const TONE: Record<TaskStatus, StatusTone> = {
  NEW: 'info',
  PENDING: 'info',
  IN_PROGRESS: 'info',
  WAITING: 'warning',
  COMPLETED: 'success',
  OVERDUE: 'danger',
  CANCELLED: 'neutral',
  ESCALATED: 'danger',
}

/** A status in words and colour, in the organization's own name for it when it renamed the status. */
export const TaskStatusBadge = ({
  status,
  labels,
}: {
  status: TaskStatus
  labels: Readonly<Record<string, string>>
}) => <StatusBadge tone={TONE[status]}>{statusLabel(status, labels)}</StatusBadge>

const PRIORITY_STYLE: Record<Priority, string> = {
  LOW: 'bg-muted text-muted-foreground',
  MEDIUM: 'bg-info/15 text-info',
  HIGH: 'bg-warning/15 text-warning',
  URGENT: 'bg-destructive/10 text-destructive',
}

/** The priority label, with its score when asked. */
export const PriorityBadge = ({ priority, score }: { priority: Priority; score?: number }) => (
  <Badge variant="outline" className={cn('border-transparent', PRIORITY_STYLE[priority])}>
    {PRIORITY_LABEL[priority]}
    {score !== undefined && <span className="ml-1 tabular-nums">{score}</span>}
  </Badge>
)

/** When a task is due: the date and time, and for an overdue one how long ago. */
export function DueText({ task, now }: { task: TaskRecord; now: number }) {
  const overdue = displayStatus(task, now) === 'OVERDUE'
  return (
    <span className="flex flex-col whitespace-nowrap">
      <span className={cn(overdue && 'text-destructive font-medium')}>{formatDate(task.dueAt)}</span>
      <span className="text-muted-foreground text-xs">
        {task.dueTime} UTC{overdue ? ` · ${formatAgo(task.dueAt, now)}` : ''}
      </span>
    </span>
  )
}
