'use client'

import { CheckCircle2Icon, ClipboardListIcon, EyeIcon, ListChecksIcon, TimerIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ExportButton } from '@/components/admin/export-button'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import {
  MODULE_LABEL,
  dailyReport,
  dateOf,
  displayStatus,
  monthlyReport,
  weekStartOf,
  weeklyReport,
} from '@/features/team-admin/tasks/task-model'
import { taskCrumbs } from '@/features/team-admin/tasks/tasks-page'
import { useTenantTasks, type TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { escalations } from '@/mocks/modules/pipeline-workflow'
import { reportDefinitions, reportResults } from '@/mocks/modules/dashboard-reporting'

const ESCALATION_TONE: Record<string, StatusTone> = {
  OPEN: 'danger',
  ACKNOWLEDGED: 'warning',
  RESOLVED: 'success',
}

const rate = (done: number, total: number) => (total === 0 ? null : Math.round((done / total) * 100))
const RateBar = ({ value }: { value: number | null }) =>
  value === null ? (
    <span className="text-muted-foreground">None due</span>
  ) : (
    <span className="flex min-w-32 items-center gap-2">
      <Progress value={value} aria-label={`${value}% complete`} className="w-20" />
      <span className="tabular-nums">{value}%</span>
    </span>
  )

/**
 * The task reports of the organization ("8.2.4"): the daily, weekly and monthly reports, worked out from the tasks as they
 * are now so they follow every change, the escalations of overdue and stuck work, and the reports saved earlier. Each can be
 * exported.
 */
export function TaskReportsPage() {
  const scope = useTenantTasks()
  if (!scope) return <ComingSoonSkeleton />
  return <ReportsView scope={scope} />
}

function ReportsView({ scope }: { scope: TenantTasks }) {
  const { people, tasks, now, nameOf } = scope
  const canExport = people.can('report:export')
  const [date, setDate] = useState(dateOf(now))
  const [month, setMonth] = useState(dateOf(now).slice(0, 7))
  const [viewing, setViewing] = useState<string | null>(null)
  const userIds = useMemo(
    () => people.users.filter((u) => u.status === 'ACTIVE').map((u) => u.id),
    [people.users],
  )
  const week = weekStartOf(date)
  const daily = useMemo(() => dailyReport(tasks, date, userIds, now), [tasks, date, userIds, now])
  const weekly = useMemo(() => weeklyReport(tasks, week, userIds, now), [tasks, week, userIds, now])
  const monthly = useMemo(() => monthlyReport(tasks, month), [tasks, month])
  const mine = escalations.filter((e) => e.tenantId === people.tenantId)
  const escalatedTasks = tasks.filter((t) => t.status === 'ESCALATED')
  const saved = reportResults
    .filter((r) => r.tenantId === people.tenantId && /task/i.test(r.reportDefinitionId))
    .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
  const savedRow = saved.find((r) => r.id === viewing) ?? null

  const counted = tasks.filter((t) => t.status !== 'CANCELLED')
  const done = counted.filter((t) => t.status === 'COMPLETED').length
  const overdue = tasks.filter((t) => displayStatus(t, now) === 'OVERDUE').length

  const sum = <T,>(rows: readonly T[], pick: (r: T) => number) => rows.reduce((n, r) => n + pick(r), 0)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Task Reports"
        description={`How ${people.tenantName} is getting its work done: what is due, what is finished and what is late, by person and by area, day by day, week by week and month by month.`}
        crumbs={taskCrumbs(scope, 'Task Reports')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />
      <StatGrid>
        <StatCard label="Tasks" value={counted.length} hint="Not cancelled" icon={ClipboardListIcon} />
        <StatCard label="Completed" value={done} hint="Finished" icon={CheckCircle2Icon} />
        <StatCard
          label="Completion rate"
          value={rate(done, counted.length) === null ? 'None' : `${rate(done, counted.length)}%`}
          hint="Completed, of tasks not cancelled"
          icon={ListChecksIcon}
        />
        <StatCard
          label="Overdue now"
          value={overdue}
          hint="Open and past their due time"
          icon={TimerIcon}
          valueClassName={overdue > 0 ? 'text-destructive' : undefined}
        />
      </StatGrid>

      <Tabs defaultValue="daily" className="gap-6">
        <TabsList aria-label="Reports">
          <TabsTrigger value="daily">Daily</TabsTrigger>
          <TabsTrigger value="weekly">Weekly</TabsTrigger>
          <TabsTrigger value="monthly">Monthly completion</TabsTrigger>
          <TabsTrigger value="escalations">Escalations</TabsTrigger>
          <TabsTrigger value="saved">Saved reports</TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Daily task report</CardTitle>
              <CardDescription>
                For each person: what is due on the day, what they finished that day, and what was overdue by
                the end of it.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <Field className="w-44">
                  <FieldLabel htmlFor="report-date">Day</FieldLabel>
                  <Input
                    id="report-date"
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                  />
                </Field>
                {canExport && (
                  <ExportButton
                    rows={daily}
                    filename={`daily-task-report-${date}.csv`}
                    columns={[
                      { header: 'Person', value: (r) => nameOf(r.userId) },
                      { header: 'Due today', value: (r) => r.dueToday },
                      { header: 'Completed today', value: (r) => r.completedToday },
                      { header: 'Overdue', value: (r) => r.overdue },
                    ]}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Daily task report"
                rows={daily}
                getKey={(r) => r.userId}
                empty="No one to report on."
                columns={[
                  { header: 'Person', cell: (r) => <span className="font-medium">{nameOf(r.userId)}</span> },
                  { header: 'Due today', cell: (r) => r.dueToday, className: 'tabular-nums' },
                  { header: 'Completed today', cell: (r) => r.completedToday, className: 'tabular-nums' },
                  {
                    header: 'Overdue',
                    cell: (r) => (
                      <span className={r.overdue > 0 ? 'text-destructive font-medium' : undefined}>
                        {r.overdue}
                      </span>
                    ),
                    className: 'tabular-nums',
                  },
                ]}
              />
              <div className="text-muted-foreground mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <div>
                  Due today:{' '}
                  <span className="text-foreground font-medium tabular-nums">
                    {sum(daily, (r) => r.dueToday)}
                  </span>
                </div>
                <div>
                  Completed today:{' '}
                  <span className="text-foreground font-medium tabular-nums">
                    {sum(daily, (r) => r.completedToday)}
                  </span>
                </div>
                <div>
                  Overdue:{' '}
                  <span className="text-foreground font-medium tabular-nums">
                    {sum(daily, (r) => r.overdue)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="weekly" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Weekly task report</CardTitle>
              <CardDescription>
                For each person, the tasks due in the week from Monday {formatDate(`${week}T00:00:00Z`)}: how
                many are done, how many are late, and how much of the week they have finished.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <Field className="w-44">
                  <FieldLabel htmlFor="report-week">Any day of the week</FieldLabel>
                  <Input
                    id="report-week"
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                  />
                </Field>
                {canExport && (
                  <ExportButton
                    rows={weekly}
                    filename={`weekly-task-report-${week}.csv`}
                    columns={[
                      { header: 'Person', value: (r) => nameOf(r.userId) },
                      { header: 'Due', value: (r) => r.due },
                      { header: 'Completed', value: (r) => r.completed },
                      { header: 'Overdue', value: (r) => r.overdue },
                      {
                        header: 'Completion rate (%)',
                        value: (r) => (r.completionRate === null ? '' : Math.round(r.completionRate)),
                      },
                    ]}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Weekly task report"
                rows={weekly}
                getKey={(r) => r.userId}
                empty="No one to report on."
                columns={[
                  { header: 'Person', cell: (r) => <span className="font-medium">{nameOf(r.userId)}</span> },
                  { header: 'Due', cell: (r) => r.due, className: 'tabular-nums' },
                  { header: 'Completed', cell: (r) => r.completed, className: 'tabular-nums' },
                  {
                    header: 'Overdue',
                    cell: (r) => (
                      <span className={r.overdue > 0 ? 'text-destructive font-medium' : undefined}>
                        {r.overdue}
                      </span>
                    ),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Done',
                    cell: (r) => (
                      <RateBar value={r.completionRate === null ? null : Math.round(r.completionRate)} />
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Monthly task completion report</CardTitle>
              <CardDescription>
                For each area of the business, the tasks due in the month and how many are completed.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <Field className="w-44">
                  <FieldLabel htmlFor="report-month">Month</FieldLabel>
                  <Input
                    id="report-month"
                    type="month"
                    value={month}
                    onChange={(e) => e.target.value && setMonth(e.target.value)}
                  />
                </Field>
                {canExport && (
                  <ExportButton
                    rows={monthly}
                    filename={`monthly-task-completion-${month}.csv`}
                    columns={[
                      { header: 'Area', value: (r) => MODULE_LABEL[r.relatedModule] },
                      { header: 'Tasks', value: (r) => r.total },
                      { header: 'Completed', value: (r) => r.completed },
                      { header: 'Completion rate (%)', value: (r) => rate(r.completed, r.total) ?? '' },
                    ]}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Monthly task completion report"
                rows={monthly}
                getKey={(r) => r.relatedModule}
                empty="No tasks."
                columns={[
                  {
                    header: 'Area',
                    cell: (r) => <span className="font-medium">{MODULE_LABEL[r.relatedModule]}</span>,
                  },
                  { header: 'Tasks', cell: (r) => r.total, className: 'tabular-nums' },
                  { header: 'Completed', cell: (r) => r.completed, className: 'tabular-nums' },
                  { header: 'Done', cell: (r) => <RateBar value={rate(r.completed, r.total)} /> },
                ]}
              />
              <p className="text-muted-foreground mt-4 text-sm">
                {sum(monthly, (r) => r.completed)} of {sum(monthly, (r) => r.total)} tasks due in {month} are
                completed.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="escalations" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Escalations</CardTitle>
              <CardDescription>
                Overdue tasks, stuck files and missed deadlines the rules sent to a manager, and the tasks
                escalated by hand.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <MiniTable
                caption="Escalations"
                rows={mine}
                getKey={(e) => e.id}
                empty="Nothing has been escalated."
                columns={[
                  {
                    header: 'Reason',
                    cell: (e) => <span className="font-medium">{humanize(e.reason)}</span>,
                  },
                  { header: 'About', cell: (e) => `${humanize(e.entityType)} ${e.entityId}` },
                  {
                    header: 'Idle',
                    cell: (e) => `${e.idleDays} ${e.idleDays === 1 ? 'day' : 'days'}`,
                    className: 'tabular-nums',
                  },
                  { header: 'Sent to', cell: (e) => nameOf(e.escalatedToUserId) },
                  {
                    header: 'Status',
                    cell: (e) => (
                      <StatusBadge tone={ESCALATION_TONE[e.status] ?? 'neutral'}>
                        {humanize(e.status)}
                      </StatusBadge>
                    ),
                  },
                  { header: 'Triggered', cell: (e) => formatDateTime(e.triggeredAt) },
                  {
                    header: 'Acknowledged',
                    cell: (e) => (e.acknowledgedAt ? formatDateTime(e.acknowledgedAt) : 'Not yet'),
                  },
                  {
                    header: 'Resolved',
                    cell: (e) => (e.resolvedAt ? formatDateTime(e.resolvedAt) : 'Not yet'),
                  },
                ]}
              />
              <MiniTable
                caption="Tasks escalated by hand"
                rows={escalatedTasks}
                getKey={(t) => t.id}
                empty="No task is marked escalated."
                columns={[
                  { header: 'Task', cell: (t) => <span className="font-medium">{t.title}</span> },
                  { header: 'Assigned to', cell: (t) => nameOf(t.assignedUserId) },
                  { header: 'Due', cell: (t) => formatDate(t.dueAt) },
                  {
                    header: 'Escalated',
                    cell: (t) => (t.escalatedAt ? formatDateTime(t.escalatedAt) : 'Not set'),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="saved" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Saved reports</CardTitle>
              <CardDescription>
                Reports generated earlier, as they were on the day. Open one to see its rows.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Saved task reports"
                rows={saved}
                getKey={(r) => r.id}
                empty="No report has been saved."
                columns={[
                  {
                    header: 'Report',
                    cell: (r) => (
                      <span className="font-medium">
                        {reportDefinitions.find((d) => d.id === r.reportDefinitionId)?.name ??
                          r.reportDefinitionId}
                      </span>
                    ),
                  },
                  { header: 'For', cell: (r) => Object.values(r.parameters).join(', ') },
                  { header: 'Rows', cell: (r) => r.rowCount, className: 'tabular-nums' },
                  { header: 'Generated by', cell: (r) => nameOf(r.generatedByUserId) },
                  { header: 'Generated', cell: (r) => formatDateTime(r.generatedAt) },
                  {
                    header: 'Action',
                    cell: (r) => (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setViewing(r.id)}
                        aria-label={`Open report ${r.id}`}
                      >
                        <EyeIcon data-icon="inline-start" aria-hidden />
                        Open
                      </Button>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={savedRow !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {savedRow && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {reportDefinitions.find((d) => d.id === savedRow.reportDefinitionId)?.name}
                </DialogTitle>
                <DialogDescription>
                  {Object.entries(savedRow.parameters)
                    .map(([k, v]) => `${humanize(k)}: ${v}`)
                    .join(' · ')}{' '}
                  · generated {formatDateTime(savedRow.generatedAt)}
                </DialogDescription>
              </DialogHeader>
              <SavedRows
                rows={savedRow.rows as ReadonlyArray<Record<string, string | number>>}
                nameOf={nameOf}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** The rows of a saved report, with a column for each field and a person's id shown as their name. */
function SavedRows({
  rows,
  nameOf,
}: {
  rows: ReadonlyArray<Record<string, string | number>>
  nameOf: (id: string) => string
}) {
  const keys = rows[0] ? Object.keys(rows[0]) : []
  return (
    <MiniTable<Record<string, string | number>>
      caption="Saved report rows"
      rows={rows}
      getKey={(r) => JSON.stringify(r)}
      empty="This report has no rows."
      columns={keys.map((k) => ({
        header: humanize(k),
        cell: (r) => {
          const v = r[k]
          if (k === 'userId') return nameOf(String(v))
          if (k === 'relatedModule') return MODULE_LABEL[v as keyof typeof MODULE_LABEL] ?? String(v)
          return v
        },
      }))}
    />
  )
}
