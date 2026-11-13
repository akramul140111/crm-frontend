'use client'

import { trendProps } from '@/lib/trend'
import {
  CircleDollarSignIcon,
  ClockAlertIcon,
  CreditCardIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import {
  BillingBanners,
  InvoiceDocument,
  InvoiceStatus,
  PayDialog,
  billingCrumbs,
  type PayTarget,
} from '@/features/team-admin/billing/billing-ui'
import {
  INVOICE_LABEL,
  INVOICE_TYPE_LABEL,
  displayStatus,
  isOverdue,
  isPayable,
  money,
  outstanding,
  round2,
} from '@/features/team-admin/billing/billing-model'
import { useTenantBilling, type TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { useAuditedExport } from '@/features/team-admin/reports/reports-ui'
import type { InvoiceRecord } from '@/redux/team-admin/billing-slice'

const PAGE = 12

/**
 * The invoices of the account (documentation 1.5 automated invoices, 1.2 Tier C account billing): every invoice with its
 * items, payments and adjustments, filters, a CSV export, and payment of what is unpaid with a saved method. The invoices
 * themselves are made by the platform (or the partner, for a partner-billed account), not by the Team Admin.
 */
export function InvoicesPage() {
  const billing = useTenantBilling()
  if (!billing) return <ComingSoonSkeleton />
  return <InvoicesView billing={billing} />
}

function InvoicesView({ billing }: { billing: TenantBilling }) {
  const { people, invoices, now, today } = billing
  const exportOutput = useAuditedExport(people)
  const canPay = people.can('payment:create')
  const canExport = people.can('report:export')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState(ALL)
  const [type, setType] = useState(ALL)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [viewing, setViewing] = useState<string | null>(null)
  const [paying, setPaying] = useState<PayTarget | null>(null)

  const filtered = useMemo(
    () =>
      invoices.filter((i) => {
        if (status !== ALL && displayStatus(i, now) !== status) return false
        if (type !== ALL && i.invoiceType !== type) return false
        const day = i.issuedAt.slice(0, 10)
        if (from && day < from) return false
        if (to && day > to) return false
        return !query.trim() || i.invoiceNumber.toLowerCase().includes(query.trim().toLowerCase())
      }),
    [invoices, status, type, from, to, query, now],
  )
  const invalidRange = from !== '' && to !== '' && to < from
  const overdue = invoices.filter((i) => isPayable(i) && isOverdue(i, now) && i.status !== 'PAID')
  const year = today.slice(0, 4)
  const paidThisYear = round2(
    invoices
      .filter((i) => i.paidAt?.startsWith(year))
      .reduce((n, i) => n + i.amountPaid - i.amountRefunded, 0),
  )
  const reset = () => {
    setQuery('')
    setStatus(ALL)
    setType(ALL)
    setFrom('')
    setTo('')
    setShown(PAGE)
  }
  const viewed = invoices.find((i) => i.id === viewing) ?? null
  const filtersOn = query !== '' || status !== ALL || type !== ALL || from !== '' || to !== ''

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Invoices"
        description={`Every invoice of ${people.tenantName}, with its items and payments. Pay what is unpaid, and keep a copy of any invoice.`}
        crumbs={billingCrumbs(people, 'Invoices')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canExport && (
            <Button
              variant="outline"
              disabled={filtered.length === 0 || invalidRange}
              onClick={() =>
                exportOutput(
                  'Invoices',
                  {
                    columns: [
                      { key: 'number', label: 'Invoice' },
                      { key: 'type', label: 'Type' },
                      { key: 'issued', label: 'Issued' },
                      { key: 'due', label: 'Due' },
                      { key: 'total', label: 'Total ($)', numeric: true },
                      { key: 'paid', label: 'Paid ($)', numeric: true },
                      { key: 'owed', label: 'Amount due ($)', numeric: true },
                      { key: 'status', label: 'Status' },
                    ],
                    rows: filtered.map((i) => ({
                      number: i.invoiceNumber,
                      type: INVOICE_TYPE_LABEL[i.invoiceType] ?? i.invoiceType,
                      issued: i.issuedAt.slice(0, 10),
                      due: i.dueAt.slice(0, 10),
                      total: i.total,
                      paid: i.amountPaid,
                      owed: i.amountDue,
                      status: INVOICE_LABEL[displayStatus(i, now)] ?? i.status,
                    })),
                  },
                  `invoices-${today}.csv`,
                )
              }
            >
              <DownloadIcon data-icon="inline-start" aria-hidden />
              Export CSV
            </Button>
          )
        }
      />

      <BillingBanners billing={billing} />

      <StatGrid>
        <StatCard
          label="Outstanding"
          value={money(outstanding(invoices))}
          hint={`${invoices.filter(isPayable).length} unpaid`}
          icon={CircleDollarSignIcon}
          valueClassName={outstanding(invoices) > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Overdue"
          value={overdue.length}
          hint={overdue.length === 0 ? 'Nothing is late' : money(outstanding(overdue))}
          icon={ClockAlertIcon}
          valueClassName={overdue.length > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          label={`Paid in ${year}`}
          value={money(paidThisYear)}
          hint="Net of refunds"
          icon={CreditCardIcon}
          {...trendProps(
            invoices.flatMap((i) => (i.paidAt ? [i.paidAt] : [])),
            now,
          )}
        />
        <StatCard
          label="Invoices"
          value={invoices.length}
          hint="All time"
          icon={FileTextIcon}
          {...trendProps(
            invoices.map((i) => i.issuedAt),
            now,
          )}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>All invoices</CardTitle>
          <CardDescription>Newest first. Open an invoice to see its items and payments.</CardDescription>
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <Field className="w-full sm:w-56">
              <FieldLabel htmlFor="invoice-search">Search</FieldLabel>
              <Input
                id="invoice-search"
                placeholder="Invoice number"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setShown(PAGE)
                }}
              />
            </Field>
            <FilterSelect
              label="Status"
              value={status}
              onValueChange={(v) => {
                setStatus(v)
                setShown(PAGE)
              }}
              allLabel="All statuses"
              options={Object.entries(INVOICE_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <FilterSelect
              label="Type"
              value={type}
              onValueChange={(v) => {
                setType(v)
                setShown(PAGE)
              }}
              allLabel="All types"
              options={Object.entries(INVOICE_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <Field className="w-40">
              <FieldLabel htmlFor="invoice-from">Issued from</FieldLabel>
              <Input id="invoice-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field className="w-40">
              <FieldLabel htmlFor="invoice-to">Issued to</FieldLabel>
              <Input id="invoice-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
            {filtersOn && (
              <Button variant="ghost" onClick={reset}>
                Reset
              </Button>
            )}
          </div>
          {invalidRange && (
            <p role="alert" className="text-destructive text-sm">
              The last day is before the first. Choose a range that runs forward.
            </p>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <MiniTable<InvoiceRecord>
            caption="Invoices"
            rows={invalidRange ? [] : filtered.slice(0, shown)}
            getKey={(i) => i.id}
            empty={invoices.length === 0 ? 'No invoice yet.' : 'No invoice matches.'}
            columns={[
              { header: 'Invoice', cell: (i) => <span className="font-medium">{i.invoiceNumber}</span> },
              { header: 'Type', cell: (i) => INVOICE_TYPE_LABEL[i.invoiceType] ?? i.invoiceType },
              { header: 'Issued', cell: (i) => formatDate(i.issuedAt), className: 'whitespace-nowrap' },
              { header: 'Due', cell: (i) => formatDate(i.dueAt), className: 'whitespace-nowrap' },
              { header: 'Total', cell: (i) => money(i.total), className: 'tabular-nums' },
              { header: 'Amount due', cell: (i) => money(i.amountDue), className: 'tabular-nums' },
              { header: 'Status', cell: (i) => <InvoiceStatus invoice={i} now={now} /> },
              {
                header: 'Action',
                cell: (i) => (
                  <span className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Open invoice ${i.invoiceNumber}`}
                      onClick={() => setViewing(i.id)}
                    >
                      <EyeIcon data-icon="inline-start" aria-hidden />
                      Open
                    </Button>
                    {canPay && isPayable(i) && (
                      <Button
                        size="sm"
                        aria-label={`Pay invoice ${i.invoiceNumber}`}
                        onClick={() => setPaying({ kind: 'INVOICE', invoice: i })}
                      >
                        <CreditCardIcon data-icon="inline-start" aria-hidden />
                        Pay
                      </Button>
                    )}
                  </span>
                ),
              },
            ]}
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-sm">
              Showing {Math.min(shown, invalidRange ? 0 : filtered.length)} of{' '}
              {invalidRange ? 0 : filtered.length}
            </p>
            {shown < filtered.length && !invalidRange && (
              <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                Show more
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <InvoiceDocument
        invoice={viewed}
        billing={billing}
        canPay={canPay}
        onClose={() => setViewing(null)}
        onPay={(invoice) => {
          setViewing(null)
          setPaying({ kind: 'INVOICE', invoice })
        }}
      />
      <PayDialog target={paying} billing={billing} onClose={() => setPaying(null)} />
    </div>
  )
}
