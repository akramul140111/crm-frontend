import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { humanize } from '@/features/super-admin/platform-control/shared/format'

const STATUS_TONE: Record<string, StatusTone> = {
  GRANTED: 'success',
  REVOKED: 'danger',
  EXPIRED: 'warning',
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'neutral',
  COMPLETED: 'success',
  RUNNING: 'info',
  FAILED: 'danger',
  ACTIVE: 'success',
  RETIRED: 'neutral',
  RELEASED: 'neutral',
}

/** A status of the compliance records as a badge: granted, withdrawn, approved, failed and so on. */
export const Status = ({ value }: { value: string }) => (
  <StatusBadge tone={STATUS_TONE[value] ?? 'neutral'}>{humanize(value)}</StatusBadge>
)
