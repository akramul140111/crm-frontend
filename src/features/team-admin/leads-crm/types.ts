/** The CRM a lead belongs to, as the sample data writes it. */
export type Vertical = 'MORTGAGE' | 'REALTOR'

export const LEAD_STATUSES = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'APPOINTMENT_SET',
  'NURTURE',
  'CONVERTED',
  'DEAD',
  'MERGED',
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const TEMPERATURES = ['HOT', 'WARM', 'COLD', 'DEAD'] as const
export type Temperature = (typeof TEMPERATURES)[number]

/** A lead with its contact's details beside it, so a row needs no second lookup. */
export interface LeadRecord {
  id: string
  tenantId: string
  vertical: Vertical
  contactId: string
  contactName: string
  email: string | null
  phone: string | null
  phoneValid: boolean
  emailBounced: boolean
  leadType: string
  intent: string
  temperature: Temperature
  status: LeadStatus
  sourceId: string
  /** The one agent who owns the lead. Null when nobody does yet. */
  primaryAgentUserId: string | null
  teamId: string | null
  pipelineId: string
  stageId: string
  daysInStage: number
  stageEnteredAt: string
  priorityScore: number
  estimatedValue: number | null
  estimatedRevenue: number | null
  firstResponseMinutes: number | null
  isStuck: boolean
  lastContactedAt: string | null
  nextFollowUpAt: string | null
  mergedIntoLeadId: string | null
  /** Why the lead left the line without finishing (no response, not interested, nurture), or null. */
  dispositionReason: string | null
  createdAt: string
  updatedAt: string
}

export type TagCategory = 'LEAD_TYPE' | 'TEMPERATURE' | 'CUSTOM'

export interface LeadTag {
  id: string
  /** Null for the tags every organization has. */
  tenantId: string | null
  name: string
  category: TagCategory
  color: string
}

export interface TagAssignment {
  leadId: string
  tagId: string
}

export interface Collaborator {
  leadId: string
  userId: string
  role: 'PRIMARY' | 'COLLABORATOR'
}

export type DuplicateStatus = 'PENDING_REVIEW' | 'MERGED' | 'DISMISSED'

export interface DuplicateMatch {
  id: string
  tenantId: string
  leadId: string
  matchedLeadId: string
  matchType: string
  confidence: number
  status: DuplicateStatus
  survivingLeadId: string | null
  detectedAt: string
  note: string | null
}

export type QualityStatus = 'OPEN' | 'RESOLVED'

export interface QualityFlag {
  id: string
  tenantId: string
  leadId: string
  flagType: string
  status: QualityStatus
  detectedAt: string
}

export const ROUTING_METHODS = [
  'ROUND_ROBIN',
  'PERFORMANCE_BASED',
  'SPEED_TO_LEAD',
  'OVERFLOW',
  'PARTNER_FIXED',
] as const
export type RoutingMethod = (typeof ROUTING_METHODS)[number]

export interface RoutingRule {
  id: string
  tenantId: string
  name: string
  method: RoutingMethod
  teamId: string | null
  memberUserIds: string[]
  /** 1 is tried first. */
  priority: number
  conditions: Record<string, unknown>
  isActive: boolean
  createdByUserId: string
  createdAt: string
}

export interface LeadSource {
  id: string
  /** Null for the sources every organization has; set for one the organization added. */
  tenantId: string | null
  name: string
  category: string
  verticals: Vertical[]
  integrationId: string | null
  isSystem: boolean
}

/** Something that happened to a lead: a call, a note, a stage change, an assignment. */
export interface LeadEvent {
  id: string
  leadId: string
  tenantId: string
  type: string
  summary: string
  actorUserId: string | null
  occurredAt: string
  /** The call, email, text or appointment the event is about, when the sample data says. */
  sourceId?: string | null
}

/** How a lead came to its owner. `routingRuleId` is set when a rule picked the owner. */
export interface AssignmentRecord {
  id: string
  leadId: string
  tenantId: string
  fromUserId: string | null
  toUserId: string
  method: string
  routingRuleId: string | null
  assignedAt: string
}

/** A source an organization has switched off, so its leads are no longer taken in. */
export interface SourceSwitch {
  tenantId: string
  sourceId: string
}

/** One connection an organization has set up with an outside service. */
export interface Connection {
  id: string
  tenantId: string
  integrationId: string
  name: string
  category: string
  status: string
  lastSyncAt: string | null
  lastError: string | null
  /**
   * Where the secret is kept (a vault reference), never the secret itself. The page shows it masked.
   */
  credentialRef: string | null
  /** The last four characters of the key that was entered, so a person can tell which key is in use. */
  keyHint: string | null
  connectedByUserId: string | null
  connectedAt: string | null
  /** What the connection was set up with, such as the account name. */
  settings: Record<string, unknown>
}

/** A person confirming that a criterion of a phase is met, which the records cannot show by themselves. */
export interface Confirmation {
  leadId: string
  criterionId: string
  byUserId: string
  at: string
}
