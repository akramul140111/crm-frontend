'use client'

import { BanknoteIcon, EyeIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  BreakdownCard,
  ColumnsCard,
  LineTrendCard,
} from '@/features/super-admin/commercial/shared/commercial-charts'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DATE_RANGE_OPTIONS } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { gatewayName, planName, tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import { computePeriodRevenue } from '@/features/super-admin/commercial/revenue/period-revenue'
import { PeriodCards, SourceTable } from '@/features/super-admin/commercial/revenue/period-section'
import {
  DEFAULT_PERIOD,
  PERIOD_LABEL,
  REVENUE_PERIODS,
  type RevenuePeriod,
} from '@/features/super-admin/commercial/revenue/periods'
import { computeRevenue, type RevenueRecord } from '@/features/super-admin/commercial/revenue/revenue'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { PAYMENT_METHODS, TRANSACTION_STATUSES } from '@/mocks/commercial/types'
import { useAppSelector } from '@/redux/hooks'
import {
  selectGateways,
  selectInvoices,
  selectPlans,
  selectSubscriptions,
  selectTransactions,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 8

const PERIOD_OPTIONS = REVENUE_PERIODS.map((value) => ({ value, label: PERIOD_LABEL[value] }))
/** What one chart bucket is called in a sentence. */
const BUCKET_UNIT: Record<RevenuePeriod, string> = {
  DAILY: 'day',
  WEEKLY: 'week',
  MONTHLY: 'month',
  YEARLY: 'year, up to today’s date',
}

type Filters = { status: string; plan: string; method: string; tenant: string }
const INITIAL_FILTERS: Filters = { status: ALL, plan: ALL, method: ALL, tenant: ALL }

const EXPORT_COLUMNS = [
  { header: 'Revenue ID', value: (r: RevenueRecord) => r.id },
  { header: 'Reference', value: (r: RevenueRecord) => r.reference },
  { header: 'Tenant', value: (r: RevenueRecord) => tenantName(r.tenantId) },
  { header: 'Type', value: (r: RevenueRecord) => r.type },
  { header: 'Status', value: (r: RevenueRecord) => r.status },
  { header: 'Amount', value: (r: RevenueRecord) => r.amount },
  { header: 'Currency', value: (r: RevenueRecord) => r.currency },
  { header: 'Gateway fee', value: (r: RevenueRecord) => r.fee },
  { header: 'Net', value: (r: RevenueRecord) => r.net },
  { header: 'Invoice', value: (r: RevenueRecord) => r.invoiceNumber },
  { header: 'Date', value: (r: RevenueRecord) => r.occurredAt },
]

const sortValues = {
  id: (r: RevenueRecord) => r.id,
  tenant: (r: RevenueRecord) => tenantName(r.tenantId),
  amount: (r: RevenueRecord) => r.amount,
  date: (r: RevenueRecord) => r.occurredAt,
  status: (r: RevenueRecord) => r.status,
}

/**
 * Revenue of one CRM product, worked out from that product's transactions and subscriptions. Collected revenue
 * (succeeded charges less refunds) is kept apart from recurring revenue (the monthly value of active
 * subscriptions), which is a projection, not money received.
 */
export function RevenuePage({ crm }: { crm: CrmModule }) {
  const transactions = useAppSelector((state) => selectTransactions(state, crm))
  const invoices = useAppSelector((state) => selectInvoices(state, crm))
  const subscriptions = useAppSelector((state) => selectSubscriptions(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const gateways = useAppSelector(selectGateways)
  const mortgageTransactions = useAppSelector((state) => selectTransactions(state, 'mortgage'))
  const realtorTransactions = useAppSelector((state) => selectTransactions(state, 'realtor'))
  const mortgageInvoices = useAppSelector((state) => selectInvoices(state, 'mortgage'))
  const realtorInvoices = useAppSelector((state) => selectInvoices(state, 'realtor'))
  const mortgageSubscriptions = useAppSelector((state) => selectSubscriptions(state, 'mortgage'))
  const realtorSubscriptions = useAppSelector((state) => selectSubscriptions(state, 'realtor'))
  const [range, setRange] = useState<string>(ALL)
  const [period, setPeriod] = useState<RevenuePeriod>(DEFAULT_PERIOD)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const data = useMemo(
    () => computeRevenue({ transactions, invoices, subscriptions, plans, range, allMonths: COST_MONTHS }),
    [transactions, invoices, subscriptions, plans, range],
  )

  // The period cards and charts of both CRMs, each from its own records. The page's own CRM drives the page;
  // the other one only feeds its comparison card.
  const byCrm = useMemo(
    () => ({
      mortgage: computePeriodRevenue({
        crm: 'mortgage',
        transactions: mortgageTransactions,
        invoices: mortgageInvoices,
        subscriptions: mortgageSubscriptions,
        period,
      }),
      realtor: computePeriodRevenue({
        crm: 'realtor',
        transactions: realtorTransactions,
        invoices: realtorInvoices,
        subscriptions: realtorSubscriptions,
        period,
      }),
    }),
    [
      period,
      mortgageTransactions,
      mortgageInvoices,
      mortgageSubscriptions,
      realtorTransactions,
      realtorInvoices,
      realtorSubscriptions,
    ],
  )
  const periodRevenue = byCrm[crm]
  // Monthly keeps the page's existing month series (which follows the date range); the other periods use their own.
  const chartData = period === 'MONTHLY' ? data.months : periodRevenue.slices
  const unit = BUCKET_UNIT[period]

  const filterPredicates = useMemo(
    () => ({
      status: (r: RevenueRecord, value: string) => r.status === value,
      plan: (r: RevenueRecord, value: string) => r.planId === value,
      method: (r: RevenueRecord, value: string) => r.method === value,
      tenant: (r: RevenueRecord, value: string) => r.tenantId === value,
    }),
    [],
  )
  const searchText = useMemo(
    () => (r: RevenueRecord) =>
      `${r.id} ${r.reference} ${tenantName(r.tenantId)} ${r.invoiceNumber ?? ''} ${planName(plans, r.planId)}`,
    [plans],
  )
  const table = useTableState({
    rows: data.records,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'date', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = data.records.find((r) => r.id === selectedId) ?? null

  const tenantOptions = useMemo(
    () =>
      [...new Set(data.records.map((r) => r.tenantId))]
        .map((id) => ({ value: id, label: tenantName(id) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [data.records],
  )
  const planOptions = useMemo(
    () => plans.map((p) => ({ value: p.id, label: p.name })).sort((a, b) => a.label.localeCompare(b.label)),
    [plans],
  )

  const columns: Column<RevenueRecord>[] = [
    {
      id: 'id',
      header: 'Revenue ID',
      sortable: true,
      cell: (r) => (
        <button
          type="button"
          className="text-primary font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => setSelectedId(r.id)}
        >
          {r.id}
        </button>
      ),
    },
    { id: 'tenant', header: 'Customer', sortable: true, cell: (r) => tenantName(r.tenantId) },
    { id: 'plan', header: 'Plan', hideBelow: 'lg', cell: (r) => planName(plans, r.planId) },
    {
      id: 'amount',
      header: 'Amount',
      sortable: true,
      className: 'tabular-nums',
      cell: (r) => formatMoney(r.amount, r.currency),
    },
    { id: 'method', header: 'Method', hideBelow: 'xl', cell: (r) => humanize(r.method) },
    {
      id: 'status',
      header: 'Payment status',
      sortable: true,
      cell: (r) => <CommercialStatusBadge domain="transaction" value={r.status} />,
    },
    {
      id: 'date',
      header: 'Date',
      sortable: true,
      hideBelow: 'md',
      cell: (r) => formatDateTime(r.occurredAt),
    },
    { id: 'invoice', header: 'Invoice', hideBelow: '2xl', cell: (r) => r.invoiceNumber ?? 'None' },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={r.id}
          actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(r.id) }]}
        />
      ),
    },
  ]

  const crmLabel = crmOption(crm).label

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Revenue Overview"
        description={`Money collected from ${crmLabel} customers, and the recurring revenue their subscriptions are worth. Collected revenue is what was paid; recurring revenue is a projection.`}
        crumbs={commercialCrumbs(crm, 'Revenue Overview')}
        badge={
          <span className="flex flex-wrap items-center gap-2">
            <CrmBadge crm={crm} />
            <Badge variant="outline" data-slot="period-badge">
              {PERIOD_LABEL[period]} · {periodRevenue.label}
            </Badge>
          </span>
        }
        actions={
          <>
            <FilterSelect
              label="Time period"
              value={period}
              onValueChange={(value) => setPeriod(value as RevenuePeriod)}
              options={PERIOD_OPTIONS}
            />
            <FilterSelect
              label="Date range"
              value={range}
              onValueChange={setRange}
              allLabel="All time"
              options={DATE_RANGE_OPTIONS}
            />
            <ExportButton
              rows={table.filteredRows}
              columns={EXPORT_COLUMNS}
              filename={`revenue-${crm}.csv`}
            />
          </>
        }
      />

      <PeriodCards crm={crm} period={period} byCrm={byCrm} />

      <div className="grid gap-4 lg:grid-cols-2">
        <LineTrendCard
          title="Revenue trend"
          description={`Collected revenue each ${unit}, with the recurring revenue the subscriptions were worth.`}
          data={chartData}
          series={[
            { key: 'revenue', label: 'Collected', color: 'var(--chart-3)' },
            { key: 'mrr', label: 'Recurring (MRR)', color: 'var(--chart-5)' },
          ]}
        />
        <ColumnsCard
          title={`${PERIOD_LABEL[period]} comparison`}
          description={`Charges collected and refunds paid back in each ${unit}.`}
          data={chartData}
          series={[
            { key: 'charges', label: 'Charges', color: 'var(--chart-2)' },
            { key: 'refunds', label: 'Refunds', color: 'var(--chart-4)' },
          ]}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <BreakdownCard title="By plan" description="Collected revenue per plan." items={data.byPlan} />
        <BreakdownCard
          title="By payment status"
          description="Charges by how they ended."
          items={data.byStatus}
        />
        <BreakdownCard
          title="By customer"
          description="Collected revenue per customer."
          items={data.byTenant}
        />
        <BreakdownCard
          title="By payment method"
          description="Collected revenue per method."
          items={data.byMethod}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ColumnsCard
          title="Revenue over time"
          description={`Total revenue of every source each ${unit}.`}
          data={periodRevenue.slices}
          series={[{ key: 'total', label: 'All sources', color: 'var(--chart-3)' }]}
        />
        <BreakdownCard
          title="Revenue by source"
          description={`Every source of ${periodRevenue.label}.`}
          items={[
            { label: 'Tenant Revenue', value: periodRevenue.current.tenant },
            { label: 'White Label Partner Revenue', value: periodRevenue.current.wlp },
            { label: 'Add-ons Revenue', value: periodRevenue.current.addOn },
            { label: 'Optional Modules Revenue', value: periodRevenue.current.optional },
            { label: 'AI Credit Revenue', value: periodRevenue.current.aiCredit },
          ].sort((a, b) => b.value - a.value)}
        />
      </div>

      <SourceTable revenue={periodRevenue} />

      <Card>
        <CardHeader>
          <CardTitle>Revenue records</CardTitle>
          <CardDescription>
            Every charge and refund of the {crmLabel}. A refund is shown as a negative amount.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search revenue"
            searchPlaceholder="Search by ID, customer or invoice"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Payment status"
              value={table.filters.status}
              onValueChange={(value) => table.setFilter('status', value)}
              allLabel="All statuses"
              options={TRANSACTION_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
            />
            <FilterSelect
              label="Plan"
              value={table.filters.plan}
              onValueChange={(value) => table.setFilter('plan', value)}
              allLabel="All plans"
              options={planOptions}
            />
            <FilterSelect
              label="Payment method"
              value={table.filters.method}
              onValueChange={(value) => table.setFilter('method', value)}
              allLabel="All methods"
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: humanize(m) }))}
            />
            <FilterSelect
              label="Customer"
              value={table.filters.tenant}
              onValueChange={(value) => table.setFilter('tenant', value)}
              allLabel="All customers"
              options={tenantOptions}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(r) => r.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Revenue records of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={BanknoteIcon}
                title="No revenue records match"
                description="Nothing matches the date range, search and filters. Try fewer filters."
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
            noun="records"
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
              <span className="font-mono text-sm">{selected.id}</span>
              <CommercialStatusBadge domain="transaction" value={selected.status} />
            </>
          )
        }
        description={selected ? `${humanize(selected.type)} for ${tenantName(selected.tenantId)}.` : ''}
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Customer', value: tenantName(selected.tenantId) },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Plan', value: planName(plans, selected.planId) },
                { label: 'Invoice', value: selected.invoiceNumber ?? 'None' },
                { label: 'Payment method', value: selected.methodLabel },
                { label: 'Gateway', value: gatewayName(gateways, selected.gatewayId) },
                {
                  label: 'Gateway reference',
                  value: <span className="font-mono text-xs">{selected.reference}</span>,
                },
                { label: 'Date', value: formatDateTime(selected.occurredAt) },
              ]}
            />
            <DetailsSection title="Amounts">
              <DetailList
                items={[
                  {
                    label: selected.type === 'REFUND' ? 'Refunded' : 'Amount',
                    value: formatMoney(selected.amount, selected.currency),
                  },
                  { label: 'Gateway fee', value: formatMoney(selected.fee, selected.currency) },
                  { label: 'Net amount', value: formatMoney(selected.net, selected.currency) },
                  { label: 'Currency', value: selected.currency },
                ]}
              />
            </DetailsSection>
          </>
        )}
      </DetailsSheet>
    </div>
  )
}
