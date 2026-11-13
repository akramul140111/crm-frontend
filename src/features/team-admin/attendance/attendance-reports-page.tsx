'use client'

import { CalendarCheck2Icon, ClockAlertIcon, EyeIcon, HourglassIcon, UserRoundXIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ExportButton } from '@/components/admin/export-button'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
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
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import {
  EXCEPTION_LABEL,
  EXCEPTION_TONE,
  STATUS_LABEL,
  addDays,
  attendanceSummary,
  exceptionRows,
  type ExceptionKind,
  type ExceptionRow,
  type SummaryRow,
} from '@/features/team-admin/attendance/attendance-model'
import { hrCrumbs } from '@/features/team-admin/attendance/attendance-page'
import type { AttendanceStatus } from '@/features/team-admin/attendance/attendance-types'
import {
  useTenantAttendance,
  type TenantAttendance,
} from '@/features/team-admin/attendance/use-tenant-attendance'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { reportDefinitions, reportResults } from '@/mocks/modules/dashboard-reporting'

/** Monday of the week before this one: the default start of a report, so it covers last week and this week so far. */
function lastWeekMonday(today: string): string {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay()
  return addDays(today, -((day + 6) % 7) - 7)
}

const RateBar = ({ value }: { value: number | null }) =>
  value === null ? (
    <span className="text-muted-foreground">None expected</span>
  ) : (
    <span className="flex min-w-32 items-center gap-2">
      <Progress value={value} aria-label={`${value}% attended`} className="w-20" />
      <span className="tabular-nums">{value}%</span>
    </span>
  )

/**
 * The attendance reports of the documentation (8.2.4): the summary of each person over a range, the exceptions that need a
 * look, and the reports saved earlier. Worked out from the records as they are now, so they follow every change; each can be
 * exported.
 */
export function AttendanceReportsPage() {
  const scope = useTenantAttendance()
  if (!scope) return <ComingSoonSkeleton />
  return <ReportsView scope={scope} />
}

function ReportsView({ scope }: { scope: TenantAttendance }) {
  const { people, today } = scope
  const canExport = people.can('attendance:export')
  const [from, setFrom] = useState(() => lastWeekMonday(today))
  const [to, setTo] = useState(today)
  const [team, setTeam] = useState(ALL)
  const [person, setPerson] = useState(ALL)
  const [kind, setKind] = useState(ALL)
  const [viewing, setViewing] = useState<string | null>(null)

  const userIds = useMemo(
    () =>
      scope.staff
        .filter((u) => (team === ALL || u.primaryTeamId === team) && (person === ALL || u.id === person))
        .map((u) => u.id),
    [scope.staff, team, person],
  )
  const summary = useMemo(
    () => attendanceSummary(userIds, from, to, scope.records, scope.leaves, scope.holidays, today),
    [userIds, from, to, scope.records, scope.leaves, scope.holidays, today],
  )
  const exceptions = useMemo(
    () => exceptionRows(userIds, from, to, scope.records, scope.leaves, scope.holidays, today),
    [userIds, from, to, scope.records, scope.leaves, scope.holidays, today],
  )
  const shown = kind === ALL ? exceptions : exceptions.filter((e) => e.kind === kind)

  const sum = (pick: (r: SummaryRow) => number) => summary.reduce((n, r) => n + pick(r), 0)
  const expected = sum((r) => r.workdays)
  const attended = sum((r) => r.present + r.late + r.halfDays + r.remote)
  const finished = summary.filter((r) => r.averageHours !== null)
  const averageHours =
    finished.length === 0
      ? null
      : Math.round((finished.reduce((n, r) => n + (r.averageHours ?? 0), 0) / finished.length) * 100) / 100

  const saved = reportResults
    .filter(
      (r) =>
        /attendance/i.test(r.reportDefinitionId) && (r.tenantId === people.tenantId || r.tenantId === null),
    )
    .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
  /** The rows of a saved report that belong to this organization: a platform-wide report carries every organization's. */
  const rowsOf = (r: (typeof saved)[number]) =>
    (r.rows as ReadonlyArray<Record<string, string | number>>).filter(
      (row) => r.tenantId !== null || row.tenantId === people.tenantId,
    )
  const savedRow = saved.find((r) => r.id === viewing) ?? null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Attendance Reports"
        description={`How attendance looks at ${people.tenantName}: who came, who was late, who was away and how long people worked, and the days that need a look.`}
        crumbs={hrCrumbs(scope, 'Attendance Reports')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-44">
          <FieldLabel htmlFor="report-from">From</FieldLabel>
          <Input
            id="report-from"
            type="date"
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        </Field>
        <Field className="w-44">
          <FieldLabel htmlFor="report-to">To</FieldLabel>
          <Input
            id="report-to"
            type="date"
            value={to}
            onChange={(e) => e.target.value && setTo(e.target.value)}
          />
        </Field>
        <FilterSelect
          label="Team"
          value={team}
          onValueChange={setTeam}
          allLabel="All teams"
          options={people.teams.map((t) => ({ value: t.id, label: t.name }))}
        />
        <FilterSelect
          label="Person"
          value={person}
          onValueChange={setPerson}
          allLabel="Everyone"
          options={scope.staff.map((u) => ({ value: u.id, label: scope.nameOf(u.id) }))}
        />
      </div>
      {to < from && (
        <p role="alert" className="text-destructive text-sm">
          The last day is before the first. Choose a range that runs forward.
        </p>
      )}

      <StatGrid>
        <StatCard
          label="Attendance rate"
          value={expected === 0 ? 'None' : `${Math.round((attended / expected) * 100)}%`}
          hint="Days came, of days expected"
          icon={CalendarCheck2Icon}
        />
        <StatCard
          label="Late arrivals"
          value={sum((r) => r.late)}
          hint="Checked in after the first ten minutes"
          icon={ClockAlertIcon}
        />
        <StatCard
          label="Absences"
          value={sum((r) => r.absent)}
          hint="Absent, or no record"
          icon={UserRoundXIcon}
          valueClassName={sum((r) => r.absent) > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Average day"
          value={averageHours === null ? 'None' : `${averageHours} h`}
          hint="Hours worked on finished days"
          icon={HourglassIcon}
        />
      </StatGrid>

      <Tabs defaultValue="summary" className="gap-6">
        <TabsList aria-label="Reports">
          <TabsTrigger value="summary">Summary</TabsTrigger>
          <TabsTrigger value="exceptions">
            Exceptions
            <span className="text-muted-foreground ml-1.5 text-xs tabular-nums">{exceptions.length}</span>
          </TabsTrigger>
          <TabsTrigger value="saved">Saved reports</TabsTrigger>
        </TabsList>

        <TabsContent value="summary">
          <Card>
            <CardHeader>
              <CardTitle>Attendance summary</CardTitle>
              <CardDescription>
                For each person: the days at work, late, on leave and absent, and the hours worked. Weekends,
                holidays and days of leave are not expected days.
              </CardDescription>
              {canExport && (
                <div className="pt-2">
                  <ExportButton
                    rows={summary}
                    filename={`attendance-summary-${from}-to-${to}.csv`}
                    columns={[
                      { header: 'Person', value: (r: SummaryRow) => scope.nameOf(r.userId) },
                      { header: 'Expected days', value: (r: SummaryRow) => r.workdays },
                      { header: 'On time', value: (r: SummaryRow) => r.present },
                      { header: 'Late', value: (r: SummaryRow) => r.late },
                      { header: 'Half days', value: (r: SummaryRow) => r.halfDays },
                      { header: 'Remote', value: (r: SummaryRow) => r.remote },
                      { header: 'Leave', value: (r: SummaryRow) => r.leave },
                      { header: 'Holidays', value: (r: SummaryRow) => r.holidays },
                      { header: 'Absent', value: (r: SummaryRow) => r.absent },
                      { header: 'Hours', value: (r: SummaryRow) => r.hours },
                      { header: 'Attendance rate (%)', value: (r: SummaryRow) => r.rate ?? '' },
                    ]}
                  />
                </div>
              )}
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Attendance summary"
                rows={summary}
                getKey={(r) => r.userId}
                empty="No one to report on."
                columns={[
                  {
                    header: 'Person',
                    cell: (r) => <span className="font-medium">{scope.nameOf(r.userId)}</span>,
                  },
                  { header: 'Expected', cell: (r) => r.workdays, className: 'tabular-nums' },
                  { header: 'On time', cell: (r) => r.present, className: 'tabular-nums' },
                  { header: 'Late', cell: (r) => r.late, className: 'tabular-nums' },
                  { header: 'Remote', cell: (r) => r.remote, className: 'tabular-nums' },
                  { header: 'Leave', cell: (r) => r.leave, className: 'tabular-nums' },
                  {
                    header: 'Absent',
                    cell: (r) => (
                      <span className={r.absent > 0 ? 'text-destructive font-medium' : undefined}>
                        {r.absent}
                      </span>
                    ),
                    className: 'tabular-nums',
                  },
                  { header: 'Hours', cell: (r) => r.hours, className: 'tabular-nums' },
                  { header: 'Came', cell: (r) => <RateBar value={r.rate} /> },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="exceptions">
          <Card>
            <CardHeader>
              <CardTitle>Attendance exceptions</CardTitle>
              <CardDescription>
                The days that need a look: late arrivals, absences, half days, corrections still waiting, days
                never checked out of, and working days with no record.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <FilterSelect
                  label="Kind"
                  value={kind}
                  onValueChange={setKind}
                  allLabel="All kinds"
                  options={(Object.keys(EXCEPTION_LABEL) as ExceptionKind[]).map((k) => ({
                    value: k,
                    label: EXCEPTION_LABEL[k],
                  }))}
                />
                {canExport && (
                  <ExportButton
                    rows={shown}
                    filename={`attendance-exceptions-${from}-to-${to}.csv`}
                    columns={[
                      { header: 'Day', value: (r: ExceptionRow) => r.date },
                      { header: 'Person', value: (r: ExceptionRow) => scope.nameOf(r.userId) },
                      { header: 'Exception', value: (r: ExceptionRow) => EXCEPTION_LABEL[r.kind] },
                      { header: 'Detail', value: (r: ExceptionRow) => r.detail },
                    ]}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Attendance exceptions"
                rows={shown}
                getKey={(r) => r.key}
                empty="Nothing needs a look in these days."
                columns={[
                  { header: 'Day', cell: (r) => r.date, className: 'tabular-nums whitespace-nowrap' },
                  {
                    header: 'Person',
                    cell: (r) => <span className="font-medium">{scope.nameOf(r.userId)}</span>,
                  },
                  {
                    header: 'Exception',
                    cell: (r) => (
                      <StatusBadge tone={EXCEPTION_TONE[r.kind]}>{EXCEPTION_LABEL[r.kind]}</StatusBadge>
                    ),
                  },
                  { header: 'Detail', cell: (r) => r.detail, className: 'text-muted-foreground' },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="saved">
          <Card>
            <CardHeader>
              <CardTitle>Saved reports</CardTitle>
              <CardDescription>
                Reports generated earlier, as they were on the day. Open one to see its rows.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Saved attendance reports"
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
                  { header: 'For', cell: (r) => Object.values(r.parameters).join(' to ') },
                  { header: 'Rows', cell: (r) => rowsOf(r).length, className: 'tabular-nums' },
                  { header: 'Generated by', cell: (r) => scope.nameOf(r.generatedByUserId) },
                  { header: 'Generated', cell: (r) => formatDateTime(r.generatedAt) },
                  {
                    header: 'Action',
                    cell: (r) => (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Open report ${r.id}`}
                        onClick={() => setViewing(r.id)}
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
              <SavedRows rows={rowsOf(savedRow)} nameOf={scope.nameOf} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** "Days present" from "daysPresent", and "Person" for a person's id. */
const columnTitle = (key: string) =>
  key === 'userId'
    ? 'Person'
    : key
        .replace(/([A-Z])/g, ' $1')
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase())

/** The rows of a saved report, with a column for each field, a person's id shown as their name and a status in words. */
function SavedRows({
  rows,
  nameOf,
}: {
  rows: ReadonlyArray<Record<string, string | number>>
  nameOf: (id: string) => string
}) {
  const keys = (rows[0] ? Object.keys(rows[0]) : []).filter(
    (k) => k !== 'tenantId' && k !== 'attendanceRecordId',
  )
  return (
    <MiniTable<Record<string, string | number>>
      caption="Saved report rows"
      rows={rows}
      getKey={(r) => JSON.stringify(r)}
      empty="This report has no rows."
      columns={keys.map((k) => ({
        header: columnTitle(k),
        cell: (r) => {
          const v = r[k]
          if (k === 'userId') return nameOf(String(v))
          if (k === 'status') return STATUS_LABEL[v as AttendanceStatus] ?? humanize(String(v))
          return v
        },
      }))}
    />
  )
}
