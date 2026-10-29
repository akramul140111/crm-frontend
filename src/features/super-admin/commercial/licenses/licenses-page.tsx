'use client'

import {
  ArmchairIcon,
  CalendarClockIcon,
  CircleCheckIcon,
  CircleXIcon,
  EyeIcon,
  KeyRoundIcon,
  PauseCircleIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  RotateCcwIcon,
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
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { LicenseFormDialog } from '@/features/super-admin/commercial/licenses/license-form-dialog'
import {
  daysToExpiry,
  isExpiringSoon,
  seatUsage,
  summarizeLicenses,
} from '@/features/super-admin/commercial/licenses/licenses'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { planName, tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import {
  MOCK_NOW,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { LICENSE_STATUSES, type License } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  licenseStatusChanged,
  selectLicenses,
  selectPlans,
  selectSubscriptions,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 8

type Filters = { tenant: string; plan: string; status: string; expiry: string }
const INITIAL_FILTERS: Filters = { tenant: ALL, plan: ALL, status: ALL, expiry: ALL }

const sortValues = {
  id: (l: License) => l.id,
  name: (l: License) => l.name,
  tenant: (l: License) => tenantName(l.tenantId),
  issued: (l: License) => l.issuedAt,
  expires: (l: License) => l.expiresAt,
  seats: (l: License) => l.seatsPurchased ?? -1,
  status: (l: License) => l.status,
  updated: (l: License) => l.updatedAt,
}

const filterPredicates = {
  tenant: (l: License, value: string) => l.tenantId === value,
  plan: (l: License, value: string) => l.planId === value,
  status: (l: License, value: string) => l.status === value,
  expiry: (l: License, value: string) =>
    value === 'soon' ? isExpiringSoon(l) : value === 'passed' ? Date.parse(l.expiresAt) < MOCK_NOW : true,
}

const kindLabel = (l: License) => (l.kind === 'SEAT' ? 'Seat license' : 'Module license')

/** Seats bought and assigned, as text and a labelled bar. */
function SeatUsage({ license }: { license: License }) {
  const usage = seatUsage(license)
  if (usage === null) return <span className="text-muted-foreground">Not seat-based</span>
  return (
    <div className="flex min-w-28 flex-col gap-1">
      <span className="tabular-nums">
        {license.seatsAssigned} of {license.seatsPurchased} seats
      </span>
      <div
        className="bg-muted h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={`${license.name} seats used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usage)}
      >
        <div className="bg-primary h-full rounded-full" style={{ width: `${Math.min(100, usage)}%` }} />
      </div>
    </div>
  )
}

/**
 * Licenses of one CRM product: which customers may use which seats and modules, and until when. A license
 * has its own status, which is not the status of the customer's subscription (both are shown). Changes only
 * affect this browser tab.
 */
export function LicensesPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const licenses = useAppSelector((state) => selectLicenses(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const subscriptions = useAppSelector((state) => selectSubscriptions(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<License | null>(null)
  const [creating, setCreating] = useState(false)
  const [toSuspend, setToSuspend] = useState<License | null>(null)

  const subscriptionStatus = (license: License) =>
    subscriptions.find((s) => s.id === license.subscriptionId)?.status ?? null

  const summary = useMemo(() => summarizeLicenses(licenses), [licenses])
  const searchText = useMemo(
    () => (l: License) =>
      `${l.id} ${l.name} ${tenantName(l.tenantId)} ${planName(plans, l.planId)} ${l.scope}`,
    [plans],
  )
  const table = useTableState({
    rows: licenses,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'expires', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = licenses.find((l) => l.id === selectedId) ?? null
  const tenantOptions = useMemo(
    () =>
      [...new Set(licenses.map((l) => l.tenantId))]
        .map((id) => ({ value: id, label: tenantName(id) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [licenses],
  )

  const setStatus = (license: License, status: License['status'], note: string) => {
    dispatch(licenseStatusChanged({ crm, id: license.id, status, note, at: new Date().toISOString() }))
    notify.success(
      status === 'SUSPENDED' ? 'License suspended' : 'License reactivated',
      `${license.name} was ${status === 'SUSPENDED' ? 'suspended' : 'reactivated'} in this session only.`,
    )
  }

  const columns: Column<License>[] = [
    {
      id: 'id',
      header: 'License ID',
      sortable: true,
      cell: (l) => (
        <button
          type="button"
          className="text-primary font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => setSelectedId(l.id)}
        >
          {l.id}
        </button>
      ),
    },
    {
      id: 'name',
      header: 'License',
      sortable: true,
      className: 'whitespace-normal',
      cell: (l) => (
        <div className="flex min-w-40 flex-col">
          <span>{l.name}</span>
          <span className="text-muted-foreground text-xs">{kindLabel(l)}</span>
        </div>
      ),
    },
    { id: 'tenant', header: 'Customer', sortable: true, cell: (l) => tenantName(l.tenantId) },
    { id: 'plan', header: 'Plan', hideBelow: 'xl', cell: (l) => planName(plans, l.planId) },
    { id: 'issued', header: 'Issued', sortable: true, hideBelow: '2xl', cell: (l) => formatDate(l.issuedAt) },
    {
      id: 'expires',
      header: 'Expires',
      sortable: true,
      hideBelow: 'md',
      cell: (l) => formatDate(l.expiresAt),
    },
    { id: 'seats', header: 'Seats', sortable: true, hideBelow: 'lg', cell: (l) => <SeatUsage license={l} /> },
    {
      id: 'status',
      header: 'License status',
      sortable: true,
      cell: (l) => (
        <span className="flex flex-wrap items-center gap-1">
          <CommercialStatusBadge domain="license" value={l.status} />
          {isExpiringSoon(l) && (
            <CommercialStatusBadge domain="license" value="EXPIRED" label="Expiring soon" />
          )}
        </span>
      ),
    },
    {
      id: 'subscription',
      header: 'Subscription',
      hideBelow: 'xl',
      cell: (l) => {
        const status = subscriptionStatus(l)
        return status ? <CommercialStatusBadge domain="subscription" value={status} /> : 'None'
      },
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: '2xl',
      cell: (l) => formatDate(l.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (l) => {
        const actions: RowAction[] = [
          { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(l.id) },
          {
            label: l.status === 'EXPIRED' ? 'Renew license' : 'Edit license',
            icon: l.status === 'EXPIRED' ? RotateCcwIcon : PencilIcon,
            onSelect: () => setEditing(l),
          },
        ]
        if (l.status === 'ACTIVE') {
          actions.push({
            label: 'Suspend license',
            icon: PauseCircleIcon,
            destructive: true,
            separated: true,
            onSelect: () => setToSuspend(l),
          })
        }
        if (l.status === 'SUSPENDED') {
          actions.push({
            label: 'Reactivate license',
            icon: PowerIcon,
            separated: true,
            onSelect: () => setStatus(l, 'ACTIVE', 'Reactivated by the Super Admin.'),
          })
        }
        return <RowActionsMenu label={l.name} actions={actions} />
      },
    },
  ]

  const crmLabel = crmOption(crm).label
  const selectedSubscription = selected ? subscriptionStatus(selected) : null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Licenses"
        description={`Which customers may use which seats and modules of the ${crmLabel}, and until when. A license is separate from the customer’s subscription. Licenses of the other CRM are kept apart.`}
        crumbs={commercialCrumbs(crm, 'Licenses')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Assign license
          </Button>
        }
      />

      <StatGrid>
        <StatCard
          label="Total licenses"
          value={summary.total}
          hint="Seat and module licenses"
          icon={KeyRoundIcon}
        />
        <StatCard label="Active licenses" value={summary.active} hint="In force now" icon={CircleCheckIcon} />
        <StatCard
          label="Expired licenses"
          value={summary.expired}
          hint="Past their expiry date"
          icon={CircleXIcon}
        />
        <StatCard
          label="Suspended licenses"
          value={summary.suspended}
          hint="Switched off by hand or with the tenant"
          icon={PauseCircleIcon}
        />
        <StatCard
          label="Expiring soon"
          value={summary.expiringSoon}
          hint="Within 45 days"
          icon={CalendarClockIcon}
        />
        <StatCard
          label="Available seats"
          value={summary.seatsAvailable}
          hint={`${summary.seatsUsed} of ${summary.seatCapacity} seats used on active licenses`}
          icon={ArmchairIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Licenses</CardTitle>
          <CardDescription>
            License status is about the right to use the product. Subscription status is about billing. They
            can differ.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search licenses"
            searchPlaceholder="Search by ID, license, customer or plan"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Customer"
              value={table.filters.tenant}
              onValueChange={(v) => table.setFilter('tenant', v)}
              allLabel="All customers"
              options={tenantOptions}
            />
            <FilterSelect
              label="Plan"
              value={table.filters.plan}
              onValueChange={(v) => table.setFilter('plan', v)}
              allLabel="All plans"
              options={plans.map((p) => ({ value: p.id, label: p.name }))}
            />
            <FilterSelect
              label="License status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={LICENSE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
            />
            <FilterSelect
              label="Expiry"
              value={table.filters.expiry}
              onValueChange={(v) => table.setFilter('expiry', v)}
              allLabel="Any expiry"
              options={[
                { value: 'soon', label: 'Expiring within 45 days' },
                { value: 'passed', label: 'Already expired' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(l) => l.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Licenses of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={KeyRoundIcon}
                title="No licenses match"
                description="Nothing matches the search and filters. Try fewer filters."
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
            noun="licenses"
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
              <CommercialStatusBadge domain="license" value={selected.status} />
            </>
          )
        }
        description={
          selected ? `${kindLabel(selected)} for ${tenantName(selected.tenantId)}. ${selected.scope}.` : ''
        }
        footer={
          selected && (
            <Button variant="outline" onClick={() => setEditing(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              {selected.status === 'EXPIRED' ? 'Renew license' : 'Edit license'}
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'License ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Customer', value: tenantName(selected.tenantId) },
                { label: 'Plan', value: planName(plans, selected.planId) },
                {
                  label: 'License status',
                  value: <CommercialStatusBadge domain="license" value={selected.status} />,
                },
                {
                  label: 'Subscription status',
                  value: selectedSubscription ? (
                    <CommercialStatusBadge domain="subscription" value={selectedSubscription} />
                  ) : (
                    'No subscription'
                  ),
                },
                { label: 'Issued', value: formatDate(selected.issuedAt) },
                {
                  label: 'Expires',
                  value: `${formatDate(selected.expiresAt)} (${daysToExpiry(selected) >= 0 ? `in ${daysToExpiry(selected)} days` : `${-daysToExpiry(selected)} days ago`})`,
                },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            <DetailsSection title="Seats">
              <SeatUsage license={selected} />
              {selected.seatsPurchased !== null && (
                <p className="text-muted-foreground text-sm">
                  {selected.seatsPurchased - (selected.seatsAssigned ?? 0)} seats are free to assign.
                </p>
              )}
            </DetailsSection>
            <DetailsSection title="History">
              <ul className="flex flex-col divide-y text-sm">
                {[...selected.history]
                  .sort((a, b) => b.at.localeCompare(a.at))
                  .map((event) => (
                    <li key={event.id} className="flex flex-col gap-0.5 py-2">
                      <span>
                        {humanize(event.type)} ·{' '}
                        <span className="text-muted-foreground">{formatDateTime(event.at)}</span>
                      </span>
                      <span className="text-muted-foreground text-xs">{event.note}</span>
                    </li>
                  ))}
              </ul>
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <LicenseFormDialog
        crm={crm}
        license={editing}
        licenses={licenses}
        plans={plans}
        subscriptions={subscriptions}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />

      <ConfirmDialog
        open={toSuspend !== null}
        onOpenChange={(open) => !open && setToSuspend(null)}
        title="Suspend this license?"
        description={
          <>
            {toSuspend?.name} for {toSuspend ? tenantName(toSuspend.tenantId) : ''} will stop giving access
            until it is reactivated. The customer’s subscription is not changed. Changes stay in this browser
            tab.
          </>
        }
        confirmLabel="Suspend license"
        destructive
        onConfirm={() => toSuspend && setStatus(toSuspend, 'SUSPENDED', 'Suspended by the Super Admin.')}
      />
    </div>
  )
}
