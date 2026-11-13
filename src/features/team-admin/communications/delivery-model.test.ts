import { describe, expect, it } from 'vitest'
import { dataOfTenant } from '@/features/super-admin/communication/shared/tenant-data'
import {
  callUsage,
  emailEngagement,
  smsSegments,
  smsUsage,
} from '@/features/team-admin/communications/delivery-model'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import type { CallLog, DeliveryLog } from '@/mocks/communication/types'

describe('the parts of a text', () => {
  it('counts one part up to 160 characters, and parts of 153 after that', () => {
    expect(smsSegments('')).toBe(0)
    expect(smsSegments('a')).toBe(1)
    expect(smsSegments('a'.repeat(160))).toBe(1)
    expect(smsSegments('a'.repeat(161))).toBe(2)
    expect(smsSegments('a'.repeat(306))).toBe(2)
    expect(smsSegments('a'.repeat(307))).toBe(3)
  })
})

const log = (patch: Partial<DeliveryLog>): DeliveryLog => ({
  id: 'x',
  crm: 'mortgage',
  channel: 'SMS',
  contactId: 'c',
  recipient: '+1',
  preview: 'hello',
  provider: null,
  status: 'DELIVERED',
  failureReason: null,
  at: '2026-10-20T10:00:00Z',
  opened: false,
  clicked: false,
  bounceType: null,
  origin: 'SEED',
  messageId: null,
  source: 'CONVERSATION',
  ...patch,
})

describe('what texts used', () => {
  it('counts a credit for each part of a text that went out, and the ones that did not', () => {
    const usage = smsUsage({
      deliveryLogs: [
        log({ id: 'a' }),
        log({ id: 'b', status: 'SENT', preview: 'b'.repeat(200) }),
        log({ id: 'c', status: 'FAILED' }),
        log({ id: 'd', status: 'BLOCKED' }),
        log({ id: 'e', channel: 'EMAIL' }),
      ],
      messages: [],
    })
    expect(usage).toEqual({ sent: 2, segments: 3, credits: 3, notSent: 2, longest: 2 })
  })

  it('reads the whole message when the log knows it, not the short preview', () => {
    const usage = smsUsage({
      deliveryLogs: [log({ messageId: 'm1', preview: 'short' })],
      messages: [
        {
          id: 'm1',
          conversationId: 'c1',
          direction: 'OUTBOUND',
          subject: null,
          body: 'x'.repeat(400),
          at: '2026-10-20T10:00:00Z',
          authorUserId: 'u',
          status: 'DELIVERED',
          blockReason: null,
          simulated: false,
        },
      ],
    })
    expect(usage.segments).toBe(3)
  })

  it('has nothing with nothing', () => {
    expect(smsUsage({ deliveryLogs: [], messages: [] })).toEqual({
      sent: 0,
      segments: 0,
      credits: 0,
      notSent: 0,
      longest: 0,
    })
  })

  it('does not count a bounced text as unsent or as sent', () => {
    const usage = smsUsage({ deliveryLogs: [log({ status: 'BOUNCED' })], messages: [] })
    expect(usage.sent).toBe(0)
    expect(usage.notSent).toBe(0)
  })
})

describe('email opens, clicks and bounces', () => {
  it('works out the rates from the emails that arrived', () => {
    const e = emailEngagement([
      log({ channel: 'EMAIL', opened: true, clicked: true }),
      log({ channel: 'EMAIL', opened: true }),
      log({ channel: 'EMAIL' }),
      log({ channel: 'EMAIL' }),
      log({ channel: 'EMAIL', status: 'BOUNCED', bounceType: 'HARD' }),
      log({ channel: 'EMAIL', status: 'BOUNCED', bounceType: 'SOFT' }),
      log({ channel: 'SMS', opened: true }),
    ])
    expect(e).toMatchObject({ delivered: 4, opened: 2, clicked: 1, hardBounces: 1, softBounces: 1 })
    expect(e.openRate).toBe(50)
    expect(e.clickRate).toBe(25)
  })

  it('has no rate when nothing arrived', () => {
    expect(emailEngagement([])).toMatchObject({ delivered: 0, openRate: null, clickRate: null })
  })
})

const call = (patch: Partial<CallLog>): CallLog => ({
  id: 'c',
  crm: 'mortgage',
  contactId: 'x',
  direction: 'OUTBOUND',
  assigneeUserId: 'u',
  disposition: 'CONNECTED',
  startedAt: '2026-10-20T10:00:00Z',
  durationSeconds: 60,
  recording: null,
  summary: null,
  blockReason: null,
  simulated: false,
  ...patch,
})

describe('what calls used', () => {
  it('bills each call by the minute, rounded up, and not a call with no talk time', () => {
    expect(
      callUsage([call({ durationSeconds: 1 }), call({ durationSeconds: 60 }), call({ durationSeconds: 61 })])
        .billedMinutes,
    ).toBe(4)
    expect(callUsage([call({ durationSeconds: 0, disposition: 'NO_ANSWER' })]).billedMinutes).toBe(0)
  })

  it('counts recordings, the ones that began with the notice, and the connected calls that were not recorded', () => {
    const rec = {
      durationSeconds: 60,
      consentEventId: null,
      disclosurePlayed: true,
      retentionUntil: '2027-01-01',
    }
    const u = callUsage([
      call({ recording: rec }),
      call({ recording: { ...rec, disclosurePlayed: false } }),
      call({}),
      call({ disposition: 'NO_ANSWER', durationSeconds: 0 }),
    ])
    expect(u).toMatchObject({ recorded: 2, disclosed: 1, unrecordedConnected: 1 })
  })
})

describe('an organization’s share of a CRM’s communication data', () => {
  const mine = dataOfTenant(mortgageCommunication, 'tenant_001')

  it('keeps only the organization’s contacts, conversations, messages, calls and inboxes', () => {
    expect(mine.contacts.map((c) => c.fullName).sort()).toEqual(
      ['Daniel Brooks', 'Grace Liu', 'Michael Turner', 'Priya Nair', 'Robert Kowalski'].sort(),
    )
    expect(mine.contacts.every((c) => c.tenantId === 'tenant_001')).toBe(true)
    expect(mine.conversations).toHaveLength(9)
    expect(mine.calls).toHaveLength(7)
    expect(mine.inboxes.map((i) => i.name)).toEqual(['BluePeak Loans Inbox'])
    const ids = new Set(mine.conversations.map((c) => c.id))
    expect(mine.messages.every((m) => ids.has(m.conversationId))).toBe(true)
    expect(mine.messages.length).toBeGreaterThan(0)
  })

  it('keeps what hangs off a contact only when the contact is the organization’s', () => {
    const contacts = new Set(mine.contacts.map((c) => c.id))
    for (const list of [
      mine.followUps,
      mine.consentEvents,
      mine.consentRequests,
      mine.dncEntries,
      mine.suppressions,
      mine.activity,
      mine.deliveryLogs,
    ]) {
      expect(list.every((x) => contacts.has(x.contactId))).toBe(true)
    }
    expect(mine.deliveryLogs).toHaveLength(12)
  })

  it('leaves the CRM’s own templates, sequences and settings whole', () => {
    expect(mine.templates).toBe(mortgageCommunication.templates)
    expect(mine.sequences).toBe(mortgageCommunication.sequences)
    expect(mine.settings).toBe(mortgageCommunication.settings)
  })

  it('gives another organization its own share, and an unknown one nothing', () => {
    const other = dataOfTenant(mortgageCommunication, 'tenant_003')
    expect(other.contacts.every((c) => c.tenantId === 'tenant_003')).toBe(true)
    expect(other.conversations.some((c) => mine.conversations.some((m) => m.id === c.id))).toBe(false)
    const none = dataOfTenant(realtorCommunication, 'tenant_does_not_exist')
    expect(none.contacts).toEqual([])
    expect(none.conversations).toEqual([])
    expect(none.messages).toEqual([])
    expect(none.calls).toEqual([])
  })

  it('does not change the data it is given', () => {
    const before = mortgageCommunication.conversations.length
    dataOfTenant(mortgageCommunication, 'tenant_001')
    expect(mortgageCommunication.conversations).toHaveLength(before)
  })
})
