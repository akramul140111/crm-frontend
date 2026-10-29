'use client'

import {
  CalendarClockIcon,
  CircleCheckIcon,
  CircleXIcon,
  EyeIcon,
  HistoryIcon,
  ListChecksIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  RefreshCwIcon,
  TimerIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  describeSchedule,
  executionsOf,
  summarizeAutomation,
} from '@/features/super-admin/commercial/billing-automation/automation'
import { RuleFormDialog } from '@/features/super-admin/commercial/billing-automation/rule-form-dialog'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DATE_RANGE_OPTIONS, inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { planName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import {
  MOCK_NOW,
  formatAgo,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { RULE_TYPES, type BillingExecution, type BillingRule } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  billingRuleRunNow,
  billingRuleStatusChanged,
  selectBillingExecutions,
  selectBillingRules,
  selectPlans,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 8

type RuleFilters = { status: string; type: string; lastRun: string }
const RULE_FILTERS: RuleFilters = { status: ALL, type: ALL, lastRun: ALL }
type ExecutionFilters = { status: string; rule: string; range: string }
const EXECUTION_FILTERS: ExecutionFilters = { status: ALL, rule: ALL, range: ALL }

/**
 * Billing automation rules of one CRM, and the history of their runs. "Run now" only adds a simulated entry
 * to the history of this tab: no invoice is made and no payment is taken.
 */
export function BillingAutomationPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const rules = useAppSelector((state) => selectBillingRules(state, crm))
  const executions = useAppSelector((state) => selectBillingExecutions(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<BillingRule | null>(null)
  const [creating, setCreating] = useState(false)
  const [toPause, setToPause] = useState<BillingRule | null>(null)
  const [toRun, setToRun] = useState<BillingRule | null>(null)

  const summary = useMemo(() => summarizeAutomation(rules, executions), [rules, executions])
  const ruleName = (id: string) => rules.find((r) => r.id === id)?.name ?? id

  const ruleTable = useTableState({
    rows: rules,
    searchText: (r: BillingRule) => `${r.name} ${humanize(r.type)} ${r.trigger}`,
    filterPredicates: {
      status: (r: BillingRule, v: string) => r.status === v,
      type: (r: BillingRule, v: string) => r.type === v,
      lastRun: (r: BillingRule, v: string) => inDateRange(r.lastRunAt, v),
    },
    initialFilters: RULE_FILTERS,
    sortValues: {
      name: (r: BillingRule) => r.name,
      type: (r: BillingRule) => r.type,
      next: (r: BillingRule) => r.nextRunAt ?? '9999',
      last: (r: BillingRule) => r.lastRunAt ?? '',
      status: (r: BillingRule) => r.status,
    },
    initialSort: { columnId: 'next', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const executionTable = useTableState({
    rows: executions,
    searchText: (e: BillingExecution) => `${e.id} ${ruleName(e.ruleId)} ${e.message}`,
    filterPredicates: {
      status: (e: BillingExecution, v: string) => e.status === v,
      rule: (e: BillingExecution, v: string) => e.ruleId === v,
      range: (e: BillingExecution, v: string) => inDateRange(e.startedAt, v),
    },
    initialFilters: EXECUTION_FILTERS,
    sortValues: {
      started: (e: BillingExecution) => e.startedAt,
      rule: (e: BillingExecution) => ruleName(e.ruleId),
      status: (e: BillingExecution) => e.status,
      items: (e: BillingExecution) => e.itemsProcessed,
    },
    initialSort: { columnId: 'started', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const selected = rules.find((r) => r.id === selectedId) ?? null

  const setStatus = (rule: BillingRule, status: BillingRule['status']) => {
    dispatch(
      billingRuleStatusChanged({ crm, id: rule.id, status, at: new Date().toISOString(), now: MOCK_NOW }),
    )
    notify.success(
      status === 'ACTIVE' ? 'Rule enabled' : 'Rule paused',
      `${rule.name} was ${status === 'ACTIVE' ? 'enabled' : 'paused'} in this session only.`,
    )
  }
  const runNow = (rule: BillingRule) => {
    dispatch(billingRuleRunNow({ crm, id: rule.id, at: new Date().toISOString() }))
    notify.success(
      'Simulated run added',
      `${rule.name} was run in this session only. No invoice or payment was made.`,
    )
  }

  const ruleColumns: Column<BillingRule>[] = [
    {
      id: 'name',
      header: 'Rule',
      sortable: true,
      className: 'whitespace-normal',
      cell: (r) => (
        <div className="flex min-w-48 flex-col">
          <button
            type="button"
            className="text-primary text-left font-medium underline-offset-4 hover:underline"
            onClick={() => setSelectedId(r.id)}
          >
            {r.name}
          </button>
          <span className="text-muted-foreground text-xs">{r.trigger}</span>
        </div>
      ),
    },
    { id: 'type', header: 'Type', sortable: true, hideBelow: 'md', cell: (r) => humanize(r.type) },
    { id: 'frequency', header: 'Frequency', hideBelow: 'lg', cell: (r) => humanize(r.frequency) },
    {
      id: 'plan',
      header: 'Plan',
      hideBelow: 'xl',
      cell: (r) => (r.planId ? planName(plans, r.planId) : 'Every plan'),
    },
    {
      id: 'next',
      header: 'Next run',
      sortable: true,
      hideBelow: 'sm',
      cell: (r) =>
        r.nextRunAt ? formatDateTime(r.nextRunAt) : r.status === 'PAUSED' ? 'Paused' : 'On an event',
    },
    {
      id: 'last',
      header: 'Last execution',
      sortable: true,
      hideBelow: 'xl',
      cell: (r) =>
        r.lastRunAt ? (
          <span className="flex items-center gap-2">
            {formatAgo(r.lastRunAt)}
            {r.lastStatus && <CommercialStatusBadge domain="execution" value={r.lastStatus} />}
          </span>
        ) : (
          'Never'
        ),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (r) => <CommercialStatusBadge domain="rule" value={r.status} />,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => {
        const actions: RowAction[] = [
          { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(r.id) },
          { label: 'Edit rule', icon: PencilIcon, onSelect: () => setEditing(r) },
          { label: 'Run now', icon: PlayIcon, onSelect: () => setToRun(r) },
          r.status === 'ACTIVE'
            ? {
                label: 'Pause rule',
                icon: PowerOffIcon,
                destructive: true,
                separated: true,
                onSelect: () => setToPause(r),
              }
            : {
                label: 'Enable rule',
                icon: PowerIcon,
                separated: true,
                onSelect: () => setStatus(r, 'ACTIVE'),
              },
        ]
        return <RowActionsMenu label={r.name} actions={actions} />
      },
    },
  ]

  const executionColumns: Column<BillingExecution>[] = [
    { id: 'started', header: 'Started', sortable: true, cell: (e) => formatDateTime(e.startedAt) },
    {
      id: 'rule',
      header: 'Rule',
      sortable: true,
      className: 'whitespace-normal',
      cell: (e) => ruleName(e.ruleId),
    },
    { id: 'trigger', header: 'Trigger', hideBelow: 'md', cell: (e) => humanize(e.trigger) },
    {
      id: 'items',
      header: 'Items',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (e) => `${e.itemsProcessed} done, ${e.itemsFailed} failed`,
    },
    { id: 'duration', header: 'Duration', hideBelow: 'lg', cell: (e) => `${e.durationSeconds} sec` },
    {
      id: 'status',
      header: 'Result',
      sortable: true,
      cell: (e) => <CommercialStatusBadge domain="execution" value={e.status} />,
    },
  ]

  const crmLabel = crmOption(crm).label
  const history = selected ? executionsOf(executions, selected.id) : []

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Billing Automation"
        description={`The rules that bill ${crmLabel} customers automatically: recurring billing, invoices, retries, reminders, prorations and anomaly checks. Rules and runs of the other CRM are kept apart.`}
        crumbs={commercialCrumbs(crm, 'Billing Automation')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New rule
          </Button>
        }
      />

      <StatGrid>
        <StatCard label="Billing rules" value={summary.totalRules} hint="In all" icon={ListChecksIcon} />
        <StatCard
          label="Active rules"
          value={summary.activeRules}
          hint={`${summary.totalRules - summary.activeRules} paused`}
          icon={RefreshCwIcon}
        />
        <StatCard
          label="Scheduled jobs"
          value={summary.scheduledJobs}
          hint="Active rules that run on a schedule"
          icon={TimerIcon}
        />
        <StatCard
          label="Successful runs"
          value={summary.succeededRuns}
          hint="In the history below"
          icon={CircleCheckIcon}
        />
        <StatCard
          label="Failed runs"
          value={summary.failedRuns}
          hint="In the history below"
          icon={CircleXIcon}
        />
        <StatCard
          label="Upcoming billing events"
          value={summary.upcoming}
          hint="Due in the next 7 days"
          icon={CalendarClockIcon}
        />
      </StatGrid>

      <Tabs defaultValue="rules" className="gap-6">
        <TabsList>
          <TabsTrigger value="rules">
            <ListChecksIcon aria-hidden />
            Rules
          </TabsTrigger>
          <TabsTrigger value="history">
            <HistoryIcon aria-hidden />
            Execution history
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rules">
          <Card>
            <CardHeader>
              <CardTitle>Billing rules</CardTitle>
              <CardDescription>
                Each rule has a type, a schedule and a trigger. Pause a rule to stop its runs.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <FilterBar
                search={ruleTable.search}
                onSearchChange={ruleTable.setSearch}
                searchLabel="Search rules"
                searchPlaceholder="Search by name, type or trigger"
                canReset={ruleTable.isFiltered}
                onReset={ruleTable.reset}
              >
                <FilterSelect
                  label="Rule status"
                  value={ruleTable.filters.status}
                  onValueChange={(v) => ruleTable.setFilter('status', v)}
                  allLabel="All statuses"
                  options={[
                    { value: 'ACTIVE', label: 'Active' },
                    { value: 'PAUSED', label: 'Paused' },
                  ]}
                />
                <FilterSelect
                  label="Rule type"
                  value={ruleTable.filters.type}
                  onValueChange={(v) => ruleTable.setFilter('type', v)}
                  allLabel="All types"
                  options={RULE_TYPES.map((t) => ({ value: t, label: humanize(t) }))}
                />
                <FilterSelect
                  label="Last run"
                  value={ruleTable.filters.lastRun}
                  onValueChange={(v) => ruleTable.setFilter('lastRun', v)}
                  allLabel="Any time"
                  options={DATE_RANGE_OPTIONS.slice(0, 2)}
                />
              </FilterBar>
              <DataTable
                rows={ruleTable.result.rows}
                columns={ruleColumns}
                getRowId={(r) => r.id}
                sort={ruleTable.sort}
                onSort={ruleTable.toggleSort}
                caption={`Billing rules of the ${crmLabel}`}
                empty={
                  <EmptyResults
                    icon={ListChecksIcon}
                    title="No rules match"
                    description="Nothing matches the search and filters. Try fewer filters."
                    onReset={ruleTable.isFiltered ? ruleTable.reset : undefined}
                  />
                }
              />
              <TablePagination
                page={ruleTable.result.page}
                pageCount={ruleTable.result.pageCount}
                total={ruleTable.result.total}
                from={ruleTable.result.from}
                to={ruleTable.result.to}
                noun="rules"
                onPageChange={ruleTable.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Execution history</CardTitle>
              <CardDescription>
                Every run of the {crmLabel}’s rules, scheduled or simulated by hand.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <FilterBar
                search={executionTable.search}
                onSearchChange={executionTable.setSearch}
                searchLabel="Search executions"
                searchPlaceholder="Search by rule or message"
                canReset={executionTable.isFiltered}
                onReset={executionTable.reset}
              >
                <FilterSelect
                  label="Result"
                  value={executionTable.filters.status}
                  onValueChange={(v) => executionTable.setFilter('status', v)}
                  allLabel="All results"
                  options={[
                    { value: 'SUCCEEDED', label: 'Succeeded' },
                    { value: 'PARTIAL', label: 'Partial' },
                    { value: 'FAILED', label: 'Failed' },
                  ]}
                />
                <FilterSelect
                  label="Rule"
                  value={executionTable.filters.rule}
                  onValueChange={(v) => executionTable.setFilter('rule', v)}
                  allLabel="All rules"
                  options={rules.map((r) => ({ value: r.id, label: r.name }))}
                />
                <FilterSelect
                  label="Run date"
                  value={executionTable.filters.range}
                  onValueChange={(v) => executionTable.setFilter('range', v)}
                  allLabel="Any date"
                  options={DATE_RANGE_OPTIONS.slice(0, 2)}
                />
              </FilterBar>
              <DataTable
                rows={executionTable.result.rows}
                columns={executionColumns}
                getRowId={(e) => e.id}
                sort={executionTable.sort}
                onSort={executionTable.toggleSort}
                caption={`Billing executions of the ${crmLabel}`}
                empty={
                  <EmptyResults
                    icon={HistoryIcon}
                    title="No runs match"
                    description="Nothing matches the search and filters. Try fewer filters."
                    onReset={executionTable.isFiltered ? executionTable.reset : undefined}
                  />
                }
              />
              <TablePagination
                page={executionTable.result.page}
                pageCount={executionTable.result.pageCount}
                total={executionTable.result.total}
                from={executionTable.result.from}
                to={executionTable.result.to}
                noun="runs"
                onPageChange={executionTable.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.name}</span>
              <CommercialStatusBadge domain="rule" value={selected.status} />
            </>
          )
        }
        description={selected ? `${humanize(selected.type)}. ${selected.trigger}.` : ''}
        footer={
          selected && (
            <>
              <Button variant="outline" onClick={() => setEditing(selected)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit rule
              </Button>
              <Button variant="outline" onClick={() => setToRun(selected)}>
                <PlayIcon data-icon="inline-start" aria-hidden />
                Run now
              </Button>
            </>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Schedule', value: describeSchedule(selected) },
                {
                  label: 'Applies to',
                  value: selected.planId ? planName(plans, selected.planId) : 'Every plan',
                },
                {
                  label: 'Next run',
                  value: selected.nextRunAt
                    ? formatDateTime(selected.nextRunAt)
                    : selected.status === 'PAUSED'
                      ? 'Paused'
                      : 'On an event',
                },
                {
                  label: 'Last execution',
                  value: selected.lastRunAt ? formatDateTime(selected.lastRunAt) : 'Never',
                },
                {
                  label: 'Last result',
                  value: selected.lastStatus ? (
                    <CommercialStatusBadge domain="execution" value={selected.lastStatus} />
                  ) : (
                    'None'
                  ),
                },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            <DetailsSection title="Recent runs">
              {history.length === 0 ? (
                <p className="text-muted-foreground text-sm">This rule has not run yet.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {history.slice(0, 6).map((e) => (
                    <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span>{formatDateTime(e.startedAt)}</span>
                        <span className="text-muted-foreground text-xs">
                          {e.itemsProcessed} done, {e.itemsFailed} failed · {humanize(e.trigger)}
                        </span>
                      </span>
                      <CommercialStatusBadge domain="execution" value={e.status} />
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <RuleFormDialog
        crm={crm}
        rule={editing}
        plans={plans}
        rules={rules}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />

      <ConfirmDialog
        open={toPause !== null}
        onOpenChange={(open) => !open && setToPause(null)}
        title="Pause this rule?"
        description={
          <>
            {toPause?.name} will stop running until you enable it again, so the invoices, retries or reminders
            it handles will not happen automatically. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Pause rule"
        destructive
        onConfirm={() => toPause && setStatus(toPause, 'PAUSED')}
      />

      <ConfirmDialog
        open={toRun !== null}
        onOpenChange={(open) => !open && setToRun(null)}
        title="Run this rule now?"
        description={
          <>
            This only simulates a run of {toRun?.name}: it adds an entry to the execution history. No invoice
            is made and no payment is taken.
          </>
        }
        confirmLabel="Run now"
        onConfirm={() => toRun && runNow(toRun)}
      />
    </div>
  )
}
