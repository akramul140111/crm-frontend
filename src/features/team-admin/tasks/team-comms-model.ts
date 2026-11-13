import { integrationConfigurations } from '@/mocks/modules/integrations'
import { teamChatChannels } from '@/mocks/modules/hr-team-communication'
import type { Announcement, Meeting, MeetingProvider } from '@/redux/team-admin/team-comms-slice'

export const PROVIDER_LABEL: Record<MeetingProvider, string> = { ZOOM: 'Zoom', GOOGLE_MEET: 'Google Meet' }
const INTEGRATION_OF: Record<MeetingProvider, string> = {
  ZOOM: 'integration_zoom',
  GOOGLE_MEET: 'integration_google_meet',
}

/** The chat channels of an organization that an announcement can go to: group chats and announcement channels. */
export const channelsOf = (tenantId: string) =>
  teamChatChannels.filter((c) => c.tenantId === tenantId && c.channelType !== 'DIRECT')

/**
 * The people an announcement is for: the members of its chat channel, or every active person of the organization when it
 * went to everyone. The person who posted it is not asked to acknowledge it.
 */
export function recipientsOf(
  announcement: Pick<Announcement, 'channelId' | 'postedByUserId' | 'tenantId'>,
  activeUserIds: readonly string[],
): string[] {
  const channel = announcement.channelId
    ? teamChatChannels.find((c) => c.id === announcement.channelId)
    : undefined
  const pool = channel ? channel.memberUserIds : activeUserIds
  return pool.filter((id) => id !== announcement.postedByUserId)
}

export interface Acknowledgement {
  recipients: string[]
  acknowledged: string[]
  pending: string[]
  /** 0 to 100. Null when nobody has to acknowledge it. */
  percent: number | null
}

/** Who has acknowledged an announcement and who has not. Someone who acknowledged but is no longer a recipient is not counted. */
export function acknowledgement(
  announcement: Announcement,
  activeUserIds: readonly string[],
): Acknowledgement {
  const recipients = recipientsOf(announcement, activeUserIds)
  const acknowledged = recipients.filter((id) => announcement.acknowledgedByUserIds.includes(id))
  return {
    recipients,
    acknowledged,
    pending: recipients.filter((id) => !acknowledged.includes(id)),
    percent: recipients.length === 0 ? null : Math.round((acknowledged.length / recipients.length) * 100),
  }
}

/** The connected account of a provider for an organization, or null when it has not connected one. */
export function connectedIntegration(tenantId: string, provider: MeetingProvider): string | null {
  return (
    integrationConfigurations.find(
      (c) =>
        c.tenantId === tenantId && c.integrationId === INTEGRATION_OF[provider] && c.status === 'CONNECTED',
    )?.id ?? null
  )
}

export type MeetingWhen = 'UPCOMING' | 'PAST'
/** A scheduled meeting that has not ended is upcoming; anything else is past. */
export const meetingWhen = (m: Pick<Meeting, 'status' | 'endsAt'>, now: number): MeetingWhen =>
  m.status === 'SCHEDULED' && Date.parse(m.endsAt) >= now ? 'UPCOMING' : 'PAST'

/** "Mon, Oct 26, 15:30 - 16:15 UTC", from the two moments of a meeting. */
export function whenText(startsAt: string, endsAt: string): string {
  const date = new Date(startsAt).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  return `${date}, ${startsAt.slice(11, 16)} - ${endsAt.slice(11, 16)} UTC`
}
