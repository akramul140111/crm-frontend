import { NetworkIcon, ShieldCheckIcon, UserPlusIcon, UsersIcon, UsersRoundIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Users & Teams. The people of the account and what each may do. The Team Admin is the admin of the
 * whole account (the PDF names no separate Tenant Admin), so it manages every user, role, team and branch of its own
 * tenant, and re-allocates seats. It never sees another tenant.
 */
export const usersTeamsSection: TeamAdminNavGroup = {
  id: 'users-teams',
  label: 'Users & Teams',
  icon: UsersRoundIcon,
  items: [
    {
      label: 'Users',
      href: '/team-admin/users',
      visibility: 'COMMON',
      icon: UsersIcon,
      description: 'Every user of the account: role, team, CRM access and status.',
      source: '1.2 Tier C user and role management; 1.1 Role-based access',
      permission: 'user:read',
    },
    {
      label: 'Teams & Branches',
      href: '/team-admin/teams-branches',
      visibility: 'PRODUCT_SPECIFIC',
      icon: NetworkIcon,
      description: 'Branches, departments, teams and sub-teams, and who is in them.',
      source: '1.2 Tier C sub-team hierarchy',
      permission: 'team:read',
    },
    {
      label: 'Roles & Permissions',
      href: '/team-admin/roles-permissions',
      visibility: 'COMMON',
      icon: ShieldCheckIcon,
      description: 'Preset and custom roles, and what each can view, create, change and delete.',
      source: '1.1 Preset roles and custom role builder; 1.2 Tier C CRUD matrix',
      permission: 'role:read',
    },
    {
      label: 'Invitations',
      href: '/team-admin/invitations',
      visibility: 'COMMON',
      icon: UserPlusIcon,
      description:
        'Invite people to the account, and follow invitations that are pending, expired or accepted.',
      source: '1.2 Tier C user management; 6.3 Authentication, invitation flow',
      permission: 'user:create',
    },
  ],
}
