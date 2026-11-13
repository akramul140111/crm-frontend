'use client'

import { CalendarClockIcon, CircleDollarSignIcon, CoinsIcon, CreditCardIcon, PackageIcon } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  BillingBanners,
  InvoiceDocument,
  InvoiceStatus,
  PayDialog,
  billingCrumbs,
  type PayTarget,
} from '@/features/team-admin/billing/billing-ui'
import {
  CREDIT_LABEL,
  CYCLE_LABEL,
  GATEWAY_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_TONE,
  PAYMENT_TYPE_LABEL,
  SUBSCRIPTION_LABEL,
  SUBSCRIPTION_TONE,
  THRESHOLD_LABEL,
  THRESHOLD_TONE,
  annualSaving,
  daysUntil,
  isPayable,
  money,
  outstanding,
  renewalEstimate,
} from '@/features/team-admin/billing/billing-model'
import {
  useBillingActions,
  useTenantBilling,
  type TenantBilling,
} from '@/features/team-admin/billing/use-tenant-billing'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { communicationNowIso } from '@/redux/communication/clock'
import { autoRenewSet, billingCycleSet, type InvoiceRecord } from '@/redux/team-admin/billing-slice'

/**
 * The billing of the account at a glance (documentation 1.2 Tier C account billing and 1.5): the subscription and how it
 * renews, what is due and what the next invoice will be, the credit wallets, and the latest invoices and payments. A Team
 * Admin turns auto-renew on and off, moves to yearly or monthly billing from the next renewal, and pays what is due.
 */
export function BillingOverviewPage() {
  const billing = useTenantBilling()
  if (!billing) return <ComingSoonSkeleton />
  return <OverviewView billing={billing} />
}

function OverviewView({ billing }: { billing: TenantBilling }) {
  const { people, sub, plan, invoices, payments, wallets, now, today } = billing
  const { run } = useBillingActions(people)
  const canPay = people.can('payment:create')
  const canEdit = people.can('billing:update')
  const [paying, setPaying] = useState<PayTarget | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [confirmCycle, setConfirmCycle] = useState(false)

  const payable = invoices.filter(isPayable).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
  const due = outstanding(invoices)
  const estimate =
    sub && plan
      ? renewalEstimate(sub, sub.pendingBillingCycle, plan, billing.addons, billing.extraSeats)
      : null
  const alerts = wallets.filter((w) => w.thresholdState !== 'NONE')
  const stamp = () => ({ tenantId: people.tenantId, byUserId: people.actorId, at: communicationNowIso() })
  const targetCycle = sub?.billingCycle === 'ANNUAL' ? 'MONTHLY' : 'ANNUAL'
  const viewed = invoices.find((i) => i.id === viewing) ?? null

  const toggleRenew = (autoRenew: boolean) => {
    if (!sub) return
    const changed = run(autoRenewSet({ ...stamp(), subscriptionId: sub.id, autoRenew }), {
      action: 'AUTO_RENEW_CHANGED',
      entityType: 'SUBSCRIPTION',
      entityId: sub.id,
      changes: [{ field: 'autoRenew', oldValue: sub.autoRenew, newValue: autoRenew }],
    })
    if (changed) {
      notify.success(
        autoRenew ? 'Auto-renew is on' : 'Auto-renew is off',
        autoRenew
          ? 'The subscription renews and is charged at the end of the period.'
          : `The subscription ends on ${formatDate(sub.currentPeriodEnd)} unless it is renewed.`,
      )
    }
  }
  const changeCycle = () => {
    if (!sub) return
    const changed = run(billingCycleSet({ ...stamp(), subscriptionId: sub.id, cycle: targetCycle }), {
      action: 'BILLING_CYCLE_CHANGED',
      entityType: 'SUBSCRIPTION',
      entityId: sub.id,
      changes: [{ field: 'billingCycle', oldValue: sub.billingCycle, newValue: targetCycle }],
    })
    if (changed)
      notify.success(
        'Billing change saved',
        `Billing becomes ${CYCLE_LABEL[targetCycle].toLowerCase()} from the next renewal.`,
      )
  }
  const cancelCycle = () => {
    if (!sub) return
    const changed = run(
      billingCycleSet({
        ...stamp(),
        subscriptionId: sub.id,
        cycle: sub.billingCycle as 'MONTHLY' | 'ANNUAL',
      }),
      {
        action: 'BILLING_CYCLE_CHANGED',
        entityType: 'SUBSCRIPTION',
        entityId: sub.id,
        changes: [{ field: 'pendingBillingCycle', oldValue: sub.pendingBillingCycle, newValue: null }],
      },
    )
    if (changed) notify.info('Change withdrawn', 'Billing stays as it is.')
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Billing Overview"
        description={`The subscription of ${people.tenantName}, what is due, and what the next invoice will be.`}
        crumbs={billingCrumbs(people, 'Billing Overview')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canPay &&
          payable.length > 0 && (
            <Button onClick={() => setPaying({ kind: 'INVOICE', invoice: payable[0] })}>
              <CreditCardIcon data-icon="inline-start" aria-hidden />
              Pay {money(payable[0].amountDue)}
            </Button>
          )
        }
      />

      <BillingBanners billing={billing} />

      {!sub || !plan ? (
        <Card>
          <CardHeader>
            <CardTitle>No subscription</CardTitle>
            <CardDescription>
              This organization has no subscription yet. Ask your platform contact to set one up.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <StatGrid>
            <StatCard
              label="Plan"
              value={plan.name.replace(/ \(custom package\)/, '')}
              hint={`${CYCLE_LABEL[sub.billingCycle]} · ${sub.currency}`}
              icon={PackageIcon}
              badge={
                <StatusBadge tone={SUBSCRIPTION_TONE[sub.status] ?? 'neutral'}>
                  {SUBSCRIPTION_LABEL[sub.status] ?? sub.status}
                </StatusBadge>
              }
            />
            <StatCard
              label="Amount due"
              value={money(due)}
              hint={
                payable.length === 0
                  ? 'Nothing is owed'
                  : `${payable.length} unpaid ${payable.length === 1 ? 'invoice' : 'invoices'}`
              }
              icon={CircleDollarSignIcon}
              valueClassName={due > 0 ? 'text-warning' : undefined}
            />
            <StatCard
              label="Next invoice"
              value={estimate ? money(estimate.total) : '-'}
              hint={
                sub.status === 'CANCELLED'
                  ? 'The subscription ended'
                  : estimate
                    ? `On ${formatDate(estimate.renewsOn)}${sub.autoRenew ? '' : ' (auto-renew is off)'}`
                    : undefined
              }
              icon={CalendarClockIcon}
            />
            <StatCard
              label="Credit alerts"
              value={alerts.length}
              hint={
                alerts.length === 0 ? 'Every wallet is within its plan' : 'Wallets using their advance credit'
              }
              icon={CoinsIcon}
              valueClassName={alerts.length > 0 ? 'text-warning' : undefined}
            />
          </StatGrid>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  Subscription
                  <StatusBadge tone={SUBSCRIPTION_TONE[sub.status] ?? 'neutral'}>
                    {SUBSCRIPTION_LABEL[sub.status] ?? sub.status}
                  </StatusBadge>
                </CardTitle>
                <CardDescription>
                  {sub.resellerId
                    ? `Billed by ${billing.resellerName ?? 'your partner'} on their own gateway.`
                    : 'Billed by the platform.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <FieldGrid
                  className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                  items={[
                    { label: 'Plan', value: plan.name },
                    {
                      label: 'Billing',
                      value: (
                        <span>
                          {CYCLE_LABEL[sub.billingCycle]}
                          {sub.pendingBillingCycle && (
                            <span className="text-muted-foreground block text-xs">
                              {CYCLE_LABEL[sub.pendingBillingCycle]} from {formatDate(estimate?.renewsOn)}
                            </span>
                          )}
                        </span>
                      ),
                    },
                    {
                      label: 'Current period',
                      value: `${sub.currentPeriodStart} to ${sub.currentPeriodEnd}`,
                    },
                    {
                      label: sub.status === 'TRIAL' ? 'Trial ends' : 'Renews',
                      value:
                        sub.status === 'TRIAL' && sub.trialEndsAt
                          ? `${formatDate(sub.trialEndsAt)} (${daysUntil(today, sub.trialEndsAt.slice(0, 10))} days)`
                          : `${formatDate(estimate?.renewsOn)} (${daysUntil(today, sub.currentPeriodEnd)} days)`,
                    },
                    { label: 'Monthly cost', value: money(sub.monthlyRecurringRevenue) },
                    { label: 'Gateway', value: GATEWAY_LABEL[sub.gateway] ?? sub.gateway },
                    { label: 'Customer since', value: formatDate(sub.startedAt) },
                    {
                      label: 'Payment method',
                      value: billing.defaultMethod ? (
                        <Link className="underline" href={crmPath(people.crm, '/team-admin/payment-methods')}>
                          {billing.defaultMethod.brand} ending {billing.defaultMethod.last4}
                        </Link>
                      ) : (
                        'None yet'
                      ),
                    },
                  ]}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <label className="flex items-center gap-3 text-sm" htmlFor="auto-renew">
                    <Switch
                      id="auto-renew"
                      checked={sub.autoRenew}
                      disabled={!canEdit || (sub.status !== 'ACTIVE' && sub.status !== 'TRIAL')}
                      onCheckedChange={toggleRenew}
                    />
                    <span>
                      <span className="font-medium">Auto-renew</span>
                      <span className="text-muted-foreground block text-xs">
                        Renew and charge at the end of each period
                      </span>
                    </span>
                  </label>
                  {canEdit && sub.status === 'ACTIVE' && (
                    <div className="flex flex-wrap gap-2">
                      {sub.pendingBillingCycle ? (
                        <Button variant="outline" size="sm" onClick={cancelCycle}>
                          Keep {CYCLE_LABEL[sub.billingCycle].toLowerCase()} billing
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => setConfirmCycle(true)}>
                          Switch to {CYCLE_LABEL[targetCycle].toLowerCase()} billing
                        </Button>
                      )}
                      <Link
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                        href={crmPath(people.crm, '/team-admin/plan-seats-modules')}
                      >
                        Change plan
                      </Link>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Next invoice</CardTitle>
                <CardDescription>
                  An estimate for {estimate ? formatDate(estimate.renewsOn) : 'the next period'}, from the
                  plan, the add-ons switched on and any seats bought since.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {estimate && (
                  <dl className="flex flex-col gap-2 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">
                        {plan.name} plan (
                        {CYCLE_LABEL[sub.pendingBillingCycle ?? sub.billingCycle].toLowerCase()})
                      </dt>
                      <dd className="tabular-nums">{money(estimate.plan)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">
                        Add-ons (
                        {billing.addons.filter((a) => a.status === 'ACTIVE' && a.priceMonthly > 0).length})
                      </dt>
                      <dd className="tabular-nums">{money(estimate.addons)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Extra seats ({billing.extraSeats})</dt>
                      <dd className="tabular-nums">{money(estimate.seats)}</dd>
                    </div>
                    <div className="mt-2 flex justify-between gap-4 border-t pt-3 text-base font-medium">
                      <dt>Estimated total</dt>
                      <dd className="tabular-nums">{money(estimate.total)}</dd>
                    </div>
                  </dl>
                )}
                {!sub.autoRenew && (
                  <p className="text-muted-foreground mt-3 text-sm">
                    Auto-renew is off, so this will not be charged unless the subscription is renewed.
                  </p>
                )}
                {billing.adjustments.length > 0 && (
                  <div className="mt-4 border-t pt-4">
                    <h3 className="mb-2 text-sm font-medium">Discounts and credits so far</h3>
                    <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
                      {billing.adjustments.map((a) => (
                        <li key={a.id} className="flex justify-between gap-4">
                          <span>{a.reason}</span>
                          <span className="tabular-nums">{money(a.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Credit wallets</CardTitle>
              <CardDescription>
                Texts, call minutes and AI tokens draw on the plan’s credit first, then on the advance credit.
                Alerts come at 80, 95 and 100 percent of the advance, and sending locks at 100.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-4 md:grid-cols-3">
                {wallets.map((w) => (
                  <li key={w.id} className="flex flex-col gap-2 rounded-xl border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{CREDIT_LABEL[w.creditType] ?? w.creditType}</span>
                      <StatusBadge
                        tone={w.isAutoLocked ? 'danger' : (THRESHOLD_TONE[w.thresholdState] ?? 'neutral')}
                      >
                        {w.isAutoLocked ? 'Locked' : (THRESHOLD_LABEL[w.thresholdState] ?? w.thresholdState)}
                      </StatusBadge>
                    </div>
                    <p className="text-2xl font-semibold tabular-nums">{w.balance.toLocaleString('en-US')}</p>
                    <Progress
                      value={Math.min(
                        100,
                        Math.round(
                          (w.consumedThisPeriod / Math.max(1, w.includedAllocation + w.purchasedCredits)) *
                            100,
                        ),
                      )}
                      aria-label={`${CREDIT_LABEL[w.creditType]} used`}
                    />
                    <p className="text-muted-foreground text-xs">
                      {w.consumedThisPeriod.toLocaleString('en-US')} used of{' '}
                      {(w.includedAllocation + w.purchasedCredits).toLocaleString('en-US')} this period
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-4">
                <Link
                  className={buttonVariants({ variant: 'outline' })}
                  href={crmPath(people.crm, '/team-admin/wallet-credits')}
                >
                  <CoinsIcon data-icon="inline-start" aria-hidden />
                  Open the wallet
                </Link>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Latest invoices</CardTitle>
                <CardDescription>
                  <Link className="underline" href={crmPath(people.crm, '/team-admin/invoices')}>
                    See all invoices
                  </Link>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MiniTable<InvoiceRecord>
                  caption="Latest invoices"
                  rows={invoices.slice(0, 5)}
                  getKey={(i) => i.id}
                  empty="No invoice yet."
                  columns={[
                    {
                      header: 'Invoice',
                      cell: (i) => (
                        <button
                          type="button"
                          className="font-medium underline-offset-2 hover:underline"
                          onClick={() => setViewing(i.id)}
                        >
                          {i.invoiceNumber}
                        </button>
                      ),
                    },
                    { header: 'Issued', cell: (i) => formatDate(i.issuedAt), className: 'whitespace-nowrap' },
                    { header: 'Total', cell: (i) => money(i.total), className: 'tabular-nums' },
                    { header: 'Status', cell: (i) => <InvoiceStatus invoice={i} now={now} /> },
                  ]}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Latest payments</CardTitle>
                <CardDescription>
                  <Link
                    className="underline"
                    href={crmPath(people.crm, '/team-admin/payment-methods?view=payments')}
                  >
                    See the payment history
                  </Link>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MiniTable
                  caption="Latest payments"
                  rows={payments.slice(0, 5)}
                  getKey={(p) => p.id}
                  empty="No payment yet."
                  columns={[
                    {
                      header: 'When',
                      cell: (p) => formatDateTime(p.processedAt),
                      className: 'whitespace-nowrap',
                    },
                    { header: 'What', cell: (p) => PAYMENT_TYPE_LABEL[p.type] ?? p.type },
                    { header: 'Amount', cell: (p) => money(p.amount), className: 'tabular-nums' },
                    {
                      header: 'Result',
                      cell: (p) => (
                        <StatusBadge tone={PAYMENT_STATUS_TONE[p.status] ?? 'neutral'}>
                          {PAYMENT_STATUS_LABEL[p.status] ?? p.status}
                        </StatusBadge>
                      ),
                    },
                  ]}
                />
              </CardContent>
            </Card>
          </div>

          {billing.anomalies.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Billing issues found</CardTitle>
                <CardDescription>
                  Errors and duplicates the platform detected on the account and how they ended.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MiniTable
                  caption="Billing issues"
                  rows={billing.anomalies}
                  getKey={(a) => a.id}
                  empty=""
                  columns={[
                    {
                      header: 'Issue',
                      cell: (a) => (
                        <span className="font-medium">
                          {a.anomalyType
                            .replace(/_/g, ' ')
                            .toLowerCase()
                            .replace(/^./, (c) => c.toUpperCase())}
                        </span>
                      ),
                    },
                    { header: 'Detail', cell: (a) => a.details, className: 'text-muted-foreground' },
                    {
                      header: 'Found',
                      cell: (a) => formatDate(a.detectedAt),
                      className: 'whitespace-nowrap',
                    },
                    {
                      header: 'Status',
                      cell: (a) => (
                        <StatusBadge tone={a.status === 'RESOLVED' ? 'success' : 'warning'}>
                          {a.status === 'RESOLVED' ? 'Resolved' : 'Open'}
                        </StatusBadge>
                      ),
                    },
                  ]}
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      <PayDialog target={paying} billing={billing} onClose={() => setPaying(null)} />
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
      <ConfirmDialog
        open={confirmCycle}
        onOpenChange={setConfirmCycle}
        title={`Switch to ${CYCLE_LABEL[targetCycle].toLowerCase()} billing?`}
        description={
          plan
            ? targetCycle === 'ANNUAL'
              ? `You pay for the year up front and save ${annualSaving(plan)}% on the plan. It starts at the next renewal, and nothing changes in the current period.`
              : 'You pay each month instead of each year. It starts at the next renewal, and nothing changes in the current period.'
            : ''
        }
        confirmLabel="Switch billing"
        onConfirm={changeCycle}
      />
    </div>
  )
}
