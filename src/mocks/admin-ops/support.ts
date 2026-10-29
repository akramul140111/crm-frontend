import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { supportTicketMessages, supportTickets } from '@/mocks/modules/notifications-support'

export type TicketStatus =
  'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_CUSTOMER' | 'ESCALATED' | 'RESOLVED' | 'CLOSED'
export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
export type EscalationLevel = 'TENANT' | 'RESELLER' | 'PLATFORM'

export interface TicketRow {
  id: string
  subject: string
  tenantId: string
  resellerId: string | null
  openedByUserId: string
  assignedToUserId: string | null
  category: string
  priority: TicketPriority
  status: TicketStatus
  escalationLevel: EscalationLevel
  openedAt: string
  firstResponseAt: string | null
  resolvedAt: string | null
  slaDueAt: string
}

const generated: TicketRow[] = supportTickets.map((t) => ({
  id: t.id,
  subject: t.subject,
  tenantId: t.tenantId,
  resellerId: t.resellerId ?? null,
  openedByUserId: t.openedByUserId,
  assignedToUserId: t.assignedToUserId ?? null,
  category: t.category,
  priority: t.priority as TicketPriority,
  status: t.status as TicketStatus,
  escalationLevel: t.escalationLevel as EscalationLevel,
  openedAt: t.openedAt,
  firstResponseAt: t.firstResponseAt ?? null,
  resolvedAt: t.resolvedAt ?? null,
  slaDueAt: t.slaDueAt,
}))

const extra = (
  n: number,
  subject: string,
  tenantId: string,
  by: string,
  category: string,
  priority: TicketPriority,
  status: TicketStatus,
  level: EscalationLevel,
  opened: string,
  first: string | null,
  resolved: string | null,
  sla: string,
  assignee: string | null = 'user_007',
): TicketRow => ({
  id: `support_ticket_${String(n).padStart(3, '0')}`,
  subject,
  tenantId,
  resellerId: null,
  openedByUserId: by,
  assignedToUserId: assignee,
  category,
  priority,
  status,
  escalationLevel: level,
  openedAt: opened,
  firstResponseAt: first,
  resolvedAt: resolved,
  slaDueAt: sla,
})

export const ticketRows: readonly TicketRow[] = [
  ...generated,
  extra(
    9,
    'How do I add a second pipeline for refinance loans?',
    'tenant_003',
    'user_035',
    'HOW_TO',
    'NORMAL',
    'IN_PROGRESS',
    'TENANT',
    '2026-10-17T14:00:00Z',
    '2026-10-17T15:10:00Z',
    null,
    '2026-10-19T14:00:00Z',
  ),
  extra(
    10,
    'Facebook Ads connection shows an expired token',
    'tenant_001',
    'user_015',
    'INTEGRATION',
    'HIGH',
    'OPEN',
    'TENANT',
    '2026-10-18T09:30:00Z',
    null,
    null,
    '2026-10-18T17:30:00Z',
  ),
  extra(
    11,
    'Open house sign-in export misses a column',
    'tenant_005',
    'user_051',
    'BUG',
    'NORMAL',
    'WAITING_ON_CUSTOMER',
    'TENANT',
    '2026-10-15T13:00:00Z',
    '2026-10-15T13:40:00Z',
    null,
    '2026-10-17T13:00:00Z',
  ),
  extra(
    12,
    'Change the default call window',
    'tenant_006',
    'user_061',
    'CONFIGURATION',
    'LOW',
    'RESOLVED',
    'TENANT',
    '2026-10-12T10:00:00Z',
    '2026-10-12T11:00:00Z',
    '2026-10-13T09:00:00Z',
    '2026-10-15T10:00:00Z',
  ),
  extra(
    13,
    'Invoice shows two seats we removed',
    'tenant_004',
    'user_043',
    'BILLING',
    'HIGH',
    'ESCALATED',
    'PLATFORM',
    '2026-10-16T08:00:00Z',
    '2026-10-16T08:50:00Z',
    null,
    '2026-10-16T16:00:00Z',
    'user_002',
  ),
  extra(
    14,
    'Listing photos fail to upload on mobile',
    'tenant_002',
    'user_023',
    'BUG',
    'URGENT',
    'OPEN',
    'PLATFORM',
    '2026-10-19T11:00:00Z',
    null,
    null,
    '2026-10-19T15:00:00Z',
    null,
  ),
]

// ---- messages --------------------------------------------------------------------------------------------------

export interface TicketMessageRow {
  id: string
  ticketId: string
  authorUserId: string
  body: string
  isInternal: boolean
  createdAt: string
  /** Whether a member of staff has read it. A customer message nobody has read stays unread. */
  read: boolean
  attachments: { name: string; sizeKb: number }[]
  /** Only for a reply written here: it is local and nothing was sent. */
  simulated: boolean
}

const ATTACHMENTS: Record<string, { name: string; sizeKb: number }[]> = {
  ticket_message_001: [{ name: 'checklist-repro.png', sizeKb: 184 }],
  ticket_message_ext_10a: [{ name: 'ads-connection-error.png', sizeKb: 96 }],
  ticket_message_ext_14a: [
    { name: 'mobile-upload.mp4', sizeKb: 2310 },
    { name: 'console-log.txt', sizeKb: 12 },
  ],
}

const msg = (
  id: string,
  ticketId: string,
  authorUserId: string,
  body: string,
  createdAt: string,
  isInternal = false,
  read = true,
): TicketMessageRow => ({
  id,
  ticketId,
  authorUserId,
  body,
  isInternal,
  createdAt,
  read,
  attachments: ATTACHMENTS[id] ?? [],
  simulated: false,
})

const UNREAD_TICKETS = new Set(['support_ticket_006', 'support_ticket_008'])

export const messageRows: readonly TicketMessageRow[] = [
  ...supportTicketMessages.map((m) => {
    const ticket = ticketRows.find((t) => t.id === m.ticketId)
    const lastOfTicket = !supportTicketMessages.some(
      (x) => x.ticketId === m.ticketId && x.createdAt > m.createdAt,
    )
    const fromCustomer = ticket !== undefined && m.authorUserId === ticket.openedByUserId
    return msg(
      m.id,
      m.ticketId,
      m.authorUserId,
      m.body,
      m.createdAt,
      m.isInternal,
      !(UNREAD_TICKETS.has(m.ticketId) && lastOfTicket && fromCustomer),
    )
  }),
  msg(
    'ticket_message_ext_09a',
    'support_ticket_009',
    'user_035',
    'We would like a separate pipeline for refinance loans with its own stages. Can the Purchase pipeline be copied?',
    '2026-10-17T14:00:00Z',
  ),
  msg(
    'ticket_message_ext_09b',
    'support_ticket_009',
    'user_007',
    'Yes. Open Pipelines, choose Purchase and use Duplicate, then rename the stages. I can walk you through it on a call.',
    '2026-10-17T15:10:00Z',
  ),
  msg(
    'ticket_message_ext_10a',
    'support_ticket_010',
    'user_015',
    'The Facebook Ads card says the token expired and leads stopped arriving yesterday.',
    '2026-10-18T09:30:00Z',
    false,
    false,
  ),
  msg(
    'ticket_message_ext_11a',
    'support_ticket_011',
    'user_051',
    'The open house export has no consent column.',
    '2026-10-15T13:00:00Z',
  ),
  msg(
    'ticket_message_ext_11b',
    'support_ticket_011',
    'user_007',
    'Thanks. Which export did you use, and could you send the file name?',
    '2026-10-15T13:40:00Z',
  ),
  msg(
    'ticket_message_ext_12a',
    'support_ticket_012',
    'user_061',
    'Please move our default calling window to start at 9:00.',
    '2026-10-12T10:00:00Z',
  ),
  msg(
    'ticket_message_ext_12b',
    'support_ticket_012',
    'user_007',
    'Done. The tenant default now starts at 9:00 local time.',
    '2026-10-13T09:00:00Z',
  ),
  msg(
    'ticket_message_ext_13a',
    'support_ticket_013',
    'user_043',
    'Our invoice still bills two seats we removed last month.',
    '2026-10-16T08:00:00Z',
  ),
  msg(
    'ticket_message_ext_13b',
    'support_ticket_013',
    'user_002',
    'Escalating to billing operations to correct the seat count. Internal note: check the proration.',
    '2026-10-16T08:50:00Z',
    true,
  ),
  msg(
    'ticket_message_ext_14a',
    'support_ticket_014',
    'user_023',
    'Photos fail on iOS only. Video and log attached.',
    '2026-10-19T11:00:00Z',
    false,
    false,
  ),
]

// ---- escalations -----------------------------------------------------------------------------------------------

export type EscalationStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'

export interface EscalationRow {
  id: string
  ticketId: string
  reason: string
  severity: TicketPriority
  status: EscalationStatus
  level: EscalationLevel
  assigneeUserId: string | null
  escalatedAt: string
  slaDueAt: string
  history: { at: string; text: string }[]
}

const REASON: Record<string, string> = {
  BUG: 'Customer-impacting defect needs engineering',
  BILLING: 'Billing correction needs finance operations',
  INTEGRATION: 'Provider connection needs platform support',
  CONFIGURATION: 'Tenant configuration needs the platform team',
  HOW_TO: 'Question needs a specialist',
}

const ESCALATED_TICKETS = [
  'support_ticket_001',
  'support_ticket_002',
  'support_ticket_003',
  'support_ticket_006',
  'support_ticket_007',
  'support_ticket_008',
  'support_ticket_013',
  'support_ticket_014',
]

export const escalationRows: readonly EscalationRow[] = ESCALATED_TICKETS.map((id, i): EscalationRow => {
  const t = ticketRows.find((x) => x.id === id)!
  const at = t.firstResponseAt ?? t.openedAt
  const done = t.status === 'RESOLVED' || t.status === 'CLOSED'
  const status: EscalationStatus = done ? 'RESOLVED' : t.firstResponseAt ? 'ACKNOWLEDGED' : 'OPEN'
  return {
    id: `support_escalation_${String(i + 1).padStart(3, '0')}`,
    ticketId: id,
    reason: REASON[t.category] ?? 'Needs the next support level',
    severity: t.priority,
    status,
    level: t.escalationLevel === 'TENANT' ? 'RESELLER' : t.escalationLevel,
    assigneeUserId: t.assignedToUserId,
    escalatedAt: at,
    slaDueAt: t.slaDueAt,
    history: [
      { at: t.openedAt, text: `Ticket opened by ${userName(t.openedByUserId)}` },
      { at, text: `Escalated to ${t.escalationLevel === 'RESELLER' ? 'the reseller' : 'the platform team'}` },
      ...(done && t.resolvedAt ? [{ at: t.resolvedAt, text: 'Resolved' }] : []),
    ],
  }
})

/** Hours between two times, for the SLA a ticket was given. */
export const slaHours = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 3_600_000)

/** The support staff a ticket or escalation can be assigned to. */
export const SUPPORT_STAFF = [
  { value: 'user_007', label: 'Kenji Morales' },
  { value: 'user_002', label: 'Marcus Osei' },
  { value: 'user_001', label: 'Avery Lindqvist' },
]
