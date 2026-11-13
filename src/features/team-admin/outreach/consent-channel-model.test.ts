import { describe, expect, it } from 'vitest'
import { buildConsentRows } from '@/features/super-admin/communication/consent/consent-model'
import { dataOfTenant } from '@/features/super-admin/communication/shared/tenant-data'
import {
  CHANNEL_PAGES,
  CONSENT_STATES,
  channelBreakdown,
  channelRows,
} from '@/features/team-admin/outreach/consent-channel-model'
import {
  CHANNEL_OF_SLUG,
  CONSENT_CHANNEL_SLUGS,
  campaignHref,
  consentChannelHref,
  isConsentChannelSlug,
} from '@/features/team-admin/outreach/outreach-hrefs'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import { communicationNow } from '@/redux/communication/clock'

const mortgage = dataOfTenant(mortgageCommunication, 'tenant_001')
const realtor = dataOfTenant(realtorCommunication, 'tenant_002')
const rowsOf = (data: typeof mortgage) => buildConsentRows(data, communicationNow())

describe('the three channels', () => {
  it('are SMS, email and voicemail, and voicemail is the Calls consent', () => {
    expect(CONSENT_CHANNEL_SLUGS).toEqual(['sms', 'email', 'voicemail'])
    expect(CHANNEL_OF_SLUG).toEqual({ sms: 'SMS', email: 'EMAIL', voicemail: 'CALL' })
    expect(CHANNEL_PAGES.voicemail.description).toMatch(/no separate voicemail consent/)
  })

  it('know their own slug and channel', () => {
    for (const slug of CONSENT_CHANNEL_SLUGS) {
      expect(CHANNEL_PAGES[slug].slug).toBe(slug)
      expect(CHANNEL_PAGES[slug].channel).toBe(CHANNEL_OF_SLUG[slug])
    }
  })

  it('recognise only their own slugs', () => {
    expect(isConsentChannelSlug('sms')).toBe(true)
    expect(isConsentChannelSlug('voicemail')).toBe(true)
    for (const bad of ['', 'SMS', 'call', 'recording', 'phone', '../sms', 'sms/extra'])
      expect(isConsentChannelSlug(bad), bad).toBe(false)
  })

  it('have addresses that keep the CRM', () => {
    expect(consentChannelHref('mortgage', 'sms')).toBe('/team-admin/mortgage/consent-dnc/sms')
    expect(consentChannelHref('realtor', 'voicemail')).toBe('/team-admin/realtor/consent-dnc/voicemail')
    expect(campaignHref('realtor', 'rlt_cmp_01')).toBe('/team-admin/realtor/campaigns/rlt_cmp_01')
  })
})

describe('how many granted', () => {
  it('counts the Mortgage organization’s contacts for each channel', () => {
    const rows = rowsOf(mortgage)
    expect(channelBreakdown(rows, 'SMS')).toMatchObject({
      total: 5,
      grantedPct: 80,
      counts: { GRANTED: 4, REVOKED: 1, EXPIRED: 0, PENDING: 0, UNKNOWN: 0 },
    })
    expect(channelBreakdown(rows, 'EMAIL')).toMatchObject({ total: 5, grantedPct: 100 })
    expect(channelBreakdown(rows, 'CALL')).toMatchObject({
      total: 5,
      grantedPct: 60,
      counts: { GRANTED: 3, REVOKED: 0, EXPIRED: 0, PENDING: 0, UNKNOWN: 2 },
    })
  })

  it('counts the Realtor organization’s contacts, including requests that are still open', () => {
    const rows = rowsOf(realtor)
    expect(channelBreakdown(rows, 'SMS').counts).toMatchObject({ GRANTED: 6, PENDING: 1 })
    expect(channelBreakdown(rows, 'EMAIL').counts).toMatchObject({ GRANTED: 6, REVOKED: 1 })
    expect(channelBreakdown(rows, 'CALL').counts).toMatchObject({ GRANTED: 3, PENDING: 2, UNKNOWN: 2 })
    expect(channelBreakdown(rows, 'CALL').grantedPct).toBe(43)
  })

  it('puts every contact in exactly one state', () => {
    for (const data of [mortgage, realtor])
      for (const channel of ['SMS', 'EMAIL', 'CALL'] as const) {
        const b = channelBreakdown(rowsOf(data), channel)
        expect(CONSENT_STATES.reduce((n, s) => n + b.counts[s], 0)).toBe(b.total)
      }
  })

  it('has no percentage, not NaN, when there are no contacts', () => {
    const b = channelBreakdown([], 'SMS')
    expect(b).toEqual({
      total: 0,
      grantedPct: null,
      counts: { GRANTED: 0, REVOKED: 0, EXPIRED: 0, PENDING: 0, UNKNOWN: 0 },
    })
  })

  it('keeps the two organizations apart', () => {
    expect(channelBreakdown(rowsOf(mortgage), 'SMS').total).toBe(5)
    expect(channelBreakdown(rowsOf(realtor), 'SMS').total).toBe(7)
  })
})

describe('the list of a channel', () => {
  it('has a line for each contact, with their state and the last thing recorded', () => {
    const list = channelRows(rowsOf(mortgage), mortgage.consentEvents, CHANNEL_PAGES.sms)
    expect(list).toHaveLength(5)
    const daniel = list.find((r) => r.row.contact.fullName === 'Daniel Brooks')
    expect(daniel?.state).toBe('REVOKED')
    expect(daniel?.latest?.status).toBe('REVOKED')
    const michael = list.find((r) => r.row.contact.fullName === 'Michael Turner')
    expect(michael?.state).toBe('GRANTED')
    expect(michael?.latest?.channel).toBe('SMS')
  })

  it('has no last record for a contact that never answered', () => {
    const list = channelRows(rowsOf(mortgage), mortgage.consentEvents, CHANNEL_PAGES.voicemail)
    const daniel = list.find((r) => r.row.contact.fullName === 'Daniel Brooks')
    expect(daniel).toMatchObject({ state: 'UNKNOWN', latest: null })
  })

  it('flags a contact on a do-not-call list for text and voicemail, and a suppressed address for email', () => {
    const rows = rowsOf(mortgage)
    const grace = (info: (typeof CHANNEL_PAGES)['sms']) =>
      channelRows(rows, mortgage.consentEvents, info).find((r) => r.row.contact.fullName === 'Grace Liu')
    expect(grace(CHANNEL_PAGES.sms)?.blocked).toBe('On a do-not-call list')
    expect(grace(CHANNEL_PAGES.voicemail)?.blocked).toBe('On a do-not-call list')
    expect(grace(CHANNEL_PAGES.email)?.blocked).toBe('Email suppressed')
    const suppressed = channelRows(
      [{ ...rows[0], suppressed: true, dnc: false }],
      mortgage.consentEvents,
      CHANNEL_PAGES.email,
    )
    expect(suppressed[0].blocked).toBe('Email suppressed')
    expect(
      channelRows(
        [{ ...rows[0], suppressed: true, dnc: false }],
        mortgage.consentEvents,
        CHANNEL_PAGES.sms,
      )[0].blocked,
    ).toBeNull()
  })

  it('is empty for no contacts', () => {
    expect(channelRows([], mortgage.consentEvents, CHANNEL_PAGES.sms)).toEqual([])
  })
})
