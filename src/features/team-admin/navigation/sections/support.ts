import { LifeBuoyIcon, MessagesSquareIcon, TicketIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/** Sidebar section: Help & Support. A Team Admin can open and follow support tickets with the platform. */
export const supportSection: TeamAdminNavGroup = {
  id: 'support',
  label: 'Help & Support',
  icon: LifeBuoyIcon,
  items: [
    {
      label: 'Support Tickets',
      href: '/team-admin/support-tickets',
      visibility: 'COMMON',
      icon: TicketIcon,
      description: 'Open a ticket with the platform team and follow the answers.',
      source: '1.8 Support and escalation access (helpdesk)',
      permission: 'support_ticket:read',
    },
    {
      label: 'Support Message',
      href: '/team-admin/support-messages',
      visibility: 'COMMON',
      icon: MessagesSquareIcon,
      description: 'Every conversation with the support team in one place, with unread replies marked.',
      source: '1.8 Support and escalation access (helpdesk)',
      permission: 'support_ticket:read',
    },
  ],
}
