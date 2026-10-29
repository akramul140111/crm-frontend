'use client'

import {
  BanIcon,
  CheckCircle2Icon,
  EyeIcon,
  HandshakeIcon,
  HourglassIcon,
  LogInIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  ShieldAlertIcon,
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
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { usePartnerImpersonation } from '@/features/super-admin/white-label/partners/use-partner-impersonation'
import { PartnerFormDialog } from '@/features/super-admin/white-label/partners/partner-form-dialog'
import { PARTNER_ACTIONS, summarizePartners } from '@/features/super-admin/white-label/partners/partners'
import { whiteLabelCrumbs } from '@/features/super-admin/white-label/shared/crumbs'
import {
  PartnerStatusBadge,
  gatewayOptions,
  partnerStatusOptions,
} from '@/features/super-admin/white-label/shared/labels'
import { planName, subTenantsOf } from '@/features/super-admin/white-label/shared/records'
import { SuspendDialog } from '@/features/super-admin/white-label/shared/suspend-dialog'
import type { CrmModule } from '@/lib/crm-module'
import type { Partner } from '@/mocks/white-label/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  partnerStatusChanged,
  selectPartnerPlans,
  selectPartners,
  selectSubTenants,
} from '@/redux/white-label/white-label-slice'

const PAGE_SIZE = 5

type Filters = { status: string; plan: string; gateway: string }
const INITIAL_FILTERS: Filters = { status: ALL, plan: ALL, gateway: ALL }

const filterPredicates = {
  status: (p: Partner, value: string) => p.status === value,
  plan: (p: Partner, value: string) => p.planId === value,
  gateway: (p: Partner, value: string) => p.gatewayStatus === value,
}

type Change = { partner: Partner; kind: 'activate' | 'reactivate' }

/**
 * The white-label partners of one CRM product: their plan package, platform share, sub-tenants and revenue.
 * Partners of the other CRM are kept apart. Changes only affect this browser tab: no real account is provisioned,
 * suspended or paid.
 */
export function PartnersPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const partners = useAppSelector((state) => selectPartners(state, crm))
  const plans = useAppSelector((state) => selectPartnerPlans(state, crm))
  const subTenants = useAppSelector((state) => selectSubTenants(state, crm))
  const router = useRouter()
  const impersonation = usePartnerImpersonation(crm)
  const [editing, setEditing] = useState<Partner | null>(null)
  const [creating, setCreating] = useState(false)
  const [toSuspend, setToSuspend] = useState<Partner | null>(null)
  const [toChange, setToChange] = useState<Change | null>(null)

  const summary = useMemo(() => summarizePartners(partners), [partners])
  const crmLabel = crmOption(crm).label
  const count = (id: string) => subTenantsOf(subTenants, id).length
  const searchText = (p: Partner) =>
    `${p.name} ${p.legalName} ${p.id} ${p.contactName} ${p.contactEmail} ${p.contactPhone} ${p.billingEmail}`
  const sortValues = useMemo(
    () => ({
      name: (p: Partner) => p.name,
      contact: (p: Partner) => p.contactName,
      subTenants: (p: Partner) => subTenantsOf(subTenants, p.id).length,
      plan: (p: Partner) => planName(plans, p.planId),
      share: (p: Partner) => p.platformSharePercent,
      status: (p: Partner) => p.status,
      registered: (p: Partner) => p.createdAt,
    }),
    [plans, subTenants],
  )
  const table = useTableState({
    rows: partners,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'registered', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const packageOptions = plans.filter((p) => p.resellerId).map((p) => ({ value: p.id, label: p.name }))

  const change = (partner: Partner, status: Partner['status'], reason?: string) => {
    dispatch(partnerStatusChanged({ crm, id: partner.id, status, reason, at: new Date().toISOString() }))
    const text = { ACTIVE: 'activated', SUSPENDED: 'suspended', PENDING: 'moved to pending' }
    notify.success(`Partner ${text[status]}`, `${partner.name} was ${text[status]} in this session only.`)
  }

  const menuFor = (partner: Partner): RowAction[] => {
    const can = PARTNER_ACTIONS[partner.status]
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => router.push(detailsPath(partner)) },
      { label: 'Edit partner', icon: PencilIcon, onSelect: () => setEditing(partner) },
      {
        label: 'Login as partner',
        icon: LogInIcon,
        onSelect: () => impersonation.request(partner),
      },
    ]
    if (can.activate) {
      actions.push({
        label: 'Activate partner',
        icon: PowerIcon,
        separated: true,
        onSelect: () => setToChange({ partner, kind: 'activate' }),
      })
    }
    if (can.reactivate) {
      actions.push({
        label: 'Reactivate partner',
        icon: PowerIcon,
        separated: true,
        onSelect: () => setToChange({ partner, kind: 'reactivate' }),
      })
    }
    if (can.suspend) {
      actions.push({
        label: 'Suspend partner',
        icon: BanIcon,
        destructive: true,
        separated: true,
        onSelect: () => setToSuspend(partner),
      })
    }
    return actions
  }

  const detailsPath = (p: Partner) => crmPath(crm, `/super-admin/white-label-partners/${p.id}`)

  const columns: Column<Partner>[] = [
    {
      id: 'name',
      header: 'Partner',
      sortable: true,
      className: 'whitespace-normal',
      cell: (p) => (
        <div className="flex min-w-0 flex-col">
          <Link href={detailsPath(p)} className="text-primary text-left underline-offset-4 hover:underline">
            {p.name}
          </Link>
          <span className="text-muted-foreground font-mono text-xs">{p.id}</span>
        </div>
      ),
    },
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-normal',
      cell: (p) => (
        <div className="flex min-w-0 flex-col">
          <span>{p.contactName}</span>
          <span className="text-muted-foreground text-xs break-all">{p.contactEmail}</span>
        </div>
      ),
    },
    {
      id: 'subTenants',
      header: 'Sub-tenants',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (p) => `${count(p.id)} / ${p.maxSubTenants}`,
    },
    {
      id: 'plan',
      header: 'Plan',
      sortable: true,
      hideBelow: 'xl',
      className: 'whitespace-normal',
      cell: (p) => planName(plans, p.planId),
    },
    {
      id: 'share',
      header: 'Platform share',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (p) => `${p.platformSharePercent}%`,
    },
    { id: 'status', header: 'Status', sortable: true, cell: (p) => <PartnerStatusBadge status={p.status} /> },
    {
      id: 'registered',
      header: 'Registered',
      sortable: true,
      hideBelow: 'lg',
      cell: (p) => formatDate(p.createdAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (p) => <RowActionsMenu label={p.name} actions={menuFor(p)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="White Label Partners"
        description={`The white-label partners of the ${crmLabel}: their plan package, platform share, sub-tenants and revenue. Partners of the other CRM are kept apart.`}
        crumbs={whiteLabelCrumbs(crm, 'White Label Partners')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New partner
          </Button>
        }
      />

      <StatGrid>
        <StatCard label="Total partners" value={summary.total} hint="Every status" icon={HandshakeIcon} />
        <StatCard
          label="Active partners"
          value={summary.active}
          hint="Live and selling"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Pending partners"
          value={summary.pending}
          hint="Not activated yet"
          icon={HourglassIcon}
        />
        <StatCard
          label="Suspended partners"
          value={summary.suspended}
          hint="Locked until reactivated"
          icon={ShieldAlertIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Partners</CardTitle>
          <CardDescription>
            Open a partner to see its sub-tenants, plans, credits and revenue.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search partners"
            searchPlaceholder="Search by name, company, email or partner ID"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Partner status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={partnerStatusOptions}
            />
            <FilterSelect
              label="Partner plan"
              value={table.filters.plan}
              onValueChange={(v) => table.setFilter('plan', v)}
              allLabel="All plans"
              options={packageOptions}
            />
            <FilterSelect
              label="Gateway"
              value={table.filters.gateway}
              onValueChange={(v) => table.setFilter('gateway', v)}
              allLabel="Any gateway state"
              options={gatewayOptions}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(p) => p.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`White-label partners of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={HandshakeIcon}
                title="No partners match"
                description="Nothing matches the search and filters. Try fewer filters, or add a partner."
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
            noun="partners"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      {impersonation.dialog}
      <PartnerFormDialog
        crm={crm}
        partner={editing}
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
        title="Suspend this partner?"
        description={
          <>
            {toSuspend?.name} will be locked in the {crmLabel} until it is reactivated. Its sub-tenants and
            data are kept. Changes stay in this browser tab.
          </>
        }
        open={toSuspend !== null}
        onOpenChange={(open) => !open && setToSuspend(null)}
        onConfirm={(reason) => toSuspend && change(toSuspend, 'SUSPENDED', reason)}
      />
      <ConfirmDialog
        open={toChange !== null}
        onOpenChange={(open) => !open && setToChange(null)}
        title={toChange?.kind === 'activate' ? 'Activate this partner?' : 'Reactivate this partner?'}
        description={
          <>
            {toChange?.partner.name} becomes an active partner of the {crmLabel} and can have sub-tenants.
            Changes stay in this browser tab.
          </>
        }
        confirmLabel={toChange?.kind === 'activate' ? 'Activate partner' : 'Reactivate partner'}
        onConfirm={() => toChange && change(toChange.partner, 'ACTIVE')}
      />
    </div>
  )
}
