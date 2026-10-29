import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type {
  ConfigStatus,
  CostStatus,
  ExecutionStatus,
  GatewayStatus,
  InvoiceStatus,
  LicenseStatus,
  PlanStatus,
  ReviewStatus,
  RiskLevel,
  RuleStatus,
  SubscriptionStatus,
  TransactionStatus,
} from '@/mocks/commercial/types'

/** The tone (dot colour) of each status. The text is always shown too. */
export const STATUS_TONE = {
  invoice: {
    DRAFT: 'neutral',
    PENDING: 'info',
    PAID: 'success',
    PARTIALLY_PAID: 'warning',
    OVERDUE: 'danger',
    PARTIALLY_REFUNDED: 'warning',
    VOID: 'neutral',
  } satisfies Record<InvoiceStatus, StatusTone>,
  transaction: {
    SUCCEEDED: 'success',
    PENDING: 'info',
    FAILED: 'danger',
  } satisfies Record<TransactionStatus, StatusTone>,
  subscription: {
    ACTIVE: 'success',
    TRIAL: 'info',
    SUSPENDED: 'danger',
    CANCELLED: 'neutral',
  } satisfies Record<SubscriptionStatus, StatusTone>,
  license: { ACTIVE: 'success', EXPIRED: 'warning', SUSPENDED: 'danger' } satisfies Record<
    LicenseStatus,
    StatusTone
  >,
  plan: { ACTIVE: 'success', INACTIVE: 'neutral' } satisfies Record<PlanStatus, StatusTone>,
  gateway: { ACTIVE: 'success', INACTIVE: 'neutral' } satisfies Record<GatewayStatus, StatusTone>,
  config: {
    CONNECTED: 'success',
    NEEDS_ATTENTION: 'warning',
    NOT_CONFIGURED: 'neutral',
  } satisfies Record<ConfigStatus, StatusTone>,
  rule: { ACTIVE: 'success', PAUSED: 'neutral' } satisfies Record<RuleStatus, StatusTone>,
  execution: { SUCCEEDED: 'success', FAILED: 'danger', PARTIAL: 'warning' } satisfies Record<
    ExecutionStatus,
    StatusTone
  >,
  risk: { HIGH: 'danger', MEDIUM: 'warning', LOW: 'success' } satisfies Record<RiskLevel, StatusTone>,
  review: {
    OPEN: 'info',
    IN_REVIEW: 'warning',
    ESCALATED: 'danger',
    REVIEWED: 'success',
  } satisfies Record<ReviewStatus, StatusTone>,
  cost: { POSTED: 'neutral', ACCRUED: 'info', IN_REVIEW: 'warning' } satisfies Record<CostStatus, StatusTone>,
} as const

type Domain = keyof typeof STATUS_TONE

/** A status as a badge: a coloured dot and the status in words. */
export function CommercialStatusBadge<D extends Domain>({
  domain,
  value,
  label,
}: {
  domain: D
  value: keyof (typeof STATUS_TONE)[D] & string
  label?: string
}) {
  const tones = STATUS_TONE[domain] as Record<string, StatusTone>
  return <StatusBadge tone={tones[value] ?? 'neutral'}>{label ?? humanize(value)}</StatusBadge>
}
