'use client'

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import {
  MAIN_STATUS_COUNT,
  displayStatus,
  groupTasks,
  monthGrid,
  type GroupBy,
} from '@/features/team-admin/tasks/task-model'
import { PriorityBadge, TaskStatusBadge, DueText } from '@/features/team-admin/tasks/task-ui'
import { type Priority, type TaskRecord, type TaskStatus } from '@/features/team-admin/tasks/task-types'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { cn } from '@/lib/utils'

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

const PRIORITY_DOT: Record<Priority, string> = {
  LOW: 'bg-muted-foreground',
  MEDIUM: 'bg-info',
  HIGH: 'bg-warning',
  URGENT: 'bg-destructive',
}

/** The tasks as a month: each day lists the tasks due on it, with the day today marked. */
export function TaskCalendar({
  scope,
  tasks,
  onOpen,
}: {
  scope: TenantTasks
  tasks: readonly TaskRecord[]
  onOpen: (task: TaskRecord) => void
}) {
  const today = new Date(scope.now)
  const [cursor, setCursor] = useState({ year: today.getUTCFullYear(), month: today.getUTCMonth() })
  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])
  const byDay = useMemo(() => {
    const map = new Map<string, TaskRecord[]>()
    for (const t of tasks) map.set(t.dueDate, [...(map.get(t.dueDate) ?? []), t])
    return map
  }, [tasks])
  const todayKey = today.toISOString().slice(0, 10)
  const move = (delta: number) =>
    setCursor((c) => {
      const d = new Date(Date.UTC(c.year, c.month + delta, 1))
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() }
    })
  const inMonth = weeks
    .flat()
    .filter((d): d is string => d !== null)
    .reduce((n, d) => n + (byDay.get(d)?.length ?? 0), 0)

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold" aria-live="polite">
            {MONTHS[cursor.month]} {cursor.year}
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              {inMonth} {inMonth === 1 ? 'task' : 'tasks'}
            </span>
          </h3>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => move(-1)}>
              <ChevronLeftIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCursor({ year: today.getUTCFullYear(), month: today.getUTCMonth() })}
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
            aria-label="Task calendar"
          >
            <thead>
              <tr>
                {WEEKDAYS.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className="text-muted-foreground border-b p-2 text-left text-xs font-medium"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, i) => (
                <tr key={i}>
                  {week.map((date, j) => {
                    const list = date ? (byDay.get(date) ?? []) : []
                    return (
                      <td
                        key={j}
                        data-date={date ?? undefined}
                        className={cn('h-28 border p-1.5 align-top', date === null && 'bg-muted/30')}
                      >
                        {date && (
                          <div className="flex h-full flex-col gap-1">
                            <span
                              className={cn(
                                'text-muted-foreground text-xs tabular-nums',
                                date === todayKey &&
                                  'bg-primary text-primary-foreground w-fit rounded-full px-1.5 font-semibold',
                              )}
                            >
                              {Number(date.slice(8, 10))}
                            </span>
                            {list.slice(0, 3).map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => onOpen(t)}
                                title={t.title}
                                className="hover:bg-muted flex items-center gap-1.5 truncate rounded px-1 py-0.5 text-left text-xs"
                              >
                                <span
                                  aria-hidden
                                  className={cn(
                                    'size-1.5 shrink-0 rounded-full',
                                    PRIORITY_DOT[t.priorityLabel],
                                  )}
                                />
                                <span className="truncate">{t.title}</span>
                              </button>
                            ))}
                            {list.length > 3 && (
                              <span className="text-muted-foreground px-1 text-xs">
                                +{list.length - 3} more
                              </span>
                            )}
                          </div>
                        )}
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

/** The dot in front of a status in the list of groups. */
const STATUS_DOT: Record<TaskStatus, string> = {
  PENDING: 'bg-warning',
  IN_PROGRESS: 'bg-info',
  COMPLETED: 'bg-success',
  NEW: 'bg-primary',
  WAITING: 'bg-muted-foreground',
  OVERDUE: 'bg-destructive',
  ESCALATED: 'bg-destructive',
  CANCELLED: 'bg-muted-foreground/40',
}

/**
 * The tasks in two panes. On the left are the groups with how many tasks each holds: by status (Pending, In progress and
 * Completed first, then every other status), by person or by priority. On the right are the tasks of the group that is
 * chosen. On a narrow screen the groups are a row above the tasks.
 */
export function TaskGroups({
  scope,
  tasks,
  groupBy,
  onOpen,
  actions,
}: {
  scope: TenantTasks
  tasks: readonly TaskRecord[]
  groupBy: GroupBy
  onOpen: (task: TaskRecord) => void
  /** What a person can do to a task from its row, such as completing or reassigning it. */
  actions?: (task: TaskRecord) => RowAction[]
}) {
  const groups = useMemo(
    () =>
      groupTasks(tasks, groupBy, { now: scope.now, statusLabels: scope.statusLabels, nameOf: scope.nameOf }),
    [tasks, groupBy, scope.now, scope.statusLabels, scope.nameOf],
  )
  const [picked, setPicked] = useState<string | null>(null)
  // The group that was chosen, else the first one that has a task (a choice from another grouping no longer applies).
  const selected = groups.find((g) => g.key === picked) ?? groups.find((g) => g.tasks.length > 0) ?? groups[0]
  if (!selected) return null

  const dot = (key: string) =>
    groupBy === 'status'
      ? STATUS_DOT[key as TaskStatus]
      : groupBy === 'priority'
        ? PRIORITY_DOT[key as Priority]
        : null

  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]"
      aria-label="Tasks in groups"
    >
      <nav aria-label="Task groups" className="bg-card h-fit rounded-xl border p-2">
        <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
          {groups.map((g, index) => {
            const isSelected = g.key === selected.key
            const color = dot(g.key)
            return (
              <li key={g.key} className="shrink-0 lg:shrink">
                {groupBy === 'status' && index === MAIN_STATUS_COUNT && (
                  <p className="text-muted-foreground hidden px-3 pt-3 pb-1 text-xs font-medium tracking-wide uppercase lg:block">
                    Other statuses
                  </p>
                )}
                <button
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => setPicked(g.key)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap transition-colors',
                    isSelected ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted',
                    g.tasks.length === 0 && !isSelected && 'text-muted-foreground',
                  )}
                >
                  <span className="flex items-center gap-2">
                    {color && <span aria-hidden className={cn('size-2 shrink-0 rounded-full', color)} />}
                    {g.title}
                  </span>
                  <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs tabular-nums">
                    {g.tasks.length}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <section
        aria-label={`${selected.title} tasks`}
        className="bg-card flex min-w-0 flex-col gap-2 rounded-xl border p-4"
      >
        <h3 className="flex items-center justify-between gap-2 text-base font-semibold">
          {selected.title}
          <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-normal tabular-nums">
            {selected.tasks.length} {selected.tasks.length === 1 ? 'task' : 'tasks'}
          </span>
        </h3>
        {selected.tasks.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            No task is in this group in this view.
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {selected.tasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onOpen(t)}
                  className="flex min-w-0 flex-col text-left hover:underline"
                >
                  <span className="truncate text-sm font-medium">{t.title}</span>
                  <span className="text-muted-foreground text-xs">{scope.nameOf(t.assignedUserId)}</span>
                </button>
                <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {groupBy !== 'priority' && <PriorityBadge priority={t.priorityLabel} />}
                  {groupBy !== 'status' && (
                    <TaskStatusBadge status={displayStatus(t, scope.now)} labels={scope.statusLabels} />
                  )}
                  <DueText task={t} now={scope.now} />
                  {actions && <RowActionsMenu label={t.title} actions={actions(t)} />}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
