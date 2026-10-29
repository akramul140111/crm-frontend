'use client'

import { ConversationWorkspace } from '@/features/super-admin/communication/inbox/conversation-workspace'
import type { CrmModule } from '@/lib/crm-module'

const CHANNELS = ['EMAIL'] as const
const COMPOSE = ['EMAIL'] as const

/** Email Inbox: the email threads of one CRM. Emails are simulated and checked against email consent and suppression. */
export function EmailInboxPage({ crm }: { crm: CrmModule }) {
  return (
    <ConversationWorkspace
      crm={crm}
      title="Email Inbox"
      description="Email threads with the contacts of this CRM. Replies are simulated and checked against email consent and the suppression list; no email is sent."
      crumb="Email Inbox"
      channels={CHANNELS}
      composeChannels={COMPOSE}
      composeLabel="New email"
      noun="threads"
    />
  )
}
