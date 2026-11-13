import { z } from 'zod'
import type { StatusTone } from '@/components/admin/status-badge'
import {
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_KB,
  MAX_BODY,
  SLA_HOURS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type Attachment,
  type MessageRecord,
  type TicketPriority,
  type TicketRecord,
} from '@/redux/team-admin/support-slice'

export const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  WAITING_ON_CUSTOMER: 'Waiting on you',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
}
export const STATUS_TONE: Record<string, StatusTone> = {
  OPEN: 'info',
  IN_PROGRESS: 'info',
  WAITING_ON_CUSTOMER: 'warning',
  ESCALATED: 'danger',
  RESOLVED: 'success',
  CLOSED: 'neutral',
}
export const PRIORITY_LABEL: Record<string, string> = {
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  URGENT: 'Urgent',
}
export const PRIORITY_TONE: Record<string, StatusTone> = {
  LOW: 'neutral',
  NORMAL: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
}
export const CATEGORY_LABEL: Record<string, string> = {
  BUG: 'Something is broken',
  CONFIGURATION: 'Set-up or configuration',
  HOW_TO: 'A how-to question',
  BILLING: 'Billing',
  INTEGRATION: 'An integration',
}
export const PRIORITY_HELP: Record<TicketPriority, string> = {
  LOW: 'A question that can wait.',
  NORMAL: 'Something to fix, but work goes on.',
  HIGH: 'It slows the team down.',
  URGENT: 'Work has stopped.',
}

export const isClosedStatus = (s: string) => s === 'RESOLVED' || s === 'CLOSED'

/** Who is handling a ticket, from its escalation level. */
export function handlerLabel(level: string, partnerName: string | null): string {
  if (level === 'RESELLER') return partnerName ?? 'Your partner'
  if (level === 'TENANT') return 'Your organization'
  return 'Platform support'
}

// --- Time ------------------------------------------------------------------------------------------------------------

/** "45 min", "6 h", "3 days": the biggest unit that fits, rounded. */
export function durationText(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h`
  return `${Math.round(hours / 24)} days`
}

export type SlaKind = 'MET' | 'MISSED' | 'OVERDUE' | 'DUE_SOON' | 'ON_TRACK'
export interface SlaState {
  kind: SlaKind
  text: string
  tone: StatusTone
}

/**
 * Where a ticket stands against the time the platform has to answer it. A finished ticket met it when it was resolved by
 * the due time; an open one is overdue after it, due soon in the last quarter of the window (or the last two hours), and
 * on track before that.
 */
export function slaState(
  t: Pick<TicketRecord, 'status' | 'openedAt' | 'slaDueAt' | 'resolvedAt'>,
  nowMs: number,
): SlaState {
  const due = Date.parse(t.slaDueAt)
  if (isClosedStatus(t.status)) {
    const done = t.resolvedAt ? Date.parse(t.resolvedAt) : due
    return done <= due
      ? { kind: 'MET', text: 'Answered in time', tone: 'success' }
      : { kind: 'MISSED', text: `Resolved ${durationText(done - due)} late`, tone: 'warning' }
  }
  if (nowMs > due) return { kind: 'OVERDUE', text: `Overdue by ${durationText(nowMs - due)}`, tone: 'danger' }
  const window = due - Date.parse(t.openedAt)
  const left = due - nowMs
  const soon = left <= Math.max(window * 0.25, 2 * 3_600_000)
  return {
    kind: soon ? 'DUE_SOON' : 'ON_TRACK',
    text: `Due in ${durationText(left)}`,
    tone: soon ? 'warning' : 'success',
  }
}

/** Minutes from opening to the first answer, or null when there has been none. */
export const firstResponseMinutes = (t: Pick<TicketRecord, 'openedAt' | 'firstResponseAt'>) =>
  t.firstResponseAt
    ? Math.max(0, Math.round((Date.parse(t.firstResponseAt) - Date.parse(t.openedAt)) / 60_000))
    : null

/** The average first answer over the tickets that have one, in minutes, or null when none has. */
export function averageFirstResponse(
  tickets: readonly Pick<TicketRecord, 'openedAt' | 'firstResponseAt'>[],
): number | null {
  const times = tickets.map(firstResponseMinutes).filter((m): m is number => m !== null)
  return times.length === 0 ? null : Math.round(times.reduce((n, m) => n + m, 0) / times.length)
}

export const minutesText = (m: number | null) => (m === null ? 'None yet' : durationText(m * 60_000))

// --- Messages and threads --------------------------------------------------------------------------------------------

/** The messages of a ticket the organization may see, oldest first: a note for support only is left out. */
export const visibleMessages = (messages: readonly MessageRecord[], ticketId: string) =>
  messages
    .filter((m) => m.ticketId === ticketId && !m.isInternal)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id))

export interface Thread {
  ticket: TicketRecord
  messages: MessageRecord[]
  last: MessageRecord | undefined
  /** What support wrote that nobody from the organization has read. */
  unread: number
}

/** A thread for each ticket, the one with the newest activity first. */
export function threadsOf(tickets: readonly TicketRecord[], messages: readonly MessageRecord[]): Thread[] {
  return tickets
    .map((ticket) => {
      const list = visibleMessages(messages, ticket.id)
      return { ticket, messages: list, last: list.at(-1), unread: list.filter((m) => !m.customerRead).length }
    })
    .sort(
      (a, b) =>
        Date.parse(b.ticket.lastActivityAt) - Date.parse(a.ticket.lastActivityAt) ||
        b.ticket.id.localeCompare(a.ticket.id),
    )
}

/** A message cut to a line for a list. */
export function snippet(text: string, max = 90): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

// --- Forms -----------------------------------------------------------------------------------------------------------

export const ticketSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(5, 'Give the ticket a subject of at least 5 characters.')
    .max(120, 'The subject can have up to 120 characters.'),
  category: z.enum(TICKET_CATEGORIES, { message: 'Choose what it is about.' }),
  priority: z.enum(TICKET_PRIORITIES, { message: 'Choose how urgent it is.' }),
  body: z
    .string()
    .trim()
    .min(10, 'Describe the problem in at least 10 characters.')
    .max(MAX_BODY, `Up to ${MAX_BODY} characters.`),
})
export type TicketForm = z.input<typeof ticketSchema>

export const replySchema = z.object({
  body: z.string().trim().min(1, 'Write a message.').max(MAX_BODY, `Up to ${MAX_BODY} characters.`),
})

/** The first error of each field, or an empty object. */
export function formErrors(schema: z.ZodType, value: unknown): Record<string, string> {
  const result = schema.safeParse(value)
  if (result.success) return {}
  const out: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!out[key]) out[key] = issue.message
  }
  return out
}

export const formatSize = (kb: number) =>
  kb >= 1024 ? `${Math.round((kb / 1024) * 10) / 10} MB` : `${Math.max(1, Math.round(kb))} KB`

/** What a file chosen on this page is kept as: its name and size. The content is not kept or sent. */
export const toAttachment = (file: { name: string; size: number }): Attachment => ({
  name: file.name,
  sizeKb: Math.max(1, Math.round(file.size / 1024)),
})

/** Adds files to those already chosen, leaving out one chosen twice, and says what was refused. */
export function addAttachments(current: readonly Attachment[], incoming: readonly Attachment[]) {
  const next = [...current]
  const refused: string[] = []
  for (const a of incoming) {
    if (next.some((x) => x.name === a.name && x.sizeKb === a.sizeKb)) continue
    if (a.sizeKb > MAX_ATTACHMENT_KB) refused.push(`${a.name} is bigger than 25 MB.`)
    else if (next.length >= MAX_ATTACHMENTS) refused.push(`Only ${MAX_ATTACHMENTS} files can be attached.`)
    else next.push(a)
  }
  return { list: next, refused: [...new Set(refused)] }
}

export const slaHoursText = (p: TicketPriority) => `${SLA_HOURS[p]} hours`
