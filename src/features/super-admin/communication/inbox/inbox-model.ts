import type {
  Contact,
  Conversation,
  ConversationChannel,
  CrmCommunicationData,
  Message,
} from '@/mocks/communication/types'
import { staffName } from '@/features/super-admin/communication/shared/staff'

export interface ConversationRow {
  conversation: Conversation
  contact: Contact
  messages: Message[]
  last: Message | undefined
  /** Time of the last message, or 0 when there is none. */
  lastAt: number
}

export const UNASSIGNED = 'UNASSIGNED'

/** The first words of the last message, for the list. */
export function previewOf(row: ConversationRow): string {
  if (!row.last) return 'No messages yet'
  const text =
    row.conversation.channel === 'EMAIL' ? (row.conversation.subject ?? row.last.body) : row.last.body
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 90 ? `${clean.slice(0, 87)}...` : clean
}

/**
 * The conversations of one CRM that a page shows, each with its contact and messages. A page asks for some
 * channels, and the team inbox asks only for conversations that sit in a shared inbox. A conversation whose
 * contact is not in this CRM's data is left out, so nothing from another CRM can appear.
 */
export function buildRows(
  data: Pick<CrmCommunicationData, 'contacts' | 'conversations' | 'messages'>,
  channels: readonly ConversationChannel[],
  teamOnly: boolean,
): ConversationRow[] {
  const contacts = new Map(data.contacts.map((c) => [c.id, c]))
  const byConversation = new Map<string, Message[]>()
  for (const m of data.messages) {
    const list = byConversation.get(m.conversationId)
    if (list) list.push(m)
    else byConversation.set(m.conversationId, [m])
  }
  const rows: ConversationRow[] = []
  for (const conversation of data.conversations) {
    if (!channels.includes(conversation.channel)) continue
    if (teamOnly && conversation.inboxId === null) continue
    const contact = contacts.get(conversation.contactId)
    if (!contact) continue
    const messages = (byConversation.get(conversation.id) ?? []).sort(
      (a, b) => Date.parse(a.at) - Date.parse(b.at),
    )
    const last = messages.at(-1)
    rows.push({ conversation, contact, messages, last, lastAt: last ? Date.parse(last.at) : 0 })
  }
  return rows
}

/** Everything the search box looks at: the contact, the subject, the messages and the assignee. */
export function searchTextOf(row: ConversationRow): string {
  return [
    row.contact.fullName,
    row.contact.email,
    row.contact.phone,
    row.conversation.subject ?? '',
    staffName(row.conversation.assigneeUserId),
    ...row.messages.map((m) => m.body),
  ].join(' ')
}

export const isUnreadRow = (row: ConversationRow) => row.conversation.unread

/** How many conversations are waiting for a first reply or an owner: unread, or open with nobody assigned. */
export function needsAttention(rows: readonly ConversationRow[]): number {
  return rows.filter(
    (r) =>
      r.conversation.status !== 'ARCHIVED' &&
      r.conversation.status !== 'RESOLVED' &&
      (r.conversation.unread || r.conversation.assigneeUserId === null),
  ).length
}
