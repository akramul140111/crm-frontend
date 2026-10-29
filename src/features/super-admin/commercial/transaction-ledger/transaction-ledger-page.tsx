'use client'

import {
  ArrowLeftRightIcon,
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  CoinsIcon,
  EyeIcon,
  ReceiptTextIcon,
  Undo2Icon,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DATE_RANGE_OPTIONS, inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney, formatMoneyWhole } from '@/features/super-admin/commercial/shared/format'
import {
  gatewayName,
  gatewayShortName,
  planName,
  tenantName,
} from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import {
  netAmount,
  refundsOf,
  relatedTo,
  signedAmount,
  summarizeLedger,
} from '@/features/super-admin/commercial/transaction-ledger/ledger'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { TRANSACTION_STATUSES, TRANSACTION_TYPES, type Transaction } from '@/mocks/commercial/types'
import { useAppSelector } from '@/redux/hooks'
import {
  selectGateways,
  selectInvoices,
  selectPlans,
  selectTransactions,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 8

type Filters = { status: string; gateway: string; type: string; range: string }
const INITIAL_FILTERS: Filters = { status: ALL, gateway: ALL, type: ALL, range: ALL }

/**
 * Every payment, refund, credit, proration and adjustment of one CRM product, newest first. The ledger is
 * a record: it cannot start a payment or a refund. Refunds here are sample records.
 */
export function TransactionLedgerPage({ crm }: { crm: CrmModule }) {
  const transactions = useAppSelector((state) => selectTransactions(state, crm))
  const invoices = useAppSelector((state) => selectInvoices(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const gateways = useAppSelector(selectGateways)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const invoiceNumber = useMemo(() => {
    const map = new Map(invoices.map((i) => [i.id, i.number]))
    return (id: string | null) => (id ? (map.get(id) ?? id) : 'None')
  }, [invoices])

  const summary = useMemo(() => summarizeLedger(transactions), [transactions])
  const searchText = useMemo(
    () => (t: Transaction) =>
      `${t.id} ${t.reference} ${tenantName(t.tenantId)} ${invoiceNumber(t.invoiceId)}`,
    [invoiceNumber],
  )
  const exportColumns = useMemo(
    () => [
      { header: 'Transaction ID', value: (t: Transaction) => t.id },
      { header: 'Reference', value: (t: Transaction) => t.reference },
      { header: 'Customer', value: (t: Transaction) => tenantName(t.tenantId) },
      { header: 'Invoice', value: (t: Transaction) => invoiceNumber(t.invoiceId) },
      { header: 'Gateway', value: (t: Transaction) => gatewayName(gateways, t.gatewayId) },
      { header: 'Type', value: (t: Transaction) => t.type },
      { header: 'Status', value: (t: Transaction) => t.status },
      { header: 'Amount', value: (t: Transaction) => signedAmount(t) },
      { header: 'Fee', value: (t: Transaction) => t.fee },
      { header: 'Net', value: (t: Transaction) => netAmount(t) },
      { header: 'Currency', value: (t: Transaction) => t.currency },
      { header: 'Date', value: (t: Transaction) => t.occurredAt },
    ],
    [invoiceNumber, gateways],
  )
  const table = useTableState({
    rows: transactions,
    searchText,
    filterPredicates: {
      status: (t: Transaction, v: string) => t.status === v,
      gateway: (t: Transaction, v: string) => t.gatewayId === v,
      type: (t: Transaction, v: string) => t.type === v,
      range: (t: Transaction, v: string) => inDateRange(t.occurredAt, v),
    },
    initialFilters: INITIAL_FILTERS,
    sortValues: {
      id: (t: Transaction) => t.id,
      tenant: (t: Transaction) => tenantName(t.tenantId),
      type: (t: Transaction) => t.type,
      amount: (t: Transaction) => signedAmount(t),
      status: (t: Transaction) => t.status,
      date: (t: Transaction) => t.occurredAt,
    },
    initialSort: { columnId: 'date', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = transactions.find((t) => t.id === selectedId) ?? null
  const gatewayOptions = useMemo(
    () =>
      [...new Set(transactions.map((t) => t.gatewayId))].map((id) => ({
        value: id,
        label: gatewayName(gateways, id),
      })),
    [transactions, gateways],
  )

  const columns: Column<Transaction>[] = [
    {
      id: 'id',
      header: 'Transaction',
      sortable: true,
      cell: (t) => (
        <button
          type="button"
          className="text-primary font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => setSelectedId(t.id)}
        >
          {t.id}
        </button>
      ),
    },
    {
      id: 'reference',
      header: 'Reference',
      hideBelow: 'xl',
      cell: (t) => <span className="font-mono text-xs">{t.reference}</span>,
    },
    { id: 'tenant', header: 'Customer', sortable: true, cell: (t) => tenantName(t.tenantId) },
    {
      id: 'invoice',
      header: 'Invoice',
      hideBelow: 'lg',
      cell: (t) => <span className="font-mono text-xs">{invoiceNumber(t.invoiceId)}</span>,
    },
    { id: 'plan', header: 'Plan', hideBelow: '2xl', cell: (t) => planName(plans, t.planId) },
    {
      id: 'gateway',
      header: 'Gateway',
      hideBelow: 'lg',
      cell: (t) => gatewayShortName(gateways, t.gatewayId),
    },
    { id: 'type', header: 'Type', sortable: true, hideBelow: 'sm', cell: (t) => humanize(t.type) },
    {
      id: 'amount',
      header: 'Amount',
      sortable: true,
      className: 'tabular-nums',
      cell: (t) => formatMoney(signedAmount(t), t.currency),
    },
    {
      id: 'fee',
      header: 'Fee',
      hideBelow: '2xl',
      className: 'tabular-nums',
      cell: (t) => formatMoney(t.fee, t.currency),
    },
    {
      id: 'net',
      header: 'Net',
      hideBelow: '2xl',
      className: 'tabular-nums',
      cell: (t) => formatMoney(netAmount(t), t.currency),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (t) => <CommercialStatusBadge domain="transaction" value={t.status} />,
    },
    {
      id: 'date',
      header: 'Date',
      sortable: true,
      hideBelow: 'md',
      cell: (t) => formatDateTime(t.occurredAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (t) => (
        <RowActionsMenu
          label={t.id}
          actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(t.id) }]}
        />
      ),
    },
  ]

  const crmLabel = crmOption(crm).label
  const related = selected ? relatedTo(selected, transactions) : []
  const refunds = selected ? refundsOf(selected, transactions) : []
  const original = selected?.refundOfId ? transactions.find((t) => t.id === selected.refundOfId) : undefined

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Transaction Ledger"
        description={`Every payment, refund, credit and adjustment of the ${crmLabel}, as a record. The ledger cannot take a payment or send a refund. Transactions of the other CRM are kept apart.`}
        crumbs={commercialCrumbs(crm, 'Transaction Ledger')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <ExportButton
            rows={table.filteredRows}
            columns={exportColumns}
            filename={`transactions-${crm}.csv`}
          />
        }
      />

      <StatGrid>
        <StatCard
          label="Total transactions"
          value={summary.total}
          hint="Every type and status"
          icon={ReceiptTextIcon}
        />
        <StatCard label="Successful" value={summary.succeeded} hint="Went through" icon={CircleCheckIcon} />
        <StatCard label="Pending" value={summary.pending} hint="Still processing" icon={ClockIcon} />
        <StatCard label="Failed" value={summary.failed} hint="Did not go through" icon={CircleXIcon} />
        <StatCard label="Refunded" value={summary.refunded} hint="Refund records" icon={Undo2Icon} />
        <StatCard
          label="Transaction volume"
          value={formatMoneyWhole(summary.volume)}
          hint="Succeeded charges, before refunds"
          icon={CoinsIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Transactions</CardTitle>
          <CardDescription>Search by transaction ID, reference, customer or invoice number.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search transactions"
            searchPlaceholder="Search by ID, reference, customer or invoice"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Transaction status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={TRANSACTION_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
            />
            <FilterSelect
              label="Gateway"
              value={table.filters.gateway}
              onValueChange={(v) => table.setFilter('gateway', v)}
              allLabel="All gateways"
              options={gatewayOptions}
            />
            <FilterSelect
              label="Transaction type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="All types"
              options={TRANSACTION_TYPES.map((t) => ({ value: t, label: humanize(t) }))}
            />
            <FilterSelect
              label="Date"
              value={table.filters.range}
              onValueChange={(v) => table.setFilter('range', v)}
              allLabel="Any date"
              options={DATE_RANGE_OPTIONS}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(t) => t.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Transactions of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={ArrowLeftRightIcon}
                title="No transactions match"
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
            noun="transactions"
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
        description={
          selected ? `${humanize(selected.type)} for ${tenantName(selected.tenantId)}. A record only.` : ''
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                {
                  label: 'Reference',
                  value: <span className="font-mono text-xs">{selected.reference}</span>,
                },
                { label: 'Type', value: humanize(selected.type) },
                { label: 'Customer', value: tenantName(selected.tenantId) },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Invoice', value: invoiceNumber(selected.invoiceId) },
                { label: 'Subscription', value: selected.subscriptionId ?? 'None' },
                { label: 'Plan', value: planName(plans, selected.planId) },
                { label: 'Occurred', value: formatDateTime(selected.occurredAt) },
              ]}
            />
            <DetailsSection title="Payment gateway">
              <DetailList
                items={[
                  { label: 'Gateway', value: gatewayName(gateways, selected.gatewayId) },
                  { label: 'Payment method', value: selected.methodLabel },
                  {
                    label: 'Processing status',
                    value: <CommercialStatusBadge domain="transaction" value={selected.status} />,
                  },
                  { label: 'Failure reason', value: selected.failureReason ?? 'None' },
                ]}
              />
            </DetailsSection>
            <DetailsSection title="Amounts">
              <DetailList
                items={[
                  { label: 'Amount', value: formatMoney(signedAmount(selected), selected.currency) },
                  { label: 'Processing fee', value: formatMoney(selected.fee, selected.currency) },
                  { label: 'Net amount', value: formatMoney(netAmount(selected), selected.currency) },
                  { label: 'Currency', value: selected.currency },
                ]}
              />
              {selected.note && <p className="text-muted-foreground text-sm">{selected.note}</p>}
            </DetailsSection>
            {(original || refunds.length > 0) && (
              <DetailsSection title="Refund">
                {original && (
                  <DetailList
                    items={[
                      { label: 'Refund of', value: <span className="font-mono text-xs">{original.id}</span> },
                      {
                        label: 'Original reference',
                        value: <span className="font-mono text-xs">{original.reference}</span>,
                      },
                      { label: 'Original amount', value: formatMoney(original.amount, original.currency) },
                      { label: 'Refunded', value: formatMoney(selected.amount, selected.currency) },
                    ]}
                  />
                )}
                {refunds.length > 0 && (
                  <ul className="flex flex-col divide-y text-sm">
                    {refunds.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                        <span>
                          Refund <span className="font-mono text-xs">{r.reference}</span> of{' '}
                          {formatMoney(r.amount, r.currency)}
                          <span className="text-muted-foreground block text-xs">
                            {formatDateTime(r.occurredAt)}
                          </span>
                        </span>
                        <CommercialStatusBadge domain="transaction" value={r.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </DetailsSection>
            )}
            <DetailsSection title="Related transactions">
              {related.length === 0 ? (
                <p className="text-muted-foreground text-sm">No other transaction is on this invoice.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {related.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        {humanize(r.type)} of {formatMoney(signedAmount(r), r.currency)}
                        <span className="text-muted-foreground block text-xs">
                          {formatDateTime(r.occurredAt)} · <span className="font-mono">{r.id}</span>
                        </span>
                      </span>
                      <CommercialStatusBadge domain="transaction" value={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>
    </div>
  )
}
