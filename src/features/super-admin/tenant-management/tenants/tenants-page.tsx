'use client'

import {
  BanIcon,
  Building2Icon,
  CheckCircle2Icon,
  EyeIcon,
  FlaskConicalIcon,
  LogInIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  RepeatIcon,
  ShieldAlertIcon,
  XCircleIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { type Column, DataTable } from '@/components/admin/data-table'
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
import { formatAgo, formatDate } from '@/features/super-admin/platform-control/shared/format'
import { tenantCrumbs } from '@/features/super-admin/tenant-management/shared/crumbs'
import {
  BUSINESS_TYPE_LABEL,
  CRM_BUSINESS_TYPES,
  TenantStatusBadge,
  tenantStatusOptions,
} from '@/features/super-admin/tenant-management/shared/labels'
import {
  ChangePlanDialog,
  SuspendDialog,
} from '@/features/super-admin/tenant-management/tenants/tenant-action-dialogs'
import { LoginAsDialog } from '@/features/super-admin/tenant-management/tenants/login-as-dialog'
import { canLoginAs } from '@/features/super-admin/tenant-management/tenants/login-as'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { TenantFormDialog } from '@/features/super-admin/tenant-management/tenants/tenant-form-dialog'
import {
  DIRECT,
  TENANT_ACTIONS,
  planName,
  summarizeTenants,
} from '@/features/super-admin/tenant-management/tenants/tenants'
import type { CrmModule } from '@/lib/crm-module'
import { resellers } from '@/mocks/modules/white-label-reseller'
import type { Tenant } from '@/mocks/tenant-management/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectPlans } from '@/redux/commercial/commercial-slice'
import { selectTenants, tenantStatusChanged } from '@/redux/tenant-management/tenant-management-slice'

const PAGE_SIZE = 6

type Filters = { status: string; plan: string; type: string; source: string }
const INITIAL_FILTERS: Filters = { status: ALL, plan: ALL, type: ALL, source: ALL }

const SOURCE_OPTIONS = [
  { value: DIRECT, label: 'Direct (no partner)' },
  ...resellers.map((r) => ({ value: r.id, label: r.name })),
]

type Change = { tenant: Tenant; kind: 'activate' | 'reactivate' | 'cancel' }

/**
 * The tenants of one CRM product: plan, status, seats and contact. Tenants of the other CRM are kept apart.
 * Changes only affect this browser tab: no real account is provisioned, suspended or billed.
 */
export function TenantsPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const tenants = useAppSelector((state) => selectTenants(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const router = useRouter()
  const [loginOf, setLoginOf] = useState<Tenant | null>(null)
  const [editing, setEditing] = useState<Tenant | null>(null)
  const [creating, setCreating] = useState(false)
  const [planOf, setPlanOf] = useState<Tenant | null>(null)
  const [toSuspend, setToSuspend] = useState<Tenant | null>(null)
  const [toChange, setToChange] = useState<Change | null>(null)

  const summary = useMemo(() => summarizeTenants(tenants), [tenants])
  const crmLabel = crmOption(crm).label
  const searchText = useMemo(
    () => (t: Tenant) =>
      `${t.name} ${t.id} ${t.slug} ${t.contactName} ${t.contactEmail} ${t.primaryDomain} ${t.headquarters.city} ${planName(plans, t.planId)}`,
    [plans],
  )
  const sortValues = useMemo(
    () => ({
      name: (t: Tenant) => t.name,
      contact: (t: Tenant) => t.contactName,
      plan: (t: Tenant) => planName(plans, t.planId),
      status: (t: Tenant) => t.status,
      users: (t: Tenant) => t.activeUserCount,
      created: (t: Tenant) => t.createdAt,
      activity: (t: Tenant) => t.lastActivityAt ?? '',
    }),
    [plans],
  )
  const filterPredicates = {
    status: (t: Tenant, value: string) => t.status === value,
    plan: (t: Tenant, value: string) => t.planId === value,
    type: (t: Tenant, value: string) => t.businessType === value,
    source: (t: Tenant, value: string) => (value === DIRECT ? t.resellerId === null : t.resellerId === value),
  }
  const table = useTableState({
    rows: tenants,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'created', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const planOptions = plans.map((p) => ({ value: p.id, label: p.name }))
  const typeOptions = [...new Set([...CRM_BUSINESS_TYPES[crm], ...tenants.map((t) => t.businessType)])].map(
    (value) => ({ value, label: BUSINESS_TYPE_LABEL[value] }),
  )

  const change = (tenant: Tenant, status: Tenant['status']) => {
    dispatch(tenantStatusChanged({ crm, id: tenant.id, status, at: new Date().toISOString() }))
    const text = {
      ACTIVE: 'activated',
      CANCELLED: 'cancelled',
      SUSPENDED: 'suspended',
      TRIAL: 'moved to trial',
    }
    notify.success(`Tenant ${text[status]}`, `${tenant.name} was ${text[status]} in this session only.`)
  }

  const menuFor = (tenant: Tenant): RowAction[] => {
    const can = TENANT_ACTIONS[tenant.status]
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => router.push(detailsPath(tenant)) },
      { label: 'Edit tenant', icon: PencilIcon, onSelect: () => setEditing(tenant) },
    ]
    if (can.changePlan) {
      actions.push({ label: 'Change plan', icon: RepeatIcon, onSelect: () => setPlanOf(tenant) })
    }
    actions.push({
      label: 'Login as tenant',
      icon: LogInIcon,
      disabled: !canLoginAs(tenant),
      onSelect: () => setLoginOf(tenant),
    })
    if (can.activate) {
      actions.push({
        label: tenant.status === 'TRIAL' ? 'Activate tenant' : 'Reactivate tenant',
        icon: PowerIcon,
        separated: true,
        onSelect: () => setToChange({ tenant, kind: tenant.status === 'TRIAL' ? 'activate' : 'reactivate' }),
      })
    }
    if (can.suspend) {
      actions.push({
        label: 'Suspend tenant',
        icon: BanIcon,
        destructive: true,
        separated: !can.activate,
        onSelect: () => setToSuspend(tenant),
      })
    }
    if (can.cancel) {
      actions.push({
        label: 'Cancel tenant',
        icon: XCircleIcon,
        destructive: true,
        onSelect: () => setToChange({ tenant, kind: 'cancel' }),
      })
    }
    return actions
  }

  const detailsPath = (t: Tenant) => crmPath(crm, `/super-admin/tenants/${t.id}`)

  const columns: Column<Tenant>[] = [
    {
      id: 'name',
      header: 'Tenant',
      sortable: true,
      className: 'whitespace-normal',
      cell: (t) => (
        <div className="flex min-w-0 flex-col">
          <Link href={detailsPath(t)} className="text-primary text-left underline-offset-4 hover:underline">
            {t.name}
          </Link>
          <span className="text-muted-foreground font-mono text-xs">{t.id}</span>
        </div>
      ),
    },
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-normal',
      cell: (t) => (
        <div className="flex min-w-0 flex-col">
          <span>{t.contactName}</span>
          <span className="text-muted-foreground text-xs break-all">{t.contactEmail}</span>
        </div>
      ),
    },
    { id: 'plan', header: 'Plan', sortable: true, hideBelow: 'sm', cell: (t) => planName(plans, t.planId) },
    { id: 'status', header: 'Status', sortable: true, cell: (t) => <TenantStatusBadge status={t.status} /> },
    {
      id: 'users',
      header: 'Users',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (t) => `${t.activeUserCount} / ${t.seatLimit}`,
    },
    {
      id: 'created',
      header: 'Created',
      sortable: true,
      hideBelow: 'lg',
      cell: (t) => formatDate(t.createdAt),
    },
    {
      id: 'activity',
      header: 'Last activity',
      sortable: true,
      hideBelow: 'xl',
      cell: (t) => (t.lastActivityAt ? formatAgo(t.lastActivityAt) : '–'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (t) => <RowActionsMenu label={t.name} actions={menuFor(t)} />,
    },
  ]

  const confirmCopy: Record<
    Change['kind'],
    { title: string; label: string; destructive: boolean; text: string }
  > = {
    activate: {
      title: 'Activate this tenant?',
      label: 'Activate tenant',
      destructive: false,
      text: 'The trial ends and the tenant becomes an active, paying tenant.',
    },
    reactivate: {
      title: 'Reactivate this tenant?',
      label: 'Reactivate tenant',
      destructive: false,
      text: 'The tenant becomes active again.',
    },
    cancel: {
      title: 'Cancel this tenant?',
      label: 'Cancel tenant',
      destructive: true,
      text: 'The tenant is cancelled and loses access. Its record is kept, and it can be reactivated later.',
    },
  }
  const confirm = toChange ? confirmCopy[toChange.kind] : null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="All Tenants"
        description={`Every tenant of the ${crmLabel}: its plan, status, seats and contact. Tenants of the other CRM are kept apart.`}
        crumbs={tenantCrumbs(crm, 'All Tenants')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New tenant
          </Button>
        }
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Total tenants" value={summary.total} hint="Every status" icon={Building2Icon} />
        <StatCard
          label="Active tenants"
          value={summary.active}
          hint="Paying and in use"
          icon={CheckCircle2Icon}
        />
        <StatCard label="Trial tenants" value={summary.trial} hint="Not paying yet" icon={FlaskConicalIcon} />
        <StatCard
          label="Suspended tenants"
          value={summary.suspended}
          hint="Locked until reactivated"
          icon={ShieldAlertIcon}
        />
        <StatCard
          label="Cancelled tenants"
          value={summary.cancelled}
          hint="Have left the product"
          icon={XCircleIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Tenants</CardTitle>
          <CardDescription>Open a tenant to see its plan, credits, usage and modules.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search tenants"
            searchPlaceholder="Search by name, tenant ID, contact or email"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Tenant status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={tenantStatusOptions}
            />
            <FilterSelect
              label="Tenant plan"
              value={table.filters.plan}
              onValueChange={(v) => table.setFilter('plan', v)}
              allLabel="All plans"
              options={planOptions}
            />
            <FilterSelect
              label="Business type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="All business types"
              options={typeOptions}
            />
            <FilterSelect
              label="Tenant source"
              value={table.filters.source}
              onValueChange={(v) => table.setFilter('source', v)}
              allLabel="Direct and partners"
              options={SOURCE_OPTIONS}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(t) => t.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Tenants of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={Building2Icon}
                title="No tenants match"
                description="Nothing matches the search and filters. Try fewer filters, or add a tenant."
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
            noun="tenants"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <LoginAsDialog
        crm={crm}
        tenant={loginOf}
        open={loginOf !== null}
        onOpenChange={(open) => !open && setLoginOf(null)}
      />
      <TenantFormDialog
        crm={crm}
        tenant={editing}
        tenants={tenants}
        plans={plans}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />
      <ChangePlanDialog
        crm={crm}
        tenant={planOf}
        plans={plans}
        open={planOf !== null}
        onOpenChange={(open) => !open && setPlanOf(null)}
      />
      <SuspendDialog
        crm={crm}
        tenant={toSuspend}
        open={toSuspend !== null}
        onOpenChange={(open) => !open && setToSuspend(null)}
      />
      <ConfirmDialog
        open={toChange !== null}
        onOpenChange={(open) => !open && setToChange(null)}
        title={confirm?.title ?? ''}
        description={
          <>
            {toChange?.tenant.name}: {confirm?.text} Changes stay in this browser tab.
          </>
        }
        confirmLabel={confirm?.label ?? ''}
        destructive={confirm?.destructive}
        onConfirm={() => {
          if (!toChange) return
          change(toChange.tenant, toChange.kind === 'cancel' ? 'CANCELLED' : 'ACTIVE')
        }}
      />
    </div>
  )
}
