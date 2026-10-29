import { makeBadge, optionsOf } from '@/features/super-admin/admin-ops/helpers'
import { humanize } from '@/features/super-admin/communication/shared/format'
import { tenantName, userName } from '@/features/super-admin/platform-control/shared/lookups'
import { communicationNow } from '@/redux/communication/clock'
import type { EscalationStatus, TicketPriority, TicketRow, TicketStatus } from '@/mocks/admin-ops/support'

export const STATUS_LABEL: Record<TicketStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  WAITING_ON_CUSTOMER: 'Waiting on customer',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
}
export const TicketStatusBadge = makeBadge(STATUS_LABEL, {
  OPEN: 'info',
  IN_PROGRESS: 'info',
  WAITING_ON_CUSTOMER: 'warning',
  ESCALATED: 'danger',
  RESOLVED: 'success',
  CLOSED: 'neutral',
})
export const statusOptions = optionsOf(STATUS_LABEL)

export const PRIORITY_LABEL: Record<TicketPriority, string> = {
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  URGENT: 'Urgent',
}
export const PriorityBadge = makeBadge(PRIORITY_LABEL, {
  LOW: 'neutral',
  NORMAL: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
})
export const priorityOptions = optionsOf(PRIORITY_LABEL)

export const ESCALATION_STATUS_LABEL: Record<EscalationStatus, string> = {
  OPEN: 'Open',
  ACKNOWLEDGED: 'Acknowledged',
  RESOLVED: 'Resolved',
}
export const EscalationBadge = makeBadge(ESCALATION_STATUS_LABEL, {
  OPEN: 'danger',
  ACKNOWLEDGED: 'warning',
  RESOLVED: 'success',
})

export const categoryOptions = ['BUG', 'CONFIGURATION', 'HOW_TO', 'BILLING', 'INTEGRATION'].map((v) => ({
  value: v,
  label: humanize(v),
}))

export const isClosed = (s: TicketStatus) => s === 'RESOLVED' || s === 'CLOSED'
/** Whether a ticket is past its SLA time and not finished. The clock starts at the sample-data moment. */
export const isOverdue = (t: Pick<TicketRow, 'status' | 'slaDueAt'>) =>
  !isClosed(t.status) && Date.parse(t.slaDueAt) < communicationNow()

export const requesterName = (t: Pick<TicketRow, 'openedByUserId'>) => userName(t.openedByUserId)
export const tenantOf = (t: Pick<TicketRow, 'tenantId'>) => tenantName(t.tenantId)
