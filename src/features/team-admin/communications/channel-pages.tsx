'use client'

import {
  MailIcon,
  MessageSquareTextIcon,
  MicIcon,
  MicOffIcon,
  PhoneCallIcon,
  ShieldCheckIcon,
  TruckIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ConversationWorkspace } from '@/features/super-admin/communication/inbox/conversation-workspace'
import { CallsView } from '@/features/team-admin/communications/calls/calls-screen'
import { EmailClient } from '@/features/team-admin/communications/email/email-client'
import { CallLogsPage } from '@/features/super-admin/communication/phone/call-logs-page'
import { DeliveryLogsPage } from '@/features/super-admin/communication/delivery-logs/delivery-logs-page'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { withCommunicationScope } from '@/features/team-admin/communications/communication-scope'
import { callUsage } from '@/features/team-admin/communications/delivery-model'
import { EmailDeliveryExtras, SmsDeliveryExtras } from '@/features/team-admin/communications/delivery-extras'
import { TeamChat } from '@/features/team-admin/communications/team-chat'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import type { CrmModule } from '@/lib/crm-module'

const SMS_VIEWS: readonly ViewOption[] = [
  { value: 'conversations', label: 'Conversations', icon: MessageSquareTextIcon },
  { value: 'delivery', label: 'Delivery & credits', icon: TruckIcon },
]
const EMAIL_VIEWS: readonly ViewOption[] = [
  { value: 'conversations', label: 'Conversations', icon: MailIcon },
  { value: 'delivery', label: 'Delivery & engagement', icon: TruckIcon },
]
const SMS_CHANNELS = ['SMS'] as const
const COMPOSE_SMS = ['SMS'] as const

/** Team Inbox: the team's own chat, as a chat window. */
export const TeamInboxScreen = withCommunicationScope(function TeamInboxScreen({ people }) {
  return <TeamChat people={people} />
})

/** SMS: text conversations, and what the texts cost. */
export const SmsScreen = withCommunicationScope(function SmsScreen({ crm }) {
  const view = useView(SMS_VIEWS)
  return (
    <div className="flex w-full flex-col gap-6">
      <ViewSwitch views={SMS_VIEWS} current={view} path={crmPath(crm, '/team-admin/sms')} label="SMS views" />
      {view === 'delivery' ? (
        <DeliveryLogsPage
          crm={crm}
          channel="SMS"
          title="SMS delivery & credits"
          description="What happened to each text: delivered, failed or stopped before sending, and the credits the texts used."
          extra={<SmsDeliveryExtras crm={crm} />}
        />
      ) : (
        <ConversationWorkspace
          crm={crm}
          title="SMS"
          description="One-to-one text conversations with your contacts. A reply is checked against the contact's SMS consent and the do-not-call lists; nothing is actually sent."
          crumb="SMS"
          channels={SMS_CHANNELS}
          composeChannels={COMPOSE_SMS}
          composeLabel="New text"
          noun="conversations"
        />
      )}
    </div>
  )
})

/** Email: email conversations, and their opens, clicks and bounces. */
export const EmailScreen = withCommunicationScope(function EmailScreen({ crm }) {
  const view = useView(EMAIL_VIEWS)
  return (
    <div className="flex w-full flex-col gap-6">
      <ViewSwitch
        views={EMAIL_VIEWS}
        current={view}
        path={crmPath(crm, '/team-admin/email')}
        label="Email views"
      />
      {view === 'delivery' ? (
        <DeliveryLogsPage
          crm={crm}
          channel="EMAIL"
          title="Email delivery & engagement"
          description="What happened to each email: delivered, bounced or stopped before sending, and who opened or clicked."
          extra={<EmailDeliveryExtras crm={crm} />}
        />
      ) : (
        <EmailClient crm={crm} />
      )}
    </div>
  )
})

function CallUsageCards({ crm }: { crm: CrmModule }) {
  const { data } = useCommunication(crm)
  const usage = useMemo(() => callUsage(data.calls), [data.calls])
  return (
    <StatGrid>
      <StatCard
        label="Billed minutes"
        value={usage.billedMinutes}
        hint="Each call rounded up to the minute"
        icon={PhoneCallIcon}
      />
      <StatCard label="Recorded calls" value={usage.recorded} hint="Details only: no audio" icon={MicIcon} />
      <StatCard
        label="Notice played"
        value={`${usage.disclosed} of ${usage.recorded}`}
        hint="Recordings that began with the recording notice"
        icon={ShieldCheckIcon}
      />
      <StatCard
        label="Connected, not recorded"
        value={usage.unrecordedConnected}
        hint="Talked, but no recording was kept"
        icon={MicOffIcon}
      />
    </StatGrid>
  )
}

/** Calls: a dialer (the contacts to call and a dialing session), the call settings, and the call logs and recordings. */
export const CallsScreen = withCommunicationScope(function CallsScreen({ crm, people }) {
  return (
    <CallsView
      crm={crm}
      people={people}
      reports={<CallLogsPage crm={crm} extra={<CallUsageCards crm={crm} />} />}
    />
  )
})
