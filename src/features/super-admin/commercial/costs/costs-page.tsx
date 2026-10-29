'use client'

import {
  BotIcon,
  CloudIcon,
  CreditCardIcon,
  EyeIcon,
  HeadsetIcon,
  PiggyBankIcon,
  PlugIcon,
  PlusIcon,
  ReceiptIcon,
  ServerIcon,
  TrendingUpIcon,
  WalletIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { AddCostDialog } from '@/features/super-admin/commercial/costs/add-cost-dialog'
import {
  COST_PERIODS,
  computeCostPeriod,
  type CostPeriod,
} from '@/features/super-admin/commercial/costs/cost-periods'
import {
  computeCosts,
  costCategoryLabel,
  paymentProcessingCosts,
} from '@/features/super-admin/commercial/costs/costs'
import { ChangeHint } from '@/features/super-admin/commercial/revenue/period-section'
import {
  DEFAULT_PERIOD,
  PERIOD_LABEL,
  PERIOD_PREVIOUS,
} from '@/features/super-admin/commercial/revenue/periods'
import {
  BreakdownCard,
  ColumnsCard,
  LineTrendCard,
} from '@/features/super-admin/commercial/shared/commercial-charts'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DATE_RANGE_OPTIONS } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import {
  formatChange,
  formatMoney,
  formatMoneyWhole,
  monthLabel,
  CURRENT_MONTH,
} from '@/features/super-admin/commercial/shared/format'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { COST_CATEGORIES, COST_STATUSES, type CostRecord } from '@/mocks/commercial/types'
import { useAppSelector } from '@/redux/hooks'
import {
  selectCosts,
  selectGateways,
  selectInvoices,
  selectTransactions,
} from '@/redux/commercial/commercial-slice'
import { tenantName } from '@/features/super-admin/commercial/shared/lookups'

const PAGE_SIZE = 8

const PERIOD_OPTIONS = COST_PERIODS.map((value) => ({ value, label: PERIOD_LABEL[value] }))
/** What one chart bucket is called in a sentence. */
const PERIOD_CURRENT_HINT: Record<CostPeriod, string> = {
  DAILY: 'today',
  MONTHLY: 'this month',
  YEARLY: 'this year',
}
const BUCKET_UNIT: Record<CostPeriod, string> = {
  DAILY: 'day',
  MONTHLY: 'month',
  YEARLY: 'year, up to today’s date',
}

type Filters = { category: string; provider: string; status: string }
const INITIAL_FILTERS: Filters = { category: ALL, provider: ALL, status: ALL }

const EXPORT_COLUMNS = [
  { header: 'Cost ID', value: (c: CostRecord) => c.id },
  { header: 'Category', value: (c: CostRecord) => c.category },
  { header: 'Description', value: (c: CostRecord) => c.description },
  { header: 'Provider', value: (c: CostRecord) => c.provider },
  { header: 'Amount', value: (c: CostRecord) => c.amount },
  { header: 'Currency', value: (c: CostRecord) => c.currency },
  { header: 'Billing period', value: (c: CostRecord) => c.period },
  { header: 'Cost date', value: (c: CostRecord) => c.incurredOn ?? '' },
  { header: 'Customer', value: (c: CostRecord) => (c.tenantId ? tenantName(c.tenantId) : '') },
  { header: 'Status', value: (c: CostRecord) => c.status },
  { header: 'Recorded', value: (c: CostRecord) => c.recordedAt },
  { header: 'Notes', value: (c: CostRecord) => c.notes ?? '' },
]

const searchText = (c: CostRecord) =>
  `${c.id} ${c.description} ${c.provider} ${costCategoryLabel(c.category)}`

const sortValues = {
  category: (c: CostRecord) => c.category,
  description: (c: CostRecord) => c.description,
  provider: (c: CostRecord) => c.provider,
  amount: (c: CostRecord) => c.amount,
  period: (c: CostRecord) => c.period,
  status: (c: CostRecord) => c.status,
  recorded: (c: CostRecord) => c.recordedAt,
}

const filterPredicates = {
  category: (c: CostRecord, value: string) => c.category === value,
  provider: (c: CostRecord, value: string) => c.provider === value,
  status: (c: CostRecord, value: string) => c.status === value,
}

/**
 * Operating costs of one CRM product: hosting, AI and communications usage, storage, third-party services,
 * support and payment processing. The records are sample data, not provider invoices. Payment processing
 * fees are worked out from the product's transactions.
 */
export function CostsPage({ crm }: { crm: CrmModule }) {
  const transactions = useAppSelector((state) => selectTransactions(state, crm))
  const invoices = useAppSelector((state) => selectInvoices(state, crm))
  const gateways = useAppSelector(selectGateways)
  const stored = useAppSelector((state) => selectCosts(state, crm))
  const [range, setRange] = useState<string>(ALL)
  const [period, setPeriod] = useState<CostPeriod>(DEFAULT_PERIOD as CostPeriod)
  const [adding, setAdding] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const costs = useMemo(
    () => [...stored, ...paymentProcessingCosts(crm, transactions, gateways)],
    [crm, stored, transactions, gateways],
  )
  const data = useMemo(
    () => computeCosts({ costs, transactions, invoices, range, allMonths: COST_MONTHS }),
    [costs, transactions, invoices, range],
  )
  const { summary } = data
  const byPeriod = useMemo(
    () => computeCostPeriod({ crm, costs, transactions, invoices, period }),
    [crm, costs, transactions, invoices, period],
  )
  const { current, previous } = byPeriod
  const word = PERIOD_PREVIOUS[period]
  const unit = BUCKET_UNIT[period]
  // The Monthly view keeps the page's own months and breakdowns (which the date range narrows).
  const trend = period === 'MONTHLY' ? data.months : byPeriod.slices
  const byCategory = period === 'MONTHLY' ? data.byCategory : byPeriod.byCategory
  const byProvider = period === 'MONTHLY' ? data.byProvider : byPeriod.byProvider

  const table = useTableState({
    rows: data.records,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'period', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = data.records.find((c) => c.id === selectedId) ?? null
  const providerOptions = useMemo(
    () =>
      [...new Set(costs.map((c) => c.provider))]
        .sort()
        .map((provider) => ({ value: provider, label: provider })),
    [costs],
  )

  const columns: Column<CostRecord>[] = [
    {
      id: 'category',
      header: 'Category',
      sortable: true,
      cell: (c) => (
        <button
          type="button"
          className="text-primary text-left underline-offset-4 hover:underline"
          onClick={() => setSelectedId(c.id)}
        >
          {costCategoryLabel(c.category)}
        </button>
      ),
    },
    {
      id: 'description',
      header: 'Description',
      sortable: true,
      className: 'whitespace-normal',
      cell: (c) => c.description,
    },
    { id: 'provider', header: 'Provider', sortable: true, hideBelow: 'md', cell: (c) => c.provider },
    {
      id: 'amount',
      header: 'Amount',
      sortable: true,
      className: 'tabular-nums',
      cell: (c) => formatMoney(c.amount, c.currency),
    },
    {
      id: 'period',
      header: 'Billing period',
      sortable: true,
      hideBelow: 'sm',
      cell: (c) => monthLabel(c.period),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (c) => <CommercialStatusBadge domain="cost" value={c.status} />,
    },
    {
      id: 'recorded',
      header: 'Recorded',
      sortable: true,
      hideBelow: 'xl',
      cell: (c) => formatDateTime(c.recordedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (c) => (
        <RowActionsMenu
          label={`${c.description} ${monthLabel(c.period)}`}
          actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(c.id) }]}
        />
      ),
    },
  ]

  const crmLabel = crmOption(crm).label

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Cost Overview"
        description={`What it costs to run the ${crmLabel}: hosting, AI and communication usage, storage, third-party services, support and payment processing. The records are examples, not provider invoices.`}
        crumbs={commercialCrumbs(crm, 'Cost Overview')}
        badge={
          <>
            <CrmBadge crm={crm} />
            <Badge variant="outline" data-slot="period-badge">
              {PERIOD_LABEL[period]} · {byPeriod.label}
            </Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 sm:max-w-md sm:justify-end lg:max-w-none">
            <FilterSelect
              label="Time period"
              value={period}
              onValueChange={(value) => setPeriod(value as CostPeriod)}
              options={PERIOD_OPTIONS}
            />
            <FilterSelect
              label="Date range"
              value={range}
              onValueChange={setRange}
              allLabel="All time"
              options={DATE_RANGE_OPTIONS}
            />
            <ExportButton rows={table.filteredRows} columns={EXPORT_COLUMNS} filename={`costs-${crm}.csv`} />
            <Button onClick={() => setAdding(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add cost
            </Button>
          </div>
        }
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard
          label="Total costs"
          value={formatMoney(current.total)}
          hint={
            <>
              All categories, {byPeriod.label}
              <br />
              <ChangeHint
                current={current.total}
                previous={previous.total}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={ReceiptIcon}
        />
        <StatCard
          label="AWS cost"
          value={formatMoney(current.aws)}
          hint={
            <>
              Amazon Web Services
              <br />
              <ChangeHint
                current={current.aws}
                previous={previous.aws}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={ServerIcon}
        />
        <StatCard
          label="Third-party integration cost"
          value={formatMoney(current.thirdParty)}
          hint={
            <>
              Data, e-signature and other services
              <br />
              <ChangeHint
                current={current.thirdParty}
                previous={previous.thirdParty}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={PlugIcon}
        />
        <StatCard
          label="Monthly operating costs"
          value={formatMoney(summary.monthly)}
          hint={`${monthLabel(CURRENT_MONTH)}, accrued so far`}
          icon={WalletIcon}
        />
        <StatCard
          label="Infrastructure"
          value={formatMoney(current.infrastructure)}
          hint={
            <>
              Hosting and databases
              <br />
              <ChangeHint
                current={current.infrastructure}
                previous={previous.infrastructure}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={CloudIcon}
        />
        <StatCard
          label="AI and model usage"
          value={formatMoney(current.ai)}
          hint={
            <>
              Tokens and AI voice calls
              <br />
              <ChangeHint
                current={current.ai}
                previous={previous.ai}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={BotIcon}
        />
        <StatCard
          label="Payment processing"
          value={formatMoney(current.processing)}
          hint={
            <>
              Fees kept by the gateways
              <br />
              <ChangeHint
                current={current.processing}
                previous={previous.processing}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={CreditCardIcon}
        />
        <StatCard
          label="Support and operations"
          value={formatMoney(current.support)}
          hint={
            <>
              Customer support and onboarding
              <br />
              <ChangeHint
                current={current.support}
                previous={previous.support}
                previousWord={word}
                noun="cost"
                increaseIsBad
              />
            </>
          }
          icon={HeadsetIcon}
        />
        <StatCard
          label="Cost growth"
          value={formatChange(byPeriod.growth)}
          valueClassName={byPeriod.growth !== null && byPeriod.growth > 0 ? 'text-destructive' : undefined}
          hint={
            byPeriod.growth === null
              ? `No cost ${word} to compare with`
              : `${formatMoney(current.total)} against ${formatMoney(previous.total)} ${word}`
          }
          icon={TrendingUpIcon}
        />
        <StatCard
          label="Profit margin"
          value={byPeriod.margin === null ? '–' : `${Math.round(byPeriod.margin)}%`}
          hint={
            byPeriod.netRevenue === null
              ? `No revenue collected ${PERIOD_CURRENT_HINT[period]}`
              : `${formatMoneyWhole(byPeriod.netRevenue)} collected revenue less costs, ${byPeriod.label}`
          }
          icon={PiggyBankIcon}
        />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <LineTrendCard
          title="Cost trend"
          description={`Total costs of each ${period === 'MONTHLY' ? 'billing period' : unit}.`}
          data={trend}
          series={[{ key: 'costs', label: 'Costs', color: 'var(--chart-4)' }]}
        />
        <ColumnsCard
          title="Costs against revenue"
          description={`Each ${unit}'s costs next to the revenue collected in it.`}
          data={trend}
          series={[
            { key: 'revenue', label: 'Revenue', color: 'var(--chart-3)' },
            { key: 'costs', label: 'Costs', color: 'var(--chart-4)' },
          ]}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownCard
          title="Costs by category"
          description={
            period === 'MONTHLY' ? 'Where the money goes.' : `Where the money goes, ${byPeriod.label}.`
          }
          items={byCategory}
        />
        <BreakdownCard
          title="Costs by provider"
          description={
            period === 'MONTHLY'
              ? 'Which providers cost the most.'
              : `Which providers cost the most, ${byPeriod.label}.`
          }
          items={byProvider}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cost records</CardTitle>
          <CardDescription>One record per cost line and billing period for the {crmLabel}.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search costs"
            searchPlaceholder="Search by description, provider or category"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Cost category"
              value={table.filters.category}
              onValueChange={(value) => table.setFilter('category', value)}
              allLabel="All categories"
              options={COST_CATEGORIES.map((c) => ({ value: c, label: costCategoryLabel(c) }))}
            />
            <FilterSelect
              label="Provider"
              value={table.filters.provider}
              onValueChange={(value) => table.setFilter('provider', value)}
              allLabel="All providers"
              options={providerOptions}
            />
            <FilterSelect
              label="Cost status"
              value={table.filters.status}
              onValueChange={(value) => table.setFilter('status', value)}
              allLabel="All statuses"
              options={COST_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(c) => c.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Cost records of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={ReceiptIcon}
                title="No cost records match"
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

      <AddCostDialog crm={crm} costs={stored} open={adding} onOpenChange={setAdding} />

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.description}</span>
              <CommercialStatusBadge domain="cost" value={selected.status} />
            </>
          )
        }
        description={
          selected ? `${costCategoryLabel(selected.category)} cost for ${monthLabel(selected.period)}.` : ''
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Cost ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Category', value: costCategoryLabel(selected.category) },
                { label: 'Provider', value: selected.provider },
                { label: 'Billing period', value: monthLabel(selected.period) },
                ...(selected.incurredOn ? [{ label: 'Cost date', value: selected.incurredOn }] : []),
                ...(selected.tenantId ? [{ label: 'Customer', value: tenantName(selected.tenantId) }] : []),
                { label: 'Recorded', value: formatDateTime(selected.recordedAt) },
                ...(selected.notes ? [{ label: 'Notes', value: selected.notes }] : []),
              ]}
            />
            <DetailsSection title="Amount">
              <DetailList
                items={[
                  { label: 'Amount', value: formatMoney(selected.amount, selected.currency) },
                  { label: 'Currency', value: selected.currency },
                ]}
              />
              <p className="text-muted-foreground text-sm">
                {selected.category === 'PAYMENT_PROCESSING'
                  ? 'Worked out from the fees on this product’s succeeded charges, so it matches the Transaction Ledger.'
                  : 'An example amount, not a provider invoice.'}
              </p>
            </DetailsSection>
          </>
        )}
      </DetailsSheet>
    </div>
  )
}
