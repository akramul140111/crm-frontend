'use client'

import {
  EyeIcon,
  ListOrderedIcon,
  PencilIcon,
  PhoneCallIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  ToggleRightIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { RuleFormDialog } from '@/features/super-admin/platform-control/call-routing/rule-form-dialog'
import { RoutingActivity } from '@/features/super-admin/platform-control/call-routing/routing-activity'
import {
  STRATEGY_LABEL,
  describeConditions,
  describeHours,
  destinationKindLabel,
  summarizeRouting,
} from '@/features/super-admin/platform-control/call-routing/routing'
import { platformCrumbs } from '@/features/super-admin/platform-control/shared/crumbs'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { tenantName, userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import { routingEventsFor } from '@/mocks/platform-control/by-crm'
import { ROUTING_STRATEGIES, type RoutingRule } from '@/mocks/platform-control/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { ruleStatusChanged, selectRoutingRules } from '@/redux/platform-control/call-routing-slice'

const PAGE_SIZE = 5

type Filters = { status: string; strategy: string; destination: string }
const INITIAL_FILTERS: Filters = { status: ALL, strategy: ALL, destination: ALL }

const searchText = (rule: RoutingRule) =>
  `${rule.name} ${rule.description} ${rule.destination.label} ${describeConditions(rule.conditions)} ${tenantName(rule.tenantId)}`

const sortValues = {
  priority: (rule: RoutingRule) => rule.priority,
  name: (rule: RoutingRule) => rule.name,
  strategy: (rule: RoutingRule) => STRATEGY_LABEL[rule.strategy],
  destination: (rule: RoutingRule) => rule.destination.label,
  updated: (rule: RoutingRule) => rule.updatedAt,
}

const filterPredicates = {
  status: (rule: RoutingRule, value: string) => rule.status === value,
  strategy: (rule: RoutingRule, value: string) => rule.strategy === value,
  destination: (rule: RoutingRule, value: string) => rule.destination.kind === value,
}

/**
 * Call routing rules of one CRM, and the recent calls they routed. The rules, destinations and activity
 * of the Mortgage CRM and the Realtor CRM are separate, and a change only touches the one on screen.
 * No telephony is connected: nothing here places, routes or records a real call.
 */
export function CallRoutingPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const rules = useAppSelector((state) => selectRoutingRules(state, crm))
  const events = routingEventsFor(crm)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<RoutingRule | null>(null)
  const router = useRouter()
  const [toDeactivate, setToDeactivate] = useState<RoutingRule | null>(null)

  const summary = useMemo(() => summarizeRouting(rules, events), [rules, events])
  const table = useTableState({
    rows: rules,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'priority', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const changeStatus = (rule: RoutingRule, status: 'ACTIVE' | 'INACTIVE') => {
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
  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }
  const openEdit = (rule: RoutingRule) => {
    setEditing(rule)
    setFormOpen(true)
  }

  const detailsPath = (rule: RoutingRule) => crmPath(crm, `/super-admin/call-routing/${rule.id}`)

  const columns: Column<RoutingRule>[] = [
    {
      id: 'priority',
      header: 'Priority',
      sortable: true,
      className: 'w-20',
      cell: (rule) => (
        <span className="bg-muted inline-grid size-7 place-items-center rounded-full text-xs font-medium tabular-nums">
          {rule.priority}
        </span>
      ),
    },
    {
      id: 'name',
      header: 'Rule',
      sortable: true,
      cell: (rule) => (
        <div className="flex min-w-44 flex-col gap-0.5">
          <Link
            href={detailsPath(rule)}
            className="text-primary text-left font-medium underline-offset-4 hover:underline"
          >
            {rule.name}
          </Link>
          <span className="text-muted-foreground text-xs">
            {rule.tenantId ? tenantName(rule.tenantId) : 'Whole platform'}
          </span>
        </div>
      ),
    },
    {
      id: 'conditions',
      header: 'Conditions',
      hideBelow: 'lg',
      cell: (rule) => (
        <span className="block max-w-52 whitespace-normal">{describeConditions(rule.conditions)}</span>
      ),
    },
    {
      id: 'strategy',
      header: 'Strategy',
      sortable: true,
      hideBelow: 'md',
      cell: (rule) => STRATEGY_LABEL[rule.strategy],
    },
    {
      id: 'destination',
      header: 'Destination',
      sortable: true,
      cell: (rule) => (
        <div className="flex min-w-32 flex-col">
          <span>{rule.destination.label}</span>
          <span className="text-muted-foreground text-xs">{destinationKindLabel(rule.destination.kind)}</span>
        </div>
      ),
    },
    {
      id: 'hours',
      header: 'Business hours',
      hideBelow: '2xl',
      cell: (rule) => (
        <span className="block max-w-48 text-xs whitespace-normal">{describeHours(rule.businessHours)}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (rule) => (
        <StatusBadge tone={rule.status === 'ACTIVE' ? 'success' : 'neutral'}>
          {rule.status === 'ACTIVE' ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    {
      id: 'updated',
      header: 'Last updated',
      sortable: true,
      hideBelow: '2xl',
      cell: (rule) => (
        <div className="flex flex-col whitespace-nowrap">
          <span>{formatDate(rule.updatedAt)}</span>
          <span className="text-muted-foreground text-xs">by {userName(rule.updatedByUserId)}</span>
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (rule) => (
        <RowActionsMenu
          label={rule.name}
          actions={[
            { label: 'View details', icon: EyeIcon, onSelect: () => router.push(detailsPath(rule)) },
            { label: 'Edit rule', icon: PencilIcon, onSelect: () => openEdit(rule) },
            rule.status === 'ACTIVE'
              ? {
                  label: 'Deactivate rule',
                  icon: PowerOffIcon,
                  destructive: true,
                  separated: true,
                  onSelect: () => setToDeactivate(rule),
                }
              : {
                  label: 'Activate rule',
                  icon: PowerIcon,
                  separated: true,
                  onSelect: () => changeStatus(rule, 'ACTIVE'),
                },
          ]}
        />
      ),
    },
  ]

  const { result } = table
  const crmLabel = crmOption(crm).label

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Call Routing"
        description={`Where inbound ${crmLabel} calls go, in priority order: who gets the call, when, and what happens if nobody answers.`}
        crumbs={platformCrumbs(crm, 'Call Routing')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={openCreate}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New rule
          </Button>
        }
      />
      <Alert>
        <PhoneCallIcon aria-hidden />
        <AlertTitle>No phone system is connected</AlertTitle>
        <AlertDescription>
          These rules and the activity below are sample data. Nothing places, routes or records a real call.
        </AlertDescription>
      </Alert>

      <StatGrid>
        <StatCard
          label="Routing rules"
          value={summary.totalRules}
          hint={`${summary.activeRules} active`}
          icon={ListOrderedIcon}
        />
        <StatCard
          label="Active rules"
          value={summary.activeRules}
          hint={`${summary.totalRules - summary.activeRules} inactive`}
          icon={ToggleRightIcon}
        />
        <StatCard
          label="Assigned destinations"
          value={summary.destinations}
          hint="Teams, people and queues in use"
          icon={UsersIcon}
        />
        <StatCard label="Calls routed" value={summary.routed24h} hint="Last 24 hours" icon={PhoneCallIcon} />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Routing rules</CardTitle>
          <CardDescription>
            A call uses the first active rule, from priority 1, whose conditions it matches.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search rules"
            searchPlaceholder="Search by rule, condition or destination"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(value) => table.setFilter('status', value)}
              allLabel="All statuses"
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
            <FilterSelect
              label="Strategy"
              value={table.filters.strategy}
              onValueChange={(value) => table.setFilter('strategy', value)}
              allLabel="All strategies"
              options={ROUTING_STRATEGIES.map((value) => ({ value, label: STRATEGY_LABEL[value] }))}
            />
            <FilterSelect
              label="Destination type"
              value={table.filters.destination}
              onValueChange={(value) => table.setFilter('destination', value)}
              allLabel="All destinations"
              options={[
                { value: 'TEAM', label: 'Teams' },
                { value: 'USER', label: 'People' },
                { value: 'QUEUE', label: 'Queues' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(rule) => rule.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`${crmLabel} call routing rules`}
            empty={
              <EmptyResults
                icon={ListOrderedIcon}
                title="No rules match"
                description={
                  table.isFiltered
                    ? 'Nothing matches the search and filters. Try fewer filters.'
                    : `There are no ${crmLabel} routing rules yet.`
                }
                onReset={table.isFiltered ? table.reset : undefined}
                action={
                  table.isFiltered ? undefined : (
                    <Button size="sm" onClick={openCreate}>
                      <PlusIcon data-icon="inline-start" aria-hidden />
                      New rule
                    </Button>
                  )
                }
              />
            }
          />
          <TablePagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            from={result.from}
            to={result.to}
            noun="rules"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <RoutingActivity events={events} rules={rules} />

      <RuleFormDialog crm={crm} rule={editing} rules={rules} open={formOpen} onOpenChange={setFormOpen} />
      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => !open && setToDeactivate(null)}
        title="Deactivate this rule?"
        description={
          <>
            {toDeactivate?.name} will be skipped when a {crmLabel} call is routed, so those calls fall to the
            next matching rule or the default queue. Sample data: nothing is saved to a server.
          </>
        }
        confirmLabel="Deactivate rule"
        destructive
        onConfirm={() => toDeactivate && changeStatus(toDeactivate, 'INACTIVE')}
      />
    </div>
  )
}
