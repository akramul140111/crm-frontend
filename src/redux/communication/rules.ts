import type {
  BlockReason,
  ConsentChannel,
  ConsentEvent,
  ConsentRequest,
  Contact,
  CrmCommunicationData,
  DncEntry,
  EmailSuppression,
} from '@/mocks/communication/types'

/**
 * What is known about a contact's consent for one channel.
 * - `UNKNOWN`: nothing is recorded. It is never read as consent.
 * - `PENDING`: nothing valid is recorded, and an "ask permission" request is open.
 */
export type ConsentState = 'GRANTED' | 'REVOKED' | 'EXPIRED' | 'PENDING' | 'UNKNOWN'

type ConsentData = Pick<CrmCommunicationData, 'consentEvents' | 'consentRequests'>
type BlockData = ConsentData & Pick<CrmCommunicationData, 'contacts' | 'dncEntries' | 'suppressions'>

/** The most recent consent row for a contact and channel. The history is append-only, so the last row wins. */
export function latestConsent(
  events: readonly ConsentEvent[],
  contactId: string,
  channel: ConsentChannel,
): ConsentEvent | undefined {
  let latest: ConsentEvent | undefined
  for (const event of events) {
    if (event.contactId !== contactId || event.channel !== channel) continue
    if (!latest || Date.parse(event.at) >= Date.parse(latest.at)) latest = event
  }
  return latest
}

const openRequest = (
  requests: readonly ConsentRequest[],
  contactId: string,
  channel: ConsentChannel,
  now: number,
) =>
  requests.some(
    (r) =>
      r.contactId === contactId &&
      r.status === 'SENT' &&
      r.channelsRequested.includes(channel) &&
      Date.parse(r.expiresAt) > now,
  )

/** The consent state of one contact on one channel at `now`. A grant past its end date counts as expired. */
export function consentState(
  data: ConsentData,
  contactId: string,
  channel: ConsentChannel,
  now: number,
): ConsentState {
  const latest = latestConsent(data.consentEvents, contactId, channel)
  if (latest?.status === 'REVOKED') return 'REVOKED'
  if (latest?.status === 'GRANTED') {
    const lapsed = latest.validUntil !== null && Date.parse(latest.validUntil) <= now
    if (!lapsed) return 'GRANTED'
  }
  if (openRequest(data.consentRequests, contactId, channel, now)) return 'PENDING'
  return latest ? 'EXPIRED' : 'UNKNOWN'
}

const DNC_REASON = { FEDERAL: 'FEDERAL_DNC', STATE: 'STATE_DNC', INTERNAL: 'INTERNAL_DNC' } as const

export const activeDnc = (entries: readonly DncEntry[], contactId: string) =>
  entries.find((entry) => entry.contactId === contactId && entry.status === 'ACTIVE')

export const activeSuppression = (entries: readonly EmailSuppression[], contactId: string) =>
  entries.find((entry) => entry.contactId === contactId && entry.status === 'ACTIVE')

/**
 * Why a message or call to this contact on this channel must not go out, or null when nothing blocks it.
 * SMS, email and calls are checked on their own: consent for one is never read as consent for another.
 * A contact with no recorded consent is blocked, the same as one who opted out.
 */
export function blockReasonFor(
  data: BlockData,
  contactId: string,
  channel: 'SMS' | 'EMAIL' | 'CALL',
  now: number,
): BlockReason | null {
  const contact: Contact | undefined = data.contacts.find((c) => c.id === contactId)
  if (!contact) return 'NO_VALID_CONSENT'
  if (channel === 'EMAIL') {
    if (!contact.email) return 'NO_EMAIL_ADDRESS'
    if (activeSuppression(data.suppressions, contactId)) return 'EMAIL_SUPPRESSED'
  } else {
    const dnc = activeDnc(data.dncEntries, contactId)
    if (dnc) return DNC_REASON[dnc.listType]
  }
  return consentState(data, contactId, channel, now) === 'GRANTED' ? null : 'NO_VALID_CONSENT'
}
