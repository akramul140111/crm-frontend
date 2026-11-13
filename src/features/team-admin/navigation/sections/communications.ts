import {
  BotMessageSquareIcon,
  InboxIcon,
  MailIcon,
  MessageSquareTextIcon,
  MessagesSquareIcon,
  PhoneCallIcon,
} from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Communications. The conversations of the account by channel. A Team Admin can read the
 * communication archive and the call recordings, and approve AI drafts; sending is done by the loan officers, realtors and
 * assistants, so these pages are for oversight. The communication tools that are set up once (templates, sequences,
 * campaigns, consent) are in Outreach & Compliance.
 */
export const communicationsSection: TeamAdminNavGroup = {
  id: 'communications',
  label: 'Communications',
  icon: MessagesSquareIcon,
  items: [
    {
      label: 'Team Inbox',
      href: '/team-admin/team-inbox',
      visibility: 'PRODUCT_SPECIFIC',
      icon: InboxIcon,
      description:
        'Shared inboxes across texts, email and voicemail, with assignment and notes, and the team’s own chat.',
      source: '2.4 Team inbox; 8.3 Team chat and group chat; 1.6 Communication archive',
      permission: 'communication:read',
    },
    {
      label: 'SMS',
      href: '/team-admin/sms',
      visibility: 'PRODUCT_SPECIFIC',
      icon: MessageSquareTextIcon,
      description: 'Text conversations and their delivery, with credits used.',
      source: '2.4 SMS; 1.6 Communication archive',
      permission: 'communication:read',
    },
    {
      label: 'Email',
      href: '/team-admin/email',
      visibility: 'PRODUCT_SPECIFIC',
      icon: MailIcon,
      description: 'Email conversations, opens, clicks and bounces.',
      source: '2.4 Email; 2.5 Secure email; 1.6 Communication archive',
      permission: 'communication:read',
    },
    {
      label: 'Calls',
      href: '/team-admin/calls',
      visibility: 'PRODUCT_SPECIFIC',
      icon: PhoneCallIcon,
      description: 'Call logs, recordings and outcomes, and the web phone.',
      source: '2.4 Web phone and click-to-call; 1.2 Tier C recordings',
      permission: 'call_recording:read',
    },
    {
      label: 'AI Draft Approvals',
      href: '/team-admin/ai-draft-approvals',
      visibility: 'PRODUCT_SPECIFIC',
      icon: BotMessageSquareIcon,
      description: 'AI-written texts, emails and voicemail scripts waiting for a person to approve them.',
      source: '1.3 AI safety, human review; 4.2 AI drafting',
      permission: 'ai_draft:approve',
      modules: ['module_ai_drafting', 'module_ai_nurture_bot'],
    },
  ],
}
