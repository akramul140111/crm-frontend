import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import type {
  RoutingCondition,
  RoutingConditionField,
  RoutingEvent,
  RoutingOutcome,
  RoutingRule,
  RoutingStrategy,
  Weekday,
} from '@/mocks/platform-control/types'

export const STRATEGY_LABEL: Record<RoutingStrategy, string> = {
  ROUND_ROBIN: 'Round robin',
  LONGEST_IDLE: 'Longest idle',
  SKILL_BASED: 'Skill based',
  FIXED_ASSIGNEE: 'Fixed assignee',
}

export const STRATEGY_HELP: Record<RoutingStrategy, string> = {
  ROUND_ROBIN: 'Each call goes to the next person in turn.',
  LONGEST_IDLE: 'The call goes to whoever has been free the longest.',
  SKILL_BASED: 'The call goes to someone whose skills fit the call.',
  FIXED_ASSIGNEE: 'The call always goes to one named person.',
}

export const CONDITION_FIELD_LABEL: Record<RoutingConditionField, string> = {
  CALLER_TYPE: 'Caller type',
  LEAD_SOURCE: 'Lead source',
  LANGUAGE: 'Language',
  CALLER_REGION: 'Caller region',
  INQUIRY_TYPE: 'Inquiry type',
}

export const OUTCOME_LABEL: Record<RoutingOutcome, string> = {
  ANSWERED: 'Answered',
  ESCALATED: 'Escalated',
  VOICEMAIL: 'Voicemail',
  ABANDONED: 'Abandoned',
}

export const AFTER_HOURS_LABEL = {
  VOICEMAIL: 'Take a voicemail',
  VOICEMAIL_AND_TASK: 'Take a voicemail and create a follow-up task',
} as const

export const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
] as const

const DAY_LABEL: Record<Weekday, string> = {
  MON: 'Mon',
  TUE: 'Tue',
  WED: 'Wed',
  THU: 'Thu',
  FRI: 'Fri',
  SAT: 'Sat',
  SUN: 'Sun',
}

/** "Caller type is Borrower" or "Language is not Spanish". */
export function describeCondition(condition: RoutingCondition): string {
  return `${CONDITION_FIELD_LABEL[condition.field]} ${condition.operator === 'IS' ? 'is' : 'is not'} ${condition.value}`
}

/** "Any call" when a rule has no condition. */
export function describeConditions(conditions: readonly RoutingCondition[]): string {
  return conditions.length ? conditions.map(describeCondition).join(' and ') : 'Any call'
}

const ORDER: Weekday[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']

/** "Mon to Fri", "Mon, Wed, Fri" or "Every day". */
export function describeDays(days: readonly Weekday[]): string {
  const sorted = ORDER.filter((day) => days.includes(day))
  if (sorted.length === 7) return 'Every day'
  if (sorted.length === 0) return 'No days'
  const first = ORDER.indexOf(sorted[0])
  const consecutive = sorted.every((day, index) => ORDER.indexOf(day) === first + index)
  if (consecutive && sorted.length > 2)
    return `${DAY_LABEL[sorted[0]]} to ${DAY_LABEL[sorted[sorted.length - 1]]}`
  return sorted.map((day) => DAY_LABEL[day]).join(', ')
}

/** "Mon to Fri, 08:00 to 18:00 (America/Denver)". */
export function describeHours(hours: RoutingRule['businessHours']): string {
  return `${describeDays(hours.days)}, ${hours.start} to ${hours.end} (${hours.timezone})`
}

export interface RoutingSummary {
  totalRules: number
  activeRules: number
  /** The different teams, people and queues that active rules send calls to. */
  destinations: number
  /** Calls routed in the last 24 hours. */
  routed24h: number
}

export function summarizeRouting(
  rules: readonly RoutingRule[],
  events: readonly RoutingEvent[],
  now = MOCK_NOW,
): RoutingSummary {
  const active = rules.filter((rule) => rule.status === 'ACTIVE')
  const ids = new Set(rules.map((rule) => rule.id))
  const routed = events.filter((event) => {
    const age = now - Date.parse(event.occurredAt)
    return ids.has(event.ruleId) && age >= 0 && age <= 24 * 3_600_000
  })
  return {
    totalRules: rules.length,
    activeRules: active.length,
    destinations: new Set(active.map((rule) => `${rule.destination.kind}:${rule.destination.id}`)).size,
    routed24h: routed.length,
  }
}

export interface FlowStep {
  id: string
  title: string
  detail: string
}

/** The path of a call through a rule, for the flow diagram in the details view. */
export function flowSteps(rule: RoutingRule): FlowStep[] {
  const steps: FlowStep[] = [
    { id: 'call', title: 'Incoming call', detail: describeConditions(rule.conditions) },
    {
      id: 'hours',
      title: 'Business hours',
      detail: `${describeHours(rule.businessHours)}. Outside these hours: ${AFTER_HOURS_LABEL[rule.afterHoursAction].toLowerCase()}.`,
    },
    {
      id: 'strategy',
      title: STRATEGY_LABEL[rule.strategy],
      detail: `${STRATEGY_HELP[rule.strategy]} Up to ${rule.queueLimit} callers can wait, for at most ${rule.maxWaitSeconds} seconds.`,
    },
    { id: 'destination', title: rule.destination.label, detail: destinationKindLabel(rule.destination.kind) },
  ]
  if (rule.escalateToUserId) {
    steps.push({
      id: 'escalate',
      title: `Escalate to ${userName(rule.escalateToUserId)}`,
      detail: `If nobody answers within ${rule.escalateAfterSeconds} seconds.`,
    })
  }
  return steps
}

export const destinationKindLabel = (kind: RoutingRule['destination']['kind']) =>
  kind === 'TEAM' ? 'Team' : kind === 'USER' ? 'Person' : 'Queue'

/** The next free rule id for a CRM, such as `rt_mtg_009`. */
export function nextRuleId(crm: CrmModule, existing: readonly { id: string }[]): string {
  const prefix = crm === 'mortgage' ? 'rt_mtg' : 'rt_rlt'
  const highest = existing.reduce((max, rule) => Math.max(max, Number(rule.id.replace(/\D/g, '')) || 0), 0)
  return `${prefix}_${String(highest + 1).padStart(3, '0')}`
}

export interface RuleStats {
  total: number
  answered: number
  escalated: number
  voicemail: number
  abandoned: number
  /** Share of the calls that were answered, 0 to 100. */
  answeredPercent: number
  /** Average seconds a caller waited, rounded; 0 with no calls. */
  averageWait: number
}

/** What happened to the calls a rule routed: how many ended each way, and how long callers waited. */
export function ruleStats(events: readonly RoutingEvent[], ruleId: string): RuleStats {
  const mine = events.filter((event) => event.ruleId === ruleId)
  const count = (outcome: RoutingOutcome) => mine.filter((event) => event.outcome === outcome).length
  const total = mine.length
  return {
    total,
    answered: count('ANSWERED'),
    escalated: count('ESCALATED'),
    voicemail: count('VOICEMAIL'),
    abandoned: count('ABANDONED'),
    answeredPercent: total === 0 ? 0 : Math.round((count('ANSWERED') / total) * 100),
    averageWait:
      total === 0 ? 0 : Math.round(mine.reduce((sum, event) => sum + event.waitSeconds, 0) / total),
  }
}
