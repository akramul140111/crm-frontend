import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import {
  teamAnnouncements,
  teamChatChannels,
  teamChatMessages,
  teamMeetings,
} from '@/mocks/modules/hr-team-communication'

export interface Announcement {
  id: string
  tenantId: string
  /** The chat channel it went to, or null for the whole organization. */
  channelId: string | null
  postedByUserId: string
  title: string
  body: string
  acknowledgedByUserIds: string[]
  postedAt: string
  /** When a person last changed it, if they did. */
  editedAt: string | null
}

export type MeetingProvider = 'ZOOM' | 'GOOGLE_MEET'
export type MeetingStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'

export interface Meeting {
  id: string
  tenantId: string
  organizerUserId: string
  attendeeUserIds: string[]
  provider: MeetingProvider
  title: string
  startsAt: string
  endsAt: string
  status: MeetingStatus
  joinUrl: string
  integrationConfigurationId: string | null
}

/** One message in a team chat channel. */
export interface ChatMessage {
  id: string
  channelId: string
  tenantId: string
  senderUserId: string
  body: string
  sentAt: string
}

/** The longest message a person can send in a team chat. */
export const MAX_CHAT_LENGTH = 2000

export interface TeamCommsState {
  announcements: Announcement[]
  meetings: Meeting[]
  chatMessages: ChatMessage[]
}

export const makeInitialTeamCommsState = (): TeamCommsState => ({
  announcements: teamAnnouncements.map((a) => ({
    ...a,
    acknowledgedByUserIds: [...a.acknowledgedByUserIds],
    editedAt: null,
  })),
  chatMessages: teamChatMessages.map((m) => ({ ...m })),
  meetings: teamMeetings.map((m) => ({
    ...m,
    attendeeUserIds: [...m.attendeeUserIds],
    provider: m.provider as MeetingProvider,
    status: m.status as MeetingStatus,
  })),
})

export interface MeetingFields {
  title: string
  provider: MeetingProvider
  startsAt: string
  endsAt: string
  attendeeUserIds: string[]
  integrationConfigurationId: string | null
}

/**
 * The announcements and meetings of every organization. An announcement keeps who has acknowledged it; a meeting keeps its
 * join link, which the sample makes up (no Zoom or Meet account is called). Nothing leaves the tab.
 */
export const teamCommsSlice = createSlice({
  name: 'teamAdminTeamComms',
  initialState: makeInitialTeamCommsState,
  reducers: {
    announcementPosted: (
      state,
      action: PayloadAction<{
        tenantId: string
        channelId: string | null
        title: string
        body: string
        byUserId: string
        at: string
      }>,
    ) => {
      const title = action.payload.title.trim()
      const body = action.payload.body.trim()
      if (!title || !body) return
      state.announcements.push({
        id: nextId('announcement', state.announcements),
        tenantId: action.payload.tenantId,
        channelId: action.payload.channelId,
        postedByUserId: action.payload.byUserId,
        title,
        body,
        acknowledgedByUserIds: [],
        postedAt: action.payload.at,
        editedAt: null,
      })
    },
    /** Rewords an announcement. People who acknowledged the old words are asked again, because they did not read the new ones. */
    announcementEdited: (
      state,
      action: PayloadAction<{ id: string; title: string; body: string; at: string }>,
    ) => {
      const item = state.announcements.find((a) => a.id === action.payload.id)
      const title = action.payload.title.trim()
      const body = action.payload.body.trim()
      if (!item || !title || !body || (title === item.title && body === item.body)) return
      item.title = title
      item.body = body
      item.editedAt = action.payload.at
      item.acknowledgedByUserIds = []
    },
    announcementDeleted: (state, action: PayloadAction<{ id: string }>) => {
      state.announcements = state.announcements.filter((a) => a.id !== action.payload.id)
    },
    announcementAcknowledged: (state, action: PayloadAction<{ id: string; userId: string }>) => {
      const item = state.announcements.find((a) => a.id === action.payload.id)
      if (item && !item.acknowledgedByUserIds.includes(action.payload.userId)) {
        item.acknowledgedByUserIds.push(action.payload.userId)
      }
    },
    meetingScheduled: (
      state,
      action: PayloadAction<{ tenantId: string; fields: MeetingFields; byUserId: string }>,
    ) => {
      const { fields } = action.payload
      if (!fields.title.trim() || Date.parse(fields.endsAt) <= Date.parse(fields.startsAt)) return
      const id = nextId('team_meeting', state.meetings)
      state.meetings.push({
        id,
        tenantId: action.payload.tenantId,
        organizerUserId: action.payload.byUserId,
        attendeeUserIds: [...new Set(fields.attendeeUserIds)],
        provider: fields.provider,
        title: fields.title.trim(),
        startsAt: fields.startsAt,
        endsAt: fields.endsAt,
        status: 'SCHEDULED',
        joinUrl: `https://meet.example.com/mock/${Number(id.slice('team_meeting_'.length))}`,
        integrationConfigurationId: fields.integrationConfigurationId,
      })
    },
    /** Changes a meeting that has not happened. The join link stays the same. */
    meetingEdited: (state, action: PayloadAction<{ id: string; fields: MeetingFields }>) => {
      const meeting = state.meetings.find((m) => m.id === action.payload.id)
      const { fields } = action.payload
      if (
        !meeting ||
        meeting.status !== 'SCHEDULED' ||
        !fields.title.trim() ||
        Date.parse(fields.endsAt) <= Date.parse(fields.startsAt)
      )
        return
      meeting.title = fields.title.trim()
      meeting.provider = fields.provider
      meeting.startsAt = fields.startsAt
      meeting.endsAt = fields.endsAt
      meeting.attendeeUserIds = [...new Set(fields.attendeeUserIds)]
      meeting.integrationConfigurationId = fields.integrationConfigurationId
    },
    meetingStatusChanged: (state, action: PayloadAction<{ id: string; status: MeetingStatus }>) => {
      const meeting = state.meetings.find((m) => m.id === action.payload.id)
      if (!meeting || meeting.status === action.payload.status) return
      // A cancelled or completed meeting can be put back on the calendar; one cannot go from cancelled to completed.
      if (meeting.status === 'CANCELLED' && action.payload.status === 'COMPLETED') return
      meeting.status = action.payload.status
    },
    meetingDeleted: (state, action: PayloadAction<{ id: string }>) => {
      state.meetings = state.meetings.filter((m) => m.id !== action.payload.id)
    },
    /**
     * Sends a message in a team chat. Only a member of a channel of the organization can write in it, a channel of
     * announcements takes no chat (its notices are posted as announcements), and a message that is empty or too long is
     * refused. Nothing leaves the tab.
     */
    chatMessageSent: (
      state,
      action: PayloadAction<{
        tenantId: string
        channelId: string
        senderUserId: string
        body: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const channel = teamChatChannels.find((c) => c.id === p.channelId && c.tenantId === p.tenantId)
      const body = p.body.trim()
      if (!channel || channel.channelType === 'ANNOUNCEMENT') return
      if (!channel.memberUserIds.includes(p.senderUserId)) return
      if (!body || body.length > MAX_CHAT_LENGTH || Number.isNaN(Date.parse(p.at))) return
      state.chatMessages.push({
        id: nextId('chat_message', state.chatMessages),
        channelId: p.channelId,
        tenantId: p.tenantId,
        senderUserId: p.senderUserId,
        body,
        sentAt: p.at,
      })
    },
  },
})

export const {
  announcementPosted,
  announcementEdited,
  announcementDeleted,
  announcementAcknowledged,
  meetingScheduled,
  meetingEdited,
  meetingStatusChanged,
  meetingDeleted,
  chatMessageSent,
} = teamCommsSlice.actions
export const teamCommsReducer = teamCommsSlice.reducer

type WithComms = { teamAdminTeamComms: TeamCommsState }
export const selectTeamComms = (state: WithComms) => state.teamAdminTeamComms
