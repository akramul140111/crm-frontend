'use client'

import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  FilterIcon,
  GaugeIcon,
  HourglassIcon,
  ListOrderedIcon,
  MoonIcon,
  PencilIcon,
  PhoneCallIcon,
  PowerIcon,
  PowerOffIcon,
  ShuffleIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { type Column, DataTable } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { RoutingFlow } from '@/features/super-admin/platform-control/call-routing/routing-flow'
import { RuleFormDialog } from '@/features/super-admin/platform-control/call-routing/rule-form-dialog'
import {
  AFTER_HOURS_LABEL,
  OUTCOME_LABEL,
  STRATEGY_HELP,
  STRATEGY_LABEL,
  describeCondition,
  describeDays,
  destinationKindLabel,
  flowSteps,
  ruleStats,
} from '@/features/super-admin/platform-control/call-routing/routing'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { tenantName, userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import { routingEventsFor } from '@/mocks/platform-control/by-crm'
import {
  ROUTING_OUTCOMES,
  type RoutingEvent,
  type RoutingOutcome,
  type Weekday,
} from '@/mocks/platform-control/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { ruleStatusChanged, selectRoutingRules } from '@/redux/platform-control/call-routing-slice'

const WEEK: ReadonlyArray<{ day: Weekday; label: string }> = [
  { day: 'MON', label: 'Mon' },
  { day: 'TUE', label: 'Tue' },
  { day: 'WED', label: 'Wed' },
  { day: 'THU', label: 'Thu' },
  { day: 'FRI', label: 'Fri' },
  { day: 'SAT', label: 'Sat' },
  { day: 'SUN', label: 'Sun' },
]

const OUTCOME_TONE: Record<RoutingOutcome, StatusTone> = {
  ANSWERED: 'success',
  ESCALATED: 'warning',
  VOICEMAIL: 'neutral',
  ABANDONED: 'danger',
}
/** The colour of each outcome in the bar, from the theme. */
const OUTCOME_BAR: Record<RoutingOutcome, string> = {
  ANSWERED: 'bg-chart-5',
  ESCALATED: 'bg-sidebar-primary',
  VOICEMAIL: 'bg-muted-foreground',
  ABANDONED: 'bg-destructive',
}

const PAGE_SIZE = 5
type CallFilters = { outcome: string }
const INITIAL_FILTERS: CallFilters = { outcome: ALL }

/**
 * One call routing rule of one CRM on its own page: what it does for a call (the flow), when and how it applies, where
 * calls go and what happens when nobody answers, and what happened to the calls it routed. A rule can be edited or
 * switched on and off here. No telephony is connected: nothing places or routes a real call.
 */
export function RuleDetailPage({ crm, ruleId }: { crm: CrmModule; ruleId: string }) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const rules = useAppSelector((state) => selectRoutingRules(state, crm))
  const events = routingEventsFor(crm)
  const [editing, setEditing] = useState(false)
  const [toDeactivate, setToDeactivate] = useState(false)

  const rule = rules.find((r) => r.id === ruleId) ?? null
  const mine = useMemo(() => events.filter((e) => e.ruleId === ruleId), [events, ruleId])
  const stats = useMemo(() => ruleStats(events, ruleId), [events, ruleId])
  const table = useTableState({
    rows: mine,
    searchText: (e: RoutingEvent) => `${e.caller} ${userName(e.routedToUserId)}`,
    filterPredicates: { outcome: (e: RoutingEvent, v: string) => e.outcome === v },
    initialFilters: INITIAL_FILTERS,
    sortValues: {
      time: (e: RoutingEvent) => e.occurredAt,
      caller: (e: RoutingEvent) => e.caller,
      wait: (e: RoutingEvent) => e.waitSeconds,
      outcome: (e: RoutingEvent) => e.outcome,
    },
    initialSort: { columnId: 'time', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const listPath = crmPath(crm, '/super-admin/call-routing')
  const crmLabel = crmOption(crm).label
  const crumbs = (last: string) => [
    { label: 'Super Admin', href: crmPath(crm, '/super-admin/dashboard') },
    { label: 'Platform & Ecosystem Control' },
    { label: 'Call Routing', href: listPath },
    { label: last },
  ]

  if (!rule) {
    return (
      <div className="flex w-full flex-col gap-6" data-crm={crm}>
        <PageHeader
          title="Routing rule not found"
          description={`There is no routing rule with this ID in the ${crmLabel}. Rules of the other CRM are kept apart.`}
          crumbs={crumbs('Not found')}
          badge={<CrmBadge crm={crm} />}
        />
        <EmptyResults
          icon={PhoneCallIcon}
          title="No such rule"
          description="It may belong to the other CRM, or it may not exist."
        />
        <div>
          <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Call Routing
          </Link>
        </div>
      </div>
    )
  }

  const changeStatus = (status: 'ACTIVE' | 'INACTIVE') => {
    dispatch(
      ruleStatusChanged({
        crm,
        id: rule.id,
        status,
        updatedAt: new Date().toISOString(),
        updatedByUserId: actingUserId,
      }),
    )
    notify.success(
      status === 'ACTIVE' ? 'Rule activated' : 'Rule deactivated',
      `${rule.name} was changed in this session only.`,
    )
  }

  const active = rule.status === 'ACTIVE'
  const { result } = table
  const callColumns: Column<RoutingEvent>[] = [
    { id: 'time', header: 'When', sortable: true, cell: (e) => formatDateTime(e.occurredAt) },
    { id: 'caller', header: 'Caller', sortable: true, hideBelow: 'sm', cell: (e) => e.caller },
    {
      id: 'to',
      header: 'Routed to',
      hideBelow: 'md',
      cell: (e) => (e.routedToUserId ? userName(e.routedToUserId) : 'Not answered'),
    },
    {
      id: 'wait',
      header: 'Waited',
      sortable: true,
      className: 'tabular-nums',
      cell: (e) => `${e.waitSeconds} seconds`,
    },
    {
      id: 'outcome',
      header: 'Outcome',
      sortable: true,
      cell: (e) => <StatusBadge tone={OUTCOME_TONE[e.outcome]}>{OUTCOME_LABEL[e.outcome]}</StatusBadge>,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title={rule.name}
        description={rule.description}
        crumbs={crumbs(rule.name)}
        badge={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={active ? 'success' : 'neutral'}>{active ? 'Active' : 'Inactive'}</StatusBadge>
            <CrmBadge crm={crm} />
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to Call Routing
            </Link>
            {active ? (
              <Button variant="outline" onClick={() => setToDeactivate(true)}>
                <PowerOffIcon data-icon="inline-start" aria-hidden />
                Deactivate rule
              </Button>
            ) : (
              <Button variant="outline" onClick={() => changeStatus('ACTIVE')}>
                <PowerIcon data-icon="inline-start" aria-hidden />
                Activate rule
              </Button>
            )}
            <Button onClick={() => setEditing(true)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit rule
            </Button>
          </div>
        }
      />

      <StatGrid>
        <StatCard
          label="Priority"
          value={rule.priority}
          hint={
            rule.priority === 1
              ? 'Tried first'
              : `Tried after ${rule.priority - 1} other ${rule.priority === 2 ? 'rule' : 'rules'}`
          }
          icon={ListOrderedIcon}
        />
        <StatCard label="Calls routed" value={stats.total} hint="In the sample data" icon={PhoneCallIcon} />
        <StatCard
          label="Answered"
          value={`${stats.answeredPercent}%`}
          hint={`${stats.answered} of ${stats.total} calls`}
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Average wait"
          value={`${stats.averageWait} s`}
          hint={`Longest allowed: ${rule.maxWaitSeconds} s`}
          icon={HourglassIcon}
        />
      </StatGrid>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Routing flow</CardTitle>
            <CardDescription>What happens to a call that matches this rule, step by step.</CardDescription>
          </CardHeader>
          <CardContent>
            <RoutingFlow steps={flowSteps(rule)} />
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FilterIcon aria-hidden className="text-primary size-4" />
                Conditions
              </CardTitle>
              <CardDescription>A call must match all of these to use the rule.</CardDescription>
            </CardHeader>
            <CardContent>
              {rule.conditions.length === 0 ? (
                <Badge variant="secondary">Any call</Badge>
              ) : (
                <ul className="flex flex-wrap gap-2" aria-label="Conditions">
                  {rule.conditions.map((c) => (
                    <li key={`${c.field}-${c.operator}-${c.value}`}>
                      <Badge variant="outline" className="h-auto px-2.5 py-1 text-sm font-normal">
                        {describeCondition(c)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClockIcon aria-hidden className="text-primary size-4" />
                Business hours
              </CardTitle>
              <CardDescription>
                {describeDays(rule.businessHours.days)}, {rule.businessHours.start} to{' '}
                {rule.businessHours.end} ({rule.businessHours.timezone})
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <ul className="grid grid-cols-7 gap-1.5" aria-label="Days the rule applies">
                {WEEK.map(({ day, label }) => {
                  const on = rule.businessHours.days.includes(day)
                  return (
                    <li
                      key={day}
                      aria-label={`${label}: ${on ? 'open' : 'closed'}`}
                      className={
                        on
                          ? 'bg-primary text-primary-foreground grid h-9 place-items-center rounded-lg text-xs font-medium'
                          : 'bg-muted text-muted-foreground grid h-9 place-items-center rounded-lg text-xs'
                      }
                    >
                      {label}
                    </li>
                  )
                })}
              </ul>
              <p className="text-muted-foreground flex items-start gap-2 text-sm">
                <MoonIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                Outside these hours: {AFTER_HOURS_LABEL[rule.afterHoursAction].toLowerCase()}.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UsersIcon aria-hidden className="text-primary size-4" />
                Destination
              </CardTitle>
              <CardDescription>Where the calls go.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="bg-chart-5/20 text-chart-5 grid size-11 place-items-center rounded-xl"
                >
                  <UsersIcon className="size-5" />
                </span>
                <div className="flex flex-col">
                  <span className="font-medium">{rule.destination.label}</span>
                  <span className="text-muted-foreground text-sm">
                    {destinationKindLabel(rule.destination.kind)}
                  </span>
                </div>
              </div>
              <p className="text-sm">
                <strong className="font-medium">{STRATEGY_LABEL[rule.strategy]}.</strong>{' '}
                <span className="text-muted-foreground">{STRATEGY_HELP[rule.strategy]}</span>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GaugeIcon aria-hidden className="text-primary size-4" />
              Limits and escalation
            </CardTitle>
            <CardDescription>How long callers can wait, and who steps in.</CardDescription>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                { label: 'Queue limit', value: `${rule.queueLimit} callers` },
                { label: 'Longest wait', value: `${rule.maxWaitSeconds} seconds` },
                {
                  label: 'Escalate to',
                  value: rule.escalateToUserId ? (
                    <span className="flex items-center gap-1.5">
                      <ArrowUpRightIcon aria-hidden className="size-4" />
                      {userName(rule.escalateToUserId)}
                    </span>
                  ) : (
                    'Nobody'
                  ),
                },
                {
                  label: 'Escalate after',
                  value: rule.escalateToUserId ? `${rule.escalateAfterSeconds} seconds` : 'Not used',
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShuffleIcon aria-hidden className="text-primary size-4" />
              About this rule
            </CardTitle>
            <CardDescription>Who it is for and where it came from.</CardDescription>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                { label: 'Rule ID', value: <span className="font-mono text-xs">{rule.id}</span> },
                {
                  label: 'Applies to',
                  value: rule.tenantId ? tenantName(rule.tenantId) : 'Whole platform (default)',
                },
                { label: 'Last updated', value: formatDateTime(rule.updatedAt) },
                { label: 'Updated by', value: userName(rule.updatedByUserId) },
                { label: 'Taken from', value: rule.sourceRuleId ?? 'Created for this mock data' },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Calls routed by this rule</CardTitle>
          <CardDescription>
            How its calls ended, and each call. Sample data: no real call was placed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {stats.total > 0 && (
            <div className="flex flex-col gap-2">
              <div
                role="img"
                aria-label={`Outcomes: ${ROUTING_OUTCOMES.map((o) => `${OUTCOME_LABEL[o]} ${mine.filter((e) => e.outcome === o).length}`).join(', ')}`}
                className="flex h-3 w-full overflow-hidden rounded-full"
              >
                {ROUTING_OUTCOMES.map((o) => {
                  const n = mine.filter((e) => e.outcome === o).length
                  return n === 0 ? null : (
                    <span
                      key={o}
                      className={OUTCOME_BAR[o]}
                      style={{ width: `${(n / stats.total) * 100}%` }}
                    />
                  )
                })}
              </div>
              <ul
                className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-sm"
                aria-label="Outcome counts"
              >
                {ROUTING_OUTCOMES.map((o) => (
                  <li key={o} className="flex items-center gap-1.5">
                    <span aria-hidden className={`size-2.5 rounded-full ${OUTCOME_BAR[o]}`} />
                    {OUTCOME_LABEL[o]}: {mine.filter((e) => e.outcome === o).length}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search calls"
            searchPlaceholder="Search by caller or who took it"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Outcome"
              value={table.filters.outcome}
              onValueChange={(v) => table.setFilter('outcome', v)}
              allLabel="All outcomes"
              options={ROUTING_OUTCOMES.map((o) => ({ value: o, label: OUTCOME_LABEL[o] }))}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={callColumns}
            getRowId={(e) => e.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Calls routed by ${rule.name}`}
            empty={
              <EmptyResults
                icon={PhoneCallIcon}
                title={mine.length === 0 ? 'No calls yet' : 'No calls match'}
                description={
                  mine.length === 0
                    ? 'No call was routed by this rule recently.'
                    : 'Nothing matches the search and filter.'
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
            noun="calls"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <RuleFormDialog
        crm={crm}
        rule={editing ? rule : null}
        rules={rules}
        open={editing}
        onOpenChange={setEditing}
      />
      <ConfirmDialog
        open={toDeactivate}
        onOpenChange={setToDeactivate}
        title="Deactivate this rule?"
        description={
          <>
            {rule.name} will be skipped when a {crmLabel} call is routed, so those calls fall to the next
            matching rule or the default queue. Sample data: nothing is saved to a server.
          </>
        }
        confirmLabel="Deactivate rule"
        destructive
        onConfirm={() => changeStatus('INACTIVE')}
      />
    </div>
  )
}
