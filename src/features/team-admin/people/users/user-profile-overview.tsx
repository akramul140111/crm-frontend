import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  ListChecksIcon,
  MinusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, formatTime } from '@/features/super-admin/platform-control/shared/format'
import { usd } from '@/features/team-admin/people/users/format'
import type {
  AssignmentRow,
  ProfileKpi,
  Trend,
  UserProfile,
  AssignmentsScope,
} from '@/features/team-admin/people/users/user-profile-data'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

/** An arrow and a percentage against the 30 days before. Green when the move is the better one, red when it is not. */
function TrendLine({ trend }: { trend: Trend }) {
  const Icon = trend.direction === 'up' ? ArrowUpIcon : trend.direction === 'down' ? ArrowDownIcon : MinusIcon
  const tone =
    trend.good === null ? 'text-muted-foreground' : trend.good ? 'text-success' : 'text-destructive'
  const moved = trend.pct !== null && trend.pct !== 0
  // The arrow is for sighted readers, so the direction is also written for screen readers.
  const text = moved
    ? `${Math.abs(trend.pct ?? 0)}%`
    : trend.pct === null && trend.direction === 'up'
      ? 'New'
      : 'No change'
  return (
    <span className="flex items-center gap-1" data-slot="trend">
      <span className={cn('flex items-center gap-1 font-semibold', tone)}>
        <Icon className="size-3.5" aria-hidden />
        {moved && <span className="sr-only">{trend.direction === 'up' ? 'Up ' : 'Down '}</span>}
        {text}
      </span>
      <span>vs last 30 days</span>
    </span>
  )
}

function KpiHint({ kpi }: { kpi: ProfileKpi }) {
  return (
    <span className="flex flex-col gap-0.5">
      {kpi.trend && <TrendLine trend={kpi.trend} />}
      <span>{kpi.hint}</span>
    </span>
  )
}

const assignmentColumnsFor = (
  scope: AssignmentsScope,
  nameOf: (userId: string | null) => string,
): Column<AssignmentRow>[] => {
  const extra: Column<AssignmentRow>[] =
    scope === 'ASSIGNED'
      ? []
      : [
          { id: 'to', header: 'Went to', hideBelow: 'sm', cell: (row) => nameOf(row.toUserId) },
          {
            id: 'relation',
            header: 'Why listed',
            hideBelow: 'lg',
            className: 'text-muted-foreground',
            cell: (row) => row.relation,
          },
        ]
  return [
    { id: 'contact', header: 'Contact', cell: (row) => <span className="font-medium">{row.contact}</span> },
    ...extra,
    { id: 'type', header: 'Type', hideBelow: 'sm', cell: (row) => row.leadType },
    {
      id: 'value',
      header: 'Value',
      className: 'tabular-nums',
      cell: (row) => (row.value == null ? '—' : usd(row.value)),
    },
    { id: 'source', header: 'Source', hideBelow: 'md', cell: (row) => row.source },
    {
      id: 'method',
      header: 'Routed by',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (row) => row.method,
    },
    {
      id: 'date',
      header: 'Assignment date',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (row) => (
        <>
          <span className="hidden md:inline">
            {formatDate(row.assignedAt)} · {formatTime(row.assignedAt)}
          </span>
          <span className="md:hidden">{formatDate(row.assignedAt)}</span>
        </>
      ),
    },
  ]
}

function Mini({
  icon: Icon,
  label,
  value,
  hint,
  warn,
}: {
  icon: typeof ListChecksIcon
  label: string
  value: React.ReactNode
  hint: string
  warn?: boolean
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg',
          warn ? 'bg-warning/15 text-warning' : 'bg-primary/10 text-primary',
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-muted-foreground text-xs">{label}</span>
        <span className="text-xl leading-tight font-semibold tabular-nums">{value}</span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </div>
    </div>
  )
}

const ASSIGNMENT_TEXT: Record<AssignmentsScope, string> = {
  ASSIGNED: 'The newest leads routed to this person',
  HANDLED: 'No lead was routed to this person, so these are the newest leads they handed over or routed',
  LEADS: 'No lead was routed to this person, so these are the newest assignments on the leads they work on',
  ORGANIZATION: 'No lead was routed to this person, so these are the newest assignments of the organization',
}

/** The four headline numbers, the newest lead assignments, and what is on the person's plate. */
export function UserProfileOverview({
  profile,
  crm,
  nameOf,
}: {
  profile: UserProfile
  crm: CrmModule
  nameOf: (userId: string | null) => string
}) {
  const { kpis, assignments, assignmentsScope, workload, leads } = profile
  const assignmentColumns = useMemo(
    () => assignmentColumnsFor(assignmentsScope, nameOf),
    [assignmentsScope, nameOf],
  )
  const stuck = leads.filter((l) => l.isStuck).length
  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Key numbers">
        <StatGrid className="xl:grid-cols-2 2xl:grid-cols-4">
          {kpis.map((kpi) => (
            <StatCard
              key={kpi.id}
              label={kpi.label}
              value={kpi.value}
              hint={<KpiHint kpi={kpi} />}
              className="h-full"
            />
          ))}
        </StatGrid>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Recent lead assignments</CardTitle>
          <CardDescription>
            {ASSIGNMENT_TEXT[assignmentsScope]} in the {crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            rows={assignments}
            columns={assignmentColumns}
            getRowId={(row) => row.id}
            caption="Recent lead assignments"
            empty={
              <EmptyResults
                title="No lead assignments yet"
                description="The CRM has no assignment yet. Leads routed to this person will be listed here."
              />
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workload</CardTitle>
          <CardDescription>What is on this person’s plate right now.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-5 sm:grid-cols-2">
            <Mini
              icon={ListChecksIcon}
              label="Open tasks"
              value={workload.openTasks}
              hint={workload.overdueTasks > 0 ? `${workload.overdueTasks} overdue` : 'None overdue'}
              warn={workload.overdueTasks > 0}
            />
            <Mini
              icon={CalendarClockIcon}
              label="Appointments coming up"
              value={workload.upcomingAppointments}
              hint="Scheduled or confirmed"
            />
            <Mini
              icon={TriangleAlertIcon}
              label="Stuck leads"
              value={stuck}
              hint={stuck === 0 ? 'Every lead is moving' : 'Waiting too long in a stage'}
              warn={stuck > 0}
            />
            <Mini
              icon={CalendarDaysIcon}
              label="Days worked, last 30"
              value={workload.recordedDays === 0 ? '—' : `${workload.workedDays} of ${workload.recordedDays}`}
              hint={workload.recordedDays === 0 ? 'No attendance recorded' : 'Days with attendance recorded'}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
