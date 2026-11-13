'use client'

import { trendProps } from '@/lib/trend'
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  DownloadIcon,
  MailIcon,
  PlusIcon,
  ReceiptIcon,
  Trash2Icon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  BillingBanners,
  PayDialog,
  billingCrumbs,
  type PayTarget,
} from '@/features/team-admin/billing/billing-ui'
import {
  GATEWAY_LABEL,
  METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_TONE,
  PAYMENT_TYPE_LABEL,
  REQUEST_STATUS_LABEL,
  REQUEST_STATUS_TONE,
  cardBrand,
  isExpired,
  luhnValid,
  methodTitle,
  money,
  round2,
} from '@/features/team-admin/billing/billing-model'
import {
  useBillingActions,
  useTenantBilling,
  type TenantBilling,
} from '@/features/team-admin/billing/use-tenant-billing'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { useAuditedExport } from '@/features/team-admin/reports/reports-ui'
import { communicationNowIso } from '@/redux/communication/clock'
import {
  defaultMethodSet,
  methodAdded,
  methodRemoved,
  type PaymentMethod,
} from '@/redux/team-admin/billing-slice'

const VIEWS: readonly ViewOption[] = [
  { value: 'methods', label: 'Methods', icon: CreditCardIcon },
  { value: 'payments', label: 'Payments', icon: ReceiptIcon },
  { value: 'requests', label: 'Payment requests', icon: MailIcon },
]
const PAGE = 12
const MAX_METHODS = 5

/**
 * How the account pays and what it has paid (documentation 1.5 Stripe and Chargebee, payment request and phone payment
 * flows): the saved cards and bank accounts, the payment history with failures and refunds, and the payment requests the
 * platform sent. Only the brand, the last four digits and the expiry are kept: a full card number is checked in the browser
 * and then dropped.
 */
export function PaymentMethodsPage() {
  const billing = useTenantBilling()
  if (!billing) return <ComingSoonSkeleton />
  return <MethodsView billing={billing} />
}

function MethodsView({ billing }: { billing: TenantBilling }) {
  const { people, methods, payments, requests, sub, today } = billing
  const view = useView(VIEWS)
  const { run } = useBillingActions(people)
  const exportOutput = useAuditedExport(people)
  const canAdd = people.can('payment:create')
  const canExport = people.can('report:export')
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<PaymentMethod | null>(null)
  const [paying, setPaying] = useState<PayTarget | null>(null)
  const [status, setStatus] = useState(ALL)
  const [type, setType] = useState(ALL)
  const [shown, setShown] = useState(PAGE)

  const stamp = () => ({ tenantId: people.tenantId, byUserId: people.actorId, at: communicationNowIso() })
  const waiting = requests.filter((r) => r.status === 'SENT')
  const paid = round2(
    payments.filter((p) => p.type === 'CHARGE' && p.status === 'SUCCEEDED').reduce((n, p) => n + p.amount, 0),
  )
  const failed = payments.filter((p) => p.status === 'FAILED').length
  const filtered = payments.filter(
    (p) => (status === ALL || p.status === status) && (type === ALL || p.type === type),
  )
  const invoiceNumber = (id: string | null) => billing.invoices.find((i) => i.id === id)?.invoiceNumber ?? '-'
  const needsOne =
    billing.wallets.some((w) => w.autoPaymentEnabled) || (sub?.status === 'ACTIVE' && sub.autoRenew === true)

  const makeDefault = (m: PaymentMethod) => {
    const changed = run(defaultMethodSet({ ...stamp(), id: m.id }), {
      action: 'DEFAULT_PAYMENT_METHOD_CHANGED',
      entityType: 'PAYMENT_METHOD',
      entityId: m.id,
      changes: [{ field: 'default', oldValue: billing.defaultMethod?.id ?? null, newValue: m.id }],
    })
    if (changed) notify.success('Default method changed', `${methodTitle(m)} pays from now on.`)
  }
  const remove = (m: PaymentMethod) => {
    const changed = run(methodRemoved({ ...stamp(), id: m.id }), {
      action: 'PAYMENT_METHOD_REMOVED',
      entityType: 'PAYMENT_METHOD',
      entityId: m.id,
      changes: [{ field: 'method', oldValue: methodTitle(m), newValue: null }],
    })
    if (changed) notify.success('Payment method removed', `${methodTitle(m)} was removed.`)
    else
      notify.error(
        'It stays for now',
        'Auto-renew or auto-payment needs a payment method. Turn them off or add another first.',
      )
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/payment-methods')}
        label="Payment views"
      />
      <PageHeader
        title="Payment Methods"
        description={`How ${people.tenantName} pays, the payments it has made, and the requests it was sent. Card numbers are never kept.`}
        crumbs={billingCrumbs(people, 'Payment Methods')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canAdd && (
            <Button disabled={methods.length >= MAX_METHODS} onClick={() => setAdding(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add payment method
            </Button>
          )
        }
      />

      <BillingBanners billing={billing} />

      <StatGrid>
        <StatCard
          label="Saved methods"
          value={methods.length}
          hint={`Up to ${MAX_METHODS}`}
          icon={CreditCardIcon}
        />
        <StatCard
          label="Default"
          value={
            billing.defaultMethod ? `${billing.defaultMethod.brand} ${billing.defaultMethod.last4}` : 'None'
          }
          hint={billing.defaultMethod ? 'Pays by default' : 'Add one to pay invoices'}
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Paid"
          value={money(paid)}
          hint={`${failed} failed ${failed === 1 ? 'attempt' : 'attempts'}`}
          icon={ReceiptIcon}
          {...trendProps(
            payments.filter((p) => p.type === 'CHARGE' && p.status === 'SUCCEEDED').map((p) => p.processedAt),
            billing.now,
          )}
        />
        <StatCard
          label="Requests waiting"
          value={waiting.length}
          hint={waiting.length === 0 ? 'None' : money(waiting.reduce((n, r) => n + r.amount, 0))}
          icon={MailIcon}
          valueClassName={waiting.length > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      {view === 'methods' && (
        <>
          {methods.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>No payment method yet</CardTitle>
                <CardDescription>
                  Add a card or a bank account so invoices can be paid and credits bought. The platform bills
                  through {GATEWAY_LABEL[sub?.gateway ?? ''] ?? 'its gateway'}.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {methods.map((m) => (
                <li key={m.id}>
                  <Card className="h-full">
                    <CardHeader>
                      <CardTitle className="flex flex-wrap items-center gap-2">
                        {m.kind === 'BANK' ? (
                          <BanknoteIcon aria-hidden className="size-5" />
                        ) : (
                          <CreditCardIcon aria-hidden className="size-5" />
                        )}
                        {methodTitle(m)}
                        {m.isDefault && <Badge>Default</Badge>}
                        {isExpired(m, today) && <StatusBadge tone="danger">Expired</StatusBadge>}
                      </CardTitle>
                      <CardDescription>
                        {m.expMonth && m.expYear
                          ? `Expires ${String(m.expMonth).padStart(2, '0')}/${m.expYear}`
                          : m.kind === 'BANK'
                            ? 'Bank transfer (ACH)'
                            : 'Expiry not on file'}
                        {m.holder ? ` · ${m.holder}` : ''}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      <p className="text-muted-foreground text-xs">
                        {m.source === 'HISTORY'
                          ? `Recognised from the payments already made, since ${formatDate(m.addedAt)}.`
                          : `Added ${formatDate(m.addedAt)} by ${billing.nameOf(m.addedByUserId)}.`}
                      </p>
                      {canAdd && (
                        <div className="flex flex-wrap gap-2">
                          {!m.isDefault && (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Make ${methodTitle(m)} the default`}
                              onClick={() => makeDefault(m)}
                              disabled={isExpired(m, today)}
                            >
                              Make default
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={`Remove ${methodTitle(m)}`}
                            onClick={() => setRemoving(m)}
                          >
                            <Trash2Icon data-icon="inline-start" aria-hidden />
                            Remove
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <Card>
            <CardHeader>
              <CardTitle>How payments are taken</CardTitle>
              <CardDescription>
                {sub
                  ? `${GATEWAY_LABEL[sub.gateway] ?? sub.gateway} bills the subscription${sub.resellerId ? ` for ${billing.resellerName ?? 'your partner'}` : ''}. ${sub.autoRenew ? 'It charges the default method when the period renews.' : 'Auto-renew is off, so nothing is charged by itself.'}`
                  : 'There is no subscription yet.'}
              </CardDescription>
            </CardHeader>
            {needsOne && methods.length === 1 && (
              <CardContent>
                <p className="text-muted-foreground text-sm">
                  This is the only method, and auto-renew or auto-payment needs one, so it cannot be removed
                  until another is added.
                </p>
              </CardContent>
            )}
          </Card>
        </>
      )}

      {view === 'payments' && (
        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
            <CardDescription>Charges, failures and refunds on the account, newest first.</CardDescription>
            <div className="flex flex-wrap items-end gap-3 pt-2">
              <FilterSelect
                label="Result"
                value={status}
                onValueChange={(v) => {
                  setStatus(v)
                  setShown(PAGE)
                }}
                allLabel="All results"
                options={Object.entries(PAYMENT_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
              />
              <FilterSelect
                label="Kind"
                value={type}
                onValueChange={(v) => {
                  setType(v)
                  setShown(PAGE)
                }}
                allLabel="Payments and refunds"
                options={Object.entries(PAYMENT_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
              />
              {canExport && (
                <Button
                  variant="outline"
                  disabled={filtered.length === 0}
                  onClick={() =>
                    exportOutput(
                      'Payments',
                      {
                        columns: [
                          { key: 'when', label: 'When' },
                          { key: 'kind', label: 'Kind' },
                          { key: 'invoice', label: 'Invoice' },
                          { key: 'method', label: 'Method' },
                          { key: 'amount', label: 'Amount ($)', numeric: true },
                          { key: 'result', label: 'Result' },
                          { key: 'reference', label: 'Reference' },
                        ],
                        rows: filtered.map((p) => ({
                          when: p.processedAt,
                          kind: PAYMENT_TYPE_LABEL[p.type] ?? p.type,
                          invoice: invoiceNumber(p.invoiceId),
                          method: p.paymentMethodLabel,
                          amount: p.amount,
                          result: PAYMENT_STATUS_LABEL[p.status] ?? p.status,
                          reference: p.gatewayTransactionRef,
                        })),
                      },
                      `payments-${today}.csv`,
                    )
                  }
                >
                  <DownloadIcon data-icon="inline-start" aria-hidden />
                  Export CSV
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <MiniTable
              caption="Payments"
              rows={filtered.slice(0, shown)}
              getKey={(p) => p.id}
              empty={payments.length === 0 ? 'No payment yet.' : 'No payment matches.'}
              columns={[
                {
                  header: 'When',
                  cell: (p) => formatDateTime(p.processedAt),
                  className: 'whitespace-nowrap',
                },
                { header: 'Kind', cell: (p) => PAYMENT_TYPE_LABEL[p.type] ?? p.type },
                { header: 'Invoice', cell: (p) => invoiceNumber(p.invoiceId) },
                {
                  header: 'Method',
                  cell: (p) => (
                    <span>
                      {p.paymentMethodLabel.replace(/ \(mock\)/, '')}
                      <span className="text-muted-foreground block text-xs">
                        {METHOD_LABEL[p.method] ?? p.method} · {GATEWAY_LABEL[p.gateway] ?? p.gateway}
                      </span>
                    </span>
                  ),
                },
                { header: 'Amount', cell: (p) => money(p.amount), className: 'tabular-nums' },
                {
                  header: 'Result',
                  cell: (p) => (
                    <span>
                      <StatusBadge tone={PAYMENT_STATUS_TONE[p.status] ?? 'neutral'}>
                        {PAYMENT_STATUS_LABEL[p.status] ?? p.status}
                      </StatusBadge>
                      {p.failureReason && (
                        <span className="text-muted-foreground block text-xs">
                          {p.failureReason.replace(/ \(mock\)/, '')}
                        </span>
                      )}
                    </span>
                  ),
                },
              ]}
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-muted-foreground text-sm">
                Showing {Math.min(shown, filtered.length)} of {filtered.length}
              </p>
              {shown < filtered.length && (
                <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                  Show more
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {view === 'requests' && (
        <Card>
          <CardHeader>
            <CardTitle>Payment requests</CardTitle>
            <CardDescription>
              Requests for payment the platform emailed to the account, for example when an account is set up
              by hand or an invoice is late. Pay one here with a saved method.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MiniTable
              caption="Payment requests"
              rows={requests}
              getKey={(r) => r.id}
              empty="No payment request has been sent."
              columns={[
                { header: 'Sent', cell: (r) => formatDateTime(r.sentAt), className: 'whitespace-nowrap' },
                { header: 'To', cell: (r) => r.recipientEmail, className: 'text-muted-foreground' },
                { header: 'Invoice', cell: (r) => invoiceNumber(r.invoiceId) },
                { header: 'Amount', cell: (r) => money(r.amount), className: 'tabular-nums' },
                { header: 'Note', cell: (r) => r.note ?? '-', className: 'text-muted-foreground' },
                {
                  header: 'Status',
                  cell: (r) => (
                    <span>
                      <StatusBadge tone={REQUEST_STATUS_TONE[r.status] ?? 'neutral'}>
                        {REQUEST_STATUS_LABEL[r.status] ?? r.status}
                      </StatusBadge>
                      {r.paidAt && (
                        <span className="text-muted-foreground block text-xs">{formatDate(r.paidAt)}</span>
                      )}
                    </span>
                  ),
                },
                {
                  header: 'Action',
                  cell: (r) =>
                    r.status === 'SENT' && canAdd ? (
                      <Button
                        size="sm"
                        aria-label={`Pay request ${r.id}`}
                        onClick={() =>
                          setPaying({
                            kind: 'REQUEST',
                            request: r,
                            invoice: billing.invoices.find((i) => i.id === r.invoiceId) ?? null,
                          })
                        }
                      >
                        <CreditCardIcon data-icon="inline-start" aria-hidden />
                        Pay
                      </Button>
                    ) : (
                      '-'
                    ),
                },
              ]}
            />
          </CardContent>
        </Card>
      )}

      <AddMethodDialog open={adding} billing={billing} onClose={() => setAdding(false)} />
      <PayDialog target={paying} billing={billing} onClose={() => setPaying(null)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this payment method?"
        description={
          removing
            ? `${methodTitle(removing)} is removed from the account. Past payments stay in the history.`
            : ''
        }
        confirmLabel="Remove method"
        destructive
        onConfirm={() => removing && remove(removing)}
      />
    </div>
  )
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

function AddMethodDialog({
  open,
  billing,
  onClose,
}: {
  open: boolean
  billing: TenantBilling
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        {open && <AddMethodForm billing={billing} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function AddMethodForm({ billing, onClose }: { billing: TenantBilling; onClose: () => void }) {
  const { people, methods, today } = billing
  const { run } = useBillingActions(people)
  const [kind, setKind] = useState<'CARD' | 'BANK'>('CARD')
  const [holder, setHolder] = useState('')
  const [number, setNumber] = useState('')
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [cvc, setCvc] = useState('')
  const [bankName, setBankName] = useState('')
  const [routing, setRouting] = useState('')
  const [account, setAccount] = useState('')
  const [makeDefault, setMakeDefault] = useState(methods.length === 0)
  const [tried, setTried] = useState(false)

  const digits = number.replace(/[\s-]/g, '')
  const accountDigits = account.replace(/\s/g, '')
  const brand = cardBrand(number)
  const last4 = kind === 'CARD' ? digits.slice(-4) : accountDigits.slice(-4)

  const errors = useMemo(() => {
    const e: Record<string, string> = {}
    if (holder.trim().length < 2)
      e.holder = kind === 'CARD' ? 'Enter the name on the card.' : 'Enter the account holder’s name.'
    if (kind === 'CARD') {
      if (!luhnValid(number)) e.number = 'Enter a valid card number.'
      const m = Number(month)
      const y = Number(year)
      if (!Number.isInteger(m) || m < 1 || m > 12) e.month = 'Choose the expiry month.'
      else if (!/^\d{4}$/.test(year)) e.year = 'Enter the four-digit expiry year.'
      else if (isExpired({ expMonth: m, expYear: y }, today)) e.year = 'This card has expired.'
      else if (y > Number(today.slice(0, 4)) + 20) e.year = 'Check the expiry year.'
      if (!/^\d{3,4}$/.test(cvc)) e.cvc = 'Enter the 3 or 4 digit security code.'
    } else {
      if (bankName.trim().length < 2) e.bankName = 'Enter the name of the bank.'
      if (!/^\d{9}$/.test(routing)) e.routing = 'A routing number has 9 digits.'
      if (!/^\d{4,17}$/.test(accountDigits)) e.account = 'An account number has 4 to 17 digits.'
    }
    if (!e.number && !e.account && last4) {
      const dup = methods.some(
        (m) => m.kind === kind && m.last4 === last4 && (kind === 'BANK' || m.brand === brand),
      )
      if (dup) e[kind === 'CARD' ? 'number' : 'account'] = 'This is already saved.'
    }
    return e
  }, [kind, holder, number, month, year, cvc, bankName, routing, accountDigits, last4, brand, methods, today])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(errors).length > 0) return
    const changed = run(
      methodAdded({
        tenantId: people.tenantId,
        byUserId: people.actorId,
        at: communicationNowIso(),
        kind,
        brand: kind === 'CARD' ? brand : 'Bank',
        last4,
        expMonth: kind === 'CARD' ? Number(month) : null,
        expYear: kind === 'CARD' ? Number(year) : null,
        holder: holder.trim(),
        bankName: kind === 'BANK' ? bankName.trim() : null,
        makeDefault,
      }),
      {
        action: 'PAYMENT_METHOD_ADDED',
        entityType: 'PAYMENT_METHOD',
        entityId: `${kind}-${last4}`,
        changes: [
          {
            field: 'method',
            oldValue: null,
            newValue: kind === 'CARD' ? `${brand} ending ${last4}` : `${bankName.trim()} ending ${last4}`,
          },
        ],
      },
    )
    if (changed) {
      notify.success(
        'Payment method added',
        `${kind === 'CARD' ? brand : bankName.trim()} ending ${last4} is saved.`,
      )
      onClose()
    }
  }
  const show = (k: string) => (tried ? errors[k] : undefined)

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Add a payment method</DialogTitle>
        <DialogDescription>
          Details are checked here and only the brand, the last four digits and the expiry are kept. Nothing
          is sent to a gateway.
        </DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="method-kind">Type</FieldLabel>
        <NativeSelect
          id="method-kind"
          className="w-full"
          value={kind}
          onChange={(e) => setKind(e.target.value as 'CARD' | 'BANK')}
        >
          <NativeSelectOption value="CARD">Credit or debit card</NativeSelectOption>
          <NativeSelectOption value="BANK">Bank account (ACH)</NativeSelectOption>
        </NativeSelect>
      </Field>
      <Field data-invalid={show('holder') ? true : undefined}>
        <FieldLabel htmlFor="method-holder">{kind === 'CARD' ? 'Name on card' : 'Account holder'}</FieldLabel>
        <Input
          id="method-holder"
          autoComplete="off"
          value={holder}
          aria-invalid={show('holder') ? true : undefined}
          onChange={(e) => setHolder(e.target.value)}
        />
        {show('holder') && <FieldError>{errors.holder}</FieldError>}
      </Field>
      {kind === 'CARD' ? (
        <>
          <Field data-invalid={show('number') ? true : undefined}>
            <FieldLabel htmlFor="method-number">Card number</FieldLabel>
            <Input
              id="method-number"
              inputMode="numeric"
              autoComplete="off"
              placeholder="4242 4242 4242 4242"
              value={number}
              aria-invalid={show('number') ? true : undefined}
              onChange={(e) => setNumber(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 23))}
            />
            {digits.length >= 1 && !show('number') && (
              <p className="text-muted-foreground text-xs">{brand}</p>
            )}
            {show('number') && <FieldError>{errors.number}</FieldError>}
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field data-invalid={show('month') ? true : undefined}>
              <FieldLabel htmlFor="method-month">Month</FieldLabel>
              <NativeSelect
                id="method-month"
                className="w-full"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              >
                <NativeSelectOption value="">MM</NativeSelectOption>
                {MONTHS.map((m) => (
                  <NativeSelectOption key={m} value={m}>
                    {String(m).padStart(2, '0')}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {show('month') && <FieldError>{errors.month}</FieldError>}
            </Field>
            <Field data-invalid={show('year') ? true : undefined}>
              <FieldLabel htmlFor="method-year">Year</FieldLabel>
              <Input
                id="method-year"
                inputMode="numeric"
                maxLength={4}
                placeholder="2030"
                value={year}
                aria-invalid={show('year') ? true : undefined}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
              />
              {show('year') && <FieldError>{errors.year}</FieldError>}
            </Field>
            <Field data-invalid={show('cvc') ? true : undefined}>
              <FieldLabel htmlFor="method-cvc">Security code</FieldLabel>
              <Input
                id="method-cvc"
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                value={cvc}
                aria-invalid={show('cvc') ? true : undefined}
                onChange={(e) => setCvc(e.target.value.replace(/\D/g, ''))}
              />
              {show('cvc') && <FieldError>{errors.cvc}</FieldError>}
            </Field>
          </div>
        </>
      ) : (
        <>
          <Field data-invalid={show('bankName') ? true : undefined}>
            <FieldLabel htmlFor="method-bank">Bank name</FieldLabel>
            <Input
              id="method-bank"
              value={bankName}
              aria-invalid={show('bankName') ? true : undefined}
              onChange={(e) => setBankName(e.target.value)}
            />
            {show('bankName') && <FieldError>{errors.bankName}</FieldError>}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field data-invalid={show('routing') ? true : undefined}>
              <FieldLabel htmlFor="method-routing">Routing number</FieldLabel>
              <Input
                id="method-routing"
                inputMode="numeric"
                maxLength={9}
                autoComplete="off"
                value={routing}
                aria-invalid={show('routing') ? true : undefined}
                onChange={(e) => setRouting(e.target.value.replace(/\D/g, ''))}
              />
              {show('routing') && <FieldError>{errors.routing}</FieldError>}
            </Field>
            <Field data-invalid={show('account') ? true : undefined}>
              <FieldLabel htmlFor="method-account">Account number</FieldLabel>
              <Input
                id="method-account"
                inputMode="numeric"
                maxLength={17}
                autoComplete="off"
                value={account}
                aria-invalid={show('account') ? true : undefined}
                onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))}
              />
              {show('account') && <FieldError>{errors.account}</FieldError>}
            </Field>
          </div>
        </>
      )}
      <label className="flex items-center gap-3 text-sm" htmlFor="method-default">
        <Switch
          id="method-default"
          checked={makeDefault}
          disabled={methods.length === 0}
          onCheckedChange={setMakeDefault}
        />
        Use it to pay by default
      </label>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Add method</Button>
      </DialogFooter>
    </form>
  )
}
