import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { users } from '@/mocks/modules/users-roles-permissions'
import { messageRows, ticketRows } from '@/mocks/admin-ops/support'

export const TICKET_CATEGORIES = ['BUG', 'CONFIGURATION', 'HOW_TO', 'BILLING', 'INTEGRATION'] as const
export const TICKET_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]
export type TicketPriority = (typeof TICKET_PRIORITIES)[number]
export type TicketStatus =
  'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_CUSTOMER' | 'ESCALATED' | 'RESOLVED' | 'CLOSED'

/** The most a file can weigh: the platform's upload limit (documentation 1.3 upload rate limits, platform setting `uploads.maxFileSizeMb`). */
export const MAX_ATTACHMENT_KB = 25 * 1024
export const MAX_ATTACHMENTS = 3
export const MAX_BODY = 2000

export interface Attachment {
  name: string
  sizeKb: number
}

/** How long the platform has to answer, by the priority of a ticket, in hours. */
export const SLA_HOURS: Record<TicketPriority, number> = { URGENT: 4, HIGH: 8, NORMAL: 24, LOW: 72 }

export interface TicketRecord {
  id: string
  subject: string
  tenantId: string
  resellerId: string | null
  openedByUserId: string
  assignedToUserId: string | null
  category: string
  priority: TicketPriority
  status: TicketStatus
  /** Who is handling it: the organization's partner, or the platform. */
  escalationLevel: string
  openedAt: string
  firstResponseAt: string | null
  resolvedAt: string | null
  slaDueAt: string
  /** The time of the last message or change. */
  lastActivityAt: string
}

export interface MessageRecord {
  id: string
  ticketId: string
  tenantId: string
  authorUserId: string
  body: string
  /** A note for the support team only: the organization never sees it. */
  isInternal: boolean
  createdAt: string
  attachments: Attachment[]
  /** Whether someone from the organization has read it. */
  customerRead: boolean
}

export interface SupportState {
  tickets: TicketRecord[]
  messages: MessageRecord[]
}

const tenantOfUser = new Map(users.map((u) => [u.id, u.tenantId]))
const isOpenStatus = (s: string) => s !== 'RESOLVED' && s !== 'CLOSED'

export function makeInitialSupportState(): SupportState {
  const tickets: TicketRecord[] = ticketRows.map((t) => {
    const last = messageRows
      .filter((m) => m.ticketId === t.id)
      .reduce((max, m) => (m.createdAt > max ? m.createdAt : max), t.openedAt)
    return { ...t, lastActivityAt: t.resolvedAt && t.resolvedAt > last ? t.resolvedAt : last }
  })
  const messages: MessageRecord[] = messageRows.map((m) => {
    const ticket = ticketRows.find((t) => t.id === m.ticketId)
    const mine = messageRows.filter((x) => x.ticketId === m.ticketId && !x.isInternal)
    const lastOfThread =
      mine.length > 0 && mine.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)).id === m.id
    const fromOrganization = tenantOfUser.get(m.authorUserId) === ticket?.tenantId
    // A reply from support that is the newest on a ticket still being worked has not been read yet.
    const unread =
      !fromOrganization &&
      !m.isInternal &&
      lastOfThread &&
      ticket !== undefined &&
      isOpenStatus(ticket.status)
    return {
      id: m.id,
      ticketId: m.ticketId,
      tenantId: ticket?.tenantId ?? '',
      authorUserId: m.authorUserId,
      body: m.body,
      isInternal: m.isInternal,
      createdAt: m.createdAt,
      attachments: m.attachments.map((a) => ({ ...a })),
      customerRead: !unread,
    }
  })
  return { tickets, messages }
}

function nextNumbered(prefix: string, existing: readonly { id: string }[]): string {
  const highest = existing.reduce((max, item) => {
    if (!item.id.startsWith(`${prefix}_`)) return max
    const n = Number(item.id.slice(prefix.length + 1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}_${String(highest + 1).padStart(3, '0')}`
}

/** The id the next ticket will get. */
export const nextTicketId = (tickets: readonly { id: string }[]) => nextNumbered('support_ticket', tickets)

/** What is wrong with a list of attachments, or null. */
export function attachmentProblem(list: readonly Attachment[]): string | null {
  if (list.length > MAX_ATTACHMENTS) return `Attach up to ${MAX_ATTACHMENTS} files.`
  for (const a of list) {
    if (a.name.trim() === '' || a.name.length > 120) return 'A file needs a name of up to 120 characters.'
    if (!Number.isFinite(a.sizeKb) || a.sizeKb <= 0) return `${a.name} is empty.`
    if (a.sizeKb > MAX_ATTACHMENT_KB) return `${a.name} is bigger than 25 MB.`
  }
  return null
}

const addHours = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * 3_600_000).toISOString()

/**
 * The support tickets of every organization and the conversation on each (documentation 1.8 support and escalation access).
 * A Team Admin opens tickets, follows them and replies; the platform's staff answer, assign and resolve them, so none of that
 * is done here. A reply on a ticket waiting for the customer puts it back in the queue, and one on a resolved ticket reopens
 * it. Nothing is emailed or sent: a message stays in this tab for the session.
 */
export const supportSlice = createSlice({
  name: 'teamAdminSupport',
  initialState: makeInitialSupportState,
  reducers: {
    /** Opens a ticket with its first message. The platform has until the time its priority allows to answer. */
    ticketOpened: (
      state,
      a: PayloadAction<{
        tenantId: string
        resellerId: string | null
        byUserId: string
        at: string
        subject: string
        category: TicketCategory
        priority: TicketPriority
        body: string
        attachments: Attachment[]
      }>,
    ) => {
      const p = a.payload
      const subject = p.subject.trim()
      const body = p.body.trim()
      if (subject.length < 5 || subject.length > 120) return
      if (body.length < 10 || body.length > MAX_BODY) return
      if (!TICKET_CATEGORIES.includes(p.category) || !TICKET_PRIORITIES.includes(p.priority)) return
      if (attachmentProblem(p.attachments)) return
      // The same question is not asked twice while the first is still open.
      if (
        state.tickets.some(
          (t) =>
            t.tenantId === p.tenantId &&
            isOpenStatus(t.status) &&
            t.subject.trim().toLowerCase() === subject.toLowerCase(),
        )
      ) {
        return
      }
      const id = nextNumbered('support_ticket', state.tickets)
      state.tickets.push({
        id,
        subject,
        tenantId: p.tenantId,
        resellerId: p.resellerId,
        openedByUserId: p.byUserId,
        assignedToUserId: null,
        category: p.category,
        priority: p.priority,
        status: 'OPEN',
        escalationLevel: p.resellerId ? 'RESELLER' : 'PLATFORM',
        openedAt: p.at,
        firstResponseAt: null,
        resolvedAt: null,
        slaDueAt: addHours(p.at, SLA_HOURS[p.priority]),
        lastActivityAt: p.at,
      })
      state.messages.push({
        id: nextNumbered('ticket_message', state.messages),
        ticketId: id,
        tenantId: p.tenantId,
        authorUserId: p.byUserId,
        body,
        isInternal: false,
        createdAt: p.at,
        attachments: p.attachments.map((x) => ({ name: x.name.trim(), sizeKb: x.sizeKb })),
        customerRead: true,
      })
    },
    /** Adds a reply to a ticket of the organization. A closed ticket takes none. */
    messageSent: (
      state,
      a: PayloadAction<{
        ticketId: string
        tenantId: string
        byUserId: string
        at: string
        body: string
        attachments: Attachment[]
      }>,
    ) => {
      const p = a.payload
      const ticket = state.tickets.find((t) => t.id === p.ticketId && t.tenantId === p.tenantId)
      const body = p.body.trim()
      if (!ticket || ticket.status === 'CLOSED') return
      if (body.length < 1 || body.length > MAX_BODY || attachmentProblem(p.attachments)) return
      state.messages.push({
        id: nextNumbered('ticket_message', state.messages),
        ticketId: ticket.id,
        tenantId: ticket.tenantId,
        authorUserId: p.byUserId,
        body,
        isInternal: false,
        createdAt: p.at,
        attachments: p.attachments.map((x) => ({ name: x.name.trim(), sizeKb: x.sizeKb })),
        customerRead: true,
      })
      // Everything support wrote so far has been seen by the person replying.
      for (const m of state.messages) if (m.ticketId === ticket.id) m.customerRead = true
      if (ticket.status === 'WAITING_ON_CUSTOMER' || ticket.status === 'RESOLVED') {
        ticket.status = ticket.assignedToUserId ? 'IN_PROGRESS' : 'OPEN'
        ticket.resolvedAt = null
      }
      ticket.lastActivityAt = p.at
    },
    /** Marks what support wrote on a ticket as read. */
    threadRead: (state, a: PayloadAction<{ ticketId: string; tenantId: string }>) => {
      for (const m of state.messages) {
        if (
          m.ticketId === a.payload.ticketId &&
          m.tenantId === a.payload.tenantId &&
          !m.isInternal &&
          !m.customerRead
        ) {
          m.customerRead = true
        }
      }
    },
  },
})

export const { ticketOpened, messageSent, threadRead } = supportSlice.actions
export const supportReducer = supportSlice.reducer

type WithSupport = { teamAdminSupport: SupportState }
export const selectSupportState = (state: WithSupport) => state.teamAdminSupport
