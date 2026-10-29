import { ClipboardCheckIcon, HandshakeIcon, NetworkIcon, PackageIcon, PercentIcon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: White Label Partners. */
export const whiteLabelSection: NavGroup = {
  id: 'white-label',
  label: 'White Label Partners',
  icon: HandshakeIcon,
  items: [
    {
      label: 'White Label Partners',
      href: '/super-admin/white-label-partners',
      visibility: 'PRODUCT_SPECIFIC',
      icon: HandshakeIcon,
      description: 'Provision, suspend and manage reseller accounts.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
    {
      label: 'White Label Partner Applications',
      href: '/super-admin/white-label-applications',
      visibility: 'PRODUCT_SPECIFIC',
      icon: ClipboardCheckIcon,
      description: 'Reseller applications waiting for approval.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
    {
      label: 'All Sub Tenants',
      href: '/super-admin/sub-tenants',
      visibility: 'PRODUCT_SPECIFIC',
      icon: NetworkIcon,
      description: 'Sub-tenant accounts created under each reseller.',
      source: '1.2 Tier B, Sub-Tenant & Tier Management',
    },
    {
      label: 'All Plans',
      href: '/super-admin/partner-plans',
      visibility: 'PRODUCT_SPECIFIC',
      icon: PackageIcon,
      description: 'Reseller pricing tiers and custom plan packages.',
      source: '1.2 Tier B, Sub-Tenant & Tier Management',
    },
    {
      // added
      label: 'Revenue Share and Commission',
      href: '/super-admin/revenue-share',
      visibility: 'PRODUCT_SPECIFIC',
      icon: PercentIcon,
      description: 'Reseller commissions and the platform revenue share taken at payment time.',
      source: '1.2 Tier A (master view of reseller commissions); Tier B (revenue share)',
    },
  ],
}
