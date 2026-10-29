import { Building2Icon, ClipboardListIcon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Tenants. */
export const tenantsSection: NavGroup = {
  id: 'tenants',
  label: 'Tenants',
  icon: Building2Icon,
  items: [
    {
      label: 'All Tenants',
      href: '/super-admin/tenants',
      visibility: 'PRODUCT_SPECIFIC',
      icon: Building2Icon,
      description: 'Every tenant with its plan, modules, status and usage.',
      source: '1.2 Tier A; 1.3 No-Code Module Manager',
    },
    {
      label: 'Tenant Applications',
      href: '/super-admin/tenant-applications',
      visibility: 'PRODUCT_SPECIFIC',
      icon: ClipboardListIcon,
      description: 'New tenant requests waiting for review and provisioning.',
      source: '1.8 Onboarding & Tenant Provisioning Flow',
    },
  ],
}
