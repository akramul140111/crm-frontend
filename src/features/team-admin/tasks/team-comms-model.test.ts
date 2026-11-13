import { describe, expect, it } from 'vitest'
import {
  acknowledgement,
  channelsOf,
  connectedIntegration,
  meetingWhen,
  recipientsOf,
  whenText,
} from '@/features/team-admin/tasks/team-comms-model'
import { makeInitialTeamCommsState } from '@/redux/team-admin/team-comms-slice'

const announcements = makeInitialTeamCommsState().announcements
const ACTIVE = ['user_010', 'user_011', 'user_012', 'user_013', 'user_014', 'user_015', 'user_016']

describe('channelsOf', () => {
  it('lists group and announcement channels of an organization, never direct messages or other organizations', () => {
    expect(channelsOf('tenant_001').map((c) => c.id)).toEqual([
      'chat_channel_001',
      'chat_channel_002',
      'chat_channel_003',
    ])
    expect(channelsOf('tenant_003')).toEqual([])
    expect(channelsOf('nope')).toEqual([])
  })
})

describe('recipientsOf', () => {
  it('is the members of the channel, without the person who posted', () => {
    expect(recipientsOf(announcements[0], ACTIVE)).toEqual([
      'user_011',
      'user_012',
      'user_013',
      'user_014',
      'user_015',
      'user_016',
    ])
  })

  it('is every active person when it went to everyone, without the person who posted', () => {
    expect(
      recipientsOf({ channelId: null, postedByUserId: 'user_010', tenantId: 'tenant_001' }, ACTIVE),
    ).toHaveLength(6)
    expect(recipientsOf({ channelId: null, postedByUserId: 'user_010', tenantId: 'tenant_001' }, [])).toEqual(
      [],
    )
  })
})

describe('acknowledgement', () => {
  it('counts who has and has not acknowledged, with a percentage', () => {
    const a = acknowledgement(announcements[0], ACTIVE)
    expect(a.acknowledged).toEqual(['user_011', 'user_012', 'user_013'])
    expect(a.pending).toEqual(['user_014', 'user_015', 'user_016'])
    expect(a.percent).toBe(50)
  })

  it('has no percentage when nobody has to acknowledge, and ignores someone who is no longer a recipient', () => {
    const none = acknowledgement({ ...announcements[0], channelId: null }, [])
    expect(none).toMatchObject({ recipients: [], acknowledged: [], pending: [], percent: null })
    const gone = acknowledgement(
      { ...announcements[0], acknowledgedByUserIds: ['user_011', 'user_099'] },
      ACTIVE,
    )
    expect(gone.acknowledged).toEqual(['user_011'])
  })

  it('reaches 100 when all have acknowledged', () => {
    const all = acknowledgement({ ...announcements[0], acknowledgedByUserIds: ACTIVE }, ACTIVE)
    expect(all.percent).toBe(100)
    expect(all.pending).toEqual([])
  })
})

describe('connectedIntegration', () => {
  it('finds the connected account of a provider, or null when the organization has none', () => {
    expect(connectedIntegration('tenant_002', 'ZOOM')).toBe('integration_config_014')
    expect(connectedIntegration('tenant_003', 'GOOGLE_MEET')).toBe('integration_config_017')
    expect(connectedIntegration('tenant_001', 'ZOOM')).toBeNull()
    expect(connectedIntegration('tenant_002', 'GOOGLE_MEET')).toBeNull()
  })
})

describe('meetingWhen', () => {
  const m = { status: 'SCHEDULED' as const, endsAt: '2026-10-21T15:45:00Z' }
  const at = Date.parse('2026-10-21T15:45:00Z')
  it('is upcoming until the meeting ends', () => {
    expect(meetingWhen(m, at - 1)).toBe('UPCOMING')
    expect(meetingWhen(m, at)).toBe('UPCOMING')
    expect(meetingWhen(m, at + 1)).toBe('PAST')
  })
  it('is past once it was held or cancelled, whatever the time', () => {
    expect(meetingWhen({ ...m, status: 'COMPLETED' }, at - 1000)).toBe('PAST')
    expect(meetingWhen({ ...m, status: 'CANCELLED' }, at - 1000)).toBe('PAST')
  })
})

describe('whenText', () => {
  it('writes the day and the hours in UTC', () => {
    expect(whenText('2026-10-26T15:30:00Z', '2026-10-26T16:15:00Z')).toBe(
      'Mon, Oct 26, 2026, 15:30 - 16:15 UTC',
    )
  })
})
