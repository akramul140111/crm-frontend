'use client'

import {
  BanIcon,
  CheckCircle2Icon,
  EyeIcon,
  FlaskConicalIcon,
  NetworkIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  ShieldAlertIcon,
  XCircleIcon,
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
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatAgo, formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  TenantStatusBadge,
  tenantStatusOptions,
} from '@/features/super-admin/tenant-management/shared/labels'
import { whiteLabelCrumbs } from '@/features/super-admin/white-label/shared/crumbs'
import { PartnerStatusBadge, suspensionLabel } from '@/features/super-admin/white-label/shared/labels'
import { partnerName, planName } from '@/features/super-admin/white-label/shared/records'
import { SuspendDialog } from '@/features/super-admin/white-label/shared/suspend-dialog'
import { SubTenantFormDialog } from '@/features/super-admin/white-label/sub-tenants/sub-tenant-form-dialog'
import {
  SUB_TENANT_ACTIONS,
  summarizeSubTenants,
} from '@/features/super-admin/white-label/sub-tenants/sub-tenants'
import type { CrmModule } from '@/lib/crm-module'
import type { SubTenant } from '@/mocks/white-label/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  selectPartnerPlans,
  selectPartners,
  selectSubTenants,
  subTenantStatusChanged,
} from '@/redux/white-label/white-label-slice'

const PAGE_SIZE = 6

type Filters = { status: string; partner: string; plan: string }
const INITIAL_FILTERS: Filters = { status: ALL, partner: ALL, plan: ALL }

const filterPredicates = {
  status: (s: SubTenant, value: string) => s.status === value,
  partner: (s: SubTenant, value: string) => s.partnerId === value,
  plan: (s: SubTenant, value: string) => s.planId === value,
}

type Change = { sub: SubTenant; kind: 'activate' | 'reactivate' | 'cancel' }

/**
 * The sub-tenants of the white-label partners of one CRM product. Each one belongs to a partner of the same CRM
 * and is on a plan of the same CRM. Sub-tenants of the other CRM are kept apart. Changes only affect this browser
 * tab: no real account is provisioned, suspended or billed.
 */
export function SubTenantsPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const subTenants = useAppSelector((state) => selectSubTenants(state, crm))
  const partners = useAppSelector((state) => selectPartners(state, crm))
  const plans = useAppSelector((state) => selectPartnerPlans(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<SubTenant | null>(null)
  const [creating, setCreating] = useState(false)
  const [toSuspend, setToSuspend] = useState<SubTenant | null>(null)
  const [toChange, setToChange] = useState<Change | null>(null)

  const summary = useMemo(() => summarizeSubTenants(subTenants), [subTenants])
  const crmLabel = crmOption(crm).label
  const searchText = useMemo(
    () => (s: SubTenant) =>
      `${s.name} ${s.id} ${s.contactName} ${s.contactEmail} ${partnerName(partners, s.partnerId)} ${planName(plans, s.planId)} ${s.headquarters.city}`,
    [partners, plans],
  )
  const sortValues = useMemo(
    () => ({
      name: (s: SubTenant) => s.name,
      partner: (s: SubTenant) => partnerName(partners, s.partnerId),
      contact: (s: SubTenant) => s.contactName,
      plan: (s: SubTenant) => planName(plans, s.planId),
      status: (s: SubTenant) => s.status,
      created: (s: SubTenant) => s.createdAt,
    }),
    [partners, plans],
  )
  const table = useTableState({
    rows: subTenants,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'created', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = subTenants.find((s) => s.id === selectedId) ?? null
  const partnerOptions = partners.map((p) => ({ value: p.id, label: p.name }))
  const planOptions = plans.map((p) => ({ value: p.id, label: p.name }))

  const change = (sub: SubTenant, status: SubTenant['status'], reason?: string) => {
    dispatch(subTenantStatusChanged({ crm, id: sub.id, status, reason, at: new Date().toISOString() }))
    const text = {
      ACTIVE: 'activated',
      CANCELLED: 'cancelled',
      SUSPENDED: 'suspended',
      TRIAL: 'moved to trial',
    }
    notify.success(`Sub-tenant ${text[status]}`, `${sub.name} was ${text[status]} in this session only.`)
  }

  const menuFor = (sub: SubTenant): RowAction[] => {
    const can = SUB_TENANT_ACTIONS[sub.status]
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(sub.id) },
      { label: 'Edit sub-tenant', icon: PencilIcon, onSelect: () => setEditing(sub) },
    ]
    if (can.activate) {
      const trial = sub.status === 'TRIAL'
      actions.push({
        label: trial ? 'Activate sub-tenant' : 'Reactivate sub-tenant',
        icon: PowerIcon,
        separated: true,
        onSelect: () => setToChange({ sub, kind: trial ? 'activate' : 'reactivate' }),
      })
    }
    if (can.suspend) {
      actions.push({
        label: 'Suspend sub-tenant',
        icon: BanIcon,
        destructive: true,
        separated: !can.activate,
        onSelect: () => setToSuspend(sub),
      })
    }
    if (can.cancel) {
      actions.push({
        label: 'Cancel sub-tenant',
        icon: XCircleIcon,
        destructive: true,
        onSelect: () => setToChange({ sub, kind: 'cancel' }),
      })
    }
    return actions
  }

  const columns: Column<SubTenant>[] = [
    {
      id: 'name',
      header: 'Sub-tenant',
      sortable: true,
      className: 'whitespace-normal',
      cell: (s) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(s.id)}
          >
            {s.name}
          </button>
          <span className="text-muted-foreground font-mono text-xs">{s.id}</span>
        </div>
      ),
    },
    {
      id: 'partner',
      header: 'Partner',
      sortable: true,
      hideBelow: 'sm',
      className: 'whitespace-normal',
      cell: (s) => partnerName(partners, s.partnerId),
    },
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      hideBelow: 'lg',
      className: 'whitespace-normal',
      cell: (s) => (
        <div className="flex min-w-0 flex-col">
          <span>{s.contactName}</span>
          <span className="text-muted-foreground text-xs break-all">{s.contactEmail}</span>
        </div>
      ),
    },
    {
      id: 'plan',
      header: 'Plan',
      sortable: true,
      hideBelow: 'xl',
      className: 'whitespace-normal',
      cell: (s) => planName(plans, s.planId),
    },
    { id: 'status', header: 'Status', sortable: true, cell: (s) => <TenantStatusBadge status={s.status} /> },
    {
      id: 'created',
      header: 'Created',
      sortable: true,
      hideBelow: 'md',
      cell: (s) => formatDate(s.createdAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (s) => <RowActionsMenu label={s.name} actions={menuFor(s)} />,
    },
  ]

  const confirmCopy: Record<
    Change['kind'],
    { title: string; label: string; destructive: boolean; text: string }
  > = {
    activate: {
      title: 'Activate this sub-tenant?',
      label: 'Activate sub-tenant',
      destructive: false,
      text: 'The trial ends and it becomes an active, paying sub-tenant.',
    },
    reactivate: {
      title: 'Reactivate this sub-tenant?',
      label: 'Reactivate sub-tenant',
      destructive: false,
      text: 'It becomes active again.',
    },
    cancel: {
      title: 'Cancel this sub-tenant?',
      label: 'Cancel sub-tenant',
      destructive: true,
      text: 'It is cancelled and loses access. Its record is kept, and it can be reactivated later.',
    },
  }
  const confirm = toChange ? confirmCopy[toChange.kind] : null
  const parent = selected ? partners.find((p) => p.id === selected.partnerId) : undefined
  const selectedPlan = selected ? plans.find((p) => p.id === selected.planId) : undefined

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="All Sub Tenants"
        description={`The sub-tenants of the white-label partners of the ${crmLabel}. Each one belongs to a partner of this CRM. Sub-tenants of the other CRM are kept apart.`}
        crumbs={whiteLabelCrumbs(crm, 'All Sub Tenants')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New sub-tenant
          </Button>
        }
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Total sub-tenants" value={summary.total} hint="Every status" icon={NetworkIcon} />
        <StatCard
          label="Active sub-tenants"
          value={summary.active}
          hint="Paying and in use"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Trial sub-tenants"
          value={summary.trial}
          hint="Not paying yet"
          icon={FlaskConicalIcon}
        />
        <StatCard
          label="Suspended sub-tenants"
          value={summary.suspended}
          hint="Locked until reactivated"
          icon={ShieldAlertIcon}
        />
        <StatCard
          label="Cancelled sub-tenants"
          value={summary.cancelled}
          hint="Have left the product"
          icon={XCircleIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Sub-tenants</CardTitle>
          <CardDescription>Choose a sub-tenant to see its partner, plan and history.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search sub-tenants"
            searchPlaceholder="Search by name, ID, partner, contact or email"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Sub-tenant status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={tenantStatusOptions}
            />
            <FilterSelect
              label="Partner"
              value={table.filters.partner}
              onValueChange={(v) => table.setFilter('partner', v)}
              allLabel="All partners"
              options={partnerOptions}
            />
            <FilterSelect
              label="Sub-tenant plan"
              value={table.filters.plan}
              onValueChange={(v) => table.setFilter('plan', v)}
              allLabel="All plans"
              options={planOptions}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(s) => s.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Sub-tenants of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={NetworkIcon}
                title="No sub-tenants match"
                description="Nothing matches the search and filters. Try fewer filters, or add a sub-tenant."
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
            noun="sub-tenants"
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
              <TenantStatusBadge status={selected.status} />
            </>
          )
        }
        description={
          selected
            ? `A sub-tenant of ${partnerName(partners, selected.partnerId)} in ${selected.headquarters.city || 'an unknown city'}.`
            : ''
        }
        footer={
          selected && (
            <Button variant="outline" onClick={() => setEditing(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit sub-tenant
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Sub-tenant ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                {
                  label: 'Last activity',
                  value: selected.lastActivityAt ? formatAgo(selected.lastActivityAt) : 'None yet',
                },
                { label: 'Users', value: String(selected.activeUserCount) },
                ...(selected.trialEndsAt
                  ? [{ label: 'Trial ends', value: formatDateTime(selected.trialEndsAt) }]
                  : []),
                ...(selected.suspendedAt
                  ? [
                      { label: 'Suspended', value: formatDateTime(selected.suspendedAt) },
                      { label: 'Reason', value: suspensionLabel(selected.suspensionReason) },
                    ]
                  : []),
                ...(selected.cancelledAt
                  ? [{ label: 'Cancelled', value: formatDateTime(selected.cancelledAt) }]
                  : []),
              ]}
            />
            <DetailsSection title="Contact">
              <DetailList
                items={[
                  { label: 'Contact person', value: selected.contactName },
                  { label: 'Email', value: selected.contactEmail },
                  { label: 'Phone', value: selected.contactPhone || '–' },
                ]}
              />
            </DetailsSection>
            <DetailsSection title="Parent white-label partner">
              {parent ? (
                <DetailList
                  items={[
                    { label: 'Partner', value: parent.name },
                    { label: 'Partner ID', value: <span className="font-mono text-xs">{parent.id}</span> },
                    { label: 'Status', value: <PartnerStatusBadge status={parent.status} /> },
                    { label: 'Contact', value: `${parent.contactName}, ${parent.contactEmail}` },
                    { label: 'Platform share', value: `${parent.platformSharePercent}% of each payment` },
                  ]}
                />
              ) : (
                <p className="text-muted-foreground text-sm">The partner was not found.</p>
              )}
            </DetailsSection>
            <DetailsSection title="Plan">
              <DetailList
                items={[
                  { label: 'Plan', value: planName(plans, selected.planId) },
                  {
                    label: 'Price',
                    value: selectedPlan
                      ? `${formatMoney(selectedPlan.priceMonthly, selectedPlan.currency)} per month`
                      : '–',
                  },
                  {
                    label: 'Kind',
                    value: selectedPlan?.resellerId ? 'The partner’s own package' : 'A platform plan',
                  },
                ]}
              />
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <SubTenantFormDialog
        crm={crm}
        subTenant={editing}
        subTenants={subTenants}
        partners={partners}
        plans={plans}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />
      <SuspendDialog
        title="Suspend this sub-tenant?"
        description={
          <>
            {toSuspend?.name} will be locked until it is reactivated. Its data is kept. Changes stay in this
            browser tab.
          </>
        }
        open={toSuspend !== null}
        onOpenChange={(open) => !open && setToSuspend(null)}
        onConfirm={(reason) => toSuspend && change(toSuspend, 'SUSPENDED', reason)}
      />
      <ConfirmDialog
        open={toChange !== null}
        onOpenChange={(open) => !open && setToChange(null)}
        title={confirm?.title ?? ''}
        description={
          <>
            {toChange?.sub.name}: {confirm?.text} Changes stay in this browser tab.
          </>
        }
        confirmLabel={confirm?.label ?? ''}
        destructive={confirm?.destructive}
        onConfirm={() => {
          if (!toChange) return
          change(toChange.sub, toChange.kind === 'cancel' ? 'CANCELLED' : 'ACTIVE')
        }}
      />
    </div>
  )
}
