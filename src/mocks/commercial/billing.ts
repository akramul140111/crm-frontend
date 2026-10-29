/**
 * Subscriptions, invoices and transactions of each CRM product, built from a short list of customer
 * scenarios so the three always agree: an invoice's amounts come from its plan, its payment status from
 * its transactions, and a transaction's invoice, plan, tenant and gateway are the invoice's own. Nothing is
 * random, so the server and the browser build the same records. All of it is sample data.
 */
import type { CrmModule } from '@/lib/crm-module'
import { GATEWAY_IDS, initialGateways } from '@/mocks/commercial/gateways'
import { mortgagePlans, planIdOf, realtorPlans } from '@/mocks/commercial/plans'
import type {
  BillingInterval,
  Invoice,
  InvoiceLine,
  InvoiceStatus,
  PaymentMethod,
  Plan,
  Subscription,
  SubscriptionStatus,
  Transaction,
  TransactionType,
} from '@/mocks/commercial/types'
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'

const NOW = Date.parse(MOCK_SNAPSHOT_TIMESTAMP)
const DAY = 86_400_000
const FIRST_MONTH = '2025-11'
const LAST_MONTH = '2026-10'
const NEXT_MONTH = '2026-11'

const round2 = (value: number) => Math.round(value * 100) / 100
const pad = (value: number, width: number) => String(value).padStart(width, '0')

/** What happens to one month's invoice. A month with no entry is paid on time. */
type MonthOutcome = 'PAID' | 'FAILED_THEN_PAID' | 'OVERDUE' | 'PARTIAL' | 'REFUNDED' | 'PENDING' | 'VOID'

interface Extra {
  month: string
  day: number
  type: Exclude<TransactionType, 'CHARGE' | 'REFUND'>
  direction: 1 | -1
  amount: number
  note: string
}

interface OneOff {
  tenantId: string
  month: string
  day: number
  description: string
  quantity: number
  unitPrice: number
  outcome: MonthOutcome
}

interface SubscriptionSpec {
  id: string
  tenantId: string
  sourcePlanId: string
  cycle: BillingInterval
  gatewayId: string
  method: PaymentMethod
  startsOn: string
  seats: number
  status: SubscriptionStatus
  endsOn?: string
  trialEndsAt?: string
  taxPercent?: number
  addon?: { name: string; price: number; from: string }
  discount?: { percent: number; months: readonly string[] }
  outcomes?: Readonly<Record<string, MonthOutcome>>
  extras?: readonly Extra[]
  /** The part of an invoice that is refunded, for a month with the outcome REFUNDED. */
  refundPercent?: number
}

interface CrmSpec {
  crm: CrmModule
  plans: Plan[]
  subscriptions: SubscriptionSpec[]
  oneOffs: OneOff[]
}

const G = GATEWAY_IDS

const mortgageSpec: CrmSpec = {
  crm: 'mortgage',
  plans: mortgagePlans,
  subscriptions: [
    {
      id: 'sub_m_001',
      tenantId: 'tenant_001',
      sourcePlanId: 'plan_platinum',
      cycle: 'MONTHLY',
      gatewayId: G.stripePlatform,
      method: 'CARD',
      startsOn: '2025-10-01',
      seats: 7,
      status: 'ACTIVE',
      addon: { name: 'Screen share add-on', price: 49, from: '2026-03' },
      discount: { percent: 10, months: ['2026-07'] },
      outcomes: { '2026-04': 'FAILED_THEN_PAID', '2026-09': 'REFUNDED' },
      refundPercent: 20,
    },
    {
      id: 'sub_m_002',
      tenantId: 'tenant_003',
      sourcePlanId: 'plan_enterprise',
      cycle: 'ANNUAL',
      gatewayId: G.chargebeePlatform,
      method: 'ACH',
      startsOn: '2025-11-20',
      seats: 6,
      status: 'ACTIVE',
    },
    {
      id: 'sub_m_003',
      tenantId: 'tenant_004',
      sourcePlanId: 'plan_gold',
      cycle: 'MONTHLY',
      gatewayId: G.chargebeePlatform,
      method: 'ACH',
      startsOn: '2026-01-15',
      seats: 4,
      status: 'ACTIVE',
      taxPercent: 4,
      outcomes: { '2026-08': 'PARTIAL', '2026-10': 'PENDING' },
    },
    {
      id: 'sub_m_004',
      tenantId: 'tenant_006',
      sourcePlanId: 'plan_gold',
      cycle: 'MONTHLY',
      gatewayId: G.stripePlatform,
      method: 'CARD',
      startsOn: '2025-11-01',
      endsOn: '2026-06-30',
      seats: 2,
      status: 'CANCELLED',
      outcomes: { '2026-03': 'FAILED_THEN_PAID' },
    },
    {
      id: 'sub_m_005',
      tenantId: 'tenant_006',
      sourcePlanId: 'plan_bronze',
      cycle: 'MONTHLY',
      gatewayId: G.stripePlatform,
      method: 'CARD',
      startsOn: '2026-07-01',
      seats: 2,
      status: 'ACTIVE',
      taxPercent: 6,
      extras: [
        {
          month: '2026-07',
          day: 3,
          type: 'PRORATION',
          direction: -1,
          amount: 35.5,
          note: 'Proration credit for the change from Gold to Bronze',
        },
      ],
    },
    {
      id: 'sub_m_006',
      tenantId: 'tenant_007',
      sourcePlanId: 'plan_bronze',
      cycle: 'MONTHLY',
      gatewayId: G.stripePlatform,
      method: 'CARD',
      startsOn: '2026-03-01',
      seats: 2,
      status: 'SUSPENDED',
      outcomes: { '2026-05': 'VOID', '2026-08': 'OVERDUE', '2026-09': 'OVERDUE', '2026-10': 'OVERDUE' },
    },
  ],
  oneOffs: [
    {
      tenantId: 'tenant_001',
      month: '2026-06',
      day: 9,
      description: 'SMS credits 1,000 (30-day)',
      quantity: 2,
      unitPrice: 25,
      outcome: 'PAID',
    },
    {
      tenantId: 'tenant_003',
      month: '2026-08',
      day: 12,
      description: 'AI tokens pack',
      quantity: 1,
      unitPrice: 120,
      outcome: 'PAID',
    },
  ],
}

const realtorSpec: CrmSpec = {
  crm: 'realtor',
  plans: realtorPlans,
  subscriptions: [
    {
      id: 'sub_r_001',
      tenantId: 'tenant_002',
      sourcePlanId: 'plan_summit_gold_plus',
      cycle: 'MONTHLY',
      gatewayId: G.stripePlatform,
      method: 'CARD',
      startsOn: '2025-12-01',
      seats: 5,
      status: 'ACTIVE',
      discount: { percent: 15, months: ['2026-03'] },
      outcomes: { '2026-06': 'FAILED_THEN_PAID', '2026-09': 'REFUNDED' },
      refundPercent: 25,
    },
    {
      id: 'sub_r_002',
      tenantId: 'tenant_004',
      sourcePlanId: 'plan_bronze',
      cycle: 'MONTHLY',
      gatewayId: G.chargebeePlatform,
      method: 'ACH',
      startsOn: '2026-01-15',
      seats: 4,
      status: 'ACTIVE',
      taxPercent: 4,
      outcomes: { '2026-09': 'OVERDUE', '2026-10': 'PENDING' },
    },
    {
      id: 'sub_r_003',
      tenantId: 'tenant_005',
      sourcePlanId: 'plan_harbor_starter',
      cycle: 'MONTHLY',
      gatewayId: G.stripePlatform,
      method: 'CARD',
      startsOn: '2026-10-01',
      seats: 2,
      status: 'TRIAL',
      trialEndsAt: '2026-10-31T23:59:00Z',
    },
  ],
  oneOffs: [
    {
      tenantId: 'tenant_002',
      month: '2026-07',
      day: 14,
      description: 'SMS credits 1,000 (30-day)',
      quantity: 3,
      unitPrice: 25,
      outcome: 'PAID',
    },
    {
      tenantId: 'tenant_004',
      month: '2026-08',
      day: 5,
      description: 'Call minutes pack',
      quantity: 1,
      unitPrice: 60,
      outcome: 'REFUNDED',
    },
  ],
}

// ---- Building ---------------------------------------------------------------------------------------

const monthsBetween = (from: string, to: string): string[] => {
  const result: string[] = []
  let [year, month] = from.split('-').map(Number)
  const [endYear, endMonth] = to.split('-').map(Number)
  while (year < endYear || (year === endYear && month <= endMonth)) {
    result.push(`${year}-${pad(month, 2)}`)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return result
}

const iso = (month: string, day: number, hour = 6, minute = 0) =>
  `${month}-${pad(day, 2)}T${pad(hour, 2)}:${pad(minute, 2)}:00Z`
const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(isoDate) + days * DAY).toISOString().replace('.000Z', 'Z')
const nextMonthKey = (month: string) => {
  const [year, m] = month.split('-').map(Number)
  return m === 12 ? `${year + 1}-01` : `${year}-${pad(m + 1, 2)}`
}
/** The last day of a period that starts on `day` of `month` and lasts one month. */
const monthlyPeriodEnd = (month: string, day: number) =>
  addDays(iso(nextMonthKey(month), day, 0), -1).slice(0, 10)
const lastDayOf = (month: string) => {
  const [year, m] = month.split('-').map(Number)
  return new Date(Date.UTC(year, m, 0)).getUTCDate()
}

const gatewayProvider = (gatewayId: string) =>
  initialGateways.find((g) => g.id === gatewayId)?.provider ?? 'STRIPE'

/** What the gateway keeps: a card or an account debit costs a fee, a manual payment does not. */
function feeFor(method: PaymentMethod, amount: number, gatewayId: string): number {
  if (gatewayProvider(gatewayId) === 'MANUAL' || method === 'WIRE' || method === 'CHECK') return 0
  if (method === 'ACH') return round2(Math.min(5, amount * 0.008))
  return round2(amount * 0.029 + 0.3)
}

const methodLabel = (method: PaymentMethod) =>
  method === 'CARD'
    ? 'Card ending 4242 (mock)'
    : method === 'ACH'
      ? 'Bank account ending 6789 (mock)'
      : method === 'WIRE'
        ? 'Wire transfer (mock)'
        : 'Check (mock)'

interface DraftInvoice extends Omit<Invoice, 'id' | 'number'> {
  key: string
}
interface DraftTransaction extends Omit<Transaction, 'id' | 'invoiceId'> {
  invoiceKey: string | null
}

export interface CrmBilling {
  subscriptions: Subscription[]
  invoices: Invoice[]
  transactions: Transaction[]
}

function build(spec: CrmSpec): CrmBilling {
  const { crm } = spec
  const planBySource = new Map(spec.plans.map((p) => [p.sourcePlanId, p]))
  const invoices: DraftInvoice[] = []
  const transactions: DraftTransaction[] = []
  const subscriptions: Subscription[] = []

  const addTransaction = (
    t: Omit<
      DraftTransaction,
      | 'crm'
      | 'reference'
      | 'currency'
      | 'fee'
      | 'methodLabel'
      | 'refundOfId'
      | 'failureReason'
      | 'note'
      | 'direction'
    > &
      Partial<Pick<DraftTransaction, 'fee' | 'refundOfId' | 'failureReason' | 'note' | 'direction'>>,
  ): DraftTransaction => {
    const full: DraftTransaction = {
      crm,
      reference: '',
      currency: 'USD',
      fee:
        t.fee ??
        (t.type === 'CHARGE' && t.status === 'SUCCEEDED' ? feeFor(t.method, t.amount, t.gatewayId) : 0),
      methodLabel: methodLabel(t.method),
      refundOfId: t.refundOfId ?? null,
      failureReason: t.failureReason ?? null,
      note: t.note ?? '',
      direction: t.direction ?? (t.type === 'REFUND' ? -1 : 1),
      ...t,
    }
    transactions.push(full)
    return full
  }

  /** Writes an invoice and the transactions its outcome calls for. */
  function writeInvoice(input: {
    key: string
    tenantId: string
    subscriptionId: string | null
    planId: string | null
    lines: InvoiceLine[]
    discount: number
    taxPercent: number
    month: string
    day: number
    outcome: MonthOutcome
    gatewayId: string
    method: PaymentMethod
    periodStart: string
    periodEnd: string
    refundPercent?: number
    note?: string
    draft?: boolean
  }) {
    const subtotal = round2(input.lines.reduce((sum, line) => sum + line.amount, 0))
    const tax = round2((subtotal - input.discount) * (input.taxPercent / 100))
    const total = round2(subtotal - input.discount + tax)
    const issuedAt = input.draft ? null : iso(input.month, input.day)
    const dueAt = addDays(iso(input.month, input.day, 23, 59), 10)
    const base = {
      gatewayId: input.gatewayId,
      method: input.method,
      tenantId: input.tenantId,
      subscriptionId: input.subscriptionId,
      planId: input.planId,
    }
    let status: InvoiceStatus
    let amountPaid = 0
    let amountRefunded = 0
    let paidAt: string | null = null

    if (input.draft) {
      status = 'DRAFT'
    } else if (input.outcome === 'VOID') {
      status = 'VOID'
    } else {
      const at = iso(input.month, input.day, 6, 5)
      const charge = (
        amount: number,
        when: string,
        status: 'SUCCEEDED' | 'PENDING' | 'FAILED',
        reason?: string,
      ) =>
        addTransaction({
          ...base,
          invoiceKey: input.key,
          type: 'CHARGE',
          status,
          amount,
          method: input.method,
          occurredAt: when,
          failureReason: reason ?? null,
        })
      switch (input.outcome) {
        case 'PAID':
          charge(total, at, 'SUCCEEDED')
          status = 'PAID'
          amountPaid = total
          paidAt = at
          break
        case 'FAILED_THEN_PAID': {
          charge(total, at, 'FAILED', 'Card declined (mock)')
          const retry = addDays(at, 3)
          charge(total, retry, 'SUCCEEDED')
          status = 'PAID'
          amountPaid = total
          paidAt = retry
          break
        }
        case 'OVERDUE':
          charge(total, at, 'FAILED', 'Insufficient funds (mock)')
          charge(total, addDays(at, 11), 'FAILED', 'Insufficient funds (mock)')
          status = 'OVERDUE'
          break
        case 'PARTIAL': {
          const part = round2(total / 2)
          charge(part, at, 'SUCCEEDED')
          status = 'PARTIALLY_PAID'
          amountPaid = part
          paidAt = at
          break
        }
        case 'PENDING':
          charge(total, at, 'PENDING')
          status = 'PENDING'
          break
        case 'REFUNDED': {
          const original = charge(total, at, 'SUCCEEDED')
          const refund = round2(total * ((input.refundPercent ?? 20) / 100))
          const refundAt = addDays(at, 6)
          addTransaction({
            ...base,
            invoiceKey: input.key,
            type: 'REFUND',
            status: 'SUCCEEDED',
            amount: refund,
            method: input.method,
            occurredAt: refundAt,
            refundOfId: original.reference || input.key,
            note: 'Partial refund (mock)',
          })
          status = 'PARTIALLY_REFUNDED'
          amountPaid = total
          amountRefunded = refund
          paidAt = at
          break
        }
        default:
          status = 'PAID'
      }
    }

    const amountDue =
      status === 'DRAFT' || status === 'PENDING' || status === 'OVERDUE' || status === 'PARTIALLY_PAID'
        ? round2(total - amountPaid)
        : 0

    // Past its due date an open invoice is overdue: no scenario in the data leaves one pending after that.
    if (status === 'PENDING' && Date.parse(dueAt) < NOW) status = 'OVERDUE'

    invoices.push({
      key: input.key,
      crm,
      tenantId: input.tenantId,
      subscriptionId: input.subscriptionId,
      planId: input.planId,
      status,
      currency: 'USD',
      lines: input.lines,
      subtotal,
      discount: input.discount,
      tax,
      total,
      amountPaid,
      amountRefunded,
      amountDue,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      issuedAt,
      dueAt,
      paidAt,
      note: input.note ?? '',
      createdAt: issuedAt ?? iso(input.month, input.day),
      updatedAt: paidAt ?? issuedAt ?? iso(input.month, input.day),
    })
  }

  for (const sub of spec.subscriptions) {
    const plan = planBySource.get(sub.sourcePlanId)
    if (!plan) throw new Error(`No ${crm} plan for ${sub.sourcePlanId}`)
    const startMonth = sub.startsOn.slice(0, 7)
    const day = Number(sub.startsOn.slice(8, 10))
    const endMonth = sub.endsOn ? sub.endsOn.slice(0, 7) : LAST_MONTH
    const billingMonths =
      sub.status === 'TRIAL'
        ? []
        : sub.cycle === 'ANNUAL'
          ? [startMonth].filter((m) => m >= FIRST_MONTH)
          : monthsBetween(startMonth > FIRST_MONTH ? startMonth : FIRST_MONTH, endMonth)

    const mrr =
      sub.cycle === 'ANNUAL'
        ? round2(plan.priceAnnual / 12)
        : round2(plan.priceMonthly + (sub.addon ? sub.addon.price : 0))
    subscriptions.push({
      id: sub.id,
      crm,
      tenantId: sub.tenantId,
      planId: plan.id,
      status: sub.status,
      billingCycle: sub.cycle,
      gatewayId: sub.gatewayId,
      method: sub.method,
      seats: sub.seats,
      mrr,
      currency: 'USD',
      startedAt: `${sub.startsOn}T15:00:00Z`,
      trialEndsAt: sub.trialEndsAt ?? null,
      cancelledAt: sub.endsOn ? `${sub.endsOn}T15:00:00Z` : null,
    })

    for (const month of billingMonths) {
      const issueDay = month === startMonth ? day : day
      const annual = sub.cycle === 'ANNUAL'
      const lines: InvoiceLine[] = [
        {
          id: `${sub.id}_${month}_plan`,
          kind: 'PLAN',
          description: `${plan.name} plan, ${annual ? 'annual' : 'monthly'}`,
          quantity: 1,
          unitPrice: annual ? plan.priceAnnual : plan.priceMonthly,
          amount: annual ? plan.priceAnnual : plan.priceMonthly,
        },
      ]
      if (sub.addon && month >= sub.addon.from && !annual) {
        lines.push({
          id: `${sub.id}_${month}_addon`,
          kind: 'ADDON',
          description: sub.addon.name,
          quantity: 1,
          unitPrice: sub.addon.price,
          amount: sub.addon.price,
        })
      }
      const subtotal = lines.reduce((sum, line) => sum + line.amount, 0)
      const discount = sub.discount?.months.includes(month)
        ? round2(subtotal * (sub.discount.percent / 100))
        : 0
      const outcome = sub.outcomes?.[month] ?? 'PAID'
      writeInvoice({
        key: `${sub.id}_${month}`,
        tenantId: sub.tenantId,
        subscriptionId: sub.id,
        planId: plan.id,
        lines,
        discount,
        taxPercent: sub.taxPercent ?? 0,
        month,
        day: issueDay,
        outcome,
        gatewayId: sub.gatewayId,
        method: sub.method,
        periodStart: iso(month, issueDay, 0).slice(0, 10),
        periodEnd: annual
          ? addDays(iso(month, issueDay, 0), 364).slice(0, 10)
          : monthlyPeriodEnd(month, issueDay),
        refundPercent: sub.refundPercent,
        note: discount ? `${sub.discount?.percent}% discount applied.` : '',
      })
      for (const extra of (sub.extras ?? []).filter((e) => e.month === month)) {
        addTransaction({
          tenantId: sub.tenantId,
          subscriptionId: sub.id,
          planId: plan.id,
          gatewayId: sub.gatewayId,
          invoiceKey: `${sub.id}_${month}`,
          type: extra.type,
          status: 'SUCCEEDED',
          amount: extra.amount,
          direction: extra.direction,
          method: sub.method,
          occurredAt: iso(month, extra.day, 9),
          note: extra.note,
        })
      }
    }

    // The next invoice is already drafted for a subscription that is still billed.
    if (sub.status === 'ACTIVE' || sub.status === 'TRIAL') {
      const annual = sub.cycle === 'ANNUAL'
      if (!annual) {
        writeInvoice({
          key: `${sub.id}_${NEXT_MONTH}`,
          tenantId: sub.tenantId,
          subscriptionId: sub.id,
          planId: plan.id,
          lines: [
            {
              id: `${sub.id}_${NEXT_MONTH}_plan`,
              kind: 'PLAN',
              description: `${plan.name} plan, monthly`,
              quantity: 1,
              unitPrice: plan.priceMonthly,
              amount: plan.priceMonthly,
            },
          ],
          discount: 0,
          taxPercent: sub.taxPercent ?? 0,
          month: NEXT_MONTH,
          day: sub.status === 'TRIAL' ? 1 : day,
          outcome: 'PAID',
          gatewayId: sub.gatewayId,
          method: sub.method,
          periodStart: iso(NEXT_MONTH, sub.status === 'TRIAL' ? 1 : day, 0).slice(0, 10),
          periodEnd: monthlyPeriodEnd(NEXT_MONTH, sub.status === 'TRIAL' ? 1 : day),
          draft: true,
          note:
            sub.status === 'TRIAL' ? 'Drafted for when the trial ends.' : 'Drafted for the next billing run.',
        })
      }
    }
  }

  for (const [index, item] of spec.oneOffs.entries()) {
    const sub = spec.subscriptions.find((s) => s.tenantId === item.tenantId && s.status !== 'CANCELLED')
    if (!sub) continue
    const plan = planBySource.get(sub.sourcePlanId)
    const amount = round2(item.quantity * item.unitPrice)
    writeInvoice({
      key: `oneoff_${crm}_${index}`,
      tenantId: item.tenantId,
      subscriptionId: sub.id,
      planId: plan?.id ?? null,
      lines: [
        {
          id: `oneoff_${crm}_${index}_line`,
          kind: 'CREDIT_PACK',
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          amount,
        },
      ],
      discount: 0,
      taxPercent: 0,
      month: item.month,
      day: item.day,
      outcome: item.outcome,
      gatewayId: sub.gatewayId,
      method: sub.method,
      periodStart: iso(item.month, item.day, 0).slice(0, 10),
      periodEnd: iso(item.month, lastDayOf(item.month), 0).slice(0, 10),
      refundPercent: 50,
      note: 'One-off credit purchase.',
    })
  }

  // Number the invoices and transactions in the order they happened, then point each transaction at its invoice.
  const sortedInvoices = [...invoices].sort(
    (a, b) =>
      (a.issuedAt ?? a.createdAt).localeCompare(b.issuedAt ?? b.createdAt) || a.key.localeCompare(b.key),
  )
  const prefix = crm === 'mortgage' ? 'MTG' : 'RLT'
  const idByKey = new Map<string, string>()
  const finalInvoices: Invoice[] = sortedInvoices.map((draft, index) => {
    const id = `inv_${crm[0]}_${pad(index + 1, 3)}`
    idByKey.set(draft.key, id)
    const { key: _key, ...rest } = draft
    void _key
    return { ...rest, id, number: `${prefix}-INV-${pad(index + 1, 4)}` }
  })

  const sortedTransactions = [...transactions].sort(
    (a, b) =>
      a.occurredAt.localeCompare(b.occurredAt) || (a.invoiceKey ?? '').localeCompare(b.invoiceKey ?? ''),
  )
  const referenceByOriginal = new Map<string, string>()
  const finalTransactions: Transaction[] = sortedTransactions.map((draft, index) => {
    const id = `txn_${crm[0]}_${pad(index + 1, 4)}`
    const provider = gatewayProvider(draft.gatewayId)
    const reference = `${provider === 'CHARGEBEE' ? 'cb' : provider === 'MANUAL' ? 'pay' : draft.type === 'REFUND' ? 're' : 'ch'}_mock_${crm[0]}${pad(index + 1, 4)}`
    const { invoiceKey, ...rest } = draft
    if (draft.type === 'CHARGE' && invoiceKey) {
      referenceByOriginal.set(`${invoiceKey}|${draft.status}`, id)
    }
    return { ...rest, id, reference, invoiceId: invoiceKey ? (idByKey.get(invoiceKey) ?? null) : null }
  })
  // A refund points at the charge it refunds: the succeeded charge of the same invoice.
  for (const refund of finalTransactions.filter((t) => t.type === 'REFUND')) {
    const original = finalTransactions.find(
      (t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED' && t.invoiceId === refund.invoiceId,
    )
    refund.refundOfId = original?.id ?? null
  }

  return { subscriptions, invoices: finalInvoices, transactions: finalTransactions }
}

export const mortgageBilling: CrmBilling = build(mortgageSpec)
export const realtorBilling: CrmBilling = build(realtorSpec)

export { planIdOf }
