import { Building2Icon, BuildingIcon, SlidersHorizontalIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Organization Settings. The account's own profile and defaults, read from the tenant record and
 * `tenant-settings.json`. The call windows, frequency caps, SLA defaults and default lead routing in that file already
 * have their pages (Communication Settings, SLA & Escalations, Lead Routing), so they are not repeated here.
 *
 * The permissions data has no `tenant_setting` or `tenant:update` permission for a Team Admin, so both items use
 * `team:update`, which only the Team Admin and Super Admin roles hold. Replace it when a dedicated permission is added.
 * There is no Security & Access or general Integrations item: no permission, module or Tier C feature supports them.
 */
export const organizationSettingsSection: TeamAdminNavGroup = {
  id: 'organization-settings',
  label: 'Organization Settings',
  icon: Building2Icon,
  items: [
    {
      label: 'Organization Profile',
      href: '/team-admin/organization-profile',
      visibility: 'COMMON',
      icon: BuildingIcon,
      description: 'The name, headquarters, time zone and domain of the account, and the CRMs it uses.',
      source:
        'tenants.json (name, headquarters, timezone, primaryDomain, verticals); 1.2 Tier C account management',
      permission: 'team:update',
    },
    {
      label: 'Organization Preferences',
      href: '/team-admin/organization-preferences',
      visibility: 'PRODUCT_SPECIFIC',
      icon: SlidersHorizontalIcon,
      description:
        'AI feature switches, human review of AI drafts and task status labels for the selected CRM.',
      source:
        'tenant-settings.json (aiToggles, hitlRequired, taskStatusLabels); 1.3 AI safety; 8.2.1.3 Statuses',
      permission: 'team:update',
    },
  ],
}
