import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import type { DraftStatus } from '@/redux/team-admin/ai-drafts-slice'

export const STATUS_LABEL: Record<DraftStatus, string> = {
  PENDING_REVIEW: 'Waiting for review',
  APPROVED: 'Approved',
  EDITED_AND_APPROVED: 'Edited and approved',
  REJECTED: 'Rejected',
  BLOCKED_GUARDRAIL: 'Blocked by a guardrail',
}

const TONE: Record<DraftStatus, StatusTone> = {
  PENDING_REVIEW: 'warning',
  APPROVED: 'success',
  EDITED_AND_APPROVED: 'success',
  REJECTED: 'neutral',
  BLOCKED_GUARDRAIL: 'danger',
}

export const DraftStatusBadge = ({ status }: { status: DraftStatus }) => (
  <StatusBadge tone={TONE[status]}>{STATUS_LABEL[status]}</StatusBadge>
)
