import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'
import type {
  ConsentChannel,
  ConsentEvent,
  ConsentSource,
  Contact,
  Conversation,
  ConversationChannel,
  ConversationStatus,
  DeliveryLog,
  InternalNote,
  Message,
  MessageStatus,
  BlockReason,
} from '@/mocks/communication/types'

export const NOW = Date.parse(MOCK_SNAPSHOT_TIMESTAMP)

/** An ISO time `days`, `hours` and `minutes` before the snapshot time. */
export const ago = (days: number, hours = 0, minutes = 0) =>
  new Date(NOW - ((days * 24 + hours) * 60 + minutes) * 60_000).toISOString()

/** A date (no time) `days` from the snapshot day; negative is in the past. */
export const dayOffset = (days: number) => new Date(NOW + days * 86_400_000).toISOString().slice(0, 10)

/** One message of a seeded conversation. `at` is [days, hours, minutes] before the snapshot. */
export interface MessageSeed {
  dir: 'in' | 'out'
  body: string
  at: readonly [days: number, hours?: number, minutes?: number]
  by?: string
  subject?: string
  status?: MessageStatus
  block?: BlockReason
}

export interface ThreadSeed {
  id: string
  contact: string
  channel: ConversationChannel
  subject?: string
  assignee: string | null
  status: ConversationStatus
  unread?: boolean
  inbox?: string
  notes?: { by: string; body: string; at: readonly [number, number?, number?] }[]
  messages: readonly MessageSeed[]
}

const atOf = (at: MessageSeed['at']) => ago(at[0], at[1] ?? 0, at[2] ?? 0)

/** Conversations and their messages from compact seeds. Message ids are `<conversation id>_m<n>`, oldest first. */
export function buildThreads(crm: CrmModule, seeds: readonly ThreadSeed[]) {
  const conversations: Conversation[] = []
  const messages: Message[] = []
  for (const seed of seeds) {
    const notes: InternalNote[] = (seed.notes ?? []).map((note, index) => ({
      id: `${seed.id}_n${index + 1}`,
      authorUserId: note.by,
      body: note.body,
      at: atOf(note.at),
    }))
    conversations.push({
      id: seed.id,
      crm,
      channel: seed.channel,
      contactId: seed.contact,
      subject: seed.subject ?? null,
      assigneeUserId: seed.assignee,
      status: seed.status,
      unread: seed.unread ?? false,
      inboxId: seed.inbox ?? null,
      notes,
    })
    const ordered = [...seed.messages].sort((a, b) => Date.parse(atOf(a.at)) - Date.parse(atOf(b.at)))
    ordered.forEach((m, index) => {
      messages.push({
        id: `${seed.id}_m${index + 1}`,
        conversationId: seed.id,
        direction: m.dir === 'in' ? 'INBOUND' : 'OUTBOUND',
        subject: m.subject ?? (seed.channel === 'EMAIL' ? (seed.subject ?? null) : null),
        body: m.body,
        at: atOf(m.at),
        authorUserId: m.dir === 'out' ? (m.by ?? seed.assignee) : null,
        status: m.status ?? (m.dir === 'in' ? 'RECEIVED' : 'DELIVERED'),
        blockReason: m.block ?? null,
        simulated: false,
      })
    })
  }
  return { conversations, messages }
}

/** What consent a contact has on each channel, in the seed: granted, revoked, expired, or nothing recorded. */
export type ConsentCode = 'G' | 'R' | 'E' | '-'

export interface ConsentPlan {
  contact: string
  sms: ConsentCode
  email: ConsentCode
  call: ConsentCode
  rec: ConsentCode
  /** Days before the snapshot that consent was captured. Default 90. */
  daysAgo?: number
  source?: ConsentSource
  /** Days before the snapshot that a revoked consent was revoked. Default 20. */
  revokedDaysAgo?: number
}

const CHANNEL_KEY: Record<ConsentChannel, 'sms' | 'email' | 'call' | 'rec'> = {
  SMS: 'sms',
  EMAIL: 'email',
  CALL: 'call',
  RECORDING: 'rec',
}

/** The consent history for a list of plans. Revoking or expiring adds a row after the grant, as in the real vault. */
export function buildConsent(crm: CrmModule, prefix: string, plans: readonly ConsentPlan[]): ConsentEvent[] {
  const events: ConsentEvent[] = []
  let n = 0
  const next = () => `${prefix}_cs_${String(++n).padStart(3, '0')}`
  for (const plan of plans) {
    for (const channel of Object.keys(CHANNEL_KEY) as ConsentChannel[]) {
      const code = plan[CHANNEL_KEY[channel]]
      if (code === '-') continue
      const capturedDays = code === 'E' ? 420 : (plan.daysAgo ?? 90)
      const source = plan.source ?? 'CONSENT_PAGE'
      const base = {
        crm,
        contactId: plan.contact,
        channel,
        byUserId: null,
        disclosureVersion: 'v2026.1',
      }
      events.push({
        ...base,
        id: next(),
        status: 'GRANTED',
        at: ago(capturedDays),
        source,
        validUntil: ago(capturedDays - 365),
        note: `Captured through ${source.toLowerCase().replace(/_/g, ' ')}.`,
      })
      if (code === 'R') {
        const sms = channel === 'SMS'
        events.push({
          ...base,
          id: next(),
          status: 'REVOKED',
          at: ago(plan.revokedDaysAgo ?? 20),
          source: sms ? 'SMS_KEYWORD' : 'CONSENT_PAGE',
          validUntil: null,
          note: sms ? 'Contact replied STOP.' : 'Contact withdrew consent.',
        })
      }
      if (code === 'E') {
        events.push({
          ...base,
          id: next(),
          status: 'EXPIRED',
          at: ago(55),
          source: 'SYSTEM_EXPIRY',
          validUntil: null,
          disclosureVersion: null,
          note: 'The 12-month consent period ended.',
        })
      }
    }
  }
  return events
}

const hash = (text: string) => [...text].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7)

/** Delivery log rows for the outbound texts and emails of the seeded conversations. All are mock events. */
export function logsFromMessages(
  crm: CrmModule,
  conversations: readonly Conversation[],
  messages: readonly Message[],
  contacts: readonly Contact[],
): DeliveryLog[] {
  const logs: DeliveryLog[] = []
  for (const message of messages) {
    if (message.direction !== 'OUTBOUND') continue
    const conversation = conversations.find((c) => c.id === message.conversationId)
    if (!conversation || conversation.channel === 'CALL') continue
    const contact = contacts.find((c) => c.id === conversation.contactId)
    if (!contact) continue
    const email = conversation.channel === 'EMAIL'
    const seed = hash(message.id)
    const bounced = message.status === 'BOUNCED'
    const delivered = message.status === 'DELIVERED'
    logs.push({
      id: `${message.id.replace(/_m\d+$/, '')}_dl${message.id.split('_m')[1]}`,
      crm,
      channel: conversation.channel,
      contactId: contact.id,
      recipient: email ? contact.email : contact.phone,
      preview: email ? (message.subject ?? 'No subject') : message.body.slice(0, 80),
      provider: email ? 'MOCK_EMAIL_PROVIDER' : null,
      status: message.status === 'RECEIVED' ? 'SENT' : (message.status as DeliveryLog['status']),
      failureReason:
        message.status === 'FAILED'
          ? 'Mock carrier rejected the message'
          : bounced
            ? 'Mock hard bounce: mailbox does not exist'
            : message.blockReason
              ? BLOCK_REASON_LABEL[message.blockReason]
              : null,
      at: message.at,
      opened: email && delivered && seed % 3 !== 0,
      clicked: email && delivered && seed % 5 === 0,
      bounceType: bounced ? 'HARD' : null,
      origin: 'SEED',
      messageId: message.id,
      source: 'CONVERSATION',
    })
  }
  return logs
}
