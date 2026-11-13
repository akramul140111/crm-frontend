import type { CallLog, CrmCommunicationData, DeliveryLog } from '@/mocks/communication/types'

/** A single text holds 160 characters; a longer one is cut into parts of 153, because each part carries a header. */
export function smsSegments(text: string): number {
  const length = text.length
  if (length === 0) return 0
  return length <= 160 ? 1 : Math.ceil(length / 153)
}

/** Delivery states in which a text or email left the account, and so used credits or counted as sent. */
const LEFT = new Set<DeliveryLog['status']>(['SENT', 'DELIVERED'])

export interface SmsUsage {
  /** Texts that went out (sent or delivered). */
  sent: number
  /** Parts those texts were cut into. */
  segments: number
  /** One credit for each part, as in the documentation's SMS log. */
  credits: number
  /** Texts that did not go out: failed or blocked. */
  notSent: number
  /** Segments of the longest text, to show when a text costs more than one credit. */
  longest: number
}

/**
 * What the texts of the log used. The sample logs of each CRM do not carry segments or credits, so they are worked out from
 * the text itself: the whole message when the log knows it, otherwise the preview it kept.
 */
export function smsUsage(
  data: Pick<CrmCommunicationData, 'deliveryLogs' | 'messages'>,
  logs: readonly DeliveryLog[] = data.deliveryLogs,
): SmsUsage {
  const bodyOf = new Map(data.messages.map((m) => [m.id, m.body]))
  const texts = logs.filter((l) => l.channel === 'SMS')
  let segments = 0
  let sent = 0
  let longest = 0
  for (const log of texts) {
    if (!LEFT.has(log.status)) continue
    const n = smsSegments((log.messageId && bodyOf.get(log.messageId)) || log.preview)
    sent += 1
    segments += n
    longest = Math.max(longest, n)
  }
  return {
    sent,
    segments,
    credits: segments,
    notSent: texts.filter((l) => !LEFT.has(l.status) && l.status !== 'BOUNCED').length,
    longest,
  }
}

export interface EmailEngagement {
  /** Emails that arrived. */
  delivered: number
  opened: number
  clicked: number
  /** Share of delivered emails that were opened, 0 to 100. Null with nothing delivered. */
  openRate: number | null
  clickRate: number | null
  hardBounces: number
  softBounces: number
}

/** Opens, clicks and bounces of the emails of the log. */
export function emailEngagement(logs: readonly DeliveryLog[]): EmailEngagement {
  const emails = logs.filter((l) => l.channel === 'EMAIL')
  const delivered = emails.filter((l) => l.status === 'DELIVERED')
  const opened = delivered.filter((l) => l.opened).length
  const clicked = delivered.filter((l) => l.clicked).length
  return {
    delivered: delivered.length,
    opened,
    clicked,
    openRate: delivered.length === 0 ? null : (opened / delivered.length) * 100,
    clickRate: delivered.length === 0 ? null : (clicked / delivered.length) * 100,
    hardBounces: emails.filter((l) => l.bounceType === 'HARD').length,
    softBounces: emails.filter((l) => l.bounceType === 'SOFT').length,
  }
}

export interface CallUsage {
  /** Calls with talk time. A call is billed by the minute, rounded up. */
  billedMinutes: number
  recorded: number
  /** Recordings that had the recording notice played first. */
  disclosed: number
  /** Connected calls that were not recorded. */
  unrecordedConnected: number
}

/** What the calls cost in minutes and how many were recorded with the notice played. */
export function callUsage(calls: readonly CallLog[]): CallUsage {
  const recorded = calls.filter((c) => c.recording !== null)
  return {
    billedMinutes: calls.reduce(
      (sum, c) => sum + (c.durationSeconds > 0 ? Math.ceil(c.durationSeconds / 60) : 0),
      0,
    ),
    recorded: recorded.length,
    disclosed: recorded.filter((c) => c.recording?.disclosurePlayed).length,
    unrecordedConnected: calls.filter((c) => c.disposition === 'CONNECTED' && c.recording === null).length,
  }
}
