import {
  FileTextIcon,
  MegaphoneIcon,
  RepeatIcon,
  Settings2Icon,
  ShieldCheckIcon,
  SendIcon,
} from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Outreach & Compliance. What the account sets up once so that its people can reach contacts the right
 * way: message templates, follow-up sequences (including post-closing follow-up), campaigns, the consent and do-not-call
 * lists, and the call windows and frequency caps.
 */
export const outreachComplianceSection: TeamAdminNavGroup = {
  id: 'outreach-compliance',
  label: 'Outreach & Compliance',
  icon: SendIcon,
  items: [
    {
      label: 'Templates',
      href: '/team-admin/templates',
      visibility: 'PRODUCT_SPECIFIC',
      icon: FileTextIcon,
      description: 'Text, email and voicemail templates and snippets for the account.',
      source: '2.4 Templates and snippets; 1.2 Tier C templates',
      permission: 'communication_template:read',
    },
    {
      label: 'Follow-Up Sequences',
      href: '/team-admin/follow-up-sequences',
      visibility: 'PRODUCT_SPECIFIC',
      icon: RepeatIcon,
      description: 'Follow-up reminders and sequences, and the post-closing follow-up playbook.',
      source: '2.3 Follow-up reminders and sequences; 5.1 Post-close retention playbook',
      permission: 'workflow_automation:read',
    },
    {
      label: 'Campaigns',
      href: '/team-admin/campaigns',
      visibility: 'PRODUCT_SPECIFIC',
      icon: MegaphoneIcon,
      description:
        'Email drip, keyword, market update, open house and re-engagement campaigns, with results.',
      source: '9.1 Marketing and social media; 9.2 Email marketing; 8.1 Campaigns',
      permission: 'marketing_campaign:read',
      modules: ['module_email_marketing', 'module_marketing_tools'],
    },
    {
      label: 'Consent & DNC',
      href: '/team-admin/consent-dnc',
      visibility: 'COMMON',
      icon: ShieldCheckIcon,
      description: 'Consent records and the do-not-call list of the account, shared by both CRMs.',
      source: '1.3 Consent Vault; 8.4 Bulk DNC scrubber',
      permission: 'dnc_list:read',
    },
    {
      label: 'Communication Settings',
      href: '/team-admin/communication-settings',
      visibility: 'PRODUCT_SPECIFIC',
      icon: Settings2Icon,
      description: 'Call windows in the contact’s time zone, and text, email and call frequency caps.',
      source: '1.3 Dynamic call windows; 1.3 Frequency caps; 1.2 Tier C call windows and SMS caps',
      permission: 'call_window_rule:read',
    },
  ],
}
