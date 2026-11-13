'use client'

import { AlertTriangleIcon, CoinsIcon, LockIcon, PlusIcon, ZapIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { BillingBanners, billingCrumbs } from '@/features/team-admin/billing/billing-ui'
import {
  CREDIT_LABEL,
  LEDGER_LABEL,
  THRESHOLD_LABEL,
  THRESHOLD_TONE,
  creditAmount,
  methodProblem,
  methodTitle,
  money,
  periodUsage,
} from '@/features/team-admin/billing/billing-model'
import {
  useBillingActions,
  useTenantBilling,
  type TenantBilling,
} from '@/features/team-admin/billing/use-tenant-billing'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { communicationNowIso } from '@/redux/communication/clock'
import { autoPaymentSet, creditsPurchased, type WalletRecord } from '@/redux/team-admin/billing-slice'
import { creditPackages, creditRiskAlerts } from '@/mocks/modules/financial-governance'

const PAGE = 15
type Pack = (typeof creditPackages)[number]

const VALIDITY: Record<string, string> = { DAYS_30: 'Valid 30 days', LIFETIME: 'No expiry' }
const ACTION_LABEL: Record<string, string> = {
  NOTIFY_ONLY: 'Account notified',
  AUTO_LOCKED: 'Sending locked',
  AUTO_TOPUP: 'Credits bought automatically',
}

/**
 * The usage wallet of the account (documentation 1.5 consumption ledger, advance credit limit and alerts, 1.3 credit
 * bundles): one wallet for each kind of credit, with what the plan gives, what was bought and what was used, the advance
 * credit that covers a shortfall, and the ledger of every change. Credits are bought with a saved payment method.
 */
export function WalletCreditsPage() {
  const billing = useTenantBilling()
  if (!billing) return <ComingSoonSkeleton />
  return <WalletView billing={billing} />
}

function WalletView({ billing }: { billing: TenantBilling }) {
  const { people, wallets, ledger, usage } = billing
  const { run } = useBillingActions(people)
  const canBuy = people.can('payment:create')
  const canEdit = people.can('billing:update')
  const [buying, setBuying] = useState<string | null>(null)
  const [walletFilter, setWalletFilter] = useState(ALL)
  const [entryFilter, setEntryFilter] = useState(ALL)
  const [shown, setShown] = useState(PAGE)
  const [usageType, setUsageType] = useState(ALL)

  const stamp = () => ({ tenantId: people.tenantId, byUserId: people.actorId, at: communicationNowIso() })
  const alerts = wallets.filter((w) => w.thresholdState !== 'NONE')
  const locked = wallets.filter((w) => w.isAutoLocked)
  const auto = wallets.filter((w) => w.autoPaymentEnabled)
  const walletOf = (id: string) => wallets.find((w) => w.id === id)
  const filteredLedger = ledger.filter(
    (l) =>
      (walletFilter === ALL || l.walletId === walletFilter) &&
      (entryFilter === ALL || l.entryType === entryFilter),
  )
  const filteredUsage = usage
    .filter((u) => usageType === ALL || u.creditType === usageType)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  const myAlerts = creditRiskAlerts
    .filter((a) => a.tenantId === people.tenantId)
    .sort((a, b) => Date.parse(b.triggeredAt) - Date.parse(a.triggeredAt))
  const buyingWallet = wallets.find((w) => w.id === buying) ?? null

  const toggleAuto = (w: WalletRecord, enabled: boolean) => {
    const changed = run(autoPaymentSet({ ...stamp(), walletId: w.id, enabled }), {
      action: 'AUTO_PAYMENT_CHANGED',
      entityType: 'USAGE_WALLET',
      entityId: w.id,
      changes: [{ field: 'autoPaymentEnabled', oldValue: w.autoPaymentEnabled, newValue: enabled }],
    })
    if (changed) {
      notify.success(
        enabled ? 'Auto-payment is on' : 'Auto-payment is off',
        enabled
          ? `${CREDIT_LABEL[w.creditType]} credits are paid for with the default method when the advance is used.`
          : 'Nothing is bought automatically.',
      )
    } else if (enabled) {
      notify.error('Add a payment method first', 'Auto-payment needs a saved card or bank account.')
    }
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Wallet & Credits"
        description={`The texts, call minutes and AI tokens of ${people.tenantName}: what the plan gives, what has been used, and how to top up.`}
        crumbs={billingCrumbs(people, 'Wallet & Credits')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      <BillingBanners billing={billing} />

      <StatGrid>
        <StatCard
          label="Wallets"
          value={wallets.length}
          hint="One for each kind of credit"
          icon={CoinsIcon}
        />
        <StatCard
          label="Using advance credit"
          value={alerts.length}
          hint="At 80, 95 or 100 percent"
          icon={AlertTriangleIcon}
          valueClassName={alerts.length > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Locked"
          value={locked.length}
          hint={locked.length === 0 ? 'Sending is open' : 'Texts or calls stopped'}
          icon={LockIcon}
          valueClassName={locked.length > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Auto-payment on"
          value={`${auto.length} of ${wallets.length}`}
          hint="Credits bought automatically"
          icon={ZapIcon}
        />
      </StatGrid>

      <Tabs defaultValue="wallets" className="gap-6">
        <TabsList aria-label="Wallet views">
          <TabsTrigger value="wallets">Wallets</TabsTrigger>
          <TabsTrigger value="ledger">Ledger</TabsTrigger>
          <TabsTrigger value="usage">Usage</TabsTrigger>
          <TabsTrigger value="alerts">Alerts &amp; packages</TabsTrigger>
        </TabsList>

        <TabsContent value="wallets">
          <ul className="grid gap-4 xl:grid-cols-3">
            {wallets.map((w) => (
              <li key={w.id}>
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                      {CREDIT_LABEL[w.creditType] ?? w.creditType}
                      <StatusBadge
                        tone={w.isAutoLocked ? 'danger' : (THRESHOLD_TONE[w.thresholdState] ?? 'neutral')}
                      >
                        {w.isAutoLocked ? 'Locked' : (THRESHOLD_LABEL[w.thresholdState] ?? w.thresholdState)}
                      </StatusBadge>
                    </CardTitle>
                    <CardDescription>
                      {w.periodStart} to {w.periodEnd}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div>
                      <p className="text-muted-foreground text-xs">Balance</p>
                      <p
                        className={`text-3xl font-semibold tabular-nums ${w.balance < 0 ? 'text-destructive' : ''}`}
                        aria-label={`${CREDIT_LABEL[w.creditType]} balance`}
                      >
                        {w.balance.toLocaleString('en-US')}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Used this period</span>
                        <span className="tabular-nums">{periodUsage(w)}%</span>
                      </div>
                      <Progress value={periodUsage(w)} aria-label={`${CREDIT_LABEL[w.creditType]} used`} />
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <dt className="text-muted-foreground">From the plan</dt>
                      <dd className="text-right tabular-nums">
                        {w.includedAllocation.toLocaleString('en-US')}
                      </dd>
                      <dt className="text-muted-foreground">Bought</dt>
                      <dd className="text-right tabular-nums">
                        {w.purchasedCredits.toLocaleString('en-US')}
                      </dd>
                      <dt className="text-muted-foreground">Used</dt>
                      <dd className="text-right tabular-nums">
                        {w.consumedThisPeriod.toLocaleString('en-US')}
                      </dd>
                      <dt className="text-muted-foreground">Advance credit</dt>
                      <dd className="text-right tabular-nums">
                        {w.advanceCreditUsed.toLocaleString('en-US')} of{' '}
                        {w.advanceCreditLimit.toLocaleString('en-US')}
                      </dd>
                      <dt className="text-muted-foreground">Hard limit</dt>
                      <dd className="text-right tabular-nums">{w.hardUsageLimit.toLocaleString('en-US')}</dd>
                    </dl>
                    {w.advanceCreditLimit > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Advance used</span>
                          <span className="tabular-nums">{w.advanceCreditUsedPercent}%</span>
                        </div>
                        <Progress
                          value={w.advanceCreditUsedPercent}
                          aria-label={`${CREDIT_LABEL[w.creditType]} advance used`}
                        />
                      </div>
                    )}
                    {w.isAutoLocked && (
                      <p className="text-destructive text-sm">
                        Locked since {formatDateTime(w.lockedAt)}. Add credits to unlock it.
                      </p>
                    )}
                    <label className="flex items-center gap-3 border-t pt-4 text-sm" htmlFor={`auto-${w.id}`}>
                      <Switch
                        id={`auto-${w.id}`}
                        checked={w.autoPaymentEnabled}
                        disabled={!canEdit}
                        aria-label={`Auto-payment for ${CREDIT_LABEL[w.creditType]}`}
                        onCheckedChange={(on) => toggleAuto(w, on)}
                      />
                      <span>
                        <span className="font-medium">Auto-payment</span>
                        <span className="text-muted-foreground block text-xs">
                          Buy credits automatically when the advance is used
                        </span>
                      </span>
                    </label>
                    {canBuy && (
                      <Button
                        aria-label={`Buy ${CREDIT_LABEL[w.creditType]}`}
                        onClick={() => setBuying(w.id)}
                      >
                        <PlusIcon data-icon="inline-start" aria-hidden />
                        Buy credits
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="ledger">
          <Card>
            <CardHeader>
              <CardTitle>Wallet ledger</CardTitle>
              <CardDescription>
                Every change to a wallet, newest first: the plan’s credit at the start of the period, credits
                bought, and usage.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <FilterSelect
                  label="Wallet"
                  value={walletFilter}
                  onValueChange={(v) => {
                    setWalletFilter(v)
                    setShown(PAGE)
                  }}
                  allLabel="All wallets"
                  options={wallets.map((w) => ({
                    value: w.id,
                    label: CREDIT_LABEL[w.creditType] ?? w.creditType,
                  }))}
                />
                <FilterSelect
                  label="Entry"
                  value={entryFilter}
                  onValueChange={(v) => {
                    setEntryFilter(v)
                    setShown(PAGE)
                  }}
                  allLabel="All entries"
                  options={Object.entries(LEDGER_LABEL).map(([value, label]) => ({ value, label }))}
                />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <MiniTable
                caption="Wallet ledger"
                rows={filteredLedger.slice(0, shown)}
                getKey={(l) => l.id}
                empty="No entry matches."
                columns={[
                  {
                    header: 'When',
                    cell: (l) => formatDateTime(l.occurredAt),
                    className: 'whitespace-nowrap',
                  },
                  {
                    header: 'Wallet',
                    cell: (l) => CREDIT_LABEL[walletOf(l.walletId)?.creditType ?? ''] ?? '-',
                  },
                  { header: 'Entry', cell: (l) => LEDGER_LABEL[l.entryType] ?? humanize(l.entryType) },
                  { header: 'Description', cell: (l) => l.description, className: 'text-muted-foreground' },
                  {
                    header: 'Change',
                    cell: (l) => (
                      <span className={l.amount < 0 ? '' : 'text-success'}>
                        {l.amount > 0 ? '+' : ''}
                        {l.amount.toLocaleString('en-US')}
                      </span>
                    ),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Balance after',
                    cell: (l) => l.balanceAfter.toLocaleString('en-US'),
                    className: 'tabular-nums',
                  },
                ]}
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-muted-foreground text-sm">
                  Showing {Math.min(shown, filteredLedger.length)} of {filteredLedger.length}
                </p>
                {shown < filteredLedger.length && (
                  <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                    Show more
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="usage">
          <Card>
            <CardHeader>
              <CardTitle>Itemized usage</CardTitle>
              <CardDescription>
                Each text, call and AI action with its cost, from the day itemizing began. Earlier use is one
                summary line in the ledger.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <FilterSelect
                  label="Credit"
                  value={usageType}
                  onValueChange={setUsageType}
                  allLabel="All credits"
                  options={Object.entries(CREDIT_LABEL).map(([value, label]) => ({ value, label }))}
                />
                <p className="text-muted-foreground pb-2 text-sm">
                  {filteredUsage.length} records · {money(filteredUsage.reduce((n, u) => n + u.cost, 0))}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Itemized usage"
                rows={filteredUsage}
                getKey={(u) => u.id}
                empty="No itemized usage."
                columns={[
                  {
                    header: 'When',
                    cell: (u) => formatDateTime(u.occurredAt),
                    className: 'whitespace-nowrap',
                  },
                  { header: 'Credit', cell: (u) => CREDIT_LABEL[u.creditType] ?? u.creditType },
                  { header: 'From', cell: (u) => humanize(u.sourceType) },
                  {
                    header: 'Quantity',
                    cell: (u) => u.quantity.toLocaleString('en-US'),
                    className: 'tabular-nums',
                  },
                  { header: 'Unit cost', cell: (u) => `$${u.unitCost}`, className: 'tabular-nums' },
                  { header: 'Cost', cell: (u) => money(u.cost), className: 'tabular-nums' },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>How the alerts work</CardTitle>
              <CardDescription>
                When the plan’s credit and what was bought run out, the advance credit covers the difference.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-3 md:grid-cols-3">
                {[
                  ['80%', 'The account is warned that most of the advance is used.'],
                  ['95%', 'A second warning: the next top-up should not wait.'],
                  ['100%', 'The advance is used up. Outgoing texts and calls lock until credits are added.'],
                ].map(([pct, text]) => (
                  <li key={pct} className="rounded-xl border p-4">
                    <p className="text-lg font-semibold">{pct} of the advance</p>
                    <p className="text-muted-foreground text-sm">{text}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Alerts raised</CardTitle>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Credit alerts"
                rows={myAlerts}
                getKey={(a) => a.id}
                empty="No alert has been raised."
                columns={[
                  {
                    header: 'When',
                    cell: (a) => formatDateTime(a.triggeredAt),
                    className: 'whitespace-nowrap',
                  },
                  {
                    header: 'Wallet',
                    cell: (a) => CREDIT_LABEL[walletOf(a.walletId)?.creditType ?? ''] ?? '-',
                  },
                  { header: 'Level', cell: (a) => `${a.thresholdPercent}%`, className: 'tabular-nums' },
                  {
                    header: 'What happened',
                    cell: (a) => ACTION_LABEL[a.actionTaken] ?? humanize(a.actionTaken),
                  },
                  {
                    header: 'Told',
                    cell: (a) => a.notifiedUserIds.map((id) => billing.nameOf(id)).join(', '),
                  },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Credit packages</CardTitle>
              <CardDescription>
                Bundles that can be bought at any time. Pick one from a wallet’s Buy credits button.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable<Pack>
                caption="Credit packages"
                rows={[...creditPackages]}
                getKey={(p) => p.id}
                empty=""
                columns={[
                  {
                    header: 'Package',
                    cell: (p) => (
                      <span className="font-medium">
                        {CREDIT_LABEL[p.creditType]}: {creditAmount(p.creditType, p.quantity)}
                      </span>
                    ),
                  },
                  { header: 'Price', cell: (p) => money(p.price), className: 'tabular-nums' },
                  {
                    header: 'Per unit',
                    cell: (p) => `$${(p.price / p.quantity).toFixed(4)}`,
                    className: 'tabular-nums',
                  },
                  { header: 'Validity', cell: (p) => VALIDITY[p.validity] ?? p.validity },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <BuyDialog wallet={buyingWallet} billing={billing} onClose={() => setBuying(null)} />
    </div>
  )
}

function BuyDialog({
  wallet,
  billing,
  onClose,
}: {
  wallet: WalletRecord | null
  billing: TenantBilling
  onClose: () => void
}) {
  return (
    <Dialog open={wallet !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {wallet && <BuyForm key={wallet.id} wallet={wallet} billing={billing} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function BuyForm({
  wallet,
  billing,
  onClose,
}: {
  wallet: WalletRecord
  billing: TenantBilling
  onClose: () => void
}) {
  const { people, methods, defaultMethod, today } = billing
  const { run, read } = useBillingActions(people)
  const packs = useMemo(
    () => creditPackages.filter((p) => p.creditType === wallet.creditType),
    [wallet.creditType],
  )
  const [packId, setPackId] = useState(packs[0]?.id ?? '')
  const [methodId, setMethodId] = useState(defaultMethod?.id ?? '')
  const [tried, setTried] = useState(false)
  const pack = packs.find((p) => p.id === packId)
  const method = methods.find((m) => m.id === methodId)
  const methodError = !method ? 'Choose how to pay.' : methodProblem(method, today)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!pack || !method || methodError) return
    const changed = run(
      creditsPurchased({
        tenantId: people.tenantId,
        byUserId: people.actorId,
        at: communicationNowIso(),
        walletId: wallet.id,
        packageId: pack.id,
        methodId,
      }),
      (after) => {
        const failed = after.payments.at(-1)?.status === 'FAILED'
        return failed
          ? {
              action: 'PAYMENT_FAILED',
              entityType: 'USAGE_WALLET',
              entityId: wallet.id,
              changes: [
                {
                  field: 'failureReason',
                  oldValue: null,
                  newValue: after.payments.at(-1)?.failureReason ?? null,
                },
              ],
            }
          : {
              action: 'CREDITS_PURCHASED',
              entityType: 'USAGE_WALLET',
              entityId: wallet.id,
              changes: [
                { field: 'balance', oldValue: wallet.balance, newValue: wallet.balance + pack.quantity },
                { field: 'charged', oldValue: null, newValue: pack.price },
              ],
            }
      },
    )
    if (!changed) return
    const last = read().payments.at(-1)
    if (last?.status === 'FAILED') {
      notify.error(
        'Payment failed',
        `${last.failureReason ?? 'The payment was declined.'} No credits were added.`,
      )
      return
    }
    notify.success(
      'Credits added',
      `${creditAmount(wallet.creditType, pack.quantity)} ${CREDIT_LABEL[wallet.creditType].toLowerCase()} for ${money(pack.price)}.`,
    )
    onClose()
  }

  const after = pack ? wallet.balance + pack.quantity : wallet.balance
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Buy {CREDIT_LABEL[wallet.creditType].toLowerCase()}</DialogTitle>
        <DialogDescription>
          The credits are added at once. A wallet that was locked unlocks when the advance is covered.
        </DialogDescription>
      </DialogHeader>
      {methods.length === 0 ? (
        <Alert>
          <AlertTriangleIcon aria-hidden />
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
          <Field>
            <FieldLabel htmlFor="buy-package">Package</FieldLabel>
            <NativeSelect
              id="buy-package"
              className="w-full"
              value={packId}
              onChange={(e) => setPackId(e.target.value)}
            >
              {packs.map((p) => (
                <NativeSelectOption key={p.id} value={p.id}>
                  {creditAmount(p.creditType, p.quantity)} for {money(p.price)} (
                  {VALIDITY[p.validity] ?? p.validity})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field data-invalid={tried && methodError ? true : undefined}>
            <FieldLabel htmlFor="buy-method">Pay with</FieldLabel>
            <NativeSelect
              id="buy-method"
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
            {tried && methodError && <FieldError>{methodError}</FieldError>}
          </Field>
          {pack && (
            <dl className="bg-muted/50 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 rounded-xl p-3 text-sm">
              <dt className="text-muted-foreground">Balance now</dt>
              <dd className="text-right tabular-nums">{wallet.balance.toLocaleString('en-US')}</dd>
              <dt className="text-muted-foreground">Balance after</dt>
              <dd className="text-right tabular-nums">{after.toLocaleString('en-US')}</dd>
              <dt className="font-medium">Charged</dt>
              <dd className="text-right font-medium tabular-nums">{money(pack.price)}</dd>
            </dl>
          )}
        </>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={methods.length === 0 || !pack}>
          Pay {pack ? money(pack.price) : ''}
        </Button>
      </DialogFooter>
    </form>
  )
}
