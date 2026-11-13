import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  addDays,
  chargeOutcome,
  dateOf,
  hasPending,
  isPayable,
  methodProblem,
  nextInvoiceNumber,
  round2,
  walletAfter,
} from '@/features/team-admin/billing/billing-model'
import {
  billingAdjustments,
  billingAnomalies,
  invoiceItems,
  invoices,
  paymentRequests,
  paymentTransactions,
  subscriptionAddons,
  subscriptions,
  type BillingAdjustment,
  type BillingAnomaly,
  type SubscriptionAddon,
} from '@/mocks/modules/billing-finance'
import {
  creditPackages,
  usageWallets,
  walletLedger,
  type WalletLedgerEntry,
} from '@/mocks/modules/financial-governance'
import { modules } from '@/mocks/modules/platform-administration'
import { subscriptionPlans, tenantModuleActivations } from '@/mocks/modules/tenant-management'

export interface SubscriptionRecord {
  id: string
  tenantId: string
  planId: string
  resellerId: string | null
  status: string
  billingCycle: string
  gateway: string
  gatewaySubscriptionRef: string
  seats: number
  monthlyRecurringRevenue: number
  currentPeriodStart: string
  currentPeriodEnd: string
  startedAt: string
  cancelledAt: string | null
  cancellationReason: string | null
  previousSubscriptionId: string | null
  trialEndsAt: string | null
  autoRenew: boolean
  currency: string
  /** A change of billing cycle that waits for the next renewal. */
  pendingBillingCycle: string | null
}

export interface InvoiceRecord {
  id: string
  tenantId: string
  subscriptionId: string
  resellerId: string | null
  billedBy: string
  invoiceNumber: string
  invoiceType: string
  periodStart: string
  periodEnd: string | null
  issuedAt: string
  dueAt: string
  currency: string
  subtotal: number
  discountTotal: number
  creditTotal: number
  taxTotal: number
  total: number
  amountPaid: number
  amountRefunded: number
  amountDue: number
  status: string
  paidAt: string | null
  anomalyFlag: string | null
}

export interface InvoiceItemRecord {
  id: string
  invoiceId: string
  tenantId: string
  itemType: string
  description: string
  quantity: number
  unitPrice: number
  amount: number
  moduleId: string | null
  creditPackageId: string | null
}

export interface PaymentRecord {
  id: string
  tenantId: string
  invoiceId: string | null
  subscriptionId: string
  resellerId: string | null
  type: string
  status: string
  amount: number
  currency: string
  gateway: string
  method: string
  paymentMethodLabel: string
  gatewayTransactionRef: string
  recordedByUserId: string | null
  failureReason: string | null
  refundOfPaymentId: string | null
  processedAt: string
  isDuplicate: boolean
}

export interface PaymentRequestRecord {
  id: string
  tenantId: string
  invoiceId: string | null
  sentByUserId: string
  recipientEmail: string
  amount: number
  paymentLinkUrl: string
  status: string
  sentAt: string
  paidAt: string | null
  note: string | null
}
export type WalletRecord = (typeof usageWallets)[number]
export type ModuleActivationRecord = (typeof tenantModuleActivations)[number]

/** How an organization pays. Only what is needed to recognise the method is kept: never a full number. */
export interface PaymentMethod {
  id: string
  tenantId: string
  kind: 'CARD' | 'BANK'
  /** Visa, Mastercard and so on; "Card" when it is not known. */
  brand: string
  last4: string
  expMonth: number | null
  expYear: number | null
  holder: string | null
  bankName: string | null
  isDefault: boolean
  addedByUserId: string | null
  addedAt: string
  /** Worked out from the payments already made, or added on this page. */
  source: 'HISTORY' | 'ADDED'
}

export type ChangeKind = 'PLAN' | 'ADDON_ADD' | 'ADDON_REMOVE' | 'SEATS'
/** What the organization asked for. A plan or a module is switched by the platform or the partner, not from here. */
export interface ChangeRequest {
  id: string
  tenantId: string
  kind: ChangeKind
  /** The plan id, the module id, or the CRM (MORTGAGE or REALTOR) the seats are for. */
  targetId: string
  /** For a seats request: how many EXTRA seats are asked for (not the new total). Null for every other kind. */
  quantity: number | null
  note: string | null
  status: 'PENDING' | 'CANCELLED'
  requestedByUserId: string
  requestedAt: string
}

export interface BillingState {
  subscriptions: SubscriptionRecord[]
  addons: SubscriptionAddon[]
  invoices: InvoiceRecord[]
  items: InvoiceItemRecord[]
  payments: PaymentRecord[]
  requests: PaymentRequestRecord[]
  wallets: WalletRecord[]
  ledger: WalletLedgerEntry[]
  methods: PaymentMethod[]
  changes: ChangeRequest[]
  /** Read only: what the platform recorded. */
  adjustments: BillingAdjustment[]
  anomalies: BillingAnomaly[]
}

/** The saved methods, recognised from what each organization has paid with: one card or bank account for each way of paying. */
function seedMethods(): PaymentMethod[] {
  const out: PaymentMethod[] = []
  const tenants = [...new Set(paymentTransactions.map((p) => p.tenantId))]
  for (const tenantId of tenants) {
    const used = paymentTransactions
      .filter(
        (p) => p.tenantId === tenantId && p.type === 'CHARGE' && (p.method === 'CARD' || p.method === 'ACH'),
      )
      .sort((a, b) => Date.parse(b.processedAt) - Date.parse(a.processedAt))
    for (const kind of ['CARD', 'ACH'] as const) {
      const latest = used.find((p) => p.method === kind)
      if (!latest) continue
      const last4 = /ending (\d{4})/.exec(latest.paymentMethodLabel)?.[1] ?? '0000'
      out.push({
        id: `payment_method_${String(out.length + 1).padStart(3, '0')}`,
        tenantId,
        kind: kind === 'CARD' ? 'CARD' : 'BANK',
        brand: kind === 'CARD' ? 'Card' : 'Bank',
        last4,
        expMonth: null,
        expYear: null,
        holder: null,
        bankName: kind === 'ACH' ? 'Bank account' : null,
        isDefault: false,
        addedByUserId: null,
        addedAt: latest.processedAt,
        source: 'HISTORY',
      })
    }
    const mine = out.filter((m) => m.tenantId === tenantId)
    if (mine[0]) mine[0].isDefault = true
  }
  return out
}

export const makeInitialBillingState = (): BillingState => ({
  subscriptions: subscriptions.map((s) => ({ ...s, pendingBillingCycle: null })),
  addons: subscriptionAddons.map((a) => ({ ...a })),
  invoices: invoices.map((i) => ({ ...i })),
  items: invoiceItems.map((i) => ({ ...i })),
  payments: paymentTransactions.map((p) => ({ ...p })),
  requests: paymentRequests.map((r) => ({ ...r })),
  wallets: usageWallets.map((w) => ({ ...w })),
  ledger: walletLedger.map((l) => ({ ...l })),
  methods: seedMethods(),
  changes: [],
  adjustments: billingAdjustments.map((a) => ({ ...a })),
  anomalies: billingAnomalies.map((a) => ({ ...a })),
})

const MAX_METHODS = 5

/** The next id in a series, with the number as wide as the sample's. */
function nextPadded(prefix: string, existing: readonly { id: string }[], width: number): string {
  const highest = existing.reduce((max, item) => {
    if (!item.id.startsWith(`${prefix}_`)) return max
    const n = Number(item.id.slice(prefix.length + 1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}_${String(highest + 1).padStart(width, '0')}`
}

interface Stamp {
  tenantId: string
  byUserId: string
  at: string
}

const subscriptionOf = (state: BillingState, tenantId: string) => {
  const mine = state.subscriptions.filter((s) => s.tenantId === tenantId)
  return (
    [...mine]
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
      .find((s) => s.status !== 'CANCELLED') ?? null
  )
}

const hasOverdue = (state: BillingState, tenantId: string, at: string) =>
  state.invoices.some(
    (i) =>
      i.tenantId === tenantId &&
      isPayable(i) &&
      (i.status === 'PAST_DUE' || Date.parse(i.dueAt) < Date.parse(at)),
  )

/** Records a successful or failed charge against an organization's subscription. */
function pushPayment(
  state: BillingState,
  args: Stamp & {
    sub: SubscriptionRecord
    invoiceId: string | null
    method: PaymentMethod
    amount: number
    failure: string | null
  },
): PaymentRecord {
  const n = state.payments.length + 1
  const payment: PaymentRecord = {
    id: nextPadded('payment', state.payments, 3),
    tenantId: args.tenantId,
    invoiceId: args.invoiceId,
    subscriptionId: args.sub.id,
    resellerId: args.sub.resellerId,
    type: 'CHARGE',
    status: args.failure ? 'FAILED' : 'SUCCEEDED',
    amount: args.amount,
    currency: 'USD',
    gateway: args.sub.gateway,
    method: args.method.kind === 'BANK' ? 'ACH' : 'CARD',
    paymentMethodLabel:
      args.method.kind === 'BANK'
        ? `Bank account ending ${args.method.last4}`
        : `${args.method.brand} ending ${args.method.last4}`,
    gatewayTransactionRef: `txn_mock_${n}`,
    recordedByUserId: args.byUserId,
    failureReason: args.failure,
    refundOfPaymentId: null,
    processedAt: args.at,
    isDuplicate: false,
  }
  state.payments.push(payment)
  return payment
}

/** Settles part or all of an invoice with a successful payment, and wakes a suspended subscription once nothing is overdue. */
function settle(state: BillingState, invoice: InvoiceRecord, amount: number, at: string) {
  invoice.amountPaid = round2(invoice.amountPaid + amount)
  invoice.amountDue = round2(Math.max(0, invoice.total - invoice.amountPaid - invoice.amountRefunded))
  if (invoice.amountDue === 0) {
    invoice.status = 'PAID'
    invoice.paidAt = at
  }
  const sub = state.subscriptions.find((s) => s.id === invoice.subscriptionId)
  if (sub && sub.status === 'SUSPENDED' && !hasOverdue(state, invoice.tenantId, at)) sub.status = 'ACTIVE'
}

/**
 * The billing of every organization: subscription, add-ons, invoices, payments, wallets and saved payment methods. Nothing
 * reaches a real gateway: a payment is recorded the moment it is made, and a card or account ending 0002 or 9995 is
 * declined, as a gateway's test numbers are. A plan or a module is changed by the platform, so those are requests.
 */
export const billingSlice = createSlice({
  name: 'teamAdminBilling',
  initialState: makeInitialBillingState,
  reducers: {
    autoRenewSet: (state, a: PayloadAction<Stamp & { subscriptionId: string; autoRenew: boolean }>) => {
      const sub = state.subscriptions.find(
        (s) => s.id === a.payload.subscriptionId && s.tenantId === a.payload.tenantId,
      )
      if (!sub || (sub.status !== 'ACTIVE' && sub.status !== 'TRIAL')) return
      sub.autoRenew = a.payload.autoRenew
    },
    /** Moves a subscription to yearly or monthly billing from the next renewal on. */
    billingCycleSet: (
      state,
      a: PayloadAction<Stamp & { subscriptionId: string; cycle: 'MONTHLY' | 'ANNUAL' }>,
    ) => {
      const sub = state.subscriptions.find(
        (s) => s.id === a.payload.subscriptionId && s.tenantId === a.payload.tenantId,
      )
      if (!sub || sub.status !== 'ACTIVE') return
      sub.pendingBillingCycle = a.payload.cycle === sub.billingCycle ? null : a.payload.cycle
    },
    /**
     * Asks for a plan change, for extra seats, or to add or remove a module. One request at a time for the same thing.
     * Nothing changes until the platform confirms: a seats request holds only the number of extra seats asked for.
     */
    changeRequested: (
      state,
      a: PayloadAction<
        Stamp & { kind: ChangeKind; targetId: string; note: string | null; quantity?: number }
      >,
    ) => {
      const { tenantId, kind, targetId, byUserId, at } = a.payload
      const sub = subscriptionOf(state, tenantId)
      if (!sub || hasPending(state, tenantId, kind, targetId)) return
      let quantity: number | null = null
      if (kind === 'SEATS') {
        const asked = a.payload.quantity
        const plan = subscriptionPlans.find((p) => p.id === sub.planId)
        if (targetId !== 'MORTGAGE' && targetId !== 'REALTOR') return
        if (asked === undefined || !Number.isInteger(asked) || asked < 1) return
        // The page checks the seats held; here, more extra seats than the plan allows users can never fit.
        if (plan && asked > plan.maxUsers) return
        quantity = asked
      } else if (kind === 'PLAN') {
        const plan = subscriptionPlans.find((p) => p.id === targetId)
        if (!plan || plan.id === sub.planId) return
      } else {
        const mod = modules.find((m) => m.id === targetId)
        if (!mod || (mod.category !== 'ADD_ON' && mod.category !== 'OPTIONAL')) return
        const on = state.addons.some(
          (x) =>
            x.subscriptionId === sub.id &&
            x.moduleId === targetId &&
            (x.status === 'ACTIVE' || x.status === 'TRIAL'),
        )
        const held = tenantModuleActivations.some((x) => x.tenantId === tenantId && x.moduleId === targetId)
        if (kind === 'ADDON_ADD' && (on || held)) return
        if (kind === 'ADDON_REMOVE' && !on) return
      }
      state.changes.push({
        id: nextPadded('billing_request', state.changes, 3),
        tenantId,
        kind,
        targetId,
        quantity,
        note: a.payload.note?.trim() || null,
        status: 'PENDING',
        requestedByUserId: byUserId,
        requestedAt: at,
      })
    },
    changeCancelled: (state, a: PayloadAction<Stamp & { id: string }>) => {
      const c = state.changes.find((x) => x.id === a.payload.id && x.tenantId === a.payload.tenantId)
      if (c && c.status === 'PENDING') c.status = 'CANCELLED'
    },
    autoPaymentSet: (state, a: PayloadAction<Stamp & { walletId: string; enabled: boolean }>) => {
      const w = state.wallets.find((x) => x.id === a.payload.walletId && x.tenantId === a.payload.tenantId)
      if (!w) return
      // Auto-payment needs a way to pay.
      if (a.payload.enabled && !state.methods.some((m) => m.tenantId === a.payload.tenantId)) return
      w.autoPaymentEnabled = a.payload.enabled
      w.updatedAt = a.payload.at
    },
    /** Buys a credit package with a saved method: an invoice, a payment, and the credits in the wallet and its ledger. */
    creditsPurchased: (
      state,
      a: PayloadAction<Stamp & { walletId: string; packageId: string; methodId: string }>,
    ) => {
      const { tenantId, byUserId, at } = a.payload
      const wallet = state.wallets.find((w) => w.id === a.payload.walletId && w.tenantId === tenantId)
      const pack = creditPackages.find((p) => p.id === a.payload.packageId)
      const method = state.methods.find((m) => m.id === a.payload.methodId && m.tenantId === tenantId)
      const sub = subscriptionOf(state, tenantId)
      if (!wallet || !pack || !method || !sub || pack.creditType !== wallet.creditType) return
      if (methodProblem(method, dateOf(at))) return
      const failure = chargeOutcome(method)
      if (!failure.ok) {
        pushPayment(state, {
          tenantId,
          byUserId,
          at,
          sub,
          invoiceId: null,
          method,
          amount: pack.price,
          failure: failure.reason,
        })
        return
      }
      const invoice: InvoiceRecord = {
        id: nextPadded('invoice', state.invoices, 3),
        tenantId,
        subscriptionId: sub.id,
        resellerId: sub.resellerId,
        billedBy: sub.resellerId ? 'RESELLER' : 'PLATFORM',
        invoiceNumber: nextInvoiceNumber(state.invoices, dateOf(at).slice(0, 4)),
        invoiceType: 'CREDIT_PURCHASE',
        periodStart: dateOf(at),
        periodEnd: pack.validity === 'DAYS_30' ? addDays(dateOf(at), 29) : null,
        issuedAt: at,
        dueAt: at,
        currency: 'USD',
        subtotal: pack.price,
        discountTotal: 0,
        creditTotal: 0,
        taxTotal: 0,
        total: pack.price,
        amountPaid: pack.price,
        amountRefunded: 0,
        amountDue: 0,
        status: 'PAID',
        paidAt: at,
        anomalyFlag: null,
      }
      state.invoices.push(invoice)
      state.items.push({
        id: `invoice_item_${invoice.id.slice(8)}_1`,
        invoiceId: invoice.id,
        tenantId,
        itemType: 'CREDIT_PURCHASE',
        description: pack.name,
        quantity: 1,
        unitPrice: pack.price,
        amount: pack.price,
        moduleId: null,
        creditPackageId: pack.id,
      })
      const payment = pushPayment(state, {
        tenantId,
        byUserId,
        at,
        sub,
        invoiceId: invoice.id,
        method,
        amount: pack.price,
        failure: null,
      })
      const balance = wallet.balance + pack.quantity
      Object.assign(wallet, walletAfter(wallet, balance, at), {
        purchasedCredits: wallet.purchasedCredits + pack.quantity,
        updatedAt: at,
      })
      state.ledger.push({
        id: nextPadded('wallet_ledger', state.ledger, 4),
        walletId: wallet.id,
        tenantId,
        entryType: 'CREDIT_PURCHASE',
        amount: pack.quantity,
        relatedEntityType: 'PAYMENT',
        relatedEntityId: payment.id,
        description: pack.name,
        occurredAt: at,
        balanceAfter: balance,
      })
    },
    /** Pays an invoice, in full or in part, with a saved method. A declined method leaves the invoice as it was. */
    invoicePaid: (
      state,
      a: PayloadAction<Stamp & { invoiceId: string; methodId: string; amount: number }>,
    ) => {
      const { tenantId, byUserId, at } = a.payload
      const invoice = state.invoices.find((i) => i.id === a.payload.invoiceId && i.tenantId === tenantId)
      const method = state.methods.find((m) => m.id === a.payload.methodId && m.tenantId === tenantId)
      const sub = state.subscriptions.find((s) => s.id === invoice?.subscriptionId)
      const amount = round2(a.payload.amount)
      if (!invoice || !method || !sub || !isPayable(invoice)) return
      if (!(amount > 0) || amount > invoice.amountDue || methodProblem(method, dateOf(at))) return
      const failure = chargeOutcome(method)
      pushPayment(state, {
        tenantId,
        byUserId,
        at,
        sub,
        invoiceId: invoice.id,
        method,
        amount,
        failure: failure.ok ? null : failure.reason,
      })
      if (failure.ok) settle(state, invoice, amount, at)
    },
    /** Pays a payment request the account was sent: its invoice when it has one, else the amount asked for. */
    requestPaid: (state, a: PayloadAction<Stamp & { requestId: string; methodId: string }>) => {
      const { tenantId, byUserId, at } = a.payload
      const req = state.requests.find((r) => r.id === a.payload.requestId && r.tenantId === tenantId)
      const method = state.methods.find((m) => m.id === a.payload.methodId && m.tenantId === tenantId)
      const sub = subscriptionOf(state, tenantId)
      if (!req || req.status !== 'SENT' || !method || !sub || methodProblem(method, dateOf(at))) return
      const invoice = req.invoiceId
        ? state.invoices.find((i) => i.id === req.invoiceId && i.tenantId === tenantId)
        : null
      const failure = chargeOutcome(method)
      const due = invoice ? Math.min(req.amount, invoice.amountDue) : req.amount
      if (invoice && !isPayable(invoice)) {
        req.status = 'PAID'
        req.paidAt = at
        return
      }
      pushPayment(state, {
        tenantId,
        byUserId,
        at,
        sub,
        invoiceId: invoice?.id ?? null,
        method,
        amount: due,
        failure: failure.ok ? null : failure.reason,
      })
      if (!failure.ok) return
      if (invoice) settle(state, invoice, due, at)
      req.status = 'PAID'
      req.paidAt = at
    },
    methodAdded: (
      state,
      a: PayloadAction<
        Stamp & {
          kind: 'CARD' | 'BANK'
          brand: string
          last4: string
          expMonth: number | null
          expYear: number | null
          holder: string | null
          bankName: string | null
          makeDefault: boolean
        }
      >,
    ) => {
      const p = a.payload
      const mine = state.methods.filter((m) => m.tenantId === p.tenantId)
      if (mine.length >= MAX_METHODS || !/^\d{4}$/.test(p.last4)) return
      if (mine.some((m) => m.kind === p.kind && m.last4 === p.last4 && m.brand === p.brand)) return
      const first = mine.length === 0
      if (p.makeDefault || first) for (const m of mine) m.isDefault = false
      state.methods.push({
        id: nextPadded('payment_method', state.methods, 3),
        tenantId: p.tenantId,
        kind: p.kind,
        brand: p.brand,
        last4: p.last4,
        expMonth: p.expMonth,
        expYear: p.expYear,
        holder: p.holder?.trim() || null,
        bankName: p.bankName?.trim() || null,
        isDefault: p.makeDefault || first,
        addedByUserId: p.byUserId,
        addedAt: p.at,
        source: 'ADDED',
      })
    },
    /** Removes a method. The only method stays while an auto-renewal or auto-payment needs it; the default passes to another. */
    methodRemoved: (state, a: PayloadAction<Stamp & { id: string }>) => {
      const { tenantId, id } = a.payload
      const method = state.methods.find((m) => m.id === id && m.tenantId === tenantId)
      if (!method) return
      const others = state.methods.filter((m) => m.tenantId === tenantId && m.id !== id)
      const needsOne =
        state.wallets.some((w) => w.tenantId === tenantId && w.autoPaymentEnabled) ||
        state.subscriptions.some((s) => s.tenantId === tenantId && s.status === 'ACTIVE' && s.autoRenew)
      if (others.length === 0 && needsOne) return
      state.methods = state.methods.filter((m) => m.id !== id)
      if (method.isDefault && others[0]) others[0].isDefault = true
    },
    defaultMethodSet: (state, a: PayloadAction<Stamp & { id: string }>) => {
      const method = state.methods.find((m) => m.id === a.payload.id && m.tenantId === a.payload.tenantId)
      if (!method || methodProblem(method, dateOf(a.payload.at))) return
      for (const m of state.methods) if (m.tenantId === a.payload.tenantId) m.isDefault = m.id === method.id
    },
  },
})

export const {
  autoRenewSet,
  billingCycleSet,
  changeRequested,
  changeCancelled,
  autoPaymentSet,
  creditsPurchased,
  invoicePaid,
  requestPaid,
  methodAdded,
  methodRemoved,
  defaultMethodSet,
} = billingSlice.actions
export const billingReducer = billingSlice.reducer

type WithBilling = { teamAdminBilling: BillingState }
export const selectBillingState = (state: WithBilling) => state.teamAdminBilling
