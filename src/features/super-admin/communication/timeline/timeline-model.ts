import { CONSENT_CHANNEL_LABEL } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { crmPath } from '@/features/super-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'
import type { CrmCommunicationData } from '@/mocks/communication/types'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'

export type TimelineKind =
  'SMS' | 'EMAIL' | 'CALL' | 'VOICEMAIL' | 'ASSIGNMENT' | 'STATUS_CHANGE' | 'NOTE' | 'FOLLOW_UP' | 'CONSENT'

export const TIMELINE_KIND_LABEL: Record<TimelineKind, string> = {
  SMS: 'Text message',
  EMAIL: 'Email',
  CALL: 'Call',
  VOICEMAIL: 'Voicemail',
  ASSIGNMENT: 'Assignment',
  STATUS_CHANGE: 'Status change',
  NOTE: 'Internal note',
  FOLLOW_UP: 'Follow-up',
  CONSENT: 'Consent change',
}

export interface TimelineEvent {
  id: string
  at: string
  contactId: string
  kind: TimelineKind
  title: string
  detail: string
  /** The staff member behind it, or null for the contact or the system. */
  byUserId: string | null
  /** The page that holds the related record. */
  href: string | null
  /** True for an event made in this browser tab. */
  simulated: boolean
}

const clip = (text: string, length = 140) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > length ? `${clean.slice(0, length - 3)}...` : clean
}

/**
 * Every event of one CRM's contacts in one list, newest first: texts, emails, voicemails, calls, assignments,
 * status changes, notes, follow-ups and consent changes. Each event links to the page that holds its record.
 * Only the given CRM's data is read, so the other CRM's events can never appear.
 */
export function buildTimeline(crm: CrmModule, data: CrmCommunicationData): TimelineEvent[] {
  const to = (slug: string, query = '') => `${crmPath(crm, `/super-admin/${slug}`)}${query}`
  const conversations = new Map(data.conversations.map((c) => [c.id, c]))
  const events: TimelineEvent[] = []

  for (const m of data.messages) {
    const c = conversations.get(m.conversationId)
    if (!c) continue
    const inbound = m.direction === 'INBOUND'
    const blocked = m.status === 'BLOCKED'
    const slug = c.channel === 'SMS' ? 'sms-inbox' : c.channel === 'EMAIL' ? 'email-inbox' : 'team-inbox'
    const kind: TimelineKind = c.channel === 'CALL' ? 'VOICEMAIL' : c.channel
    const what = c.channel === 'CALL' ? 'Voicemail or missed call' : c.channel === 'SMS' ? 'Text' : 'Email'
    events.push({
      id: m.id,
      at: m.at,
      contactId: c.contactId,
      kind,
      title: blocked
        ? `${what} blocked before sending`
        : inbound
          ? `${what} received`
          : m.simulated
            ? `${what} written (simulated)`
            : `${what} sent`,
      detail:
        blocked && m.blockReason
          ? BLOCK_REASON_LABEL[m.blockReason]
          : clip(m.subject ? `${m.subject}: ${m.body}` : m.body),
      byUserId: m.authorUserId,
      href: to(slug, `?conversation=${c.id}`),
      simulated: m.simulated,
    })
  }

  for (const call of data.calls) {
    events.push({
      id: call.id,
      at: call.startedAt,
      contactId: call.contactId,
      kind: 'CALL',
      title: `${call.direction === 'INBOUND' ? 'Inbound' : 'Outbound'} call: ${call.disposition === 'NOT_PLACED' ? 'not placed' : call.disposition.toLowerCase().replace('_', ' ')}`,
      detail: call.blockReason ? BLOCK_REASON_LABEL[call.blockReason] : (call.summary ?? 'No note'),
      byUserId: call.assigneeUserId,
      href: to('call-logs', `?call=${call.id}`),
      simulated: call.simulated,
    })
  }

  for (const e of data.consentEvents) {
    events.push({
      id: e.id,
      at: e.at,
      contactId: e.contactId,
      kind: 'CONSENT',
      title: `${CONSENT_CHANNEL_LABEL[e.channel]} consent ${e.status === 'GRANTED' ? 'granted' : e.status === 'REVOKED' ? 'withdrawn' : 'expired'}`,
      detail: e.note,
      byUserId: e.byUserId,
      href: to('consent-management', `?contact=${e.contactId}`),
      simulated: false,
    })
  }

  for (const a of data.activity) {
    // Follow-up changes come from the follow-up history below.
    if (a.kind === 'FOLLOW_UP') continue
    const conversation = a.ref?.type === 'conversation' ? conversations.get(a.ref.id) : undefined
    const slug = !conversation
      ? null
      : conversation.channel === 'SMS'
        ? 'sms-inbox'
        : conversation.channel === 'EMAIL'
          ? 'email-inbox'
          : 'team-inbox'
    events.push({
      id: a.id,
      at: a.at,
      contactId: a.contactId,
      kind: a.kind,
      title: TIMELINE_KIND_LABEL[a.kind],
      detail: a.text,
      byUserId: a.byUserId,
      href:
        slug && conversation
          ? to(slug, `?conversation=${conversation.id}`)
          : to('consent-management', `?contact=${a.contactId}`),
      simulated: false,
    })
  }

  for (const f of data.followUps) {
    f.history.forEach((h, index) => {
      events.push({
        id: `${f.id}_h${index}`,
        at: h.at,
        contactId: f.contactId,
        kind: 'FOLLOW_UP',
        title: `Follow-up: ${f.label}`,
        detail: h.text,
        byUserId: h.byUserId,
        href: to('post-closing-follow-up'),
        simulated: false,
      })
    })
    if (f.status === 'SCHEDULED') {
      events.push({
        id: `${f.id}_due`,
        at: `${f.dueOn}T09:00:00.000Z`,
        contactId: f.contactId,
        kind: 'FOLLOW_UP',
        title: `Follow-up due: ${f.label}`,
        detail: `Assigned to ${staffName(f.assigneeUserId)}`,
        byUserId: null,
        href: to('post-closing-follow-up'),
        simulated: false,
      })
    }
  }

  return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}
