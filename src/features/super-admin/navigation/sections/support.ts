import { FlagIcon, LifeBuoyIcon, MessagesSquareIcon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Support. */
export const supportSection: NavGroup = {
  id: 'support',
  label: 'Support',
  icon: LifeBuoyIcon,
  items: [
    {
      label: 'Support Tickets',
      href: '/super-admin/support-tickets',
      visibility: 'COMMON',
      icon: LifeBuoyIcon,
      description: 'Tickets from tenants and white-label partners.',
      source: '1.8 Support & Escalation Access',
    },
    {
      label: 'Support Messages',
      href: '/super-admin/support-messages',
      visibility: 'COMMON',
      icon: MessagesSquareIcon,
      description: 'Conversations attached to support tickets.',
      source: '1.8 Support & Escalation Access',
    },
    {
      // added
      label: 'Escalations',
      href: '/super-admin/escalations',
      visibility: 'COMMON',
      icon: FlagIcon,
      description: 'Tickets escalated from white-label admins supporting their own sub-tenants.',
      source: '1.8 Support & Escalation Access',
    },
  ],
}
