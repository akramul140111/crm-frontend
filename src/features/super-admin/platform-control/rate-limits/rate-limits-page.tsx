'use client'

import {
  ActivityIcon,
  GaugeIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  ShieldAlertIcon,
  ToggleRightIcon,
} from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  UNIT_SECONDS,
  formatLimit,
  summarizePolicies,
  utilizationLevel,
  utilizationPct,
} from '@/features/super-admin/platform-control/rate-limits/metrics'
import { PolicyFormDialog } from '@/features/super-admin/platform-control/rate-limits/policy-form-dialog'
import {
  UtilizationChart,
  ViolationsChart,
} from '@/features/super-admin/platform-control/rate-limits/rate-limit-charts'
import { RecentEvents } from '@/features/super-admin/platform-control/rate-limits/recent-events'
import { UtilizationBar } from '@/features/super-admin/platform-control/rate-limits/utilization-bar'
import { platformCrumbs } from '@/features/super-admin/platform-control/shared/crumbs'
import { formatDate, formatNumber, humanize } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import { rateLimitEventsFor } from '@/mocks/platform-control/by-crm'
import type { RateLimitPolicy } from '@/mocks/platform-control/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { policyStatusChanged, selectRateLimitPolicies } from '@/redux/platform-control/rate-limits-slice'

const PAGE_SIZE = 6

type Filters = { status: string; scope: string; level: string }
const INITIAL_FILTERS: Filters = { status: ALL, scope: ALL, level: ALL }

const searchText = (policy: RateLimitPolicy) => `${policy.name} ${policy.resource} ${policy.description}`

const sortValues = {
  name: (policy: RateLimitPolicy) => policy.name,
  limit: (policy: RateLimitPolicy) =>
    (policy.limit / (policy.window.value * UNIT_SECONDS[policy.window.unit])) * 60,
  utilization: (policy: RateLimitPolicy) => utilizationPct(policy),
  requests: (policy: RateLimitPolicy) => policy.requests24h,
  updated: (policy: RateLimitPolicy) => policy.updatedAt,
}

const filterPredicates = {
  status: (policy: RateLimitPolicy, value: string) => policy.status === value,
  scope: (policy: RateLimitPolicy, value: string) => policy.scope === value,
  level: (policy: RateLimitPolicy, value: string) => utilizationLevel(utilizationPct(policy)) === value,
}

const SCOPE_LABEL = {
  PLATFORM: 'Whole platform',
  TENANT: 'Each tenant',
  USER: 'Each user',
  IP: 'Each IP address',
} as const

/**
 * Rate limits of one CRM. The policies, their usage and their events all belong to that CRM: the
 * Mortgage CRM and the Realtor CRM each have their own set, and a change only touches the one on screen.
 */
export function RateLimitsPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const policies = useAppSelector((state) => selectRateLimitPolicies(state, crm))
  const events = rateLimitEventsFor(crm)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<RateLimitPolicy | null>(null)
  const [toDisable, setToDisable] = useState<RateLimitPolicy | null>(null)

  const summary = useMemo(() => summarizePolicies(policies, events), [policies, events])
  const table = useTableState({
    rows: policies,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const changeStatus = (policy: RateLimitPolicy, status: 'ACTIVE' | 'DISABLED') => {
    dispatch(
      policyStatusChanged({
        crm,
        id: policy.id,
        status,
        updatedAt: new Date().toISOString(),
        updatedByUserId: actingUserId,
      }),
    )
    notify.success(
      status === 'ACTIVE' ? 'Policy enabled' : 'Policy disabled',
      `${policy.name} was changed in this session only.`,
    )
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }
  const openEdit = (policy: RateLimitPolicy) => {
    setEditing(policy)
    setFormOpen(true)
  }

  const columns: Column<RateLimitPolicy>[] = [
    {
      id: 'name',
      header: 'Policy',
      sortable: true,
      cell: (policy) => (
        <div className="flex min-w-48 flex-col gap-0.5">
          <span className="font-medium">{policy.name}</span>
          <span className="text-muted-foreground font-mono text-xs">{policy.resource}</span>
        </div>
      ),
    },
    { id: 'scope', header: 'Applies to', hideBelow: 'md', cell: (policy) => SCOPE_LABEL[policy.scope] },
    {
      id: 'limit',
      header: 'Limit',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (policy) => formatLimit(policy),
    },
    {
      id: 'utilization',
      header: 'Utilization',
      sortable: true,
      cell: (policy) =>
        policy.status === 'ACTIVE' ? (
          <UtilizationBar pct={utilizationPct(policy)} label={`${policy.name} utilization`} />
        ) : (
          <span className="text-muted-foreground text-xs">Not enforced</span>
        ),
    },
    {
      id: 'requests',
      header: 'Requests (24h)',
      sortable: true,
      hideBelow: '2xl',
      className: 'tabular-nums',
      cell: (policy) => formatNumber(policy.requests24h),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (policy) => (
        <StatusBadge tone={policy.status === 'ACTIVE' ? 'success' : 'neutral'}>
          {policy.status === 'ACTIVE' ? 'Active' : 'Disabled'}
        </StatusBadge>
      ),
    },
    {
      id: 'updated',
      header: 'Last updated',
      sortable: true,
      hideBelow: 'lg',
      cell: (policy) => (
        <div className="flex flex-col whitespace-nowrap">
          <span>{formatDate(policy.updatedAt)}</span>
          <span className="text-muted-foreground text-xs">by {userName(policy.updatedByUserId)}</span>
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (policy) => (
        <RowActionsMenu
          label={policy.name}
          actions={[
            { label: 'Edit policy', icon: PencilIcon, onSelect: () => openEdit(policy) },
            policy.status === 'ACTIVE'
              ? {
                  label: 'Disable policy',
                  icon: PowerOffIcon,
                  destructive: true,
                  separated: true,
                  onSelect: () => setToDisable(policy),
                }
              : {
                  label: 'Enable policy',
                  icon: PowerIcon,
                  separated: true,
                  onSelect: () => changeStatus(policy, 'ACTIVE'),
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
        title="Rate Limits"
        description={`How many requests each part of the ${crmLabel} accepts in a window. These policies and their usage belong to the ${crmLabel} only.`}
        crumbs={platformCrumbs(crm, 'Rate Limits')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={openCreate}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New policy
          </Button>
        }
      />

      <StatGrid>
        <StatCard
          label="Total policies"
          value={summary.totalPolicies}
          hint={`${summary.activePolicies} active`}
          icon={GaugeIcon}
        />
        <StatCard
          label="Active policies"
          value={summary.activePolicies}
          hint={`${summary.totalPolicies - summary.activePolicies} disabled`}
          icon={ToggleRightIcon}
        />
        <StatCard
          label="Requests processed"
          value={formatNumber(summary.requests24h)}
          hint="Last 24 hours, active policies"
          icon={ActivityIcon}
        />
        <StatCard
          label="Limit violations"
          value={summary.violations24h}
          hint="Blocked or throttled, last 24 hours"
          icon={ShieldAlertIcon}
        />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <UtilizationChart policies={policies} />
        <ViolationsChart events={events} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Policies</CardTitle>
          <CardDescription>Search, filter and change the {crmLabel} policies.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search policies"
            searchPlaceholder="Search by name or resource"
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
                { value: 'DISABLED', label: 'Disabled' },
              ]}
            />
            <FilterSelect
              label="Applies to"
              value={table.filters.scope}
              onValueChange={(value) => table.setFilter('scope', value)}
              allLabel="All scopes"
              options={Object.entries(SCOPE_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <FilterSelect
              label="Utilization"
              value={table.filters.level}
              onValueChange={(value) => table.setFilter('level', value)}
              allLabel="Any utilization"
              options={[
                { value: 'normal', label: 'Normal (under 80%)' },
                { value: 'high', label: 'High (80% and over)' },
                { value: 'critical', label: 'Critical (95% and over)' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(policy) => policy.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`${crmLabel} rate-limit policies`}
            empty={
              <EmptyResults
                title="No policies match"
                description={
                  table.isFiltered
                    ? 'Nothing matches the search and filters. Try fewer filters.'
                    : `There are no ${crmLabel} policies yet.`
                }
                onReset={table.isFiltered ? table.reset : undefined}
                action={
                  table.isFiltered ? undefined : (
                    <Button size="sm" onClick={openCreate}>
                      <PlusIcon data-icon="inline-start" aria-hidden />
                      New policy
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
            noun="policies"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <RecentEvents events={events} policies={policies} />

      <PolicyFormDialog
        crm={crm}
        policy={editing}
        policies={policies}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
      <ConfirmDialog
        open={toDisable !== null}
        onOpenChange={(open) => !open && setToDisable(null)}
        title="Disable this policy?"
        description={
          <>
            {toDisable?.name} will stop being enforced for the {crmLabel}, so requests are no longer limited (
            {toDisable && humanize(toDisable.scope)} scope). You can enable it again at any time. Sample data:
            nothing is saved to a server.
          </>
        }
        confirmLabel="Disable policy"
        destructive
        onConfirm={() => toDisable && changeStatus(toDisable, 'DISABLED')}
      />
    </div>
  )
}
