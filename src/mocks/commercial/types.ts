/**
 * Types of the hand-written Commercial Management mock data. Records that belong to one CRM product carry a
 * `crm` field and live in one dataset per product; only payment gateways are common to both. Every record
 * is sample data: nothing here is a real invoice, payment, provider account or credit decision.
 */
import type { CrmModule } from '@/lib/crm-module'

export type Currency = 'USD' | 'CAD'

export const PAYMENT_METHODS = ['CARD', 'ACH', 'WIRE', 'CHECK'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

// ---- Plans ------------------------------------------------------------------------------------------

export const PLAN_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

export const BILLING_INTERVALS = ['MONTHLY', 'ANNUAL'] as const
export type BillingInterval = (typeof BILLING_INTERVALS)[number]

export interface PlanUsageLimits {
  maxUsers: number
  smsCredits: number
  callMinutes: number
  aiTokens: number
  apiRequestsPerMinute: number
}

export interface Plan {
  /** Unique across both CRMs: a plan belongs to one product. */
  id: string
  crm: CrmModule
  /** The generated plan this one is based on (`03-tenant-management/subscription-plans.json`), if any. */
  sourcePlanId: string | null
  name: string
  description: string
  interval: BillingInterval
  /** Monthly price. The annual price is `priceAnnual`. */
  priceMonthly: number
  priceAnnual: number
  currency: Currency
  features: string[]
  limits: PlanUsageLimits
  trialDays: number
  status: PlanStatus
  /** Set for a package made for one reseller. */
  resellerId: string | null
  createdAt: string
  updatedAt: string
}

// ---- Subscriptions ----------------------------------------------------------------------------------

export const SUBSCRIPTION_STATUSES = ['ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

export interface Subscription {
  id: string
  crm: CrmModule
  tenantId: string
  planId: string
  status: SubscriptionStatus
  billingCycle: BillingInterval
  gatewayId: string
  method: PaymentMethod
  seats: number
  /** Monthly recurring revenue, with the billing cycle normalised to a month. */
  mrr: number
  currency: Currency
  startedAt: string
  trialEndsAt: string | null
  cancelledAt: string | null
}

// ---- Invoices ---------------------------------------------------------------------------------------

export const INVOICE_STATUSES = [
  'DRAFT',
  'PENDING',
  'PAID',
  'PARTIALLY_PAID',
  'OVERDUE',
  'PARTIALLY_REFUNDED',
  'VOID',
] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export interface InvoiceLine {
  id: string
  kind: 'PLAN' | 'ADDON' | 'CREDIT_PACK' | 'SEATS' | 'OTHER'
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

export interface Invoice {
  id: string
  crm: CrmModule
  number: string
  tenantId: string
  subscriptionId: string | null
  planId: string | null
  status: InvoiceStatus
  currency: Currency
  lines: InvoiceLine[]
  subtotal: number
  discount: number
  tax: number
  total: number
  amountPaid: number
  amountRefunded: number
  /** What is still owed: the total less what was paid (and not refunded). Never negative. */
  amountDue: number
  periodStart: string
  periodEnd: string
  issuedAt: string | null
  dueAt: string
  paidAt: string | null
  note: string
  createdAt: string
  updatedAt: string
}

// ---- Transactions -----------------------------------------------------------------------------------

export const TRANSACTION_TYPES = ['CHARGE', 'REFUND', 'CREDIT', 'ADJUSTMENT', 'PRORATION'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

export const TRANSACTION_STATUSES = ['SUCCEEDED', 'PENDING', 'FAILED'] as const
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number]

export interface Transaction {
  id: string
  crm: CrmModule
  /** The gateway's reference, such as a charge id. A made-up value. */
  reference: string
  tenantId: string
  invoiceId: string | null
  subscriptionId: string | null
  planId: string | null
  gatewayId: string
  type: TransactionType
  status: TransactionStatus
  /** Always positive. A refund and a negative adjustment are told apart by `type` and `direction`. */
  amount: number
  /** +1 adds to what the tenant has paid, -1 takes from it (refunds, credits and negative adjustments). */
  direction: 1 | -1
  currency: Currency
  /** What the gateway kept. Zero for a refund or a manual payment. */
  fee: number
  method: PaymentMethod
  methodLabel: string
  occurredAt: string
  /** The charge a refund is for. */
  refundOfId: string | null
  failureReason: string | null
  note: string
}

// ---- Payment gateways (common to both CRMs) ---------------------------------------------------------

export const GATEWAY_PROVIDERS = ['STRIPE', 'CHARGEBEE', 'MANUAL'] as const
export type GatewayProvider = (typeof GATEWAY_PROVIDERS)[number]

export const GATEWAY_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type GatewayStatus = (typeof GATEWAY_STATUSES)[number]

export const CONFIG_STATUSES = ['CONNECTED', 'NEEDS_ATTENTION', 'NOT_CONFIGURED'] as const
export type ConfigStatus = (typeof CONFIG_STATUSES)[number]

/** How one CRM uses a gateway. A gateway is available to a CRM only when its configuration is enabled. */
export interface GatewayProductConfig {
  enabled: boolean
  statementDescriptor: string
  webhookStatus: 'HEALTHY' | 'FAILING' | 'NOT_SET_UP'
}

export interface Gateway {
  id: string
  name: string
  provider: GatewayProvider
  /** A reseller whose connected account this is; null for a platform account. */
  resellerId: string | null
  methods: PaymentMethod[]
  currencies: Currency[]
  status: GatewayStatus
  configStatus: ConfigStatus
  accountRef: string
  /** Always masked. No real credential is ever held. */
  credentialMask: string
  products: Record<CrmModule, GatewayProductConfig>
  createdAt: string
  updatedAt: string
}

// ---- Billing automation -----------------------------------------------------------------------------

export const RULE_TYPES = [
  'RECURRING_BILLING',
  'INVOICE_GENERATION',
  'PAYMENT_RETRY',
  'FAILURE_HANDLING',
  'RENEWAL_REMINDER',
  'UPCOMING_RENEWAL',
  'PRORATION',
  'STATUS_UPDATE',
  'ANOMALY_DETECTION',
] as const
export type RuleType = (typeof RULE_TYPES)[number]

export const RULE_FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'ON_EVENT'] as const
export type RuleFrequency = (typeof RULE_FREQUENCIES)[number]

export const RULE_STATUSES = ['ACTIVE', 'PAUSED'] as const
export type RuleStatus = (typeof RULE_STATUSES)[number]

export const EXECUTION_STATUSES = ['SUCCEEDED', 'FAILED', 'PARTIAL'] as const
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number]

export interface BillingRule {
  id: string
  crm: CrmModule
  name: string
  type: RuleType
  frequency: RuleFrequency
  /** The plan the rule applies to, or null for every plan of the product. */
  planId: string | null
  /** What starts the rule, in words. */
  trigger: string
  status: RuleStatus
  /** Hour of the day (UTC) the rule runs, for a scheduled rule. */
  runHourUtc: number
  nextRunAt: string | null
  lastRunAt: string | null
  lastStatus: ExecutionStatus | null
  createdAt: string
  updatedAt: string
}

export interface BillingExecution {
  id: string
  crm: CrmModule
  ruleId: string
  startedAt: string
  durationSeconds: number
  status: ExecutionStatus
  trigger: 'SCHEDULED' | 'MANUAL'
  itemsProcessed: number
  itemsFailed: number
  message: string
}

// ---- Licenses ---------------------------------------------------------------------------------------

export const LICENSE_KINDS = ['SEAT', 'MODULE'] as const
export type LicenseKind = (typeof LICENSE_KINDS)[number]

export const LICENSE_STATUSES = ['ACTIVE', 'EXPIRED', 'SUSPENDED'] as const
export type LicenseStatus = (typeof LICENSE_STATUSES)[number]

export interface LicenseEvent {
  id: string
  at: string
  type: 'ISSUED' | 'RENEWED' | 'SEATS_CHANGED' | 'SUSPENDED' | 'REACTIVATED' | 'EDITED' | 'EXPIRED'
  note: string
}

export interface License {
  id: string
  crm: CrmModule
  name: string
  kind: LicenseKind
  tenantId: string
  planId: string
  subscriptionId: string | null
  /** What the license covers, in words. */
  scope: string
  issuedAt: string
  expiresAt: string
  seatsPurchased: number | null
  seatsAssigned: number | null
  status: LicenseStatus
  updatedAt: string
  history: LicenseEvent[]
}

// ---- Credit risk ------------------------------------------------------------------------------------

export const RISK_LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const
export type RiskLevel = (typeof RISK_LEVELS)[number]

export const RISK_CATEGORIES = ['CREDIT_LIMIT', 'FAILED_PAYMENT', 'OVERDUE_BALANCE', 'AUTO_LOCK'] as const
export type RiskCategory = (typeof RISK_CATEGORIES)[number]

export const REVIEW_STATUSES = ['OPEN', 'IN_REVIEW', 'ESCALATED', 'REVIEWED'] as const
export type ReviewStatus = (typeof REVIEW_STATUSES)[number]

export interface RiskEvent {
  id: string
  at: string
  actorUserId: string | null
  type: 'DETECTED' | 'ASSIGNED' | 'NOTE' | 'ESCALATED' | 'REVIEWED' | 'REOPENED'
  note: string
}

export interface RiskRecord {
  id: string
  crm: CrmModule
  tenantId: string
  category: RiskCategory
  /** Share of the advance credit limit used, in percent, for a credit-limit record. */
  usedPercent: number
  /** A simulated score from 0 to 100. It comes from no scoring model. */
  score: number
  level: RiskLevel
  indicators: string[]
  /** The wallet or invoice the record is about. */
  subject: string
  /** What the platform did on its own, in words (for example the outgoing SMS and calls were locked). */
  autoAction: string
  detectedAt: string
  reviewStatus: ReviewStatus
  reviewerUserId: string | null
  updatedAt: string
  history: RiskEvent[]
}

// ---- Costs ------------------------------------------------------------------------------------------

export const COST_CATEGORIES = [
  'INFRASTRUCTURE',
  'AWS',
  'AI_USAGE',
  'COMMUNICATIONS',
  'STORAGE_BANDWIDTH',
  'PAYMENT_PROCESSING',
  'THIRD_PARTY',
  'SUPPORT_OPERATIONS',
  'OTHER',
] as const
export type CostCategory = (typeof COST_CATEGORIES)[number]

export const COST_STATUSES = ['POSTED', 'ACCRUED', 'IN_REVIEW'] as const
export type CostStatus = (typeof COST_STATUSES)[number]

export interface CostRecord {
  id: string
  crm: CrmModule
  category: CostCategory
  description: string
  provider: string
  amount: number
  currency: Currency
  /** The month the cost is for, as "YYYY-MM". */
  period: string
  status: CostStatus
  recordedAt: string
  /** The tenant the cost is attributed to, if it can be. */
  tenantId: string | null
  /**
   * The day ("YYYY-MM-DD") the whole amount was incurred, for a cost that was added by hand. The sample costs
   * leave it out: they are monthly lines, spread over the days of their month in the Daily view.
   */
  incurredOn?: string
  notes?: string
}

// ---- Revenue streams --------------------------------------------------------------------------------

export const REVENUE_STREAM_CATEGORIES = [
  'TENANT_PAYMENT',
  'WHITE_LABEL_PARTNER',
  'ADD_ON',
  'OPTIONAL_MODULE',
  'AI_CREDIT',
] as const
export type RevenueStreamCategory = (typeof REVENUE_STREAM_CATEGORIES)[number]

/**
 * A dated sample revenue entry that is not a subscription charge: a payment a tenant made on top of its
 * subscription, a white-label partner fee, or the purchase of an add-on, an optional module or AI credit.
 * These are sample entries for the Revenue Overview. They are not invoices and are not in the Transaction Ledger.
 */
export interface RevenueStream {
  id: string
  crm: CrmModule
  category: RevenueStreamCategory
  /** The tenant that paid; null for a white-label partner fee. */
  tenantId: string | null
  /** The partner that paid; set only for a white-label partner fee. */
  resellerId: string | null
  description: string
  amount: number
  currency: Currency
  status: 'SUCCEEDED' | 'FAILED'
  occurredAt: string
}
