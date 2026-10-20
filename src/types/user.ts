export interface Me {
  id: string;
  tenantId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: UserStatus;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  roles: string[];
  permissions: string[];
}

export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface RoleRef {
  id: string;
  key: string;
  name: string;
}

export interface User {
  id: string;
  tenantId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: UserStatus;
  mfaEnabled?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  roles: RoleRef[];
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED';

export interface Invitation {
  id: string;
  tenantId: string;
  email: string;
  status: InvitationStatus;
  roleIds: string[];
  expiresAt: string;
  acceptedAt?: string | null;
  createdAt: string;
}

export interface Role {
  id: string;
  tenantId: string | null;
  key: string;
  name: string;
  description: string | null;
  permissions: string[];
  isSystem: boolean;
}

export interface Permission {
  key: string;
  description: string;
}
