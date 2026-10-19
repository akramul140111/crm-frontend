/** Shapes returned by the services through the gateway. Keep in sync with each service's openapi.json. */

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// identity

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

// tenant

export type TenantType = 'PLATFORM' | 'WHITE_LABEL' | 'ORGANIZATION';
export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED';

export interface Branding {
  appName?: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  supportEmail?: string;
}

export interface Tenant {
  id: string;
  parentId: string | null;
  type: TenantType;
  name: string;
  slug: string;
  status: TenantStatus;
  trialEndsAt: string | null;
  depth: number;
  branding: Branding;
  createdAt: string;
  updatedAt: string;
  effectiveBranding?: Branding;
}

export interface PublicBranding {
  tenantId: string;
  name: string;
  branding: Branding;
}

export interface FeatureFlag {
  key: string;
  description: string;
  enabled: boolean;
  source: 'tenant' | 'default';
}

export type DomainStatus = 'PENDING' | 'ACTIVE' | 'FAILED';

export interface Domain {
  id: string;
  tenantId: string;
  hostname: string;
  kind: 'PLATFORM_SUBDOMAIN' | 'CUSTOM';
  status: DomainStatus;
  isPrimary: boolean;
  verificationToken: string;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

// audit

export type AuditOutcome = 'success' | 'failure' | 'denied';

export interface AuditRecord {
  id: string;
  tenantId: string | null;
  occurredAt: string;
  recordedAt: string;
  producer: string;
  action: string;
  category: string;
  outcome: AuditOutcome;
  actorType: string;
  actorId: string | null;
  impersonatorId: string | null;
  sessionId: string | null;
  targetType: string | null;
  targetId: string | null;
  correlationId: string;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
}

// crm-core

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED', 'LOST'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const VERTICALS = ['GENERAL', 'MORTGAGE', 'REALTOR'] as const;
export type Vertical = (typeof VERTICALS)[number];

export interface MortgageContext {
  loanAmount?: number;
  loanPurpose?: string;
  propertyType?: string;
  creditScore?: number;
  annualIncome?: number;
}

export interface RealtorContext {
  intent?: string;
  searchCriteria?: string;
  budgetMin?: number;
  budgetMax?: number;
  zipCodes?: string[];
}

export interface Lead {
  id: string;
  tenantId: string;
  ownerId: string | null;
  status: LeadStatus;
  vertical: Vertical;
  source: string;
  sourceRef: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  mortgage: MortgageContext | null;
  realtor: RealtorContext | null;
  customFields: Record<string, unknown>;
  duplicateOfId: string | null;
  mergedIntoId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

export interface LeadFilters {
  status?: LeadStatus[];
  ownerId?: string;
  tag?: string;
  source?: string;
  vertical?: Vertical;
  q?: string;
  duplicates?: boolean;
  createdFrom?: string;
  createdTo?: string;
}

export interface SavedView {
  id: string;
  ownerId: string;
  name: string;
  filters: LeadFilters;
  shared: boolean;
  createdAt: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

export interface Activity {
  id: string;
  leadId: string;
  type: string;
  actorId: string | null;
  occurredAt: string;
  data: Record<string, unknown>;
}

export type TaskStatus = 'OPEN' | 'DONE' | 'CANCELLED';

export interface Task {
  id: string;
  leadId: string | null;
  title: string;
  description: string | null;
  dueAt: string | null;
  assigneeId: string | null;
  status: TaskStatus;
  completedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IntakeKey {
  id: string;
  name: string;
  prefix: string;
  defaultSource: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CreatedIntakeKey extends IntakeKey {
  apiKey: string;
  note: string;
}
