'use client'

import {
  CheckCircle2Icon,
  EyeIcon,
  HandshakeIcon,
  LayersIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { type Column, DataTable } from '@/components/admin/data-table'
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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { PartnerPlanFormDialog } from '@/features/super-admin/white-label/plans/partner-plan-form-dialog'
import {
  partnersUsing,
  planKind,
  subTenantsOn,
  summarizePlans,
} from '@/features/super-admin/white-label/plans/plans'
import { whiteLabelCrumbs } from '@/features/super-admin/white-label/shared/crumbs'
import { PartnerStatusBadge } from '@/features/super-admin/white-label/shared/labels'
import { partnerName } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import { BILLING_INTERVALS, type Plan } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  planStatusChanged,
  selectPartnerPlans,
  selectPartners,
  selectSubTenants,
} from '@/redux/white-label/white-label-slice'

const PAGE_SIZE = 6

type Filters = { status: string; interval: string; kind: string; partner: string }
const INITIAL_FILTERS: Filters = { status: ALL, interval: ALL, kind: ALL, partner: ALL }

const KIND_OPTIONS = [
  { value: 'TIER', label: 'Platform plan' },
  { value: 'PACKAGE', label: 'Partner package' },
]

/**
 * The plans of one CRM's white-label ecosystem: the platform plans and each partner's own package, with the
 * partners and sub-tenants that use each one. A new partner gets a default package that it can customize.
 * Plans of the other CRM are kept apart. Changes only affect this browser tab.
 */
export function PartnerPlansPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const plans = useAppSelector((state) => selectPartnerPlans(state, crm))
  const partners = useAppSelector((state) => selectPartners(state, crm))
  const subTenants = useAppSelector((state) => selectSubTenants(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [creating, setCreating] = useState(false)
  const [toDeactivate, setToDeactivate] = useState<Plan | null>(null)

  const summary = useMemo(() => summarizePlans(plans), [plans])
  const crmLabel = crmOption(crm).label
  const users = (plan: Plan) => partnersUsing(plan, partners, subTenants)
  const searchText = (plan: Plan) =>
    `${plan.name} ${plan.id} ${plan.description} ${partnerName(partners, plan.resellerId)} ${users(plan)
      .map((p) => p.name)
      .join(' ')}`
  const sortValues = useMemo(
    () => ({
      name: (p: Plan) => p.name,
      price: (p: Plan) => p.priceMonthly,
      partners: (p: Plan) => partnersUsing(p, partners, subTenants).length,
      subTenants: (p: Plan) => subTenantsOn(subTenants, p.id).length,
      status: (p: Plan) => p.status,
      updated: (p: Plan) => p.updatedAt,
    }),
    [partners, subTenants],
  )
  const filterPredicates = useMemo(
    () => ({
      status: (p: Plan, value: string) => p.status === value,
      interval: (p: Plan, value: string) => p.interval === value,
      kind: (p: Plan, value: string) => planKind(p) === value,
      partner: (p: Plan, value: string) => partnersUsing(p, partners, subTenants).some((x) => x.id === value),
    }),
    [partners, subTenants],
  )
  const table = useTableState({
    rows: plans,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = plans.find((p) => p.id === selectedId) ?? null
  const partnerOptions = partners.map((p) => ({ value: p.id, label: p.name }))

  const setStatus = (plan: Plan, status: Plan['status']) => {
    dispatch(planStatusChanged({ crm, id: plan.id, status, at: new Date().toISOString() }))
    notify.success(
      status === 'ACTIVE' ? 'Plan activated' : 'Plan deactivated',
      `${plan.name} was ${status === 'ACTIVE' ? 'activated' : 'deactivated'} in this session only.`,
    )
  }

  const menuFor = (plan: Plan): RowAction[] => [
    { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(plan.id) },
    { label: 'Edit plan', icon: PencilIcon, onSelect: () => setEditing(plan) },
    plan.status === 'ACTIVE'
      ? {
          label: 'Deactivate plan',
          icon: PowerOffIcon,
          destructive: true,
          separated: true,
          onSelect: () => setToDeactivate(plan),
        }
      : {
          label: 'Activate plan',
          icon: PowerIcon,
          separated: true,
          onSelect: () => setStatus(plan, 'ACTIVE'),
        },
  ]

  const columns: Column<Plan>[] = [
    {
      id: 'name',
      header: 'Plan',
      sortable: true,
      className: 'whitespace-normal',
      cell: (p) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(p.id)}
          >
            {p.name}
          </button>
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {p.resellerId ? `Package of ${partnerName(partners, p.resellerId)}` : 'Platform plan'}
          </span>
        </div>
      ),
    },
    {
      id: 'price',
      header: 'Price',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums whitespace-normal',
      cell: (p) => (
        <div className="flex flex-col">
          <span>{formatMoney(p.priceMonthly, p.currency)} / month</span>
          <span className="text-muted-foreground text-xs">
            {formatMoney(p.priceAnnual, p.currency)} / year
          </span>
        </div>
      ),
    },
    {
      id: 'limits',
      header: 'Limits',
      hideBelow: 'xl',
      className: 'whitespace-normal',
      cell: (p) => `${formatNumber(p.limits.maxUsers)} users · ${formatNumber(p.limits.smsCredits)} SMS`,
    },
    {
      id: 'partners',
      header: 'Partners',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (p) => users(p).length,
    },
    {
      id: 'subTenants',
      header: 'Sub-tenants',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (p) => subTenantsOn(subTenants, p.id).length,
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (p) => <CommercialStatusBadge domain="plan" value={p.status} />,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: 'lg',
      cell: (p) => formatDate(p.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (p) => <RowActionsMenu label={p.name} actions={menuFor(p)} />,
    },
  ]

  const selectedUsers = selected ? users(selected) : []
  const selectedSubs = selected ? subTenantsOn(subTenants, selected.id) : []
  const deactivateSubs = toDeactivate ? subTenantsOn(subTenants, toDeactivate.id).length : 0

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="All Plans"
        description={`The plans of the ${crmLabel}'s white-label ecosystem: the platform plans and each partner's own package, with the partners and sub-tenants that use them. Plans of the other CRM are kept apart.`}
        crumbs={whiteLabelCrumbs(crm, 'All Plans')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New plan
          </Button>
        }
      />

      <StatGrid>
        <StatCard
          label="Total plans"
          value={summary.total}
          hint="Platform plans and partner packages"
          icon={LayersIcon}
        />
        <StatCard label="Active plans" value={summary.active} hint="Can be chosen" icon={CheckCircle2Icon} />
        <StatCard
          label="Inactive plans"
          value={summary.inactive}
          hint="Retired or switched off"
          icon={PowerOffIcon}
        />
        <StatCard
          label="Plans assigned to partners"
          value={summary.assigned}
          hint="A partner's own package"
          icon={HandshakeIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Plans</CardTitle>
          <CardDescription>
            Search by plan or by partner name to see which partners use which plans.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search plans"
            searchPlaceholder="Search by plan, ID, description or partner"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Plan status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
            <FilterSelect
              label="Billing interval"
              value={table.filters.interval}
              onValueChange={(v) => table.setFilter('interval', v)}
              allLabel="All intervals"
              options={BILLING_INTERVALS.map((i) => ({ value: i, label: humanize(i) }))}
            />
            <FilterSelect
              label="Plan kind"
              value={table.filters.kind}
              onValueChange={(v) => table.setFilter('kind', v)}
              allLabel="Platform plans and packages"
              options={KIND_OPTIONS}
            />
            <FilterSelect
              label="Used by partner"
              value={table.filters.partner}
              onValueChange={(v) => table.setFilter('partner', v)}
              allLabel="Any partner"
              options={partnerOptions}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(p) => p.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Plans of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={LayersIcon}
                title="No plans match"
                description="Nothing matches the search and filters. Try fewer filters, or add a plan."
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
            noun="plans"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.name}</span>
              <CommercialStatusBadge domain="plan" value={selected.status} />
            </>
          )
        }
        description={selected ? selected.description : ''}
        footer={
          selected && (
            <Button variant="outline" onClick={() => setEditing(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit plan
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Plan ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                {
                  label: 'Kind',
                  value: selected.resellerId
                    ? `Package of ${partnerName(partners, selected.resellerId)}`
                    : 'A platform plan',
                },
                { label: 'Monthly price', value: formatMoney(selected.priceMonthly, selected.currency) },
                { label: 'Annual price', value: formatMoney(selected.priceAnnual, selected.currency) },
                { label: 'Default interval', value: humanize(selected.interval) },
                { label: 'Trial', value: selected.trialDays > 0 ? `${selected.trialDays} days` : 'No trial' },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            <DetailsSection title="Included features">
              <ul className="flex flex-wrap gap-1">
                {selected.features.map((feature) => (
                  <li key={feature}>
                    <Badge variant="outline">{feature}</Badge>
                  </li>
                ))}
              </ul>
            </DetailsSection>
            <DetailsSection title="Usage limits">
              <DetailList
                items={[
                  { label: 'Users', value: formatNumber(selected.limits.maxUsers) },
                  {
                    label: 'API requests per minute',
                    value: formatNumber(selected.limits.apiRequestsPerMinute),
                  },
                  { label: 'SMS credits', value: formatNumber(selected.limits.smsCredits) },
                  { label: 'Call minutes', value: formatNumber(selected.limits.callMinutes) },
                  { label: 'AI tokens', value: formatNumber(selected.limits.aiTokens) },
                ]}
              />
            </DetailsSection>
            <DetailsSection title={`Partners that use this plan (${selectedUsers.length})`}>
              {selectedUsers.length === 0 ? (
                <p className="text-muted-foreground text-sm">No partner uses this plan.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm" aria-label="Partners that use this plan">
                  {selectedUsers.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span>{p.name}</span>
                        <span className="text-muted-foreground text-xs">
                          {p.planId === selected.id ? 'Its own package' : 'Has sub-tenants on it'} ·{' '}
                          {selectedSubs.filter((s) => s.partnerId === p.id).length} sub-tenants on this plan
                        </span>
                      </span>
                      <PartnerStatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
            <DetailsSection title={`Sub-tenants on this plan (${selectedSubs.length})`}>
              {selectedSubs.length === 0 ? (
                <p className="text-muted-foreground text-sm">No sub-tenant is on this plan.</p>
              ) : (
                <ul className="flex flex-wrap gap-1" aria-label="Sub-tenants on this plan">
                  {selectedSubs.map((s) => (
                    <li key={s.id}>
                      <Badge variant="secondary">{s.name}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <PartnerPlanFormDialog
        crm={crm}
        plan={editing}
        plans={plans}
        partners={partners}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />
      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => !open && setToDeactivate(null)}
        title="Deactivate this plan?"
        description={
          <>
            {toDeactivate?.name} will stop being offered for new sub-tenants.{' '}
            {deactivateSubs > 0
              ? `${deactivateSubs} ${deactivateSubs === 1 ? 'sub-tenant stays' : 'sub-tenants stay'} on it. `
              : 'No sub-tenant is on it. '}
            You can activate it again at any time. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Deactivate plan"
        destructive
        onConfirm={() => toDeactivate && setStatus(toDeactivate, 'INACTIVE')}
      />
    </div>
  )
}
