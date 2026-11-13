import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'
import type { ConsentChannel } from '@/mocks/communication/types'

/** A campaign's own page, `/team-admin/<crm>/campaigns/<id>`. */
export const campaignHref = (crm: CrmModule, campaignId: string) =>
  crmPath(crm, `/team-admin/campaigns/${campaignId}`)

/**
 * The three channels the Consent & DNC page counts, as they are written in the address. Voicemail is the sample's Calls
 * channel (permission to call and leave a voicemail): the sample has no separate voicemail consent.
 */
export const CONSENT_CHANNEL_SLUGS = ['sms', 'email', 'voicemail'] as const
export type ConsentChannelSlug = (typeof CONSENT_CHANNEL_SLUGS)[number]

export const CHANNEL_OF_SLUG: Record<ConsentChannelSlug, ConsentChannel> = {
  sms: 'SMS',
  email: 'EMAIL',
  voicemail: 'CALL',
}

export const isConsentChannelSlug = (value: string): value is ConsentChannelSlug =>
  (CONSENT_CHANNEL_SLUGS as readonly string[]).includes(value)

/** One channel's own page, `/team-admin/<crm>/consent-dnc/<sms|email|voicemail>`. */
export const consentChannelHref = (crm: CrmModule, slug: ConsentChannelSlug) =>
  crmPath(crm, `/team-admin/consent-dnc/${slug}`)
