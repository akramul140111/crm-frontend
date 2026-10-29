import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import type { LoginAsStatus } from '@/mocks/platform-control/types'

const LABEL: Record<LoginAsStatus, string> = {
  ACTIVE: 'Active',
  ENDED: 'Ended',
  EXPIRED: 'Expired',
  TERMINATED: 'Ended by admin',
}

const TONE: Record<LoginAsStatus, StatusTone> = {
  ACTIVE: 'success',
  ENDED: 'neutral',
  EXPIRED: 'warning',
  TERMINATED: 'danger',
}

export const sessionStatusLabel = (status: LoginAsStatus) => LABEL[status]

export function SessionStatusBadge({ status }: { status: LoginAsStatus }) {
  return <StatusBadge tone={TONE[status]}>{LABEL[status]}</StatusBadge>
}
