'use client'

import { ClockIcon, DollarSignIcon, EyeIcon, PhoneOutgoingIcon, TrendingUpIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import {
  PERIOD_LABEL,
  goalProgress,
  percent,
  rangeOf,
  rollUp,
  teamPerformance,
  usd,
  type PerfRow,
  type PeriodKind,
} from '@/features/team-admin/reports/report-model'
import { ExportRowsButton, PeriodSelect, reportCrumbs } from '@/features/team-admin/reports/reports-ui'
import { useTenantReports, type TenantReports } from '@/features/team-admin/reports/use-tenant-reports'

const minutes = (n: number | null) =>
  n === null ? 'None' : n >= 60 ? `${Math.round((n / 60) * 10) / 10} h` : `${n} min`

const RateBar = ({ value }: { value: number | null }) =>
  value === null ? (
    <span className="text-muted-foreground">No leads</span>
  ) : (
    <span className="flex min-w-32 items-center gap-2">
      <Progress value={value} aria-label={`${value}% converted`} className="w-20" />
      <span className="tabular-nums">{percent(value)}</span>
    </span>
  )

/**
 * Team performance (documentation 7.3): how fast each person answers a new lead, how much they reach out, how many of their
 * leads convert and what they close. Activity and closed deals follow the period; leads and conversion are over all the
 * leads a person owns.
 */
export function TeamPerformancePage() {
  const data = useTenantReports()
  if (!data) return <ComingSoonSkeleton />
  return <PerformanceView data={data} />
}

function PerformanceView({ data }: { data: TenantReports }) {
  const { people } = data.leads
  const canExport = people.can('report:export')
  const [period, setPeriod] = useState<PeriodKind>('YTD')
  const [team, setTeam] = useState(ALL)
  const [viewing, setViewing] = useState<string | null>(null)

  const range = useMemo(() => rangeOf(period, data.today), [period, data.today])
  const users = useMemo(
    () => people.users.filter((u) => u.status === 'ACTIVE' && (team === ALL || u.primaryTeamId === team)),
    [people.users, team],
  )
  const rows = useMemo(
    () =>
      teamPerformance(
        users.map((u) => u.id),
        data.perfLeads,
        data.activities,
        data.deals,
        range,
      ).filter((r) => r.leads > 0 || r.outbound > 0),
    [users, data.perfLeads, data.activities, data.deals, range],
  )
  const total = rollUp(rows)
  const byTeam = useMemo(() => {
    const ids = [...new Set(users.map((u) => u.primaryTeamId ?? ''))]
    return ids
      .map((teamId) => {
        const mine = rows.filter(
          (r) => (people.users.find((u) => u.id === r.userId)?.primaryTeamId ?? '') === teamId,
        )
        return { teamId, members: mine.length, ...rollUp(mine) }
      })
      .filter((t) => t.members > 0)
  }, [users, rows, people.users])
  const maxOutbound = Math.max(1, ...rows.map((r) => r.outbound))
  const viewed = rows.find((r) => r.userId === viewing) ?? null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Team Performance"
        description={`How the people of ${people.tenantName} are doing: response time, outreach, conversion and what they close.`}
        crumbs={reportCrumbs(people, 'Team Performance')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canExport && (
            <ExportRowsButton
              people={people}
              what="Team performance"
              filename={`team-performance-${period.toLowerCase()}-${data.today}.csv`}
              columns={[
                { key: 'person', label: 'Person' },
                { key: 'leads', label: 'Leads', numeric: true },
                { key: 'converted', label: 'Converted', numeric: true },
                { key: 'conversion', label: 'Conversion (%)', numeric: true },
                { key: 'response', label: 'Avg first response (min)', numeric: true },
                { key: 'calls', label: 'Calls', numeric: true },
                { key: 'emails', label: 'Emails', numeric: true },
                { key: 'texts', label: 'Texts', numeric: true },
                { key: 'deals', label: 'Deals closed', numeric: true },
                { key: 'revenue', label: 'Revenue closed ($)', numeric: true },
              ]}
              rows={rows.map((r) => ({
                person: data.nameOf(r.userId),
                leads: r.leads,
                converted: r.converted,
                conversion: r.conversion,
                response: r.avgFirstResponse,
                calls: r.calls,
                emails: r.emails,
                texts: r.texts,
                deals: r.dealsClosed,
                revenue: r.revenueClosed,
              }))}
            />
          )
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <PeriodSelect value={period} onChange={setPeriod} />
        <FilterSelect
          label="Team"
          value={team}
          onValueChange={setTeam}
          allLabel="All teams"
          options={people.teams.map((t) => ({ value: t.id, label: t.name }))}
        />
        <p className="text-muted-foreground pb-2 text-sm">
          {PERIOD_LABEL[period]}: {range.from} to {range.to}
        </p>
      </div>

      <StatGrid>
        <StatCard
          label="Conversion"
          value={total.conversion === null ? 'None' : percent(total.conversion)}
          hint={`${total.converted} of ${total.leads} leads converted`}
          icon={TrendingUpIcon}
        />
        <StatCard
          label="First response"
          value={minutes(total.avgFirstResponse)}
          hint="Average time to answer a new lead"
          icon={ClockIcon}
        />
        <StatCard
          label="Outbound activity"
          value={total.outbound}
          hint={`${total.calls} calls, ${total.emails} emails, ${total.texts} texts`}
          icon={PhoneOutgoingIcon}
        />
        <StatCard
          label="Closed"
          value={usd(total.revenueClosed)}
          hint={`${total.dealsClosed} ${total.dealsClosed === 1 ? 'deal' : 'deals'} in the period`}
          icon={DollarSignIcon}
        />
      </StatGrid>

      <Tabs defaultValue="people" className="gap-6">
        <TabsList aria-label="Performance views">
          <TabsTrigger value="people">People</TabsTrigger>
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="people">
          <Card>
            <CardHeader>
              <CardTitle>People</CardTitle>
              <CardDescription>
                One row for each person with leads or outreach. Open a person to see their leads and their
                goal.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable<PerfRow>
                caption="Performance of each person"
                rows={rows}
                getKey={(r) => r.userId}
                empty="No one has leads or outreach in these choices."
                columns={[
                  {
                    header: 'Person',
                    cell: (r) => <span className="font-medium">{data.nameOf(r.userId)}</span>,
                  },
                  { header: 'Leads', cell: (r) => r.leads, className: 'tabular-nums' },
                  { header: 'Converted', cell: (r) => <RateBar value={r.conversion} /> },
                  {
                    header: 'First response',
                    cell: (r) => minutes(r.avgFirstResponse),
                    className: 'tabular-nums',
                  },
                  { header: 'Outbound', cell: (r) => r.outbound, className: 'tabular-nums' },
                  { header: 'Deals', cell: (r) => r.dealsClosed, className: 'tabular-nums' },
                  { header: 'Closed', cell: (r) => usd(r.revenueClosed), className: 'tabular-nums' },
                  {
                    header: 'Action',
                    cell: (r) => (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Open ${data.nameOf(r.userId)}`}
                        onClick={() => setViewing(r.userId)}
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

        <TabsContent value="teams">
          <Card>
            <CardHeader>
              <CardTitle>Teams</CardTitle>
              <CardDescription>The same figures added up for each team.</CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Performance of each team"
                rows={byTeam}
                getKey={(t) => t.teamId}
                empty="No team has leads or outreach in these choices."
                columns={[
                  {
                    header: 'Team',
                    cell: (t) => <span className="font-medium">{data.teamName(t.teamId)}</span>,
                  },
                  { header: 'People', cell: (t) => t.members, className: 'tabular-nums' },
                  { header: 'Leads', cell: (t) => t.leads, className: 'tabular-nums' },
                  { header: 'Converted', cell: (t) => <RateBar value={t.conversion} /> },
                  {
                    header: 'First response',
                    cell: (t) => minutes(t.avgFirstResponse),
                    className: 'tabular-nums',
                  },
                  { header: 'Outbound', cell: (t) => t.outbound, className: 'tabular-nums' },
                  { header: 'Closed', cell: (t) => usd(t.revenueClosed), className: 'tabular-nums' },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            <CardHeader>
              <CardTitle>Outreach activity</CardTitle>
              <CardDescription>
                Calls, emails and texts each person made in the period, and appointments set.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable<PerfRow>
                caption="Outreach of each person"
                rows={rows}
                getKey={(r) => r.userId}
                empty="No outreach in these choices."
                columns={[
                  {
                    header: 'Person',
                    cell: (r) => <span className="font-medium">{data.nameOf(r.userId)}</span>,
                  },
                  { header: 'Calls', cell: (r) => r.calls, className: 'tabular-nums' },
                  { header: 'Emails', cell: (r) => r.emails, className: 'tabular-nums' },
                  { header: 'Texts', cell: (r) => r.texts, className: 'tabular-nums' },
                  { header: 'Appointments', cell: (r) => r.appointments, className: 'tabular-nums' },
                  {
                    header: 'Share of the busiest',
                    cell: (r) => (
                      <span className="flex min-w-32 items-center gap-2">
                        <Progress
                          value={Math.round((r.outbound / maxOutbound) * 100)}
                          aria-label={`${r.outbound} outbound`}
                          className="w-20"
                        />
                        <span className="tabular-nums">{r.outbound}</span>
                      </span>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={viewed !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {viewed && <PersonDetail row={viewed} data={data} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PersonDetail({ row, data }: { row: PerfRow; data: TenantReports }) {
  const name = data.nameOf(row.userId)
  const leads = data.leads.leads.filter((l) => l.primaryAgentUserId === row.userId)
  const goal = data.goals.find(
    (g) =>
      g.scopeType === 'INDIVIDUAL' &&
      g.userId === row.userId &&
      g.period === 'YEARLY' &&
      g.periodStart.startsWith(data.today.slice(0, 4)),
  )
  const progress = goal ? goalProgress(goal, data.perfLeads, data.deals, data.probability, data.today) : null
  return (
    <>
      <DialogHeader>
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>
          {data.teamName(data.leads.people.users.find((u) => u.id === row.userId)?.primaryTeamId)}
        </DialogDescription>
      </DialogHeader>
      <FieldGrid
        items={[
          { label: 'Leads', value: row.leads },
          {
            label: 'Converted',
            value: row.conversion === null ? 'None' : `${row.converted} (${percent(row.conversion)})`,
          },
          { label: 'First response', value: minutes(row.avgFirstResponse) },
          {
            label: 'Outbound',
            value: `${row.outbound} (${row.calls} calls, ${row.emails} emails, ${row.texts} texts)`,
          },
          { label: 'Appointments', value: row.appointments },
          {
            label: 'Closed',
            value: `${usd(row.revenueClosed)} on ${row.dealsClosed} ${row.dealsClosed === 1 ? 'deal' : 'deals'}`,
          },
          {
            label: 'Goal this year',
            value: progress
              ? `${percent(progress.achievement)} of ${usd(progress.goal.revenueGoal)}, ${usd(progress.remaining)} to go`
              : 'No goal set',
          },
        ]}
      />
      <MiniTable
        caption={`Leads of ${name}`}
        rows={leads}
        getKey={(l) => l.id}
        empty="This person owns no leads."
        columns={[
          { header: 'Lead', cell: (l) => <span className="font-medium">{l.contactName}</span> },
          { header: 'Stage', cell: (l) => data.leads.stages.stageName(l.stageId) },
          { header: 'Status', cell: (l) => humanize(l.status) },
          {
            header: 'Worth',
            cell: (l) => (l.estimatedRevenue ? usd(l.estimatedRevenue) : '-'),
            className: 'tabular-nums',
          },
        ]}
      />
    </>
  )
}
