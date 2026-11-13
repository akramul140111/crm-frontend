import { describe, expect, it } from 'vitest'
import {
  announcementAcknowledged,
  announcementDeleted,
  announcementEdited,
  announcementPosted,
  chatMessageSent,
  MAX_CHAT_LENGTH,
  makeInitialTeamCommsState,
  meetingDeleted,
  meetingEdited,
  meetingScheduled,
  meetingStatusChanged,
  teamCommsReducer,
  type MeetingFields,
  type TeamCommsState,
} from '@/redux/team-admin/team-comms-slice'

const fresh = (): TeamCommsState => makeInitialTeamCommsState()
const run = (state: TeamCommsState, ...actions: Parameters<typeof teamCommsReducer>[1][]) =>
  actions.reduce((s, a) => teamCommsReducer(s, a), state)
const AT = '2026-10-20T17:00:00Z'

const FIELDS: MeetingFields = {
  title: '  Pipeline review  ',
  provider: 'ZOOM',
  startsAt: '2026-10-27T15:00:00Z',
  endsAt: '2026-10-27T15:45:00Z',
  attendeeUserIds: ['user_012', 'user_012', 'user_013'],
  integrationConfigurationId: null,
}

describe('the sample announcements and meetings', () => {
  it('start as the sample data has them, each store with its own copy', () => {
    const s = fresh()
    expect(s.announcements).toHaveLength(4)
    expect(s.meetings).toHaveLength(4)
    expect(s.announcements.every((a) => a.editedAt === null)).toBe(true)
    const changed = run(s, announcementAcknowledged({ id: 'announcement_001', userId: 'user_015' }))
    expect(changed.announcements[0].acknowledgedByUserIds).toContain('user_015')
    expect(fresh().announcements[0].acknowledgedByUserIds).not.toContain('user_015')
  })
})

describe('announcements', () => {
  const post = (over: Partial<Parameters<typeof announcementPosted>[0]> = {}) =>
    announcementPosted({
      tenantId: 'tenant_001',
      channelId: null,
      title: '  Office move  ',
      body: '  We move on Friday.  ',
      byUserId: 'user_010',
      at: AT,
      ...over,
    })

  it('posts an announcement, trimmed, that nobody has read yet', () => {
    const s = run(fresh(), post())
    expect(s.announcements.at(-1)).toMatchObject({
      id: 'announcement_005',
      title: 'Office move',
      body: 'We move on Friday.',
      postedByUserId: 'user_010',
      postedAt: AT,
      editedAt: null,
      acknowledgedByUserIds: [],
      channelId: null,
    })
  })

  it('ignores an announcement with no title or no words', () => {
    expect(run(fresh(), post({ title: '   ' })).announcements).toHaveLength(4)
    expect(run(fresh(), post({ body: '' })).announcements).toHaveLength(4)
  })

  it('records an acknowledgement once, and ignores one for an announcement that does not exist', () => {
    const s = run(
      fresh(),
      announcementAcknowledged({ id: 'announcement_002', userId: 'user_012' }),
      announcementAcknowledged({ id: 'announcement_002', userId: 'user_012' }),
      announcementAcknowledged({ id: 'nope', userId: 'user_012' }),
    )
    expect(s.announcements[1].acknowledgedByUserIds).toEqual(['user_014', 'user_012'])
  })

  it('rewords an announcement, marks when, and asks everyone to acknowledge it again', () => {
    const s = run(
      fresh(),
      announcementEdited({ id: 'announcement_001', title: ' HELOC pipeline v2 ', body: 'New words', at: AT }),
    )
    expect(s.announcements[0]).toMatchObject({
      title: 'HELOC pipeline v2',
      body: 'New words',
      editedAt: AT,
      acknowledgedByUserIds: [],
    })
  })

  it('leaves an announcement alone when nothing changed, a part is empty, or it does not exist', () => {
    const base = fresh()
    const same = run(
      base,
      announcementEdited({
        id: 'announcement_001',
        title: base.announcements[0].title,
        body: base.announcements[0].body,
        at: AT,
      }),
    )
    expect(same.announcements[0].editedAt).toBeNull()
    expect(same.announcements[0].acknowledgedByUserIds).toHaveLength(3)
    expect(
      run(base, announcementEdited({ id: 'announcement_001', title: '', body: 'x', at: AT })).announcements[0]
        .editedAt,
    ).toBeNull()
    expect(
      run(base, announcementEdited({ id: 'nope', title: 'x', body: 'x', at: AT })).announcements,
    ).toEqual(base.announcements)
  })

  it('deletes an announcement', () => {
    const s = run(fresh(), announcementDeleted({ id: 'announcement_001' }))
    expect(s.announcements.map((a) => a.id)).not.toContain('announcement_001')
    expect(s.announcements).toHaveLength(3)
  })
})

describe('meetings', () => {
  const schedule = (fields: Partial<MeetingFields> = {}) =>
    meetingScheduled({ tenantId: 'tenant_001', fields: { ...FIELDS, ...fields }, byUserId: 'user_010' })

  it('schedules a meeting with a made-up join link, the organizer, and each person once', () => {
    const s = run(fresh(), schedule())
    expect(s.meetings.at(-1)).toMatchObject({
      id: 'team_meeting_005',
      title: 'Pipeline review',
      organizerUserId: 'user_010',
      attendeeUserIds: ['user_012', 'user_013'],
      status: 'SCHEDULED',
      joinUrl: 'https://meet.example.com/mock/5',
      provider: 'ZOOM',
    })
  })

  it('does not schedule a meeting with no title or one that ends before it starts', () => {
    expect(run(fresh(), schedule({ title: ' ' })).meetings).toHaveLength(4)
    expect(run(fresh(), schedule({ endsAt: FIELDS.startsAt })).meetings).toHaveLength(4)
    expect(run(fresh(), schedule({ endsAt: '2026-10-27T14:00:00Z' })).meetings).toHaveLength(4)
  })

  it('changes a meeting that has not happened and keeps its link', () => {
    const s = run(
      fresh(),
      meetingEdited({
        id: 'team_meeting_004',
        fields: {
          ...FIELDS,
          provider: 'GOOGLE_MEET',
          title: 'Files review',
          integrationConfigurationId: 'integration_config_099',
        },
      }),
    )
    const m = s.meetings.find((x) => x.id === 'team_meeting_004')
    expect(m).toMatchObject({
      title: 'Files review',
      provider: 'GOOGLE_MEET',
      startsAt: FIELDS.startsAt,
      attendeeUserIds: ['user_012', 'user_013'],
      integrationConfigurationId: 'integration_config_099',
      joinUrl: 'https://meet.example.com/mock/4',
    })
  })

  it('does not change a finished meeting, or make a meeting end before it starts', () => {
    const base = fresh()
    expect(run(base, meetingEdited({ id: 'team_meeting_001', fields: FIELDS })).meetings[0].title).toBe(
      'Weekly sales meeting',
    )
    expect(
      run(
        base,
        meetingEdited({ id: 'team_meeting_004', fields: { ...FIELDS, endsAt: '2026-10-27T10:00:00Z' } }),
      ).meetings[3].title,
    ).toBe('Stuck files review')
    expect(run(base, meetingEdited({ id: 'nope', fields: FIELDS })).meetings).toEqual(base.meetings)
  })

  it('cancels, completes and puts a meeting back, but never turns a cancelled meeting into a held one', () => {
    const cancelled = run(fresh(), meetingStatusChanged({ id: 'team_meeting_004', status: 'CANCELLED' }))
    expect(cancelled.meetings[3].status).toBe('CANCELLED')
    expect(
      run(cancelled, meetingStatusChanged({ id: 'team_meeting_004', status: 'COMPLETED' })).meetings[3]
        .status,
    ).toBe('CANCELLED')
    expect(
      run(cancelled, meetingStatusChanged({ id: 'team_meeting_004', status: 'SCHEDULED' })).meetings[3]
        .status,
    ).toBe('SCHEDULED')
    expect(
      run(fresh(), meetingStatusChanged({ id: 'team_meeting_004', status: 'COMPLETED' })).meetings[3].status,
    ).toBe('COMPLETED')
    expect(run(fresh(), meetingStatusChanged({ id: 'nope', status: 'COMPLETED' })).meetings).toEqual(
      fresh().meetings,
    )
  })

  it('deletes a meeting', () => {
    const s = run(fresh(), meetingDeleted({ id: 'team_meeting_002' }))
    expect(s.meetings.map((m) => m.id)).toEqual(['team_meeting_001', 'team_meeting_003', 'team_meeting_004'])
  })
})

describe('team chat messages', () => {
  const send = (patch: Partial<Parameters<typeof chatMessageSent>[0]> = {}) =>
    chatMessageSent({
      tenantId: 'tenant_001',
      channelId: 'chat_channel_001',
      senderUserId: 'user_010',
      body: '  Can someone cover the 3pm call?  ',
      at: AT,
      ...patch,
    })

  it('starts with the messages of the sample', () => {
    expect(fresh().chatMessages.filter((m) => m.channelId === 'chat_channel_001')).toHaveLength(3)
  })

  it('adds a message from a member of the channel, trimmed, with the next id', () => {
    const before = fresh()
    const next = run(before, send())
    expect(next.chatMessages).toHaveLength(before.chatMessages.length + 1)
    expect(next.chatMessages.at(-1)).toEqual({
      id: 'chat_message_' + String(before.chatMessages.length + 1).padStart(3, '0'),
      channelId: 'chat_channel_001',
      tenantId: 'tenant_001',
      senderUserId: 'user_010',
      body: 'Can someone cover the 3pm call?',
      sentAt: AT,
    })
  })

  it('refuses someone who is not a member of the channel', () => {
    const before = fresh()
    // user_010 is not in the processing chat
    expect(run(before, send({ channelId: 'chat_channel_002' })).chatMessages).toHaveLength(
      before.chatMessages.length,
    )
    expect(run(before, send({ senderUserId: 'user_099' })).chatMessages).toHaveLength(
      before.chatMessages.length,
    )
  })

  it('refuses a channel of another organization or one that does not exist', () => {
    const before = fresh()
    expect(run(before, send({ tenantId: 'tenant_002' })).chatMessages).toHaveLength(
      before.chatMessages.length,
    )
    expect(run(before, send({ channelId: 'chat_channel_nope' })).chatMessages).toHaveLength(
      before.chatMessages.length,
    )
  })

  it('takes no chat in a channel of announcements', () => {
    const before = fresh()
    expect(run(before, send({ channelId: 'chat_channel_003' })).chatMessages).toHaveLength(
      before.chatMessages.length,
    )
  })

  it('refuses an empty message, one of only spaces, one that is too long, and a date that is not one', () => {
    const before = fresh()
    for (const patch of [
      { body: '' },
      { body: '   ' },
      { body: 'x'.repeat(MAX_CHAT_LENGTH + 1) },
      { at: 'never' },
    ]) {
      expect(run(before, send(patch)).chatMessages).toHaveLength(before.chatMessages.length)
    }
    expect(run(before, send({ body: 'x'.repeat(MAX_CHAT_LENGTH) })).chatMessages).toHaveLength(
      before.chatMessages.length + 1,
    )
  })
})
