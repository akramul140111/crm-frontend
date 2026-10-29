'use client'

import { ConversationWorkspace } from '@/features/super-admin/communication/inbox/conversation-workspace'
import type { CrmModule } from '@/lib/crm-module'

const CHANNELS = ['SMS'] as const
const COMPOSE = ['SMS'] as const

/** SMS Inbox: the text conversations of one CRM. Texts are simulated and checked against SMS consent. */
export function SmsInboxPage({ crm }: { crm: CrmModule }) {
  return (
    <ConversationWorkspace
      crm={crm}
      title="SMS Inbox"
      description="One-to-one text conversations with the contacts of this CRM. Replies are simulated and checked against the contact's SMS consent; nothing is sent."
      crumb="SMS Inbox"
      channels={CHANNELS}
      composeChannels={COMPOSE}
      composeLabel="New text"
      noun="conversations"
    />
  )
}
