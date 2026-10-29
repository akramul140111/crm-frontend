'use client'

import {
  BadgeCheckIcon,
  BanknoteIcon,
  CircleAlertIcon,
  ClockIcon,
  EyeIcon,
  FilePenLineIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  SendIcon,
  WalletIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { InvoicePrintDialog } from '@/features/super-admin/commercial/invoices/invoice-document'
import { InvoiceFormDialog } from '@/features/super-admin/commercial/invoices/invoice-form-dialog'
import {
  canMarkPaid,
  isEditable,
  summarizeInvoices,
} from '@/features/super-admin/commercial/invoices/invoices'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DATE_RANGE_OPTIONS, inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { gatewayName, planName, tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { tenantRecord } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { INVOICE_STATUSES, type Invoice } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  invoiceIssued,
  invoiceMarkedPaid,
  selectGateways,
  selectInvoices,
  selectPlans,
  selectSubscriptions,
  selectTransactions,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 8

type Filters = { status: string; range: string; plan: string; tenant: string }
const INITIAL_FILTERS: Filters = { status: ALL, range: ALL, plan: ALL, tenant: ALL }

const EXPORT_COLUMNS = [
  { header: 'Invoice', value: (i: Invoice) => i.number },
  { header: 'Customer', value: (i: Invoice) => tenantName(i.tenantId) },
  { header: 'Status', value: (i: Invoice) => i.status },
  { header: 'Issued', value: (i: Invoice) => i.issuedAt },
  { header: 'Due', value: (i: Invoice) => i.dueAt },
  { header: 'Subtotal', value: (i: Invoice) => i.subtotal },
  { header: 'Discount', value: (i: Invoice) => i.discount },
  { header: 'Tax', value: (i: Invoice) => i.tax },
  { header: 'Total', value: (i: Invoice) => i.total },
  { header: 'Paid', value: (i: Invoice) => i.amountPaid },
  { header: 'Outstanding', value: (i: Invoice) => i.amountDue },
  { header: 'Currency', value: (i: Invoice) => i.currency },
]

const sortValues = {
  number: (i: Invoice) => i.number,
  tenant: (i: Invoice) => tenantName(i.tenantId),
  issued: (i: Invoice) => i.issuedAt ?? '',
  due: (i: Invoice) => i.dueAt,
  total: (i: Invoice) => i.total,
  outstanding: (i: Invoice) => i.amountDue,
  status: (i: Invoice) => i.status,
}

const filterPredicates = {
  status: (i: Invoice, value: string) => i.status === value,
  range: (i: Invoice, value: string) => inDateRange(i.issuedAt ?? i.createdAt, value),
  plan: (i: Invoice, value: string) => i.planId === value,
  tenant: (i: Invoice, value: string) => i.tenantId === value,
}

/**
 * Invoices of one CRM product. Drafts can be created and edited and are issued by hand; an issued invoice
 * can be marked as paid, which only records a simulated manual payment in the Transaction Ledger of this tab.
 */
export function InvoicesPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const invoices = useAppSelector((state) => selectInvoices(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const subscriptions = useAppSelector((state) => selectSubscriptions(state, crm))
  const transactions = useAppSelector((state) => selectTransactions(state, crm))
  const gateways = useAppSelector(selectGateways)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Invoice | null>(null)
  const [creating, setCreating] = useState(false)
  const [toPay, setToPay] = useState<Invoice | null>(null)
  const [toIssue, setToIssue] = useState<Invoice | null>(null)
  const [printing, setPrinting] = useState<Invoice | null>(null)

  const summary = useMemo(() => summarizeInvoices(invoices), [invoices])
  const searchText = useMemo(() => (i: Invoice) => `${i.number} ${tenantName(i.tenantId)}`, [])
  const table = useTableState({
    rows: invoices,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'issued', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = invoices.find((i) => i.id === selectedId) ?? null
  const tenantOptions = useMemo(
    () =>
      [...new Set(invoices.map((i) => i.tenantId))]
        .map((id) => ({ value: id, label: tenantName(id) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [invoices],
  )

  const markPaid = (invoice: Invoice) => {
    dispatch(invoiceMarkedPaid({ crm, id: invoice.id, at: new Date().toISOString() }))
    notify.success(
      'Marked as paid',
      `${invoice.number} was marked as paid in this session only. No payment was taken.`,
    )
  }
  const issue = (invoice: Invoice) => {
    dispatch(invoiceIssued({ crm, id: invoice.id, at: new Date().toISOString() }))
    notify.success('Invoice issued', `${invoice.number} was issued in this session only. Nothing was sent.`)
  }

  const columns: Column<Invoice>[] = [
    {
      id: 'number',
      header: 'Invoice',
      sortable: true,
      cell: (i) => (
        <button
          type="button"
          className="text-primary font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => setSelectedId(i.id)}
        >
          {i.number}
        </button>
      ),
    },
    {
      id: 'tenant',
      header: 'Customer',
      sortable: true,
      className: 'whitespace-normal',
      cell: (i) => tenantName(i.tenantId),
    },
    { id: 'plan', header: 'Plan', hideBelow: 'xl', cell: (i) => planName(plans, i.planId) },
    {
      id: 'issued',
      header: 'Issued',
      sortable: true,
      hideBelow: 'md',
      cell: (i) => (i.issuedAt ? formatDate(i.issuedAt) : 'Draft'),
    },
    { id: 'due', header: 'Due', sortable: true, hideBelow: 'lg', cell: (i) => formatDate(i.dueAt) },
    {
      id: 'subtotal',
      header: 'Subtotal',
      hideBelow: '2xl',
      className: 'tabular-nums',
      cell: (i) => formatMoney(i.subtotal, i.currency),
    },
    {
      id: 'tax',
      header: 'Tax',
      hideBelow: '2xl',
      className: 'tabular-nums',
      cell: (i) => formatMoney(i.tax, i.currency),
    },
    {
      id: 'discount',
      header: 'Discount',
      hideBelow: '2xl',
      className: 'tabular-nums',
      cell: (i) => formatMoney(i.discount, i.currency),
    },
    {
      id: 'total',
      header: 'Total',
      sortable: true,
      className: 'tabular-nums',
      cell: (i) => formatMoney(i.total, i.currency),
    },
    {
      id: 'paid',
      header: 'Paid',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (i) => formatMoney(i.amountPaid, i.currency),
    },
    {
      id: 'outstanding',
      header: 'Outstanding',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (i) => formatMoney(i.amountDue, i.currency),
    },
    { id: 'currency', header: 'Currency', hideBelow: '2xl', cell: (i) => i.currency },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (i) => <CommercialStatusBadge domain="invoice" value={i.status} />,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (i) => {
        const actions: RowAction[] = [
          { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(i.id) },
          { label: 'Print preview', icon: PrinterIcon, onSelect: () => setPrinting(i) },
        ]
        if (isEditable(i)) {
          actions.push({ label: 'Edit draft', icon: PencilIcon, onSelect: () => setEditing(i) })
          actions.push({
            label: 'Issue invoice',
            icon: SendIcon,
            separated: true,
            onSelect: () => setToIssue(i),
          })
        }
        if (canMarkPaid(i)) {
          actions.push({
            label: 'Mark as paid',
            icon: BadgeCheckIcon,
            separated: true,
            onSelect: () => setToPay(i),
          })
        }
        return <RowActionsMenu label={i.number} actions={actions} />
      },
    },
  ]

  const crmLabel = crmOption(crm).label
  const tenant = selected ? tenantRecord(selected.tenantId) : undefined
  const invoiceTransactions = selected ? transactions.filter((t) => t.invoiceId === selected.id) : []

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Invoices"
        description={`Invoices of ${crmLabel} customers: what was billed, what was paid and what is still owed. Invoices of the other CRM are kept apart.`}
        crumbs={commercialCrumbs(crm, 'Invoices')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <>
            <ExportButton
              rows={table.filteredRows}
              columns={EXPORT_COLUMNS}
              filename={`invoices-${crm}.csv`}
            />
            <Button onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New draft
            </Button>
          </>
        }
      />

      <StatGrid>
        <StatCard
          label="Total invoices"
          value={summary.total}
          hint="Every status, including void"
          icon={FileTextIcon}
        />
        <StatCard label="Paid invoices" value={summary.paid} hint="Paid in full" icon={BadgeCheckIcon} />
        <StatCard
          label="Pending invoices"
          value={summary.pending}
          hint="Sent, or paid in part"
          icon={ClockIcon}
        />
        <StatCard
          label="Overdue invoices"
          value={summary.overdue}
          hint="Past the due date"
          icon={CircleAlertIcon}
        />
        <StatCard label="Draft invoices" value={summary.draft} hint="Not issued yet" icon={FilePenLineIcon} />
        <StatCard
          label="Total outstanding"
          value={formatMoney(summary.outstanding)}
          hint="Owed on pending and overdue invoices"
          icon={WalletIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
          <CardDescription>
            Search by invoice number or customer, and filter by status, plan or date issued.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search invoices"
            searchPlaceholder="Search by invoice number or customer"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Invoice status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={INVOICE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
            />
            <FilterSelect
              label="Date issued"
              value={table.filters.range}
              onValueChange={(v) => table.setFilter('range', v)}
              allLabel="Any date"
              options={DATE_RANGE_OPTIONS}
            />
            <FilterSelect
              label="Plan"
              value={table.filters.plan}
              onValueChange={(v) => table.setFilter('plan', v)}
              allLabel="All plans"
              options={plans.map((p) => ({ value: p.id, label: p.name }))}
            />
            <FilterSelect
              label="Customer"
              value={table.filters.tenant}
              onValueChange={(v) => table.setFilter('tenant', v)}
              allLabel="All customers"
              options={tenantOptions}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(i) => i.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Invoices of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={BanknoteIcon}
                title="No invoices match"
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
            noun="invoices"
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
              <span className="font-mono text-sm">{selected.number}</span>
              <CommercialStatusBadge domain="invoice" value={selected.status} />
            </>
          )
        }
        description={
          selected
            ? `For ${tenantName(selected.tenantId)}, billing period ${formatDate(selected.periodStart)} to ${formatDate(selected.periodEnd)}.`
            : ''
        }
        footer={
          selected && (
            <>
              <Button variant="outline" onClick={() => setPrinting(selected)}>
                <PrinterIcon data-icon="inline-start" aria-hidden />
                Print preview
              </Button>
              {isEditable(selected) && (
                <Button variant="outline" onClick={() => setEditing(selected)}>
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  Edit draft
                </Button>
              )}
              {canMarkPaid(selected) && (
                <Button onClick={() => setToPay(selected)}>
                  <BadgeCheckIcon data-icon="inline-start" aria-hidden />
                  Mark as paid
                </Button>
              )}
            </>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Customer', value: tenantName(selected.tenantId) },
                {
                  label: 'Location',
                  value: tenant ? `${tenant.headquarters.city}, ${tenant.headquarters.state}` : 'Unknown',
                },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Plan', value: planName(plans, selected.planId) },
                {
                  label: 'Issued',
                  value: selected.issuedAt ? formatDateTime(selected.issuedAt) : 'Not issued',
                },
                { label: 'Due', value: formatDateTime(selected.dueAt) },
                { label: 'Paid', value: selected.paidAt ? formatDateTime(selected.paidAt) : 'Not paid' },
                { label: 'Currency', value: selected.currency },
              ]}
            />
            <DetailsSection title="Line items">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selected.lines.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell className="whitespace-normal">{line.description}</TableCell>
                      <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(line.amount, selected.currency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </DetailsSection>
            <DetailsSection title="Totals">
              <DetailList
                items={[
                  { label: 'Subtotal', value: formatMoney(selected.subtotal, selected.currency) },
                  { label: 'Discount', value: formatMoney(selected.discount, selected.currency) },
                  { label: 'Tax', value: formatMoney(selected.tax, selected.currency) },
                  { label: 'Total', value: formatMoney(selected.total, selected.currency) },
                  { label: 'Paid', value: formatMoney(selected.amountPaid, selected.currency) },
                  { label: 'Refunded', value: formatMoney(selected.amountRefunded, selected.currency) },
                  { label: 'Outstanding balance', value: formatMoney(selected.amountDue, selected.currency) },
                ]}
              />
            </DetailsSection>
            <DetailsSection title="Payment history">
              {invoiceTransactions.length === 0 ? (
                <p className="text-muted-foreground text-sm">No payment has been tried on this invoice.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {invoiceTransactions.map((t) => (
                    <li key={t.id} className="flex items-start justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span>
                          {humanize(t.type)} of {formatMoney(t.amount, t.currency)} through{' '}
                          {gatewayName(gateways, t.gatewayId)}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {formatDateTime(t.occurredAt)} · <span className="font-mono">{t.reference}</span>
                          {t.failureReason ? ` · ${t.failureReason}` : ''}
                        </span>
                      </span>
                      <CommercialStatusBadge domain="transaction" value={t.status} />
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <InvoiceFormDialog
        crm={crm}
        invoice={editing}
        invoices={invoices}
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

      <InvoicePrintDialog
        invoice={printing}
        plans={plans}
        open={printing !== null}
        onOpenChange={(open) => !open && setPrinting(null)}
      />

      <ConfirmDialog
        open={toPay !== null}
        onOpenChange={(open) => !open && setToPay(null)}
        title="Mark this invoice as paid?"
        description={
          <>
            This only records a simulated manual payment of{' '}
            {toPay ? formatMoney(toPay.amountDue, toPay.currency) : ''} for {toPay?.number}. No payment is
            taken, and it is added to the Transaction Ledger of this tab.
          </>
        }
        confirmLabel="Mark as paid"
        onConfirm={() => toPay && markPaid(toPay)}
      />

      <ConfirmDialog
        open={toIssue !== null}
        onOpenChange={(open) => !open && setToIssue(null)}
        title="Issue this invoice?"
        description={
          <>
            {toIssue?.number} will move from draft to pending and can no longer be edited. Nothing is sent to
            the customer.
          </>
        }
        confirmLabel="Issue invoice"
        onConfirm={() => toIssue && issue(toIssue)}
      />
    </div>
  )
}
