'use client'

import { PrinterIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { planName, tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { tenantRecord } from '@/features/super-admin/platform-control/shared/lookups'
import type { Invoice, Plan } from '@/mocks/commercial/types'

const PRINT_STYLE = `@media print {
  body * { visibility: hidden !important; }
  #invoice-print-area, #invoice-print-area * { visibility: visible !important; }
  #invoice-print-area { position: fixed; inset: 0; padding: 2rem; background: Canvas; color: CanvasText; overflow: visible; }
}`

/** The invoice as a document: who it is for, its lines and its totals. Used for the preview and for printing. */
export function InvoiceDocument({ invoice, plans }: { invoice: Invoice; plans: readonly Plan[] }) {
  const tenant = tenantRecord(invoice.tenantId)
  return (
    <article
      id="invoice-print-area"
      className="flex flex-col gap-6 text-sm"
      aria-label={`Invoice ${invoice.number}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl">Invoice {invoice.number}</h2>
          <p className="text-muted-foreground">{humanize(invoice.status)}</p>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-right">
          <dt className="text-muted-foreground">Issued</dt>
          <dd>{invoice.issuedAt ? formatDate(invoice.issuedAt) : 'Not issued'}</dd>
          <dt className="text-muted-foreground">Due</dt>
          <dd>{formatDate(invoice.dueAt)}</dd>
          <dt className="text-muted-foreground">Period</dt>
          <dd>
            {formatDate(invoice.periodStart)} to {formatDate(invoice.periodEnd)}
          </dd>
        </dl>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <section aria-label="From">
          <h3 className="text-muted-foreground text-xs">From</h3>
          <p className="font-medium">CLIQ CRM platform</p>
          <p>Billing and collections (sample data)</p>
        </section>
        <section aria-label="Bill to">
          <h3 className="text-muted-foreground text-xs">Bill to</h3>
          <p className="font-medium">{tenantName(invoice.tenantId)}</p>
          {tenant && (
            <p>
              {tenant.headquarters.city}, {tenant.headquarters.state}, {tenant.headquarters.country}
            </p>
          )}
          <p>Plan: {planName(plans, invoice.planId)}</p>
        </section>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Unit price</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoice.lines.map((line) => (
            <TableRow key={line.id}>
              <TableCell className="whitespace-normal">{line.description}</TableCell>
              <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatMoney(line.unitPrice, invoice.currency)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatMoney(line.amount, invoice.currency)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1">
        <dt>Subtotal</dt>
        <dd className="text-right tabular-nums">{formatMoney(invoice.subtotal, invoice.currency)}</dd>
        <dt>Discount</dt>
        <dd className="text-right tabular-nums">-{formatMoney(invoice.discount, invoice.currency)}</dd>
        <dt>Tax</dt>
        <dd className="text-right tabular-nums">{formatMoney(invoice.tax, invoice.currency)}</dd>
        <dt className="font-medium">Total</dt>
        <dd className="text-right font-medium tabular-nums">
          {formatMoney(invoice.total, invoice.currency)}
        </dd>
        <dt>Paid</dt>
        <dd className="text-right tabular-nums">{formatMoney(invoice.amountPaid, invoice.currency)}</dd>
        <dt className="font-medium">Balance due</dt>
        <dd className="text-right font-medium tabular-nums">
          {formatMoney(invoice.amountDue, invoice.currency)}
        </dd>
      </dl>
      {invoice.note && <p className="text-muted-foreground">{invoice.note}</p>}
    </article>
  )
}

/**
 * A preview of the invoice that can be printed. The page does not make a PDF: "Print" opens the browser's
 * print dialog, which can print on paper or save a PDF. Nothing is sent to the customer.
 */
export function InvoicePrintDialog({
  invoice,
  plans,
  open,
  onOpenChange,
}: {
  invoice: Invoice | null
  plans: readonly Plan[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Invoice preview</DialogTitle>
          <DialogDescription>
            A print-friendly view. Use Print to print it or save it as a PDF from your browser.
          </DialogDescription>
        </DialogHeader>
        {invoice && (
          <>
            <style>{PRINT_STYLE}</style>
            <InvoiceDocument invoice={invoice} plans={plans} />
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <PrinterIcon data-icon="inline-start" aria-hidden />
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
