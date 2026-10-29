'use client'

import { ConversationWorkspace } from '@/features/super-admin/communication/inbox/conversation-workspace'
import type { CrmModule } from '@/lib/crm-module'

const CHANNELS = ['SMS', 'EMAIL', 'CALL'] as const
const COMPOSE = ['SMS', 'EMAIL'] as const

/** Team Inbox: the conversations of one CRM that sit in a shared inbox, across texts, email and voicemail. */
export function TeamInboxPage({ crm }: { crm: CrmModule }) {
  return (
    <ConversationWorkspace
      crm={crm}
      title="Team Inbox"
      description="Shared inboxes for this CRM, across texts, email and voicemail. Assign or reassign a conversation, add internal notes, then resolve or reopen it."
      crumb="Team Inbox"
      channels={CHANNELS}
      teamOnly
      composeChannels={COMPOSE}
      composeLabel="New message"
      noun="conversations"
    />
  )
}
