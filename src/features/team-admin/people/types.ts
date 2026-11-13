import type { CrmModule } from '@/lib/crm-module'

export const USER_STATUSES = ['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED'] as const
export type UserStatus = (typeof USER_STATUSES)[number]

/** Which CRM licence a user holds. `BOTH` takes a seat in each CRM. */
export type LicenseType = 'MORTGAGE' | 'REALTOR' | 'BOTH'

/** A user of one organization, as the Users page shows and edits it. */
export interface TeamUser {
  id: string
  tenantId: string
  roleId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  title: string
  status: UserStatus
  licenseType: LicenseType
  primaryTeamId: string | null
  /** Who the user reports to. Null for the account owner and for people placed under no one. */
  managerUserId: string | null
  mfaEnabled: boolean
  lastLoginAt: string | null
  createdAt: string
}

export const TEAM_TYPES = ['BRANCH', 'DEPARTMENT', 'TEAM', 'SUB_TEAM'] as const
export type TeamType = (typeof TEAM_TYPES)[number]

/** A branch, department, team or sub-team. Sub-teams and departments sit under another unit. */
export interface TeamUnit {
  id: string
  tenantId: string
  name: string
  teamType: TeamType
  parentTeamId: string | null
  managerUserId: string
  crm: CrmModule
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
}

export interface Membership {
  id: string
  userId: string
  teamId: string
  tenantId: string
  roleInTeam: 'MANAGER' | 'MEMBER'
  isPrimary: boolean
}

export type InvitationKind = 'TEAM_MEMBER' | 'PORTAL'
export type InvitationStatus = 'SENT' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED'

/**
 * An invitation sent from the organization: to a colleague who joins the account (`TEAM_MEMBER`), or to a customer or
 * partner who gets a portal login (`PORTAL`).
 */
export interface Invitation {
  id: string
  tenantId: string
  kind: InvitationKind
  email: string
  /** Null when the invitation only has an email address. */
  name: string | null
  /** The role the colleague gets. Null for a portal invitation. */
  roleId: string | null
  /** What the portal login is for, such as "Borrower" or "Referral partner". Null for a colleague. */
  portalType: string | null
  /** The user record created for the colleague. Null for a portal invitation. */
  userId: string | null
  invitedByUserId: string
  sentAt: string
  /** Null when the invitation does not expire. */
  expiresAt: string | null
  acceptedAt: string | null
  status: InvitationStatus
}

/** A role the organization can give to its users. */
export interface TeamRole {
  id: string
  name: string
  description: string
  /** `C` for the account-level roles, `USER` for everyone else. */
  tier: string
  /** A role that ships with the product. An organization can change what it can do for itself, and clone it. */
  isPreset: boolean
  /** A role this organization made. Only these can be changed or deleted. */
  tenantId: string | null
  clonedFromRoleId: string | null
  verticals: CrmModule[]
  createdAt: string
}

export type GrantEffect = 'ALLOW' | 'DENY'

/** One permission of a role: allowed, or restricted (a restriction wins over an allowance). */
export interface RoleGrant {
  roleId: string
  permissionKey: string
  effect: GrantEffect
  /** How much data the permission reaches: the organization, a team, assigned records or own records. */
  dataScope: string | null
}

/**
 * A permission of a role as the store keeps it. The preset roles come from the platform and are shared; when an organization
 * changes what a preset can do, its change is stored beside the platform's permission with the organization's id
 * (`tenantId`), and `NONE` there takes the permission away for that organization only. The platform's own permissions are
 * never touched.
 */
export interface StoredGrant extends Omit<RoleGrant, 'effect'> {
  effect: GrantEffect | 'NONE'
  /** The organization the change belongs to; null or missing for the platform's own permission. */
  tenantId?: string | null
}

/** The seats an organization has bought for one CRM, and who holds them. */
export interface SeatPool {
  id: string
  tenantId: string
  licenseType: 'MORTGAGE' | 'REALTOR'
  purchased: number
  assignedUserIds: string[]
}
