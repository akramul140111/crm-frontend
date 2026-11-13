import type { ConsentRow } from '@/features/super-admin/communication/consent/consent-model'
import type { ConsentChannelSlug } from '@/features/team-admin/outreach/outreach-hrefs'
import type { ConsentChannel, ConsentEvent } from '@/mocks/communication/types'
import { latestConsent, type ConsentState } from '@/redux/communication/rules'

export interface ChannelPageInfo {
  slug: ConsentChannelSlug
  channel: ConsentChannel
  /** The card and page title. */
  title: string
  /** What the channel is, in a sentence. */
  description: string
  /** How a contact is reached on it, for the list. */
  via: 'phone' | 'email'
}

/**
 * The three consents the Consent & DNC page counts. Voicemail is the sample's Calls channel: permission to call a contact
 * and leave a voicemail. The sample keeps no separate voicemail consent, so the page says where the number comes from.
 */
export const CHANNEL_PAGES: Record<ConsentChannelSlug, ChannelPageInfo> = {
  sms: {
    slug: 'sms',
    channel: 'SMS',
    title: 'SMS consent',
    description: 'Contacts who agreed to receive text messages.',
    via: 'phone',
  },
  email: {
    slug: 'email',
    channel: 'EMAIL',
    title: 'Email consent',
    description: 'Contacts who agreed to receive email.',
    via: 'email',
  },
  voicemail: {
    slug: 'voicemail',
    channel: 'CALL',
    title: 'Voicemail consent',
    description:
      'Contacts who agreed to be called and to have a voicemail left. This is the consent for calls: the sample keeps no separate voicemail consent.',
    via: 'phone',
  },
}

/** The states in the order they are shown: what can be used first, then what cannot. */
export const CONSENT_STATES: readonly ConsentState[] = ['GRANTED', 'REVOKED', 'EXPIRED', 'PENDING', 'UNKNOWN']

export interface ChannelBreakdown {
  total: number
  counts: Record<ConsentState, number>
  /** Share of the contacts who granted, as a whole percent; null when there are no contacts. */
  grantedPct: number | null
}

/** How many contacts are in each consent state for one channel. */
export function channelBreakdown(rows: readonly ConsentRow[], channel: ConsentChannel): ChannelBreakdown {
  const counts: Record<ConsentState, number> = { GRANTED: 0, REVOKED: 0, EXPIRED: 0, PENDING: 0, UNKNOWN: 0 }
  for (const row of rows) counts[row.states[channel]] += 1
  return {
    total: rows.length,
    counts,
    grantedPct: rows.length === 0 ? null : Math.round((counts.GRANTED / rows.length) * 100),
  }
}

export interface ChannelListRow {
  row: ConsentRow
  state: ConsentState
  /** The last thing recorded for this contact on the channel, if anything ever was. */
  latest: ConsentEvent | null
  /** Why this contact cannot be reached on the channel whatever the consent says, or null. */
  blocked: string | null
}

/** One line for each contact for a channel: their state, the last record and any do-not-contact flag. */
export function channelRows(
  rows: readonly ConsentRow[],
  events: readonly ConsentEvent[],
  info: Pick<ChannelPageInfo, 'channel' | 'via'>,
): ChannelListRow[] {
  return rows.map((row) => ({
    row,
    state: row.states[info.channel],
    latest: latestConsent(events, row.contact.id, info.channel) ?? null,
    blocked:
      info.via === 'email'
        ? row.suppressed
          ? 'Email suppressed'
          : null
        : row.dnc
          ? 'On a do-not-call list'
          : null,
  }))
}
