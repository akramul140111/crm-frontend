import type { ChatMessage } from '@/redux/team-admin/team-comms-slice'
import type { TeamChatChannel } from '@/mocks/modules/hr-team-communication'

export const TYPE_LABEL: Record<string, string> = {
  GROUP: 'Group chat',
  DIRECT: 'Direct',
  ANNOUNCEMENT: 'Announcements',
}

/** One chat channel with its messages, oldest first, and the newest one. */
export interface ChannelRow {
  channel: TeamChatChannel
  messages: ChatMessage[]
  last: ChatMessage | undefined
  /** When the last message was sent, or the channel was made when there is none. */
  lastAt: number
}

/**
 * The chat channels of an organization in one CRM, newest first: a channel belongs to the CRM when its team does, and a
 * channel with no team is the whole organization's. Each channel carries its messages, oldest first.
 */
export function channelRows(
  channels: readonly TeamChatChannel[],
  messages: readonly ChatMessage[],
  tenantId: string,
  teamIds: ReadonlySet<string>,
): ChannelRow[] {
  return channels
    .filter((c) => c.tenantId === tenantId && (c.teamId === null || teamIds.has(c.teamId)))
    .map((channel) => {
      const mine = messages
        .filter((m) => m.channelId === channel.id && m.tenantId === tenantId)
        .sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt) || a.id.localeCompare(b.id))
      const last = mine.at(-1)
      return { channel, messages: mine, last, lastAt: Date.parse(last?.sentAt ?? channel.createdAt) }
    })
    .sort((a, b) => b.lastAt - a.lastAt)
}

/**
 * What a channel is called in the list: a group chat or an announcement channel by its name, and a direct chat by the
 * other person in it (or by both when the signed-in person is not in it).
 */
export function channelTitle(
  channel: Pick<TeamChatChannel, 'name' | 'channelType' | 'memberUserIds'>,
  actorId: string,
  nameOf: (userId: string) => string,
): string {
  if (channel.channelType !== 'DIRECT') return channel.name
  const others = channel.memberUserIds.filter((id) => id !== actorId)
  return (others.length > 0 ? others : channel.memberUserIds).map(nameOf).join(' & ') || channel.name
}

/** Why a person cannot write in a channel, or null when they can. */
export type WriteBlock = 'ANNOUNCEMENT' | 'NOT_MEMBER' | null

export function writeBlock(
  channel: Pick<TeamChatChannel, 'channelType' | 'memberUserIds'>,
  actorId: string,
): WriteBlock {
  if (channel.channelType === 'ANNOUNCEMENT') return 'ANNOUNCEMENT'
  return channel.memberUserIds.includes(actorId) ? null : 'NOT_MEMBER'
}

/** The channels whose name, people or last message hold the search words, of the kind chosen (or any kind). */
export function filterRows(
  rows: readonly ChannelRow[],
  filters: { query: string; type: string },
  titleOf: (row: ChannelRow) => string,
): ChannelRow[] {
  const q = filters.query.trim().toLowerCase()
  return rows.filter((row) => {
    if (filters.type !== 'ALL' && row.channel.channelType !== filters.type) return false
    if (!q) return true
    return `${titleOf(row)} ${row.channel.name} ${row.last?.body ?? ''}`.toLowerCase().includes(q)
  })
}
