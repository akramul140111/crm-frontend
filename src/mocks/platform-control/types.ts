/**
 * Types for the hand-written mock data used by the Super Admin "Platform & Ecosystem Control" pages.
 * These records are NOT produced by the mock-data generator: they add what the generated package does
 * not have (global rules, per-endpoint rate-limit policies and events, routing activity, extra Login As
 * sessions). They refer to generated records by id (users, teams, tenants, tickets).
 * All of it is fictional. Nothing here describes a real backend endpoint.
 */
import type { CrmModule } from '@/lib/crm-module'

// ---- Global rules -------------------------------------------------------------------------------

export const GLOBAL_RULE_CATEGORIES = [
  'SECURITY',
  'DATA_ISOLATION',
  'API',
  'COMPLIANCE',
  'AI_GOVERNANCE',
  'AUDIT',
  'BILLING',
] as const
export type GlobalRuleCategory = (typeof GLOBAL_RULE_CATEGORIES)[number]

export const GLOBAL_RULE_STATUSES = ['ACTIVE', 'INACTIVE', 'DRAFT'] as const
export type GlobalRuleStatus = (typeof GLOBAL_RULE_STATUSES)[number]

export interface GlobalRule {
  id: string
  name: string
  description: string
  category: GlobalRuleCategory
  /** The CRMs the rule applies to. Both for a shared rule, one for a CRM-specific rule. */
  crms: CrmModule[]
  status: GlobalRuleStatus
  /** Where the rule comes from: a platform setting in the generated package, or a mock-only rule. */
  source: 'PLATFORM_SETTING' | 'MOCK'
  updatedAt: string
  updatedByUserId: string
}

// ---- Rate limits --------------------------------------------------------------------------------

export const RATE_LIMIT_SCOPES = ['PLATFORM', 'TENANT', 'USER', 'IP'] as const
export type RateLimitScope = (typeof RATE_LIMIT_SCOPES)[number]

export const RATE_LIMIT_UNITS = ['SECOND', 'MINUTE', 'HOUR', 'DAY'] as const
export type RateLimitUnit = (typeof RATE_LIMIT_UNITS)[number]

export const RATE_LIMIT_STATUSES = ['ACTIVE', 'DISABLED'] as const
export type RateLimitStatus = (typeof RATE_LIMIT_STATUSES)[number]

export interface RateLimitPolicy {
  id: string
  crm: CrmModule
  name: string
  description: string
  /** A made-up resource label such as `POST /api/v1/auth/login`; not a real endpoint. */
  resource: string
  scope: RateLimitScope
  limit: number
  window: { value: number; unit: RateLimitUnit }
  /** Requests counted in the current window, for the utilization bar. */
  currentRequests: number
  /** Requests processed in the last 24 hours. */
  requests24h: number
  status: RateLimitStatus
  updatedAt: string
  updatedByUserId: string
}

export const RATE_LIMIT_ACTIONS = ['BLOCKED', 'THROTTLED', 'WARNED'] as const
export type RateLimitAction = (typeof RATE_LIMIT_ACTIONS)[number]

export interface RateLimitEvent {
  id: string
  crm: CrmModule
  policyId: string
  tenantId: string | null
  occurredAt: string
  /** Requests seen in the window when the limit was hit. */
  observed: number
  limit: number
  action: RateLimitAction
  clientIp: string
}

// ---- Call routing -------------------------------------------------------------------------------

/** The strategies used by the generated routing rules (call-routing-rules.json). */
export const ROUTING_STRATEGIES = ['ROUND_ROBIN', 'LONGEST_IDLE', 'SKILL_BASED', 'FIXED_ASSIGNEE'] as const
export type RoutingStrategy = (typeof ROUTING_STRATEGIES)[number]

export const AFTER_HOURS_ACTIONS = ['VOICEMAIL', 'VOICEMAIL_AND_TASK'] as const
export type AfterHoursAction = (typeof AFTER_HOURS_ACTIONS)[number]

export const ROUTING_CONDITION_FIELDS = [
  'CALLER_TYPE',
  'LEAD_SOURCE',
  'LANGUAGE',
  'CALLER_REGION',
  'INQUIRY_TYPE',
] as const
export type RoutingConditionField = (typeof ROUTING_CONDITION_FIELDS)[number]

export interface RoutingCondition {
  field: RoutingConditionField
  operator: 'IS' | 'IS_NOT'
  value: string
}

export const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export interface RoutingDestination {
  kind: 'TEAM' | 'USER' | 'QUEUE'
  id: string
  /** The name shown in the table, kept with the rule so the list needs no lookup. */
  label: string
}

export const ROUTING_RULE_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type RoutingRuleStatus = (typeof ROUTING_RULE_STATUSES)[number]

export interface RoutingRule {
  id: string
  crm: CrmModule
  /** The generated call-routing rule this one was taken from, when there is one. */
  sourceRuleId: string | null
  /** The tenant the rule is for, or null for a platform-wide default of this CRM. */
  tenantId: string | null
  name: string
  description: string
  /** 1 is tried first. */
  priority: number
  conditions: RoutingCondition[]
  strategy: RoutingStrategy
  destination: RoutingDestination
  businessHours: { days: Weekday[]; start: string; end: string; timezone: string }
  afterHoursAction: AfterHoursAction
  queueLimit: number
  maxWaitSeconds: number
  escalateAfterSeconds: number
  escalateToUserId: string | null
  status: RoutingRuleStatus
  updatedAt: string
  updatedByUserId: string
}

export const ROUTING_OUTCOMES = ['ANSWERED', 'ESCALATED', 'VOICEMAIL', 'ABANDONED'] as const
export type RoutingOutcome = (typeof ROUTING_OUTCOMES)[number]

export interface RoutingEvent {
  id: string
  crm: CrmModule
  ruleId: string
  occurredAt: string
  /** A masked caller number from the reserved fictional range. */
  caller: string
  routedToUserId: string | null
  outcome: RoutingOutcome
  waitSeconds: number
}

// ---- Login As sessions --------------------------------------------------------------------------

export const LOGIN_AS_STATUSES = ['ACTIVE', 'ENDED', 'EXPIRED', 'TERMINATED'] as const
export type LoginAsStatus = (typeof LOGIN_AS_STATUSES)[number]

export interface LoginAsSession {
  id: string
  crm: CrmModule
  adminUserId: string
  targetUserId: string
  /** The name to show when the target has no user record, such as the contact person of a new tenant. */
  targetName?: string
  targetTenantId: string
  supportTicketId: string | null
  reason: string
  startedAt: string
  endedAt: string | null
  status: LoginAsStatus
  ipAddress: string
  actionsPerformed: number
  /** Set when a Super Admin ended the session early. */
  endedByUserId: string | null
}
