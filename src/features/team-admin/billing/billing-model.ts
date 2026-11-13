import type { StatusTone } from '@/components/admin/status-badge'
import type {
  BillingState,
  ChangeKind,
  InvoiceRecord as Invoice,
  PaymentMethod,
  SubscriptionRecord as Subscription,
  WalletRecord,
} from '@/redux/team-admin/billing-slice'
import type { SubscriptionAddon } from '@/mocks/modules/billing-finance'
import type { SubscriptionPlan } from '@/mocks/modules/tenant-management'

export const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
/** Whole dollars when the amount has no cents, else cents. */
export const moneyShort = (n: number) =>
  Number.isInteger(n)
    ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    : money(n)
export const round2 = (n: number) => Math.round(n * 100) / 100
const DAY = 86_400_000
export const dateOf = (iso: string) => iso.slice(0, 10)
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)

// --- Words and tones -------------------------------------------------------------------------------------------------

export const SUBSCRIPTION_LABEL: Record<string, string> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  SUSPENDED: 'Suspended',
  CANCELLED: 'Cancelled',
}
export const SUBSCRIPTION_TONE: Record<string, StatusTone> = {
  ACTIVE: 'success',
  TRIAL: 'info',
  SUSPENDED: 'danger',
  CANCELLED: 'neutral',
}
export const CYCLE_LABEL: Record<string, string> = { MONTHLY: 'Monthly', ANNUAL: 'Annual' }

export const INVOICE_LABEL: Record<string, string> = {
  PAID: 'Paid',
  OPEN: 'Open',
  PAST_DUE: 'Past due',
  OVERDUE: 'Overdue',
  PARTIALLY_REFUNDED: 'Partly refunded',
}
export const INVOICE_TONE: Record<string, StatusTone> = {
  PAID: 'success',
  OPEN: 'warning',
  PAST_DUE: 'danger',
  OVERDUE: 'danger',
  PARTIALLY_REFUNDED: 'info',
}
export const INVOICE_TYPE_LABEL: Record<string, string> = {
  SUBSCRIPTION: 'Subscription',
  CREDIT_PURCHASE: 'Credit purchase',
  USAGE: 'Usage',
}
export const ITEM_TYPE_LABEL: Record<string, string> = {
  PLAN: 'Plan',
  ADD_ON: 'Add-on',
  DISCOUNT: 'Discount',
  CREDIT: 'Credit',
  CREDIT_PURCHASE: 'Credit purchase',
  SEAT: 'Seats',
  USAGE: 'Usage',
  PRORATION: 'Proration',
}
export const PAYMENT_TYPE_LABEL: Record<string, string> = { CHARGE: 'Payment', REFUND: 'Refund' }
export const PAYMENT_STATUS_LABEL: Record<string, string> = { SUCCEEDED: 'Succeeded', FAILED: 'Failed' }
export const PAYMENT_STATUS_TONE: Record<string, StatusTone> = { SUCCEEDED: 'success', FAILED: 'danger' }
export const METHOD_LABEL: Record<string, string> = {
  CARD: 'Card',
  ACH: 'Bank transfer',
  PHONE_MANUAL: 'Taken by phone',
}
export const GATEWAY_LABEL: Record<string, string> = {
  STRIPE: 'Stripe',
  CHARGEBEE: 'Chargebee',
  MANUAL: 'Manual',
}
export const REQUEST_STATUS_LABEL: Record<string, string> = {
  SENT: 'Waiting for payment',
  PAID: 'Paid',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
}
export const REQUEST_STATUS_TONE: Record<string, StatusTone> = {
  SENT: 'warning',
  PAID: 'success',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
}
export const MODULE_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  READ_ONLY: 'Read only',
  SUSPENDED: 'Suspended',
  OFF: 'Not on',
}
export const MODULE_STATUS_TONE: Record<string, StatusTone> = {
  ACTIVE: 'success',
  TRIAL: 'info',
  READ_ONLY: 'warning',
  SUSPENDED: 'danger',
  OFF: 'neutral',
}
export const CREDIT_LABEL: Record<string, string> = {
  SMS_CREDITS: 'SMS credits',
  CALL_MINUTES: 'Call minutes',
  AI_TOKENS: 'AI tokens',
}
export const LEDGER_LABEL: Record<string, string> = {
  PERIOD_ALLOCATION: 'Plan allocation',
  CREDIT_PURCHASE: 'Credit purchase',
  USAGE: 'Usage',
  USAGE_AGGREGATE: 'Usage (summary)',
}
export const CHANGE_KIND_LABEL: Record<ChangeKind, string> = {
  PLAN: 'Plan change',
  ADDON_ADD: 'Add a module',
  ADDON_REMOVE: 'Remove a module',
  SEATS: 'Extra seats',
}
export const THRESHOLD_LABEL: Record<string, string> = {
  NONE: 'Within the plan',
  '80': '80% of the advance used',
  '95': '95% of the advance used',
  '100': 'Advance used up',
}
export const THRESHOLD_TONE: Record<string, StatusTone> = {
  NONE: 'success',
  '80': 'warning',
  '95': 'danger',
  '100': 'danger',
}

// --- Subscription and plan --------------------------------------------------------------------------------------------

/** The subscription in force: the newest one that is not cancelled, else the newest cancelled one. */
export function currentSubscription<T extends Pick<Subscription, 'status' | 'startedAt'>>(
  subs: readonly T[],
): T | null {
  const byStart = [...subs].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
  return byStart.find((s) => s.status !== 'CANCELLED') ?? byStart[0] ?? null
}

/** The price of a plan for a billing cycle. */
export const planPrice = (plan: Pick<SubscriptionPlan, 'priceMonthly' | 'priceAnnual'>, cycle: string) =>
  cycle === 'ANNUAL' ? plan.priceAnnual : plan.priceMonthly

/** What an annual plan costs a month, to compare it with a monthly one. */
export const monthlyEquivalent = (
  plan: Pick<SubscriptionPlan, 'priceMonthly' | 'priceAnnual'>,
  cycle: string,
) => (cycle === 'ANNUAL' ? round2(plan.priceAnnual / 12) : plan.priceMonthly)

/** The percent saved by paying a plan yearly. */
export const annualSaving = (plan: Pick<SubscriptionPlan, 'priceMonthly' | 'priceAnnual'>) =>
  plan.priceMonthly === 0 ? 0 : Math.round((1 - plan.priceAnnual / (plan.priceMonthly * 12)) * 100)

export interface RenewalEstimate {
  plan: number
  addons: number
  seats: number
  total: number
  /** The first day of the next period. */
  renewsOn: string
}

/**
 * What the next invoice of a subscription comes to: the plan for the cycle it will have, the add-ons switched on, and the
 * seats bought since the sample began, at the plan's price for an extra seat. Trial add-ons cost nothing.
 */
export function renewalEstimate(
  sub: Pick<Subscription, 'billingCycle' | 'currentPeriodEnd' | 'status'>,
  pendingCycle: string | null,
  plan: Pick<SubscriptionPlan, 'priceMonthly' | 'priceAnnual' | 'pricePerExtraSeatMonthly'>,
  addons: readonly Pick<SubscriptionAddon, 'priceMonthly' | 'status'>[],
  extraSeats: number,
): RenewalEstimate {
  const cycle = pendingCycle ?? sub.billingCycle
  const factor = cycle === 'ANNUAL' ? 12 : 1
  const planCost = planPrice(plan, cycle)
  const addonCost = round2(
    addons.filter((a) => a.status === 'ACTIVE').reduce((n, a) => n + a.priceMonthly, 0) * factor,
  )
  const seatCost = round2(Math.max(0, extraSeats) * plan.pricePerExtraSeatMonthly * factor)
  return {
    plan: planCost,
    addons: addonCost,
    seats: seatCost,
    total: round2(planCost + addonCost + seatCost),
    renewsOn: addDays(sub.currentPeriodEnd, 1),
  }
}

/** Whole days from a date to another, never negative. */
export const daysUntil = (from: string, to: string) =>
  Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY))

// --- Invoices ---------------------------------------------------------------------------------------------------------

/** Whether an unpaid invoice is past its due date. */
export const isOverdue = (inv: Pick<Invoice, 'status' | 'dueAt' | 'amountDue'>, nowMs: number) =>
  inv.amountDue > 0 && inv.status !== 'PAID' && Date.parse(inv.dueAt) < nowMs

/** The status to show: an open invoice past its due date reads as overdue. */
export const displayStatus = (inv: Pick<Invoice, 'status' | 'dueAt' | 'amountDue'>, nowMs: number) =>
  inv.status === 'OPEN' && isOverdue(inv, nowMs) ? 'OVERDUE' : inv.status

/** Whether an invoice still has something to pay. */
export const isPayable = (inv: Pick<Invoice, 'status' | 'amountDue'>) =>
  inv.amountDue > 0 && (inv.status === 'OPEN' || inv.status === 'PAST_DUE')

export const outstanding = (invoices: readonly Pick<Invoice, 'status' | 'amountDue'>[]) =>
  round2(invoices.filter(isPayable).reduce((n, i) => n + i.amountDue, 0))

/** The next number in the series "INV-2026-1025". */
export function nextInvoiceNumber(invoices: readonly Pick<Invoice, 'invoiceNumber'>[], year: string): string {
  const highest = invoices.reduce((max, i) => {
    const m = /^INV-\d{4}-(\d+)$/.exec(i.invoiceNumber)
    return m ? Math.max(max, Number(m[1])) : max
  }, 1000)
  return `INV-${year}-${highest + 1}`
}

// --- Wallets ----------------------------------------------------------------------------------------------------------

/** The share of the advance credit used, as the sample works it: 80, 95 or 100 percent raise the alerts. */
export function thresholdFor(balance: number, advanceLimit: number): 'NONE' | '80' | '95' | '100' {
  if (balance >= 0) return 'NONE'
  const percent = advanceLimit > 0 ? (-balance / advanceLimit) * 100 : 100
  return percent >= 100 ? '100' : percent >= 95 ? '95' : percent >= 80 ? '80' : 'NONE'
}

/** A wallet's figures after its balance changes: the advance used, the alert level, and whether it is locked. */
export function walletAfter(
  wallet: Pick<WalletRecord, 'advanceCreditLimit' | 'balance'> & {
    isAutoLocked: boolean
    lockedAt: string | null
  },
  balance: number,
  at: string,
) {
  const limit = wallet.advanceCreditLimit
  const used = Math.min(Math.max(0, -balance), limit)
  const state = thresholdFor(balance, limit)
  const locked = state === '100'
  return {
    balance,
    advanceCreditUsed: used,
    advanceCreditUsedPercent: limit > 0 ? Math.round((used / limit) * 100) : balance < 0 ? 100 : 0,
    thresholdState: state,
    isAutoLocked: locked,
    lockedAt: locked ? (wallet.isAutoLocked ? wallet.lockedAt : at) : null,
  }
}

/** What share of the credit available this period has been used (the included credit plus what was bought). */
export const periodUsage = (
  w: Pick<WalletRecord, 'includedAllocation' | 'purchasedCredits' | 'consumedThisPeriod'>,
) => {
  const total = w.includedAllocation + w.purchasedCredits
  return total <= 0 ? 0 : Math.min(100, Math.round((w.consumedThisPeriod / total) * 100))
}

export const creditAmount = (type: string, n: number) =>
  type === 'AI_TOKENS' && n >= 1_000_000 ? `${round2(n / 1_000_000)}M` : n.toLocaleString('en-US')

// --- Payment methods --------------------------------------------------------------------------------------------------

/** The Luhn check every card number passes. */
export function luhnValid(number: string): boolean {
  const digits = number.replace(/[\s-]/g, '')
  if (!/^\d{12,19}$/.test(digits)) return false
  let sum = 0
  let double = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i])
    if (double) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
    double = !double
  }
  return sum % 10 === 0
}

export function cardBrand(number: string): string {
  const d = number.replace(/[\s-]/g, '')
  if (/^4/.test(d)) return 'Visa'
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard'
  if (/^3[47]/.test(d)) return 'American Express'
  if (/^(6011|65|64[4-9])/.test(d)) return 'Discover'
  return 'Card'
}

export const isExpired = (m: Pick<PaymentMethod, 'expMonth' | 'expYear'>, today: string) => {
  if (m.expMonth === null || m.expYear === null) return false
  const [y, mo] = today.split('-').map(Number)
  return m.expYear < y || (m.expYear === y && m.expMonth < mo)
}

export const methodTitle = (m: Pick<PaymentMethod, 'kind' | 'brand' | 'last4' | 'bankName'>) =>
  m.kind === 'BANK' ? `${m.bankName ?? 'Bank account'} ending ${m.last4}` : `${m.brand} ending ${m.last4}`

/** Why a payment method cannot be used, or null. */
export const methodProblem = (m: PaymentMethod, today: string): string | null =>
  isExpired(m, today) ? 'This card has expired.' : null

/**
 * The mock gateway's answer, as the test numbers of a real gateway behave: a card or account ending 0002 is declined and
 * one ending 9995 has no funds. Everything else is accepted.
 */
export function chargeOutcome(m: Pick<PaymentMethod, 'last4'>): { ok: true } | { ok: false; reason: string } {
  if (m.last4 === '0002') return { ok: false, reason: 'Card declined (mock)' }
  if (m.last4 === '9995') return { ok: false, reason: 'Insufficient funds (mock)' }
  return { ok: true }
}

// --- Plan change checks ----------------------------------------------------------------------------------------------

/** Why an organization cannot move to a plan, as a list of reasons; empty when it can. */
export function planChangeBlockers(args: {
  plan: Pick<SubscriptionPlan, 'status' | 'maxUsers' | 'verticalsAllowed' | 'resellerId'>
  tenantVerticals: readonly string[]
  tenantResellerId: string | null
  largestSeatPool: number
}): string[] {
  const out: string[] = []
  const { plan } = args
  if (plan.status !== 'ACTIVE') out.push('This plan is not offered any more.')
  if (plan.resellerId && plan.resellerId !== args.tenantResellerId)
    out.push('This is another partner’s package.')
  if (!args.tenantVerticals.every((v) => plan.verticalsAllowed.includes(v))) {
    out.push('This plan does not cover every CRM the organization has.')
  }
  if (args.largestSeatPool > plan.maxUsers) {
    out.push(
      `It allows ${plan.maxUsers} users and a CRM has ${args.largestSeatPool} seats. The seats would have to be reduced first.`,
    )
  }
  return out
}

/** The largest number of seats bought for one CRM. */
export const largestPool = (pools: ReadonlyArray<{ purchased: number }>) =>
  pools.reduce((n, p) => Math.max(n, p.purchased), 0)

export const hasPending = (
  state: Pick<BillingState, 'changes'>,
  tenantId: string,
  kind: ChangeKind,
  targetId: string,
) =>
  state.changes.some(
    (c) => c.tenantId === tenantId && c.kind === kind && c.targetId === targetId && c.status === 'PENDING',
  )

// --- Extra seats -----------------------------------------------------------------------------------------------------

/**
 * Why a request for extra seats cannot be sent, or null when it can. `extra` is the number of seats asked for on top of
 * the ones already bought (a CRM with 16 seats that needs 2 more asks for 2, not 18), and the new total may not pass the
 * plan's limit on users.
 */
export function seatRequestProblem(args: {
  extra: number
  purchased: number
  maxUsers: number | null
  planName: string
}): string | null {
  const { extra, purchased, maxUsers } = args
  if (!Number.isInteger(extra)) return 'Enter a whole number of extra seats.'
  if (extra < 1) return 'Ask for at least 1 extra seat.'
  if (maxUsers !== null) {
    const room = maxUsers - purchased
    if (room < 1)
      return `The ${args.planName} plan allows ${maxUsers} users and all of them are already bought. Request a bigger plan for more.`
    if (extra > room)
      return `The ${args.planName} plan allows ${maxUsers} users, so you can ask for at most ${room} more ${room === 1 ? 'seat' : 'seats'}. Request a bigger plan for more.`
  }
  return null
}

// --- Modules by what the organization can do with them ---------------------------------------------------------------

export type ModuleGroup = 'PLAN' | 'REQUESTED' | 'REQUEST'
export const MODULE_GROUP_LABEL: Record<ModuleGroup, string> = {
  PLAN: 'In the plan',
  REQUESTED: 'Requested',
  REQUEST: 'Request',
}
export const MODULE_GROUP_ORDER: readonly ModuleGroup[] = ['PLAN', 'REQUESTED', 'REQUEST']

/** The part of a module row the grouping needs. */
interface Groupable {
  id: string
  status: string
  inPlan: boolean
}
type ModuleChange = Pick<BillingState['changes'][number], 'kind' | 'targetId' | 'status'>

/**
 * Sorts the modules into three lists. **In the plan**: every module the organization has on (from the plan or bought as an
 * add-on) and every module the plan includes. **Requested**: a module with a request that waits, to add it or to remove it
 * (a module whose removal was asked for is still in the plan until the platform confirms). **Request**: every module the
 * organization does not have, so it can ask for one; one already asked for is listed there too, marked as requested.
 */
export function groupModules<T extends Groupable>(rows: readonly T[], changes: readonly ModuleChange[]) {
  const waiting = (id: string) =>
    changes.some(
      (c) =>
        c.status === 'PENDING' && c.targetId === id && (c.kind === 'ADDON_ADD' || c.kind === 'ADDON_REMOVE'),
    )
  const has = (m: T) => m.status !== 'OFF' || m.inPlan
  return {
    PLAN: rows.filter(has),
    REQUESTED: rows.filter((m) => waiting(m.id)),
    REQUEST: rows.filter((m) => !has(m)),
  } satisfies Record<ModuleGroup, T[]>
}
