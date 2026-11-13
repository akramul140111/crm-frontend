'use client'

import {
  AlarmClockIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  EyeIcon,
  LayoutListIcon,
  ListChecksIcon,
  PencilIcon,
  PlusIcon,
  RepeatIcon,
  Rows3Icon,
  SettingsIcon,
  SquareCheckBigIcon,
  TimerIcon,
  UserRoundCogIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'
import { trendProps } from '@/lib/trend'
import { CompleteDialog, ReassignDialog } from '@/features/team-admin/tasks/task-actions'
import { TaskDetailDialog } from '@/features/team-admin/tasks/task-detail-dialog'
import { TaskFormDialog } from '@/features/team-admin/tasks/task-form-dialog'
import {
  MODULE_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_VIEWS,
  dateOf,
  displayStatus,
  isOpenStatus,
  statusLabel,
  type GroupBy,
} from '@/features/team-admin/tasks/task-model'
import { RecurringView } from '@/features/team-admin/tasks/recurring-view'
import { TaskSettingsView } from '@/features/team-admin/tasks/task-settings-view'
import { DueText, PriorityBadge, TaskStatusBadge } from '@/features/team-admin/tasks/task-ui'
import { TaskCalendar, TaskGroups } from '@/features/team-admin/tasks/task-views'
import { MODULES, PRIORITIES, TASK_STATUSES, type TaskRecord } from '@/features/team-admin/tasks/task-types'
import { useTenantTasks, type TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'

const PAGE_SIZE = 10
const PAGE_VIEWS: readonly ViewOption[] = [
  { value: 'tasks', label: 'Tasks', icon: SquareCheckBigIcon },
  { value: 'recurring', label: 'Recurring & scheduled', icon: RepeatIcon },
  { value: 'setup', label: 'Statuses & types', icon: SettingsIcon },
]

type Display = 'list' | 'grouped' | 'calendar'
type Filters = { status: string; priority: string; assignee: string; area: string; type: string }
const INITIAL_FILTERS: Filters = { status: ALL, priority: ALL, assignee: ALL, area: ALL, type: ALL }
const UNASSIGNED = 'unassigned'

/** The crumbs of a Tasks & Collaboration page. */
export const taskCrumbs = (scope: TenantTasks, page: string) => [
  ...peopleCrumbs(scope.people.crm, page).slice(0, 1),
  { label: 'Tasks & Collaboration' },
  { label: page },
]

/**
 * The tasks of the organization (the same page in both CRMs): the numbers of the task dashboard, the views of the
 * documentation (mine, the team's, overdue, today, upcoming, completed, HR and admin, linked to a CRM, scheduled, snoozed) as a
 * list, in groups or on a calendar, and a task panel to work each one. Recurring tasks and the setup of statuses and types
 * are the other two views.
 */
export function TasksPage() {
  const scope = useTenantTasks()
  if (!scope) return <ComingSoonSkeleton />
  return <TasksView scope={scope} />
}

function TasksView({ scope }: { scope: TenantTasks }) {
  const { people, now, nameOf } = scope
  const view = useView(PAGE_VIEWS)
  const [preset, setPreset] = useState('my')
  const [display, setDisplay] = useState<Display>('list')
  const [groupBy, setGroupBy] = useState<GroupBy>('status')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ task: TaskRecord | null } | null>(null)
  const [completing, setCompleting] = useState<TaskRecord | null>(null)
  const [reassigning, setReassigning] = useState<TaskRecord | null>(null)
  const canCreate = people.can('task:create')
  const canUpdate = people.can('task:update')
  const canAssign = people.can('task:assign')
  const ctx = useMemo(() => ({ now, userId: people.actorId }), [now, people.actorId])

  const counts = useMemo(
    () =>
      Object.fromEntries(TASK_VIEWS.map((v) => [v.id, scope.tasks.filter((t) => v.matches(t, ctx)).length])),
    [scope.tasks, ctx],
  )
  const active = TASK_VIEWS.find((v) => v.id === preset) ?? TASK_VIEWS[0]
  const rows = useMemo(() => scope.tasks.filter((t) => active.matches(t, ctx)), [scope.tasks, active, ctx])

  const filterPredicates = useMemo(
    () => ({
      status: (t: TaskRecord, v: string) => displayStatus(t, now) === v,
      priority: (t: TaskRecord, v: string) => t.priorityLabel === v,
      assignee: (t: TaskRecord, v: string) =>
        v === UNASSIGNED ? t.assignedUserId === null : t.assignedUserId === v,
      area: (t: TaskRecord, v: string) => t.relatedModule === v,
      type: (t: TaskRecord, v: string) => t.taskTypeId === v,
    }),
    [now],
  )
  const table = useTableState({
    rows,
    searchText: (t) =>
      `${t.title} ${t.description ?? ''} ${nameOf(t.assignedUserId)} ${t.relatedEntityId ?? ''}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues: {
      title: (t: TaskRecord) => t.title,
      due: (t: TaskRecord) => Date.parse(t.dueAt),
      priority: (t: TaskRecord) => t.priorityScore,
    },
    initialSort: { columnId: 'due', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const all = scope.tasks
  const openTasks = all.filter((t) => isOpenStatus(t.status))
  const finished = all.filter((t) => t.status === 'COMPLETED').length
  const counted = all.filter((t) => t.status !== 'CANCELLED').length
  const stats = {
    open: openTasks.length,
    overdue: all.filter((t) => displayStatus(t, now) === 'OVERDUE').length,
    today: openTasks.filter((t) => t.dueDate === dateOf(now)).length,
    rate: counted === 0 ? null : Math.round((finished / counted) * 100),
  }

  const menuFor = (t: TaskRecord): RowAction[] => {
    const open = isOpenStatus(t.status)
    const actions: RowAction[] = [{ label: 'Open task', icon: EyeIcon, onSelect: () => setOpenId(t.id) }]
    if (canUpdate && open)
      actions.push({ label: 'Complete', icon: CheckCircle2Icon, onSelect: () => setCompleting(t) })
    if (canUpdate && open)
      actions.push({ label: 'Edit', icon: PencilIcon, onSelect: () => setForm({ task: t }) })
    if (canAssign && open)
      actions.push({ label: 'Reassign', icon: UserRoundCogIcon, onSelect: () => setReassigning(t) })
    return actions
  }

  const columns: Column<TaskRecord>[] = [
    {
      id: 'title',
      header: 'Task',
      sortable: true,
      cell: (t) => (
        <button type="button" className="flex min-w-0 flex-col text-left" onClick={() => setOpenId(t.id)}>
          <span className="text-primary font-medium underline-offset-4 hover:underline">{t.title}</span>
          <span className="text-muted-foreground text-xs">
            {scope.types.find((x) => x.id === t.taskTypeId)?.name ?? 'Task'}
            {t.relatedEntityId ? ` · ${t.relatedEntityId}` : ''}
          </span>
        </button>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (t) => <TaskStatusBadge status={displayStatus(t, now)} labels={scope.statusLabels} />,
    },
    {
      id: 'priority',
      header: 'Priority',
      sortable: true,
      hideBelow: 'md',
      cell: (t) => <PriorityBadge priority={t.priorityLabel} score={t.priorityScore} />,
    },
    { id: 'due', header: 'Due', sortable: true, cell: (t) => <DueText task={t} now={now} /> },
    {
      id: 'assignee',
      header: 'Assigned to',
      hideBelow: 'lg',
      cell: (t) =>
        t.assignedUserId ? nameOf(t.assignedUserId) : <span className="text-warning">Unassigned</span>,
    },
    {
      id: 'area',
      header: 'Area',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (t) => MODULE_LABEL[t.relatedModule],
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (t) => <RowActionsMenu label={t.title} actions={menuFor(t)} />,
    },
  ]
  const { result } = table

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={PAGE_VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/tasks')}
        label="Task views"
      />
      <PageHeader
        title="Tasks"
        description={`The work of ${people.tenantName}: create, assign and follow tasks, in the views, statuses and priorities of your account.`}
        crumbs={taskCrumbs(scope, 'Tasks')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setForm({ task: null })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New task
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Open tasks"
          value={stats.open}
          hint="Not finished or cancelled"
          icon={ListChecksIcon}
          {...trendProps(
            openTasks.map((t) => t.createdAt),
            now,
          )}
        />
        <StatCard
          label="Overdue"
          value={stats.overdue}
          hint="Open and past their due time"
          icon={TimerIcon}
          valueClassName={stats.overdue > 0 ? 'text-destructive' : undefined}
          {...trendProps(
            all.filter((t) => displayStatus(t, now) === 'OVERDUE').map((t) => t.dueAt),
            now,
            { lowerIsBetter: true },
          )}
        />
        <StatCard label="Due today" value={stats.today} hint="Open, due today" icon={AlarmClockIcon} />
        <StatCard
          label="Completion rate"
          value={stats.rate === null ? 'None' : `${stats.rate}%`}
          hint="Completed, of tasks not cancelled"
          icon={CheckCircle2Icon}
        />
      </StatGrid>

      {view === 'recurring' && <RecurringView scope={scope} onOpen={(t) => setOpenId(t.id)} />}
      {view === 'setup' && <TaskSettingsView scope={scope} />}
      {view === 'tasks' && (
        <>
          <div className="flex flex-col gap-3">
            <div className="overflow-x-auto pb-1">
              <Tabs
                value={preset}
                onValueChange={(v) => {
                  setPreset(v)
                  table.setPage(1)
                }}
              >
                <TabsList aria-label="Task views">
                  {TASK_VIEWS.map((v) => (
                    <TabsTrigger key={v.id} value={v.id}>
                      {v.label}
                      <span className="ml-1.5 text-xs tabular-nums">{counts[v.id]}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
            <p className="text-muted-foreground text-sm">{active.description}</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label="How to show the tasks" className="flex gap-1">
                {(
                  [
                    ['list', 'List', LayoutListIcon],
                    ['grouped', 'Grouped', Rows3Icon],
                    ['calendar', 'Calendar', CalendarDaysIcon],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={display === value ? 'default' : 'outline'}
                    aria-pressed={display === value}
                    onClick={() => setDisplay(value)}
                  >
                    <Icon data-icon="inline-start" aria-hidden />
                    {label}
                  </Button>
                ))}
              </div>
              {display === 'grouped' && (
                <FilterSelect
                  label="Group by"
                  value={groupBy}
                  onValueChange={(v) => setGroupBy(v as GroupBy)}
                  options={[
                    { value: 'status', label: 'Status' },
                    { value: 'assignee', label: 'Person' },
                    { value: 'priority', label: 'Priority' },
                  ]}
                />
              )}
            </div>
          </div>

          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search tasks"
            searchPlaceholder="Search by title, person or record"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={TASK_STATUSES.map((s) => ({
                value: s,
                label: statusLabel(s, scope.statusLabels) || STATUS_LABEL[s],
              }))}
            />
            <FilterSelect
              label="Priority"
              value={table.filters.priority}
              onValueChange={(v) => table.setFilter('priority', v)}
              allLabel="Any priority"
              options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
            />
            <FilterSelect
              label="Assigned to"
              value={table.filters.assignee}
              onValueChange={(v) => table.setFilter('assignee', v)}
              allLabel="Anyone"
              options={[
                { value: UNASSIGNED, label: 'Unassigned' },
                ...people.users
                  .filter((u) => scope.tasks.some((t) => t.assignedUserId === u.id))
                  .map((u) => ({ value: u.id, label: nameOf(u.id) })),
              ]}
            />
            <FilterSelect
              label="Area"
              value={table.filters.area}
              onValueChange={(v) => table.setFilter('area', v)}
              allLabel="Any area"
              options={MODULES.map((m) => ({ value: m, label: MODULE_LABEL[m] }))}
            />
            <FilterSelect
              label="Task type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="Any type"
              options={scope.types.map((t) => ({ value: t.id, label: t.name }))}
            />
          </FilterBar>

          {display === 'list' && (
            <>
              <DataTable
                rows={result.rows}
                columns={columns}
                getRowId={(t) => t.id}
                sort={table.sort}
                onSort={table.toggleSort}
                caption="Tasks"
                empty={
                  <EmptyResults
                    icon={SquareCheckBigIcon}
                    title={rows.length === 0 ? 'No tasks here' : 'No tasks match'}
                    description={
                      rows.length === 0
                        ? 'Nothing is in this view right now.'
                        : 'Nothing matches the search and filters. Try fewer filters.'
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
                noun="tasks"
                onPageChange={table.setPage}
              />
            </>
          )}
          {display === 'grouped' &&
            (table.filteredRows.length === 0 ? (
              <EmptyResults
                icon={SquareCheckBigIcon}
                title="No tasks match"
                description="Nothing is in this view with these filters."
                onReset={table.isFiltered ? table.reset : undefined}
              />
            ) : (
              <TaskGroups
                scope={scope}
                tasks={table.filteredRows}
                groupBy={groupBy}
                onOpen={(t) => setOpenId(t.id)}
                actions={menuFor}
              />
            ))}
          {display === 'calendar' && (
            <TaskCalendar scope={scope} tasks={table.filteredRows} onOpen={(t) => setOpenId(t.id)} />
          )}
        </>
      )}

      <TaskDetailDialog
        scope={scope}
        taskId={openId}
        onClose={() => setOpenId(null)}
        onEdit={(t) => setForm({ task: t })}
      />
      <TaskFormDialog
        scope={scope}
        task={form?.task ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      {completing && (
        <CompleteDialog
          scope={scope}
          task={completing}
          open
          onOpenChange={(o) => !o && setCompleting(null)}
        />
      )}
      {reassigning && (
        <ReassignDialog
          scope={scope}
          task={reassigning}
          open
          onOpenChange={(o) => !o && setReassigning(null)}
        />
      )}
    </div>
  )
}
