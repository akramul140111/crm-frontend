import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { resellers } from '@/mocks/modules/white-label-reseller'
import type { CrmModule } from '@/lib/crm-module'
import type { ApplicationStatus, BusinessType, TenantStatus } from '@/mocks/tenant-management/types'

export const TENANT_STATUS_LABEL: Record<TenantStatus, string> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  SUSPENDED: 'Suspended',
  CANCELLED: 'Cancelled',
}
const TENANT_TONE: Record<TenantStatus, StatusTone> = {
  ACTIVE: 'success',
  TRIAL: 'info',
  SUSPENDED: 'danger',
  CANCELLED: 'neutral',
}
export const tenantStatusOptions = (Object.keys(TENANT_STATUS_LABEL) as TenantStatus[]).map((value) => ({
  value,
  label: TENANT_STATUS_LABEL[value],
}))

export function TenantStatusBadge({ status }: { status: TenantStatus }) {
  return <StatusBadge tone={TENANT_TONE[status]}>{TENANT_STATUS_LABEL[status]}</StatusBadge>
}

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  PENDING: 'Pending',
  UNDER_REVIEW: 'Under review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}
const APPLICATION_TONE: Record<ApplicationStatus, StatusTone> = {
  PENDING: 'warning',
  UNDER_REVIEW: 'info',
  APPROVED: 'success',
  REJECTED: 'danger',
}
export const applicationStatusOptions = (Object.keys(APPLICATION_STATUS_LABEL) as ApplicationStatus[]).map(
  (value) => ({ value, label: APPLICATION_STATUS_LABEL[value] }),
)

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  return <StatusBadge tone={APPLICATION_TONE[status]}>{APPLICATION_STATUS_LABEL[status]}</StatusBadge>
}

export const BUSINESS_TYPE_LABEL: Record<BusinessType, string> = {
  MORTGAGE_BROKER: 'Mortgage broker',
  DIRECT_LENDER: 'Direct lender',
  REALTOR_BROKERAGE: 'Realtor brokerage',
  HYBRID: 'Hybrid (both products)',
}

/** The kinds of business each product has. Mortgage kinds are never offered to the Realtor CRM, and the other way round. */
export const CRM_BUSINESS_TYPES: Record<CrmModule, readonly BusinessType[]> = {
  mortgage: ['MORTGAGE_BROKER', 'DIRECT_LENDER'],
  realtor: ['REALTOR_BROKERAGE'],
}

/** The business types a form offers for a CRM, plus the one a record already has (a hybrid keeps its own). */
export const businessTypeOptions = (crm: CrmModule, current?: BusinessType) =>
  [...new Set([...CRM_BUSINESS_TYPES[crm], ...(current ? [current] : [])])].map((value) => ({
    value,
    label: BUSINESS_TYPE_LABEL[value],
  }))

/** Why a tenant can be suspended. The generated data keeps a code such as PAYMENT_FAILED. */
export const SUSPENSION_REASONS = [
  { value: 'PAYMENT_FAILED', label: 'Payment failed' },
  { value: 'COMPLIANCE_REVIEW', label: 'Compliance review' },
  { value: 'POLICY_VIOLATION', label: 'Policy violation' },
  { value: 'CUSTOMER_REQUEST', label: 'Requested by the customer' },
] as const

export const suspensionLabel = (code: string | null) =>
  code ? (SUSPENSION_REASONS.find((r) => r.value === code)?.label ?? humanize(code)) : 'None'

export const TIMEZONE_OPTIONS = [
  { value: 'America/New_York', label: 'Eastern (New York)' },
  { value: 'America/Chicago', label: 'Central (Chicago)' },
  { value: 'America/Denver', label: 'Mountain (Denver)' },
  { value: 'America/Phoenix', label: 'Arizona (Phoenix)' },
  { value: 'America/Los_Angeles', label: 'Pacific (Los Angeles)' },
  { value: 'America/Boise', label: 'Mountain (Boise)' },
]

/** A white-label partner's name, or "None" for a tenant that is not under a partner. */
export const resellerName = (id: string | null | undefined) =>
  id ? (resellers.find((r) => r.id === id)?.name ?? id) : 'None'
