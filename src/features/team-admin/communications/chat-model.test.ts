import { describe, expect, it } from 'vitest'
import {
  channelRows,
  channelTitle,
  filterRows,
  writeBlock,
} from '@/features/team-admin/communications/chat-model'
import type { TeamChatChannel } from '@/mocks/modules/hr-team-communication'
import type { ChatMessage } from '@/redux/team-admin/team-comms-slice'

const channel = (id: string, patch: Partial<TeamChatChannel> = {}): TeamChatChannel => ({
  id,
  tenantId: 't1',
  teamId: 'team_a',
  name: id,
  channelType: 'GROUP',
  memberUserIds: ['u1', 'u2'],
  createdByUserId: 'u1',
  createdAt: '2026-01-01T00:00:00Z',
  ...patch,
})
const message = (
  id: string,
  channelId: string,
  sentAt: string,
  body = 'hi',
  tenantId = 't1',
): ChatMessage => ({
  id,
  channelId,
  tenantId,
  senderUserId: 'u1',
  body,
  sentAt,
})
const name = (id: string) =>
  ({ u1: 'Ada Lovelace', u2: 'Grace Hopper', u3: 'Alan Turing' })[id] ?? 'Former member'

describe('the chat channels of an organization in one CRM', () => {
  const channels = [
    channel('a'),
    channel('b'),
    channel('c', { teamId: null }),
    channel('d', { teamId: 'team_other' }),
    channel('e', { tenantId: 't2' }),
  ]
  const messages = [
    message('m1', 'a', '2026-10-01T10:00:00Z'),
    message('m2', 'a', '2026-10-03T10:00:00Z', 'latest'),
    message('m3', 'b', '2026-10-02T10:00:00Z'),
    message('m4', 'a', '2026-10-02T10:00:00Z', 'other tenant', 't2'),
  ]

  it('keeps the channels of the organization whose team is in the CRM, and those with no team', () => {
    const rows = channelRows(channels, messages, 't1', new Set(['team_a']))
    expect(rows.map((r) => r.channel.id).sort()).toEqual(['a', 'b', 'c'])
  })

  it('puts the channel with the newest message first, and one with none by when it was made', () => {
    const rows = channelRows(channels, messages, 't1', new Set(['team_a']))
    expect(rows.map((r) => r.channel.id)).toEqual(['a', 'b', 'c'])
    expect(rows[2].last).toBeUndefined()
    expect(rows[2].lastAt).toBe(Date.parse('2026-01-01T00:00:00Z'))
  })

  it('gives each channel its own messages, oldest first, and none of another organization’s', () => {
    const a = channelRows(channels, messages, 't1', new Set(['team_a'])).find((r) => r.channel.id === 'a')!
    expect(a.messages.map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(a.last?.body).toBe('latest')
  })

  it('orders messages sent at the same moment by their id', () => {
    const rows = channelRows(
      [channel('a')],
      [message('m2', 'a', '2026-10-01T10:00:00Z'), message('m1', 'a', '2026-10-01T10:00:00Z')],
      't1',
      new Set(['team_a']),
    )
    expect(rows[0].messages.map((m) => m.id)).toEqual(['m1', 'm2'])
  })

  it('is empty for an organization with no channels', () => {
    expect(channelRows(channels, messages, 't9', new Set(['team_a']))).toEqual([])
    expect(channelRows([], messages, 't1', new Set())).toEqual([])
  })
})

describe('what a channel is called', () => {
  it('is its name for a group chat and an announcement channel', () => {
    expect(channelTitle(channel('lending'), 'u1', name)).toBe('lending')
    expect(channelTitle(channel('news', { channelType: 'ANNOUNCEMENT' }), 'u1', name)).toBe('news')
  })

  it('is the other person for a direct chat, and both when the viewer is not in it', () => {
    const direct = channel('dm', { channelType: 'DIRECT', memberUserIds: ['u1', 'u2'] })
    expect(channelTitle(direct, 'u1', name)).toBe('Grace Hopper')
    expect(channelTitle(direct, 'u2', name)).toBe('Ada Lovelace')
    expect(channelTitle(direct, 'u3', name)).toBe('Ada Lovelace & Grace Hopper')
  })

  it('falls back to the name of the channel for a direct chat with no one in it', () => {
    expect(channelTitle(channel('dm', { channelType: 'DIRECT', memberUserIds: [] }), 'u1', name)).toBe('dm')
  })
})

describe('who can write in a channel', () => {
  it('lets a member write in a group or direct chat', () => {
    expect(writeBlock(channel('a'), 'u1')).toBeNull()
    expect(writeBlock(channel('a', { channelType: 'DIRECT' }), 'u2')).toBeNull()
  })

  it('gives a reason to someone who is not a member, and for a channel of announcements', () => {
    expect(writeBlock(channel('a'), 'u9')).toBe('NOT_MEMBER')
    expect(writeBlock(channel('n', { channelType: 'ANNOUNCEMENT' }), 'u1')).toBe('ANNOUNCEMENT')
  })
})

describe('searching and filtering the list', () => {
  const rows = channelRows(
    [
      channel('lending'),
      channel('processing', { channelType: 'DIRECT' }),
      channel('news', { channelType: 'ANNOUNCEMENT' }),
    ],
    [
      message('m1', 'lending', '2026-10-01T10:00:00Z', 'The Turner file is ready'),
      message('m2', 'processing', '2026-10-02T10:00:00Z'),
    ],
    't1',
    new Set(['team_a']),
  )
  const titleOf = (r: (typeof rows)[number]) => r.channel.name

  it('keeps every channel with no search and any kind', () => {
    expect(filterRows(rows, { query: '', type: 'ALL' }, titleOf)).toHaveLength(3)
    expect(filterRows(rows, { query: '   ', type: 'ALL' }, titleOf)).toHaveLength(3)
  })

  it('searches the name and the last message, ignoring case', () => {
    expect(filterRows(rows, { query: 'LEND', type: 'ALL' }, titleOf).map((r) => r.channel.id)).toEqual([
      'lending',
    ])
    expect(filterRows(rows, { query: 'turner', type: 'ALL' }, titleOf).map((r) => r.channel.id)).toEqual([
      'lending',
    ])
    expect(filterRows(rows, { query: 'zzzz', type: 'ALL' }, titleOf)).toEqual([])
  })

  it('keeps one kind of channel, and combines it with a search', () => {
    expect(filterRows(rows, { query: '', type: 'DIRECT' }, titleOf).map((r) => r.channel.id)).toEqual([
      'processing',
    ])
    expect(filterRows(rows, { query: 'lending', type: 'DIRECT' }, titleOf)).toEqual([])
  })
})
