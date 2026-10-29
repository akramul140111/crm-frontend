import { MailIcon, MessageSquareTextIcon, PhoneIcon, type LucideIcon } from 'lucide-react'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import type {
  CallDisposition,
  CampaignStatus,
  ConsentChannel,
  ConversationChannel,
  ConversationStatus,
  DeliveryStatus,
  FollowUpStatus,
  SequenceStatus,
  TemplateStatus,
} from '@/mocks/communication/types'
import type { ConsentState } from '@/redux/communication/rules'

const option = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))

export const CHANNEL_LABEL: Record<ConversationChannel, string> = {
  SMS: 'SMS',
  EMAIL: 'Email',
  CALL: 'Voicemail',
}
export const CHANNEL_ICON: Record<ConversationChannel, LucideIcon> = {
  SMS: MessageSquareTextIcon,
  EMAIL: MailIcon,
  CALL: PhoneIcon,
}
export const channelOptions = option(CHANNEL_LABEL)

/** A channel with its icon, so channels are not told apart by colour alone. */
export function ChannelBadge({ channel }: { channel: ConversationChannel }) {
  const Icon = CHANNEL_ICON[channel]
  return (
    <Badge variant="secondary">
      <Icon aria-hidden data-icon="inline-start" />
      {CHANNEL_LABEL[channel]}
    </Badge>
  )
}

export const CONVERSATION_STATUS_LABEL: Record<ConversationStatus, string> = {
  OPEN: 'Open',
  PENDING: 'Waiting for contact',
  RESOLVED: 'Resolved',
  ARCHIVED: 'Archived',
}
const CONVERSATION_TONE: Record<ConversationStatus, StatusTone> = {
  OPEN: 'info',
  PENDING: 'warning',
  RESOLVED: 'success',
  ARCHIVED: 'neutral',
}
export const conversationStatusOptions = option(CONVERSATION_STATUS_LABEL)
export const ConversationStatusBadge = ({ status }: { status: ConversationStatus }) => (
  <StatusBadge tone={CONVERSATION_TONE[status]}>{CONVERSATION_STATUS_LABEL[status]}</StatusBadge>
)

export const CONSENT_CHANNEL_LABEL: Record<ConsentChannel, string> = {
  SMS: 'SMS',
  EMAIL: 'Email',
  CALL: 'Calls',
  RECORDING: 'Call recording',
}
export const consentChannelOptions = option(CONSENT_CHANNEL_LABEL)

export const CONSENT_STATE_LABEL: Record<ConsentState, string> = {
  GRANTED: 'Granted',
  REVOKED: 'Withdrawn',
  EXPIRED: 'Expired',
  PENDING: 'Requested',
  UNKNOWN: 'No record',
}
const CONSENT_TONE: Record<ConsentState, StatusTone> = {
  GRANTED: 'success',
  REVOKED: 'danger',
  EXPIRED: 'warning',
  PENDING: 'info',
  UNKNOWN: 'neutral',
}
export const consentStateOptions = option(CONSENT_STATE_LABEL)
export const ConsentStateBadge = ({ state }: { state: ConsentState }) => (
  <StatusBadge tone={CONSENT_TONE[state]}>{CONSENT_STATE_LABEL[state]}</StatusBadge>
)

export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = {
  SENT: 'Sent (not confirmed)',
  DELIVERED: 'Delivered',
  FAILED: 'Failed',
  BOUNCED: 'Bounced',
  BLOCKED: 'Blocked before sending',
}
const DELIVERY_TONE: Record<DeliveryStatus, StatusTone> = {
  SENT: 'info',
  DELIVERED: 'success',
  FAILED: 'danger',
  BOUNCED: 'danger',
  BLOCKED: 'warning',
}
export const deliveryStatusOptions = option(DELIVERY_STATUS_LABEL)
export const DeliveryStatusBadge = ({ status }: { status: DeliveryStatus }) => (
  <StatusBadge tone={DELIVERY_TONE[status]}>{DELIVERY_STATUS_LABEL[status]}</StatusBadge>
)

export const CALL_DISPOSITION_LABEL: Record<CallDisposition, string> = {
  CONNECTED: 'Connected',
  VOICEMAIL: 'Voicemail',
  NO_ANSWER: 'No answer',
  NOT_PLACED: 'Not placed',
}
const CALL_TONE: Record<CallDisposition, StatusTone> = {
  CONNECTED: 'success',
  VOICEMAIL: 'info',
  NO_ANSWER: 'warning',
  NOT_PLACED: 'danger',
}
export const callDispositionOptions = option(CALL_DISPOSITION_LABEL)
export const CallDispositionBadge = ({ disposition }: { disposition: CallDisposition }) => (
  <StatusBadge tone={CALL_TONE[disposition]}>{CALL_DISPOSITION_LABEL[disposition]}</StatusBadge>
)

export const TEMPLATE_STATUS_LABEL: Record<TemplateStatus, string> = {
  ACTIVE: 'Active',
  DRAFT: 'Draft',
  ARCHIVED: 'Archived',
}
const TEMPLATE_TONE: Record<TemplateStatus, StatusTone> = {
  ACTIVE: 'success',
  DRAFT: 'warning',
  ARCHIVED: 'neutral',
}
export const templateStatusOptions = option(TEMPLATE_STATUS_LABEL)
export const TemplateStatusBadge = ({ status }: { status: TemplateStatus }) => (
  <StatusBadge tone={TEMPLATE_TONE[status]}>{TEMPLATE_STATUS_LABEL[status]}</StatusBadge>
)

export const SEQUENCE_STATUS_LABEL: Record<SequenceStatus, string> = {
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  ARCHIVED: 'Archived',
}
const SEQUENCE_TONE: Record<SequenceStatus, StatusTone> = {
  DRAFT: 'warning',
  ACTIVE: 'success',
  PAUSED: 'info',
  ARCHIVED: 'neutral',
}
export const sequenceStatusOptions = option(SEQUENCE_STATUS_LABEL)
export const SequenceStatusBadge = ({ status }: { status: SequenceStatus }) => (
  <StatusBadge tone={SEQUENCE_TONE[status]}>{SEQUENCE_STATUS_LABEL[status]}</StatusBadge>
)

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
}
const CAMPAIGN_TONE: Record<CampaignStatus, StatusTone> = {
  DRAFT: 'warning',
  SCHEDULED: 'info',
  ACTIVE: 'success',
  PAUSED: 'info',
  COMPLETED: 'neutral',
  ARCHIVED: 'neutral',
}
export const campaignStatusOptions = option(CAMPAIGN_STATUS_LABEL)
export const CampaignStatusBadge = ({ status }: { status: CampaignStatus }) => (
  <StatusBadge tone={CAMPAIGN_TONE[status]}>{CAMPAIGN_STATUS_LABEL[status]}</StatusBadge>
)

/** What a follow-up shows: a scheduled one past its date is overdue. */
export type FollowUpDisplay = FollowUpStatus | 'OVERDUE'
export const FOLLOW_UP_LABEL: Record<FollowUpDisplay, string> = {
  SCHEDULED: 'Upcoming',
  OVERDUE: 'Overdue',
  COMPLETED: 'Completed',
  SKIPPED: 'Skipped',
}
const FOLLOW_UP_TONE: Record<FollowUpDisplay, StatusTone> = {
  SCHEDULED: 'info',
  OVERDUE: 'danger',
  COMPLETED: 'success',
  SKIPPED: 'neutral',
}
export const followUpOptions = option(FOLLOW_UP_LABEL)
export const FollowUpBadge = ({ status }: { status: FollowUpDisplay }) => (
  <StatusBadge tone={FOLLOW_UP_TONE[status]}>{FOLLOW_UP_LABEL[status]}</StatusBadge>
)

/** Words for a template category such as SPEED_TO_LEAD. */
export const CATEGORY_LABEL: Record<string, string> = {
  CONSENT: 'Consent',
  SPEED_TO_LEAD: 'Speed to lead',
  MILESTONE: 'Loan milestone',
  CONDITION: 'Loan condition',
  RE_ENGAGEMENT: 'Re-engagement',
  NURTURE: 'Nurture',
  DEADLINE: 'Contract deadline',
  SHOWING: 'Showing',
  OPEN_HOUSE: 'Open house',
  NEWSLETTER: 'Newsletter',
}
