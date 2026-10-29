import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import type { GatewayStatus, PartnerStatus, PayoutStatus, RevenueSource } from '@/mocks/white-label/types'

export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  ACTIVE: 'Active',
  PENDING: 'Pending',
  SUSPENDED: 'Suspended',
}
const PARTNER_TONE: Record<PartnerStatus, StatusTone> = {
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'danger',
}
export const partnerStatusOptions = (Object.keys(PARTNER_STATUS_LABEL) as PartnerStatus[]).map((value) => ({
  value,
  label: PARTNER_STATUS_LABEL[value],
}))

export function PartnerStatusBadge({ status }: { status: PartnerStatus }) {
  return <StatusBadge tone={PARTNER_TONE[status]}>{PARTNER_STATUS_LABEL[status]}</StatusBadge>
}

export const GATEWAY_LABEL: Record<GatewayStatus, string> = {
  CONNECTED: 'Connected',
  DISCONNECTED: 'Not connected',
  RESTRICTED: 'Restricted',
}
export const gatewayOptions = (Object.keys(GATEWAY_LABEL) as GatewayStatus[]).map((value) => ({
  value,
  label: GATEWAY_LABEL[value],
}))

export const PAYOUT_LABEL: Record<PayoutStatus, string> = {
  SETTLED: 'Settled',
  PENDING: 'Pending',
  FAILED: 'Failed',
}
const PAYOUT_TONE: Record<PayoutStatus, StatusTone> = {
  SETTLED: 'success',
  PENDING: 'warning',
  FAILED: 'danger',
}
export const payoutOptions = (Object.keys(PAYOUT_LABEL) as PayoutStatus[]).map((value) => ({
  value,
  label: PAYOUT_LABEL[value],
}))

export function PayoutStatusBadge({ status }: { status: PayoutStatus }) {
  return <StatusBadge tone={PAYOUT_TONE[status]}>{PAYOUT_LABEL[status]}</StatusBadge>
}

export const SOURCE_LABEL: Record<RevenueSource, string> = {
  SUBSCRIPTION: 'Subscription',
  ADD_ON: 'Add-on',
  CREDIT_PACKAGE: 'Credit package',
}
export const sourceOptions = (Object.keys(SOURCE_LABEL) as RevenueSource[]).map((value) => ({
  value,
  label: SOURCE_LABEL[value],
}))

/** Why a partner or a sub-tenant can be suspended. */
export const SUSPENSION_REASONS = [
  { value: 'PAYMENT_FAILED', label: 'Payment failed' },
  { value: 'UNPAID_PLATFORM_FEES', label: 'Unpaid platform fees' },
  { value: 'POLICY_VIOLATION', label: 'Policy violation' },
  { value: 'CUSTOMER_REQUEST', label: 'Requested by the customer' },
] as const

/** A suspension reason for a person: a known code, the free text the generated data keeps, or "None". */
export const suspensionLabel = (reason: string | null) =>
  reason ? (SUSPENSION_REASONS.find((r) => r.value === reason)?.label ?? reason) : 'None'
