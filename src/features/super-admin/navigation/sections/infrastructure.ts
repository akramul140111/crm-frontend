import { HeartPulseIcon, PlugIcon, SettingsIcon, WebhookIcon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Infrastructure & Settings. */
export const infrastructureSection: NavGroup = {
  id: 'infrastructure',
  label: 'Infrastructure & Settings',
  icon: SettingsIcon,
  items: [
    {
      label: 'System Health',
      href: '/super-admin/system-health',
      visibility: 'COMMON',
      icon: HeartPulseIcon,
      description: 'Service status, background jobs and platform performance.',
      source: '1.5 Automated Billing Lifecycle (cron jobs); 1.3 System Rate Limiting',
    },
    {
      label: 'Integrations',
      href: '/super-admin/integrations',
      visibility: 'COMMON',
      icon: PlugIcon,
      description: 'Payment, calling, email, calendar, LOS and lead-source integrations.',
      source: '2.5 Integrations & Ecosystem; Layer 3',
    },
    {
      // added
      label: 'Webhooks',
      href: '/super-admin/webhooks',
      visibility: 'COMMON',
      icon: WebhookIcon,
      description: 'Incoming and outgoing webhooks for external system triggers.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
    {
      label: 'Settings',
      href: '/super-admin/settings',
      visibility: 'COMMON',
      icon: SettingsIcon,
      description: 'System-wide templates, permissions and compliance settings.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
  ],
}
