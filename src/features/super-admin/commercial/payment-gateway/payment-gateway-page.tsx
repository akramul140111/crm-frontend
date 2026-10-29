'use client'

import {
  CircleCheckIcon,
  CircleXIcon,
  CreditCardIcon,
  EyeIcon,
  PencilIcon,
  PercentIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  ServerIcon,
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadges } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { GatewayFormDialog } from '@/features/super-admin/commercial/payment-gateway/gateway-form-dialog'
import {
  applicableCrms,
  paymentsOf,
  subscriptionsUsing,
  successRate,
  summarizeGateways,
  type ProductScope,
} from '@/features/super-admin/commercial/payment-gateway/gateways'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import {
  formatDate,
  formatDateTime,
  formatPercent,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { GATEWAY_PROVIDERS, type Gateway } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  gatewayStatusChanged,
  selectGateways,
  selectSubscriptions,
  selectTransactions,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 6

type Filters = { status: string; provider: string; config: string }
const INITIAL_FILTERS: Filters = { status: ALL, provider: ALL, config: ALL }

const PROVIDER_LABEL = {
  STRIPE: 'Stripe',
  CHARGEBEE: 'Chargebee',
  MANUAL: 'Manual payment (Accounting)',
} as const

const SCOPE_OPTIONS = [
  { value: 'all', label: 'Both CRMs' },
  { value: 'mortgage', label: 'Mortgage CRM' },
  { value: 'realtor', label: 'Realtor CRM' },
]

const searchText = (g: Gateway) => `${g.name} ${g.provider} ${g.accountRef} ${g.methods.join(' ')}`

const filterPredicates = {
  status: (g: Gateway, value: string) => g.status === value,
  provider: (g: Gateway, value: string) => g.provider === value,
  config: (g: Gateway, value: string) => g.configStatus === value,
}

/**
 * Payment gateways, one page for both CRMs. The gateways are shared, but each one says which products may
 * use it and how, and the payment counts are kept per product: pick a product above to see only its payments.
 * `crm` is only the CRM the Super Admin is browsing from. Nothing here talks to a real provider.
 */
export function PaymentGatewayPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const gateways = useAppSelector(selectGateways)
  const mortgageTransactions = useAppSelector((state) => selectTransactions(state, 'mortgage'))
  const realtorTransactions = useAppSelector((state) => selectTransactions(state, 'realtor'))
  const mortgageSubscriptions = useAppSelector((state) => selectSubscriptions(state, 'mortgage'))
  const realtorSubscriptions = useAppSelector((state) => selectSubscriptions(state, 'realtor'))
  const [scope, setScope] = useState<ProductScope>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Gateway | null>(null)
  const [creating, setCreating] = useState(false)
  const [toSwitch, setToSwitch] = useState<Gateway | null>(null)

  const byCrm = useMemo(
    () => ({ mortgage: mortgageTransactions, realtor: realtorTransactions }),
    [mortgageTransactions, realtorTransactions],
  )
  const subsByCrm = useMemo(
    () => ({ mortgage: mortgageSubscriptions, realtor: realtorSubscriptions }),
    [mortgageSubscriptions, realtorSubscriptions],
  )
  const summary = useMemo(() => summarizeGateways(gateways, byCrm, scope), [gateways, byCrm, scope])
  const inView = useMemo(
    () => gateways.filter((g) => scope === 'all' || g.products[scope].enabled),
    [gateways, scope],
  )
  const transactionsInView = scope === 'all' ? [...byCrm.mortgage, ...byCrm.realtor] : byCrm[scope]

  const sortValues = useMemo(
    () => ({
      name: (g: Gateway) => g.name,
      status: (g: Gateway) => g.status,
      config: (g: Gateway) => g.configStatus,
      updated: (g: Gateway) => g.updatedAt,
    }),
    [],
  )
  const table = useTableState({
    rows: inView,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = gateways.find((g) => g.id === selectedId) ?? null

  const stamp = () => ({
    at: new Date().toISOString(),
    id: `gw_custom_${String(gateways.length + 1).padStart(3, '0')}`,
  })

  const switchStatus = (gateway: Gateway) => {
    const status = gateway.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    dispatch(gatewayStatusChanged({ id: gateway.id, status, at: new Date().toISOString() }))
    notify.success(
      status === 'ACTIVE' ? 'Gateway enabled' : 'Gateway disabled',
      `${gateway.name} was ${status === 'ACTIVE' ? 'enabled' : 'disabled'} in this session only.`,
    )
  }

  const columns: Column<Gateway>[] = [
    {
      id: 'name',
      header: 'Gateway',
      sortable: true,
      className: 'whitespace-normal',
      cell: (g) => (
        <div className="flex min-w-48 flex-col">
          <button
            type="button"
            className="text-primary text-left font-medium underline-offset-4 hover:underline"
            onClick={() => setSelectedId(g.id)}
          >
            {g.name}
          </button>
          <span className="text-muted-foreground text-xs">{PROVIDER_LABEL[g.provider]}</span>
        </div>
      ),
    },
    {
      id: 'methods',
      header: 'Payment methods',
      hideBelow: 'lg',
      className: 'whitespace-normal',
      cell: (g) => g.methods.map(humanize).join(', '),
    },
    { id: 'currencies', header: 'Currencies', hideBelow: 'xl', cell: (g) => g.currencies.join(', ') },
    {
      id: 'products',
      header: 'Used by',
      cell: (g) =>
        applicableCrms(g).length ? (
          <CrmBadges crms={applicableCrms(g)} />
        ) : (
          <span className="text-muted-foreground">No CRM</span>
        ),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (g) => <CommercialStatusBadge domain="gateway" value={g.status} />,
    },
    {
      id: 'config',
      header: 'Configuration',
      sortable: true,
      hideBelow: 'md',
      cell: (g) => <CommercialStatusBadge domain="config" value={g.configStatus} />,
    },
    {
      id: 'payments',
      header: 'Payments',
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (g) => {
        const p = paymentsOf(g.id, transactionsInView)
        return (
          <span>
            {p.succeeded} ok, {p.failed} failed
          </span>
        )
      },
    },
    {
      id: 'updated',
      header: 'Last updated',
      sortable: true,
      hideBelow: '2xl',
      cell: (g) => formatDate(g.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (g) => {
        const actions: RowAction[] = [
          { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(g.id) },
          { label: 'Edit gateway', icon: PencilIcon, onSelect: () => setEditing(g) },
          g.status === 'ACTIVE'
            ? {
                label: 'Disable gateway',
                icon: PowerOffIcon,
                destructive: true,
                separated: true,
                onSelect: () => setToSwitch(g),
              }
            : { label: 'Enable gateway', icon: PowerIcon, separated: true, onSelect: () => switchStatus(g) },
        ]
        return <RowActionsMenu label={g.name} actions={actions} />
      },
    },
  ]

  const scopeLabel = scope === 'all' ? 'both CRMs' : crmOption(scope).label
  const using = toSwitch ? subscriptionsUsing(toSwitch.id, subsByCrm) : 0

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Payment Gateway"
        description={`The payment gateways of the platform, shared by the Mortgage CRM and the Realtor CRM. You are browsing from the ${crmOption(crm).label}. Each gateway shows which CRMs may use it.`}
        crumbs={commercialCrumbs(crm, 'Payment Gateway')}
        badge={<Badge variant="secondary">Common to both CRMs</Badge>}
        actions={
          <>
            <FilterSelect
              label="Product view"
              value={scope}
              onValueChange={(value) => setScope(value as ProductScope)}
              options={SCOPE_OPTIONS}
            />
            <Button onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New gateway
            </Button>
          </>
        }
      />

      <StatGrid>
        <StatCard
          label="Configured gateways"
          value={summary.total}
          hint={`In view for ${scopeLabel}`}
          icon={ServerIcon}
        />
        <StatCard label="Active gateways" value={summary.active} hint="Accepting payments" icon={PowerIcon} />
        <StatCard
          label="Inactive gateways"
          value={summary.inactive}
          hint="Switched off"
          icon={PowerOffIcon}
        />
        <StatCard
          label="Successful payments"
          value={summary.succeeded}
          hint={`Charges of ${scopeLabel}`}
          icon={CircleCheckIcon}
        />
        <StatCard
          label="Failed payments"
          value={summary.failed}
          hint={`Charges of ${scopeLabel}`}
          icon={CircleXIcon}
        />
        <StatCard
          label="Payment success rate"
          value={summary.rate === null ? '–' : formatPercent(summary.rate)}
          hint="Succeeded of succeeded and failed"
          icon={PercentIcon}
        />
      </StatGrid>

      <Alert>
        <CreditCardIcon aria-hidden />
        <AlertTitle>Shared gateways, separate payments</AlertTitle>
        <AlertDescription>
          A gateway can serve both CRMs, but its payments are counted per CRM. Choose a product view to see
          the gateways and payments of one CRM only. Credentials are masked and never held here.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Gateways</CardTitle>
          <CardDescription>
            Providers, payment methods, currencies, and which CRMs each gateway is enabled for.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search gateways"
            searchPlaceholder="Search by name, provider or account"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Gateway status"
              value={table.filters.status}
              onValueChange={(value) => table.setFilter('status', value)}
              allLabel="All statuses"
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
            <FilterSelect
              label="Provider"
              value={table.filters.provider}
              onValueChange={(value) => table.setFilter('provider', value)}
              allLabel="All providers"
              options={GATEWAY_PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABEL[p] }))}
            />
            <FilterSelect
              label="Configuration"
              value={table.filters.config}
              onValueChange={(value) => table.setFilter('config', value)}
              allLabel="All configurations"
              options={[
                { value: 'CONNECTED', label: 'Connected' },
                { value: 'NEEDS_ATTENTION', label: 'Needs attention' },
                { value: 'NOT_CONFIGURED', label: 'Not configured' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(g) => g.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Payment gateways"
            empty={
              <EmptyResults
                icon={CreditCardIcon}
                title="No gateways match"
                description="Nothing matches the product view, search and filters. Try fewer filters."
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
            noun="gateways"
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
              <CommercialStatusBadge domain="gateway" value={selected.status} />
            </>
          )
        }
        description={
          selected ? `${PROVIDER_LABEL[selected.provider]}. Configuration and payments, by CRM.` : ''
        }
        footer={
          selected && (
            <Button variant="outline" onClick={() => setEditing(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit gateway
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                {
                  label: 'Configuration',
                  value: <CommercialStatusBadge domain="config" value={selected.configStatus} />,
                },
                {
                  label: 'Account reference',
                  value: <span className="font-mono text-xs">{selected.accountRef}</span>,
                },
                {
                  label: 'Credential',
                  value: <span className="font-mono text-xs">{selected.credentialMask}</span>,
                },
                { label: 'Reseller', value: selected.resellerId ?? 'Platform account' },
                { label: 'Payment methods', value: selected.methods.map(humanize).join(', ') },
                { label: 'Currencies', value: selected.currencies.join(', ') },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            {CRM_MODULES.map((product) => {
              const config = selected.products[product]
              const payments = paymentsOf(selected.id, byCrm[product])
              const rate = successRate(payments)
              return (
                <DetailsSection key={product} title={crmOption(product).label}>
                  <DetailList
                    items={[
                      {
                        label: 'Availability',
                        value: config.enabled ? 'Enabled' : 'Not enabled for this CRM',
                      },
                      { label: 'Statement descriptor', value: config.statementDescriptor || 'None' },
                      { label: 'Webhook', value: humanize(config.webhookStatus) },
                      { label: 'Successful payments', value: String(payments.succeeded) },
                      { label: 'Failed payments', value: String(payments.failed) },
                      { label: 'Pending payments', value: String(payments.pending) },
                      { label: 'Success rate', value: rate === null ? '–' : formatPercent(rate) },
                      { label: 'Volume collected', value: formatMoney(payments.volume) },
                    ]}
                  />
                </DetailsSection>
              )
            })}
          </>
        )}
      </DetailsSheet>

      <GatewayFormDialog
        gateway={editing}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
        stamp={stamp}
      />

      <ConfirmDialog
        open={toSwitch !== null}
        onOpenChange={(open) => !open && setToSwitch(null)}
        title="Disable this gateway?"
        description={
          <>
            {toSwitch?.name} will stop being offered for new payments.{' '}
            {using > 0
              ? `${using} active ${using === 1 ? 'subscription bills' : 'subscriptions bill'} through it and would need another gateway. `
              : 'No active subscription bills through it. '}
            You can enable it again at any time. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Disable gateway"
        destructive
        onConfirm={() => toSwitch && switchStatus(toSwitch)}
      />
    </div>
  )
}
