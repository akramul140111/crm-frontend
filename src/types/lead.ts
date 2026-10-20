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
