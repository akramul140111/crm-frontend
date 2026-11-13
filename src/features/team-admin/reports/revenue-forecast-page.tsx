'use client'

import {
  CircleDollarSignIcon,
  LineChartIcon,
  PencilIcon,
  PlusIcon,
  TargetIcon,
  Trash2Icon,
  TrendingUpIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { GoalDialog } from '@/features/team-admin/reports/goal-dialog'
import {
  PERIOD_WORD,
  commissionByPerson,
  commissionTotals,
  goalProgress,
  isCurrent,
  percent,
  stageForecast,
  teamPerformance,
  usd,
  usd2,
  type GoalProgress,
} from '@/features/team-admin/reports/report-model'
import { ExportRowsButton, reportCrumbs, yearsFrom } from '@/features/team-admin/reports/reports-ui'
import { useTenantReports, type TenantReports } from '@/features/team-admin/reports/use-tenant-reports'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Field, FieldLabel } from '@/components/ui/field'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import {
  goalDeleted,
  goalSaved,
  type GoalFields,
  type ProductionGoal,
} from '@/redux/team-admin/reports-slice'

const Bar = ({ value, label }: { value: number; label: string }) => (
  <span className="flex min-w-32 items-center gap-2">
    <Progress value={Math.min(100, value)} aria-label={label} className="w-20" />
    <span className="tabular-nums">{percent(value)}</span>
  </span>
)

/**
 * Revenue and forecast (documentation 7.4 and 7.3): what has closed against each goal, what the open pipeline is expected to
 * add (each lead weighted by the chance to close of its stage), the forecast by stage, and the commission behind it. Goals are
 * set for the company, a team or a person; changing one is written in the audit log.
 */
export function RevenueForecastPage() {
  const data = useTenantReports()
  if (!data) return <ComingSoonSkeleton />
  return <ForecastView data={data} />
}

function ForecastView({ data }: { data: TenantReports }) {
  const { people } = data.leads
  const dispatch = useAppDispatch()
  const canEdit = people.can('team:update')
  const canExport = people.can('report:export')
  const [dialog, setDialog] = useState<{ goal: ProductionGoal | null } | null>(null)
  const [removing, setRemoving] = useState<ProductionGoal | null>(null)
  const [year, setYear] = useState(data.today.slice(0, 4))

  const goals = useMemo(
    () =>
      data.goals
        .map((g) => goalProgress(g, data.perfLeads, data.deals, data.probability, data.today))
        .sort(
          (a, b) =>
            Number(isCurrent(b.goal, data.today)) - Number(isCurrent(a.goal, data.today)) ||
            b.goal.periodStart.localeCompare(a.goal.periodStart) ||
            a.goal.scopeType.localeCompare(b.goal.scopeType),
        ),
    [data],
  )
  const company = goals.find(
    (g) => g.goal.scopeType === 'COMPANY' && g.goal.period === 'YEARLY' && isCurrent(g.goal, data.today),
  )
  const stages = useMemo(
    () => stageForecast(data.perfLeads, data.deals, data.stages, data.probability),
    [data],
  )
  const weighted = stages.reduce((n, s) => n + s.weighted, 0)
  const pipelineRevenue = stages.reduce((n, s) => n + s.revenue, 0)

  const yearCommissions = data.commissions.filter((c) => c.period.startsWith(year))
  const byPerson = commissionByPerson(yearCommissions)
  const production = useMemo(
    () =>
      teamPerformance(
        people.users.map((u) => u.id),
        data.perfLeads,
        data.activities,
        data.deals,
        { from: `${year}-01-01`, to: `${year}-12-31` },
      ),
    [people.users, data, year],
  )
  const totals = commissionTotals(yearCommissions)

  const scopeLabel = (g: ProductionGoal) =>
    g.scopeType === 'COMPANY'
      ? 'Company'
      : g.scopeType === 'TEAM'
        ? data.teamName(g.teamId)
        : data.nameOf(g.userId)
  const periodLabel = (g: ProductionGoal) =>
    g.period === 'YEARLY' ? `Year ${g.periodStart.slice(0, 4)}` : g.periodStart.slice(0, 7)

  const save = (id: string | null, fields: GoalFields) => {
    dispatch(
      goalSaved({
        id,
        tenantId: people.tenantId,
        fields,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    setDialog(null)
    notify.success(id ? 'Goal changed' : 'Goal set', 'The change is written in the audit log.')
  }
  const remove = (g: ProductionGoal) => {
    dispatch(
      goalDeleted({
        id: g.id,
        tenantId: people.tenantId,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Goal removed', 'The removal is written in the audit log.')
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Revenue & Forecast"
        description={`How ${people.tenantName} is doing against its goals, and what the pipeline is expected to add.`}
        crumbs={reportCrumbs(people, 'Revenue & Forecast')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canEdit && (
            <Button onClick={() => setDialog({ goal: null })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Set a goal
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Closed"
          value={company ? usd(company.projection.closedRevenue) : '-'}
          hint={
            company
              ? `${company.projection.closedUnits} deals, ${PERIOD_WORD.YEARLY.toLowerCase()}`
              : 'No company goal this year'
          }
          icon={CircleDollarSignIcon}
        />
        <StatCard
          label="Projected"
          value={company ? usd(company.projection.projectedRevenue) : usd(weighted)}
          hint={`${stages.reduce((n, s) => n + s.leads, 0)} open leads, weighted by stage`}
          icon={LineChartIcon}
        />
        <StatCard
          label="Goal reached"
          value={company ? percent(company.achievement) : 'None set'}
          hint={company ? `of ${usd(company.goal.revenueGoal)}` : 'Set a company goal'}
          icon={TargetIcon}
        />
        <StatCard
          label="To go"
          value={company ? usd(company.remaining) : '-'}
          hint={company ? `${company.unitsRemaining} deals to reach the goal` : undefined}
          icon={TrendingUpIcon}
        />
      </StatGrid>

      <Tabs defaultValue="goals" className="gap-6">
        <TabsList aria-label="Revenue views">
          <TabsTrigger value="goals">Goals</TabsTrigger>
          <TabsTrigger value="forecast">Pipeline forecast</TabsTrigger>
          <TabsTrigger value="commission">Commission</TabsTrigger>
        </TabsList>

        <TabsContent value="goals">
          <Card>
            <CardHeader>
              <CardTitle>Production goals</CardTitle>
              <CardDescription>
                Closed is the value of the deals that closed in the goal’s period. Projected adds what the
                open leads are expected to bring, each weighted by its stage’s chance to close, and leaves out
                what has closed.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable<GoalProgress>
                caption="Production goals"
                rows={goals}
                getKey={(g) => g.goal.id}
                empty="No goal has been set."
                columns={[
                  { header: 'For', cell: (g) => <span className="font-medium">{scopeLabel(g.goal)}</span> },
                  {
                    header: 'Period',
                    cell: (g) => (
                      <span className="whitespace-nowrap">
                        {periodLabel(g.goal)}
                        {!isCurrent(g.goal, data.today) && (
                          <span className="text-muted-foreground ml-1.5 text-xs">past</span>
                        )}
                      </span>
                    ),
                  },
                  { header: 'Goal', cell: (g) => usd(g.goal.revenueGoal), className: 'tabular-nums' },
                  {
                    header: 'Closed',
                    cell: (g) => usd(g.projection.closedRevenue),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Projected',
                    cell: (g) => usd(g.projection.projectedRevenue),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Reached',
                    cell: (g) => <Bar value={g.achievement} label={`${g.achievement}% of the goal`} />,
                  },
                  {
                    header: 'Units',
                    cell: (g) => `${g.projection.closedUnits} of ${g.goal.unitsGoal}`,
                    className: 'tabular-nums whitespace-nowrap',
                  },
                  { header: 'To go', cell: (g) => usd(g.remaining), className: 'tabular-nums' },
                  ...(canEdit
                    ? [
                        {
                          header: 'Action',
                          cell: (g: GoalProgress) => (
                            <RowActionsMenu
                              label={`${scopeLabel(g.goal)} ${periodLabel(g.goal)}`}
                              actions={[
                                {
                                  label: 'Change goal',
                                  icon: PencilIcon,
                                  onSelect: () => setDialog({ goal: g.goal }),
                                },
                                {
                                  label: 'Remove goal',
                                  icon: Trash2Icon,
                                  destructive: true,
                                  separated: true,
                                  onSelect: () => setRemoving(g.goal),
                                },
                              ]}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="forecast">
          <Card>
            <CardHeader>
              <CardTitle>Forecast by stage</CardTitle>
              <CardDescription>
                The open leads in each stage, what they are worth and what they are expected to close (
                {usd(weighted)} of {usd(pipelineRevenue)}). Lost and merged leads and leads with a finished
                loan or sale are left out.
              </CardDescription>
              {canExport && (
                <div className="pt-2">
                  <ExportRowsButton
                    people={people}
                    what="Pipeline forecast"
                    filename={`pipeline-forecast-${data.today}.csv`}
                    columns={[
                      { key: 'stage', label: 'Stage' },
                      { key: 'chance', label: 'Chance to close (%)', numeric: true },
                      { key: 'leads', label: 'Leads', numeric: true },
                      { key: 'worth', label: 'Worth ($)', numeric: true },
                      { key: 'expected', label: 'Expected ($)', numeric: true },
                    ]}
                    rows={stages.map((s) => ({
                      stage: s.name,
                      chance: s.probability,
                      leads: s.leads,
                      worth: s.revenue,
                      expected: s.weighted,
                    }))}
                  />
                </div>
              )}
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Forecast by stage"
                rows={stages}
                getKey={(s) => s.stageId}
                empty="No open lead is in a stage."
                columns={[
                  {
                    header: 'Stage',
                    cell: (s) => (
                      <span className="font-medium">
                        {s.name}
                        <span className="text-muted-foreground ml-1.5 text-xs font-normal">
                          {data.stages.find((x) => x.id === s.stageId)?.pipelineName}
                        </span>
                      </span>
                    ),
                  },
                  { header: 'Chance to close', cell: (s) => `${s.probability}%`, className: 'tabular-nums' },
                  { header: 'Leads', cell: (s) => s.leads, className: 'tabular-nums' },
                  { header: 'Worth', cell: (s) => usd(s.revenue), className: 'tabular-nums' },
                  { header: 'Expected', cell: (s) => usd2(s.weighted), className: 'tabular-nums' },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="commission">
          <Card>
            <CardHeader>
              <CardTitle>Commission &amp; production</CardTitle>
              <CardDescription>
                What each person closed and the commission paid and still projected, for a year. Paid out to
                partners is on the last line.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <Field className="w-36">
                  <FieldLabel htmlFor="commission-year">Year</FieldLabel>
                  <NativeSelect
                    id="commission-year"
                    className="w-full"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  >
                    {yearsFrom(data.today).map((y) => (
                      <NativeSelectOption key={y} value={y}>
                        {y}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                {canExport && (
                  <ExportRowsButton
                    people={people}
                    what="Commission and production"
                    filename={`commission-${year}.csv`}
                    columns={[
                      { key: 'person', label: 'Person' },
                      { key: 'deals', label: 'Deals closed', numeric: true },
                      { key: 'production', label: 'Production ($)', numeric: true },
                      { key: 'paid', label: 'Paid ($)', numeric: true },
                      { key: 'projected', label: 'Projected ($)', numeric: true },
                    ]}
                    rows={byPerson.map((c) => {
                      const p = production.find((x) => x.userId === c.userId)
                      return {
                        person: data.nameOf(c.userId),
                        deals: p?.dealsClosed ?? 0,
                        production: p?.revenueClosed ?? 0,
                        paid: c.paid,
                        projected: c.projected,
                      }
                    })}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Commission and production"
                rows={byPerson}
                getKey={(c) => c.userId}
                empty="No commission in this year."
                columns={[
                  {
                    header: 'Person',
                    cell: (c) => <span className="font-medium">{data.nameOf(c.userId)}</span>,
                  },
                  {
                    header: 'Deals closed',
                    cell: (c) => production.find((x) => x.userId === c.userId)?.dealsClosed ?? 0,
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Production',
                    cell: (c) => usd(production.find((x) => x.userId === c.userId)?.revenueClosed ?? 0),
                    className: 'tabular-nums',
                  },
                  { header: 'Paid', cell: (c) => usd2(c.paid), className: 'tabular-nums' },
                  { header: 'Projected', cell: (c) => usd2(c.projected), className: 'tabular-nums' },
                  { header: 'Total', cell: (c) => usd2(c.total), className: 'tabular-nums font-medium' },
                ]}
              />
              <p className="text-muted-foreground mt-3 text-sm">
                All commission in {year}: {usd2(totals.paid)} paid, {usd2(totals.projected)} projected
                {totals.earned > 0 ? `, ${usd2(totals.earned)} earned` : ''}. Partners:{' '}
                {usd2(commissionTotals(yearCommissions.filter((c) => c.userId === null)).total)}.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <GoalDialog
        open={dialog !== null}
        goal={dialog?.goal ?? null}
        options={{
          teams: people.teams.map((t) => ({ id: t.id, name: t.name })),
          people: people.users
            .filter((u) => u.status === 'ACTIVE')
            .map((u) => ({ id: u.id, name: data.nameOf(u.id) })),
          goals: data.goals,
          today: data.today,
        }}
        onClose={() => setDialog(null)}
        onSave={save}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this goal?"
        description={
          removing
            ? `The ${periodLabel(removing)} goal for ${scopeLabel(removing)} is removed. The removal stays in the audit log.`
            : ''
        }
        confirmLabel="Remove goal"
        destructive
        onConfirm={() => removing && remove(removing)}
      />
    </div>
  )
}
