import {
  GaugeIcon,
  LayoutDashboardIcon,
  PhoneForwardedIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UsersIcon,
} from 'lucide-react'
import { SUPER_ADMIN_HOME } from '@/features/super-admin/navigation/paths'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Platform & Ecosystem Control. */
export const platformSection: NavGroup = {
  id: 'platform',
  label: 'Platform & Ecosystem Control',
  icon: LayoutDashboardIcon,
  items: [
    {
      label: 'Overview',
      href: SUPER_ADMIN_HOME,
      visibility: 'COMMON',
      icon: LayoutDashboardIcon,
      description: 'Platform-wide snapshot of tenants, users, revenue and system status.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
    {
      label: 'Users and Team Management',
      href: '/super-admin/users',
      visibility: 'COMMON',
      icon: UsersIcon,
      description: 'Internal teams and staff of the Super Admin organisation, and their job roles.',
      source: '1.1 Identity & Access Management; 1.2 Tier A',
    },
    {
      label: 'Global Role and Permissions',
      href: '/super-admin/roles',
      visibility: 'COMMON',
      icon: ShieldCheckIcon,
      description: 'Preset roles, the custom role builder and the permission matrix.',
      source: '1.1 Hierarchical RBAC Matrix',
    },
    {
      label: 'Rate Limits',
      href: '/super-admin/rate-limits',
      visibility: 'PRODUCT_SPECIFIC',
      icon: GaugeIcon,
      description: 'API and file-upload rate limits enforced per tenant.',
      source: '1.3 System Rate Limiting',
    },
    {
      // added
      label: 'Login As Sessions',
      href: '/super-admin/impersonation',
      visibility: 'PRODUCT_SPECIFIC',
      icon: UserCogIcon,
      description: 'Impersonation sessions for support, each one recorded in the audit trail.',
      source: '1.1 Admin Impersonation (Login-As)',
    },
    {
      // added
      label: 'Call Routing',
      href: '/super-admin/call-routing',
      visibility: 'PRODUCT_SPECIFIC',
      icon: PhoneForwardedIcon,
      description: 'Call routing, escalation rules and queue limits.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
  ],
}
