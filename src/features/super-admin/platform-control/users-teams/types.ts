import type { CrmModule } from '@/lib/crm-module'

export const USER_STATUSES = ['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED'] as const
export type UserStatus = (typeof USER_STATUSES)[number]

/** A user as the Platform Users tab shows and edits it. Names of the role, tenant and team are looked up. */
export interface PlatformUser {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  title: string
  roleId: string
  /** Null for platform and reseller staff, who belong to no single tenant. */
  tenantId: string | null
  primaryTeamId: string | null
  /** The CRMs the user can work in. */
  crms: CrmModule[]
  status: UserStatus
  mfaEnabled: boolean
  timezone: string
  lastLoginAt: string | null
  createdAt: string
}

export const TEAM_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type TeamStatus = (typeof TEAM_STATUSES)[number]

export const TEAM_TYPES = ['BRANCH', 'DEPARTMENT', 'TEAM', 'SUB_TEAM'] as const
export type TeamType = (typeof TEAM_TYPES)[number]

export interface PlatformTeam {
  id: string
  name: string
  tenantId: string
  teamType: TeamType
  crm: CrmModule
  managerUserId: string
  /** Every member, the manager included. */
  memberIds: string[]
  status: TeamStatus
  createdAt: string
}
