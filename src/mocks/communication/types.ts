import type { CrmModule } from '@/lib/crm-module'

/**
 * Types of the sample data behind the Communication & Conversations pages. Every record belongs to one CRM
 * (`crm`), and ids are prefixed per CRM (`mtg_…`, `rlt_…`) so a record can never be matched to the other CRM.
 * Value sets that come from the generated package (`17-communication`, `19-compliance`, `21-marketing`) keep
 * their names; the few values added for the prototype are marked "prototype" below.
 */

/** Channels a consent is recorded for (`consent-records.json`: EMAIL, SMS, CALL, RECORDING). */
export const CONSENT_CHANNELS = ['SMS', 'EMAIL', 'CALL', 'RECORDING'] as const
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number]

/** Channels with message history (`communications.json`: SMS, EMAIL, CALL). A CALL conversation is a voicemail. */
export type ConversationChannel = 'SMS' | 'EMAIL' | 'CALL'
export type MessageChannel = 'SMS' | 'EMAIL'

export type Direction = 'INBOUND' | 'OUTBOUND'

export interface Contact {
  id: string
  crm: CrmModule
  tenantId: string
  fullName: string
  firstName: string
  email: string
  phone: string
  timezone: string
  /** What the contact is to the tenant, in the CRM's own words (borrower, buyer, seller, referral partner). */
  role: string
  /** The loan, transaction or listing this contact is linked to, if any. */
  record: { kind: 'LEAD' | 'LOAN' | 'TRANSACTION' | 'LISTING'; id: string; label: string } | null
  ownerUserId: string
}

/** `communications.status` values that apply to a message. */
export type MessageStatus = 'RECEIVED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'BLOCKED' | 'BOUNCED'

/** `communications.blockReason` values, plus `STATE_DNC` and `EMAIL_SUPPRESSED` (prototype: the state DNC list and the 9.2 bounce and suppression list). */
export type BlockReason =
  'NO_VALID_CONSENT' | 'NO_EMAIL_ADDRESS' | 'INTERNAL_DNC' | 'FEDERAL_DNC' | 'STATE_DNC' | 'EMAIL_SUPPRESSED'

export interface Message {
  id: string
  conversationId: string
  direction: Direction
  subject: string | null
  body: string
  at: string
  /** The staff member who wrote an outbound message; null for an inbound one. */
  authorUserId: string | null
  status: MessageStatus
  blockReason: BlockReason | null
  /** True for a message written in this browser tab. Nothing was sent: there is no SMS or email provider. */
  simulated: boolean
}

export type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'ARCHIVED'

export interface InternalNote {
  id: string
  authorUserId: string
  body: string
  at: string
}

export interface Conversation {
  id: string
  crm: CrmModule
  channel: ConversationChannel
  contactId: string
  subject: string | null
  assigneeUserId: string | null
  status: ConversationStatus
  unread: boolean
  /** The shared team inbox it sits in, or null when it is one person's conversation. */
  inboxId: string | null
  notes: InternalNote[]
  /** Starred by a person in this browser tab. The sample data has none. */
  starred?: boolean
}

export interface TeamInbox {
  id: string
  crm: CrmModule
  tenantId: string
  name: string
  channels: ConversationChannel[]
  memberUserIds: string[]
  address: string
}

export type CallDisposition = 'CONNECTED' | 'VOICEMAIL' | 'NO_ANSWER' | 'NOT_PLACED'

export interface RecordingMeta {
  durationSeconds: number
  /** The RECORDING consent that covered it (`call-logs.recordingConsentRecordId`). */
  consentEventId: string | null
  disclosurePlayed: boolean
  retentionUntil: string
}

export interface CallLog {
  id: string
  crm: CrmModule
  contactId: string
  direction: Direction
  assigneeUserId: string
  disposition: CallDisposition
  startedAt: string
  durationSeconds: number
  /** Recording details only. The prototype has no audio. */
  recording: RecordingMeta | null
  summary: string | null
  blockReason: BlockReason | null
  /** True for a call made with the practice dialer in this tab: no call was placed. */
  simulated: boolean
}

export type TemplateStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED'

export interface Template {
  id: string
  crm: CrmModule
  channel: MessageChannel
  category: string
  name: string
  subject: string | null
  body: string
  /** A short reusable snippet, not a full message (`communication-templates.isSnippet`). */
  isSnippet: boolean
  approvedForAiUse: boolean
  status: TemplateStatus
  updatedAt: string
  updatedByUserId: string
}

export type SequenceStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
export type StepChannel = 'SMS' | 'EMAIL' | 'CALL'

export interface SequenceStep {
  id: string
  order: number
  channel: StepChannel
  delayHours: number
  templateId: string | null
  /** A call step creates a task for the assignee (`sequence-steps.createsTask`). */
  createsTask: boolean
}

export interface Sequence {
  id: string
  crm: CrmModule
  name: string
  description: string
  status: SequenceStatus
  exitOnReply: boolean
  respectsCallWindow: boolean
  steps: SequenceStep[]
  enrollments: { active: number; completed: number; exited: number }
  createdByUserId: string
  createdAt: string
  updatedAt: string
}

export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'
export type CampaignType =
  'EMAIL_DRIP' | 'RE_ENGAGEMENT' | 'MARKET_UPDATE' | 'OPEN_HOUSE_INVITE' | 'NEW_LISTING'

export interface CampaignStep {
  id: string
  order: number
  triggerType: 'TIME_DELAY' | 'EVENT'
  delayHours: number
  /** Only for a conditional step, such as "Opened the previous email". */
  condition: string | null
  templateId: string | null
}

export interface CampaignMetrics {
  recipients: number
  sent: number
  delivered: number
  opened: number
  clicked: number
  replied: number
  bounced: number
  unsubscribed: number
  suppressed: number
}

export interface Campaign {
  id: string
  crm: CrmModule
  name: string
  campaignType: CampaignType
  channel: MessageChannel
  audience: string
  audienceSize: number
  status: CampaignStatus
  steps: CampaignStep[]
  startAt: string | null
  endAt: string | null
  metrics: CampaignMetrics
  createdByUserId: string
  createdAt: string
}

export type PlaybookStatus = 'ACTIVE' | 'PAUSED'

export interface PlaybookStep {
  id: string
  /** The CRM's own name for the step, such as REFI_CHECK_IN (mortgage) or HOME_ANNIVERSARY (realtor). */
  key: string
  label: string
  offsetDays: number
  channel: StepChannel
  templateId: string | null
}

/** A post-closing schedule: the follow-up steps, in days after closing, that each closed file gets. */
export interface Playbook {
  id: string
  crm: CrmModule
  name: string
  description: string
  status: PlaybookStatus
  steps: PlaybookStep[]
}

export type FollowUpStatus = 'SCHEDULED' | 'COMPLETED' | 'SKIPPED'

export interface FollowUp {
  id: string
  crm: CrmModule
  playbookId: string
  contactId: string
  /** The closed loan or transaction, in words. */
  recordLabel: string
  closedOn: string
  stepKey: string
  label: string
  channel: StepChannel
  templateId: string | null
  dueOn: string
  status: FollowUpStatus
  assigneeUserId: string
  note: string
  history: { at: string; byUserId: string | null; text: string }[]
}

export type ConsentStatus = 'GRANTED' | 'REVOKED' | 'EXPIRED'
export type ConsentSource =
  | 'CONSENT_PAGE'
  | 'WEB_FORM'
  | 'PORTAL'
  | 'SMS_KEYWORD'
  | 'IMPORT'
  | 'OPEN_HOUSE_SIGNIN'
  | 'SYSTEM_EXPIRY'
  | 'API_LEAD_PROVIDER'
  | 'ADMIN'

/** One row of the append-only consent history. Revoking or expiring a consent adds a row; none is edited. */
export interface ConsentEvent {
  id: string
  crm: CrmModule
  contactId: string
  channel: ConsentChannel
  status: ConsentStatus
  at: string
  source: ConsentSource
  byUserId: string | null
  validUntil: string | null
  disclosureVersion: string | null
  note: string
}

export type ConsentRequestStatus = 'SENT' | 'COMPLETED' | 'EXPIRED'

/** An "ask permission" request. In the prototype nothing is sent. */
export interface ConsentRequest {
  id: string
  crm: CrmModule
  contactId: string
  channelsRequested: ConsentChannel[]
  sentVia: MessageChannel
  status: ConsentRequestStatus
  sentAt: string
  expiresAt: string
  completedAt: string | null
}

export type DncListType = 'FEDERAL' | 'STATE' | 'INTERNAL'

export interface DncEntry {
  id: string
  crm: CrmModule
  contactId: string
  phone: string
  listType: DncListType
  status: 'ACTIVE' | 'RELEASED'
  addedAt: string
}

export type SuppressionReason = 'HARD_BOUNCE' | 'UNSUBSCRIBE' | 'SPAM_COMPLAINT' | 'MANUAL'

export interface EmailSuppression {
  id: string
  crm: CrmModule
  contactId: string
  email: string
  reason: SuppressionReason
  addedAt: string
  status: 'ACTIVE' | 'REMOVED'
}

export type ActivityKind = 'ASSIGNMENT' | 'STATUS_CHANGE' | 'NOTE' | 'FOLLOW_UP'

/** A change made by staff that is not a message, call or consent: assignment, status, note, follow-up. */
export interface ActivityEvent {
  id: string
  crm: CrmModule
  contactId: string
  kind: ActivityKind
  at: string
  byUserId: string | null
  text: string
  /** Where the change happened, so the timeline can link to it. */
  ref: { type: 'conversation' | 'followUp'; id: string } | null
}

export type DeliveryStatus = 'SENT' | 'DELIVERED' | 'FAILED' | 'BLOCKED' | 'BOUNCED'

/** What happened to one outbound SMS or email. Mock events: no provider has confirmed any of them. */
export interface DeliveryLog {
  id: string
  crm: CrmModule
  channel: MessageChannel
  contactId: string
  recipient: string
  /** The first words of a text, or the subject of an email. */
  preview: string
  /** Only email has a documented provider name (`email-logs.provider`); SMS has none. */
  provider: string | null
  status: DeliveryStatus
  failureReason: string | null
  at: string
  /** Email only (`email-logs.opened`, `clicked`, `bounced`). */
  opened: boolean
  clicked: boolean
  bounceType: 'HARD' | 'SOFT' | null
  /** Where the event came from. Both are mock: SEED is sample data, SIMULATED was made in this tab. */
  origin: 'SEED' | 'SIMULATED'
  /** The conversation message it belongs to, or null for a sequence or campaign send. */
  messageId: string | null
  source: 'CONVERSATION' | 'SEQUENCE' | 'CAMPAIGN'
}

export interface BusinessHours {
  days: ('MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN')[]
  start: string
  end: string
  timezone: string
}

export interface IntegrationIndicator {
  id: string
  name: string
  purpose: string
  status: 'CONNECTED' | 'NOT_CONNECTED' | 'MOCK'
  /** Where it is managed, since credentials never appear here. */
  managedIn: string
}

/** The communication preferences of one CRM. No credential or provider secret is ever stored here. */
export interface CommunicationSettings {
  crm: CrmModule
  senderName: string
  fromEmail: string
  replyToEmail: string
  /** The number texts come from, as shown to contacts. */
  smsSenderNumber: string
  signature: string
  businessHours: BusinessHours
  outsideHoursAutoReply: boolean
  outsideHoursMessage: string
  frequencyCaps: { smsPerContactPerWeek: number; emailPerContactPerWeek: number }
  notifications: {
    newInboundMessage: boolean
    assignmentChanged: boolean
    missedCall: boolean
    followUpDue: boolean
    consentChanged: boolean
    digest: 'OFF' | 'DAILY' | 'WEEKLY'
  }
  unsubscribe: {
    footerText: string
    honorKeywords: boolean
    optOutKeywords: string[]
    confirmationReply: string
    addEmailsToSuppression: boolean
  }
  retention: { messagesMonths: number; recordingsMonths: number; deliveryLogsMonths: number }
  integrations: IntegrationIndicator[]
  updatedAt: string
  updatedByUserId: string
}

/** Everything the Communication pages keep for one CRM. */
export interface CrmCommunicationData {
  contacts: Contact[]
  inboxes: TeamInbox[]
  conversations: Conversation[]
  messages: Message[]
  calls: CallLog[]
  templates: Template[]
  sequences: Sequence[]
  campaigns: Campaign[]
  playbooks: Playbook[]
  followUps: FollowUp[]
  consentEvents: ConsentEvent[]
  consentRequests: ConsentRequest[]
  dncEntries: DncEntry[]
  suppressions: EmailSuppression[]
  activity: ActivityEvent[]
  deliveryLogs: DeliveryLog[]
  settings: CommunicationSettings
}
