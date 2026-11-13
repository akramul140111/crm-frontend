'use client'

import { AlertTriangleIcon, CreditCardIcon, DownloadIcon, PrinterIcon } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  INVOICE_LABEL,
  INVOICE_TONE,
  INVOICE_TYPE_LABEL,
  ITEM_TYPE_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_TONE,
  PAYMENT_TYPE_LABEL,
  displayStatus,
  isPayable,
  methodProblem,
  methodTitle,
  money,
  outstanding,
} from '@/features/team-admin/billing/billing-model'
import { useBillingActions, type TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { MiniTable, FieldGrid } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { peopleCrumbs, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { downloadCsv, toCsv } from '@/lib/csv'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import {
  invoicePaid,
  requestPaid,
  type InvoiceRecord,
  type PaymentRequestRecord,
} from '@/redux/team-admin/billing-slice'

/** The crumbs of a Wallet & Billing page. */
export const billingCrumbs = (people: TenantPeople, page: string) => [
  ...peopleCrumbs(people.crm, page).slice(0, 1),
  { label: 'Wallet & Billing' },
  { label: page },
]

/** The words for a status of an invoice, an unpaid one past its due date reading as overdue. */
export function InvoiceStatus({ invoice, now }: { invoice: InvoiceRecord; now: number }) {
  const status = displayStatus(invoice, now)
  return <StatusBadge tone={INVOICE_TONE[status] ?? 'neutral'}>{INVOICE_LABEL[status] ?? status}</StatusBadge>
}

/** What needs the account's attention: a suspended subscription, a trial about to end, overdue invoices, locked wallets. */
export function BillingBanners({ billing }: { billing: TenantBilling }) {
  const { people, sub, invoices, wallets, now, requests } = billing
  const overdue = invoices.filter((i) => isPayable(i) && displayStatus(i, now) !== 'OPEN')
  const locked = wallets.filter((w) => w.isAutoLocked)
  const waiting = requests.filter((r) => r.status === 'SENT')
  const notes: React.ReactNode[] = []
  if (sub?.status === 'SUSPENDED') {
    notes.push(
      <Alert key="suspended" variant="destructive">
        <AlertTriangleIcon aria-hidden />
        <AlertTitle>The subscription is suspended</AlertTitle>
        <AlertDescription>
          Payments failed, so the account is limited to billing. It starts again once the overdue invoices are
          paid.
        </AlertDescription>
      </Alert>,
    )
  }
  if (sub?.status === 'TRIAL' && sub.trialEndsAt) {
    notes.push(
      <Alert key="trial">
        <AlertTriangleIcon aria-hidden />
        <AlertTitle>Trial ends {formatDate(sub.trialEndsAt)}</AlertTitle>
        <AlertDescription>
          Add a payment method before then so the account carries on without a break.
        </AlertDescription>
      </Alert>,
    )
  }
  if (overdue.length > 0) {
    notes.push(
      <Alert key="overdue" variant="destructive">
        <AlertTriangleIcon aria-hidden />
        <AlertTitle>
          {overdue.length} overdue {overdue.length === 1 ? 'invoice' : 'invoices'}:{' '}
          {money(outstanding(overdue))}
        </AlertTitle>
        <AlertDescription>
          <Link className="underline" href={crmPath(people.crm, '/team-admin/invoices')}>
            Pay them
          </Link>{' '}
          to keep the account in good standing.
        </AlertDescription>
      </Alert>,
    )
  }
  if (locked.length > 0) {
    notes.push(
      <Alert key="locked" variant="destructive">
        <AlertTriangleIcon aria-hidden />
        <AlertTitle>Sending is locked</AlertTitle>
        <AlertDescription>
          The advance credit is used up for {locked.length} {locked.length === 1 ? 'wallet' : 'wallets'}, so
          outgoing texts and calls stop.{' '}
          <Link className="underline" href={crmPath(people.crm, '/team-admin/wallet-credits')}>
            Buy credits
          </Link>{' '}
          to unlock them.
        </AlertDescription>
      </Alert>,
    )
  }
  if (waiting.length > 0) {
    notes.push(
      <Alert key="requests">
        <CreditCardIcon aria-hidden />
        <AlertTitle>
          {waiting.length} payment {waiting.length === 1 ? 'request is' : 'requests are'} waiting
        </AlertTitle>
        <AlertDescription>
          <Link className="underline" href={crmPath(people.crm, '/team-admin/payment-methods?view=requests')}>
            See the requests
          </Link>
        </AlertDescription>
      </Alert>,
    )
  }
  if (notes.length === 0) return null
  return <div className="flex flex-col gap-3">{notes}</div>
}

/** Pays an invoice or a payment request with a saved method, and says what happened. */
export function usePayActions(billing: TenantBilling) {
  const { people } = billing
  const dispatch = useAppDispatch()
  const { run, read } = useBillingActions(people)
  const stamp = () => ({ tenantId: people.tenantId, byUserId: people.actorId, at: communicationNowIso() })

  const outcome = (label: string): 'paid' | 'failed' | 'none' => {
    const payment = read().payments.at(-1)
    if (!payment || payment.tenantId !== people.tenantId) return 'none'
    if (payment.status === 'FAILED') {
      notify.error(
        'Payment failed',
        `${payment.failureReason ?? 'The payment was declined.'} Nothing was charged.`,
      )
      return 'failed'
    }
    notify.success(
      'Payment received',
      `${money(payment.amount)} for ${label}. A receipt is in the payment history.`,
    )
    return 'paid'
  }

  return {
    payInvoice(invoice: InvoiceRecord, methodId: string, amount: number): 'paid' | 'failed' | 'none' {
      const changed = run(invoicePaid({ ...stamp(), invoiceId: invoice.id, methodId, amount }), (after) => {
        const p = after.payments.at(-1)
        return p?.status === 'FAILED'
          ? {
              action: 'PAYMENT_FAILED',
              entityType: 'INVOICE',
              entityId: invoice.id,
              changes: [{ field: 'failureReason', oldValue: null, newValue: p.failureReason }],
            }
          : {
              action: 'INVOICE_PAID',
              entityType: 'INVOICE',
              entityId: invoice.id,
              changes: [
                { field: 'amountPaid', oldValue: invoice.amountPaid, newValue: invoice.amountPaid + amount },
                {
                  field: 'amountDue',
                  oldValue: invoice.amountDue,
                  newValue: Math.max(0, invoice.amountDue - amount),
                },
              ],
            }
      })
      return changed ? outcome(invoice.invoiceNumber) : 'none'
    },
    payRequest(request: PaymentRequestRecord, methodId: string): 'paid' | 'failed' | 'none' {
      const before = read().payments.length
      const changed = run(requestPaid({ ...stamp(), requestId: request.id, methodId }), (after) => {
        const failed = after.payments.length > before && after.payments.at(-1)?.status === 'FAILED'
        return {
          action: failed ? 'PAYMENT_FAILED' : 'PAYMENT_REQUEST_PAID',
          entityType: 'PAYMENT_REQUEST',
          entityId: request.id,
          changes: [
            { field: 'status', oldValue: request.status, newValue: failed ? request.status : 'PAID' },
          ],
        }
      })
      return changed ? outcome('the payment request') : 'none'
    },
    dispatch,
  }
}

export type PayTarget =
  | { kind: 'INVOICE'; invoice: InvoiceRecord }
  | { kind: 'REQUEST'; request: PaymentRequestRecord; invoice: InvoiceRecord | null }

/** Asks which saved method pays, and for how much when the invoice may be paid in part. */
export function PayDialog({
  target,
  billing,
  onClose,
}: {
  target: PayTarget | null
  billing: TenantBilling
  onClose: () => void
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <PayForm
            key={target.kind === 'INVOICE' ? target.invoice.id : target.request.id}
            target={target}
            billing={billing}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PayForm({
  target,
  billing,
  onClose,
}: {
  target: PayTarget
  billing: TenantBilling
  onClose: () => void
}) {
  const { methods, defaultMethod, today, people } = billing
  const pay = usePayActions(billing)
  const due =
    target.kind === 'INVOICE'
      ? target.invoice.amountDue
      : Math.min(target.request.amount, target.invoice?.amountDue ?? target.request.amount)
  const partial = target.kind === 'INVOICE'
  const [methodId, setMethodId] = useState(defaultMethod?.id ?? '')
  const [amount, setAmount] = useState(String(due))
  const [tried, setTried] = useState(false)
  const method = methods.find((m) => m.id === methodId)
  const value = Number(amount)

  const errors: { method?: string; amount?: string } = {}
  if (!method) errors.method = 'Choose how to pay.'
  else {
    const problem = methodProblem(method, today)
    if (problem) errors.method = problem
  }
  if (partial && (amount.trim() === '' || !Number.isFinite(value) || value <= 0 || value > due)) {
    errors.amount = `Enter an amount above zero, up to ${money(due)}.`
  }
  const title =
    target.kind === 'INVOICE' ? `Pay invoice ${target.invoice.invoiceNumber}` : 'Pay this payment request'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errors.method || errors.amount) return
    const result =
      target.kind === 'INVOICE'
        ? pay.payInvoice(target.invoice, methodId, partial ? value : due)
        : pay.payRequest(target.request, methodId)
    if (result === 'paid') onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {money(due)} is due.
          {target.kind === 'REQUEST' && target.request.note ? ` ${target.request.note}` : ''}
        </DialogDescription>
      </DialogHeader>
      {methods.length === 0 ? (
        <Alert>
          <CreditCardIcon aria-hidden />
          <AlertTitle>No payment method yet</AlertTitle>
          <AlertDescription>
            <Link className="underline" href={crmPath(people.crm, '/team-admin/payment-methods')}>
              Add a card or a bank account
            </Link>{' '}
            first.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Field data-invalid={tried && errors.method ? true : undefined}>
            <FieldLabel htmlFor="pay-method">Pay with</FieldLabel>
            <NativeSelect
              id="pay-method"
              className="w-full"
              value={methodId}
              onChange={(e) => setMethodId(e.target.value)}
            >
              <NativeSelectOption value="">Choose a method</NativeSelectOption>
              {methods.map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  {methodTitle(m)}
                  {m.isDefault ? ' (default)' : ''}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {tried && errors.method && <FieldError>{errors.method}</FieldError>}
          </Field>
          {partial && (
            <Field data-invalid={tried && errors.amount ? true : undefined}>
              <FieldLabel htmlFor="pay-amount">Amount ($)</FieldLabel>
              <Input
                id="pay-amount"
                inputMode="decimal"
                value={amount}
                aria-invalid={tried && errors.amount ? true : undefined}
                onChange={(e) => setAmount(e.target.value)}
              />
              {tried && errors.amount && <FieldError>{errors.amount}</FieldError>}
            </Field>
          )}
        </>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={methods.length === 0}>
          Pay {money(partial && Number.isFinite(value) && value > 0 ? Math.min(value, due) : due)}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** An invoice as a document: who billed whom, the items, the totals, and the payments and adjustments against it. */
export function InvoiceDocument({
  invoice,
  billing,
  canPay,
  onPay,
  onClose,
}: {
  invoice: InvoiceRecord | null
  billing: TenantBilling
  canPay: boolean
  onPay: (invoice: InvoiceRecord) => void
  onClose: () => void
}) {
  const items = invoice ? billing.itemsOf(invoice.id) : []
  const payments = invoice ? billing.payments.filter((p) => p.invoiceId === invoice.id) : []
  const adjustments = invoice ? billing.adjustments.filter((a) => a.invoiceId === invoice.id) : []
  const biller = invoice?.billedBy === 'RESELLER' ? (billing.resellerName ?? 'Your partner') : 'The platform'
  return (
    <Dialog open={invoice !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        {invoice && (
          <>
            <DialogHeader>
              <DialogTitle>Invoice {invoice.invoiceNumber}</DialogTitle>
              <DialogDescription>
                {INVOICE_TYPE_LABEL[invoice.invoiceType] ?? invoice.invoiceType} · billed by {biller}
              </DialogDescription>
            </DialogHeader>
            <FieldGrid
              items={[
                { label: 'Status', value: <InvoiceStatus invoice={invoice} now={billing.now} /> },
                { label: 'Billed to', value: billing.people.tenantName },
                { label: 'Issued', value: formatDate(invoice.issuedAt) },
                { label: 'Due', value: formatDate(invoice.dueAt) },
                {
                  label: 'Period',
                  value: invoice.periodEnd
                    ? `${invoice.periodStart} to ${invoice.periodEnd}`
                    : `From ${invoice.periodStart}`,
                },
                { label: 'Paid', value: invoice.paidAt ? formatDateTime(invoice.paidAt) : 'Not yet' },
              ]}
            />
            <MiniTable
              caption="Invoice items"
              rows={items}
              getKey={(i) => i.id}
              empty="This invoice has no items."
              columns={[
                { header: 'Item', cell: (i) => <span className="font-medium">{i.description}</span> },
                { header: 'Type', cell: (i) => ITEM_TYPE_LABEL[i.itemType] ?? i.itemType },
                { header: 'Qty', cell: (i) => i.quantity, className: 'tabular-nums' },
                { header: 'Unit price', cell: (i) => money(i.unitPrice), className: 'tabular-nums' },
                { header: 'Amount', cell: (i) => money(i.amount), className: 'tabular-nums font-medium' },
              ]}
            />
            <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="text-right tabular-nums">{money(invoice.subtotal)}</dd>
              {invoice.discountTotal > 0 && (
                <>
                  <dt className="text-muted-foreground">Discounts</dt>
                  <dd className="text-right tabular-nums">-{money(invoice.discountTotal)}</dd>
                </>
              )}
              {invoice.creditTotal > 0 && (
                <>
                  <dt className="text-muted-foreground">Credits</dt>
                  <dd className="text-right tabular-nums">-{money(invoice.creditTotal)}</dd>
                </>
              )}
              {invoice.taxTotal > 0 && (
                <>
                  <dt className="text-muted-foreground">Tax</dt>
                  <dd className="text-right tabular-nums">{money(invoice.taxTotal)}</dd>
                </>
              )}
              <dt className="font-medium">Total</dt>
              <dd className="text-right font-medium tabular-nums">{money(invoice.total)}</dd>
              <dt className="text-muted-foreground">Paid</dt>
              <dd className="text-right tabular-nums">{money(invoice.amountPaid)}</dd>
              {invoice.amountRefunded > 0 && (
                <>
                  <dt className="text-muted-foreground">Refunded</dt>
                  <dd className="text-right tabular-nums">{money(invoice.amountRefunded)}</dd>
                </>
              )}
              <dt className="font-medium">Amount due</dt>
              <dd className="text-right font-medium tabular-nums">{money(invoice.amountDue)}</dd>
            </dl>
            {(payments.length > 0 || adjustments.length > 0) && (
              <MiniTable
                caption="Payments and adjustments"
                rows={[
                  ...payments.map((p) => ({
                    key: p.id,
                    at: p.processedAt,
                    what: PAYMENT_TYPE_LABEL[p.type] ?? p.type,
                    detail: p.paymentMethodLabel,
                    amount: p.amount,
                    status: p.status,
                  })),
                  ...adjustments.map((a) => ({
                    key: a.id,
                    at: a.appliedAt,
                    what: a.adjustmentType
                      .replace(/_/g, ' ')
                      .toLowerCase()
                      .replace(/^./, (c) => c.toUpperCase()),
                    detail: a.reason,
                    amount: a.amount,
                    status: 'ADJUSTMENT',
                  })),
                ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))}
                getKey={(r) => r.key}
                empty=""
                columns={[
                  { header: 'When', cell: (r) => formatDateTime(r.at), className: 'whitespace-nowrap' },
                  { header: 'What', cell: (r) => r.what },
                  { header: 'Detail', cell: (r) => r.detail, className: 'text-muted-foreground' },
                  { header: 'Amount', cell: (r) => money(r.amount), className: 'tabular-nums' },
                  {
                    header: 'Result',
                    cell: (r) =>
                      r.status === 'ADJUSTMENT' ? (
                        '-'
                      ) : (
                        <StatusBadge tone={PAYMENT_STATUS_TONE[r.status] ?? 'neutral'}>
                          {PAYMENT_STATUS_LABEL[r.status] ?? r.status}
                        </StatusBadge>
                      ),
                  },
                ]}
              />
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => window.print()}>
                <PrinterIcon data-icon="inline-start" aria-hidden />
                Print
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  downloadCsv(
                    `${invoice.invoiceNumber}.csv`,
                    toCsv(items, [
                      { header: 'Item', value: (i) => i.description },
                      { header: 'Type', value: (i) => ITEM_TYPE_LABEL[i.itemType] ?? i.itemType },
                      { header: 'Quantity', value: (i) => i.quantity },
                      { header: 'Unit price', value: (i) => i.unitPrice },
                      { header: 'Amount', value: (i) => i.amount },
                    ]),
                  )
                  notify.success('Invoice saved', `${invoice.invoiceNumber}.csv`)
                }}
              >
                <DownloadIcon data-icon="inline-start" aria-hidden />
                Download CSV
              </Button>
              {canPay && isPayable(invoice) && (
                <Button onClick={() => onPay(invoice)}>
                  <CreditCardIcon data-icon="inline-start" aria-hidden />
                  Pay {money(invoice.amountDue)}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
