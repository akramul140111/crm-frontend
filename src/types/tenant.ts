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
