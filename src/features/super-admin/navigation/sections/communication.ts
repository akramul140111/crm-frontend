import { InboxIcon, MessagesSquareIcon, Settings2Icon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/**
 * Sidebar section: Communication & Conversations. The Super Admin only keeps the Team Inbox and the Communication
 * Settings. The other communication features (SMS and Email inboxes, Web Phone, Call Logs, Templates, Sequences,
 * Campaigns, Post-Closing Follow-Up, Delivery Logs, Timeline, Consent Management) belong to the Team Admin / Tenant
 * Admin panel and are built there later; their components stay in `features/super-admin/communication/` unrouted.
 */
export const communicationSection: NavGroup = {
  id: 'communication',
  label: 'Communication & Conversations',
  icon: MessagesSquareIcon,
  items: [
    {
      label: 'Team Inbox',
      href: '/super-admin/team-inbox',
      visibility: 'PRODUCT_SPECIFIC',
      icon: InboxIcon,
      description: 'Shared inboxes across texts, email and voicemail.',
      source: '2.4 Team inbox',
    },
    {
      label: 'Communication Settings',
      href: '/super-admin/communication-settings',
      visibility: 'PRODUCT_SPECIFIC',
      icon: Settings2Icon,
      description: 'Sender identity, hours, limits, opt-out and retention.',
      source: '1.3 Call windows and frequency caps; 2.4 Communication',
    },
  ],
}
