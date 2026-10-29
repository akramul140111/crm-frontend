import type { CrmModule } from '@/lib/crm-module'
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'
import type {
  RoutingCondition,
  RoutingDestination,
  RoutingEvent,
  RoutingOutcome,
  RoutingRule,
  RoutingStrategy,
  Weekday,
} from '@/mocks/platform-control/types'

const NOW = Date.parse(MOCK_SNAPSHOT_TIMESTAMP)
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()

const WORKWEEK: Weekday[] = ['MON', 'TUE', 'WED', 'THU', 'FRI']
const EXTENDED: Weekday[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

interface RuleSeed {
  id: string
  sourceRuleId?: string
  tenantId: string | null
  name: string
  description: string
  priority: number
  conditions?: RoutingCondition[]
  strategy: RoutingStrategy
  destination: RoutingDestination
  timezone?: string
  days?: Weekday[]
  start?: string
  end?: string
  afterHoursAction?: 'VOICEMAIL' | 'VOICEMAIL_AND_TASK'
  queueLimit: number
  maxWaitSeconds: number
  escalateAfterSeconds: number
  escalateToUserId: string | null
  status?: 'ACTIVE' | 'INACTIVE'
  updatedDaysAgo: number
  updatedByUserId: string
}

function rules(crm: CrmModule, seeds: readonly RuleSeed[]): RoutingRule[] {
  return seeds.map((seed): RoutingRule => ({
    id: seed.id,
    crm,
    sourceRuleId: seed.sourceRuleId ?? null,
    tenantId: seed.tenantId,
    name: seed.name,
    description: seed.description,
    priority: seed.priority,
    conditions: seed.conditions ?? [],
    strategy: seed.strategy,
    destination: seed.destination,
    businessHours: {
      days: seed.days ?? WORKWEEK,
      start: seed.start ?? '08:00',
      end: seed.end ?? '18:00',
      timezone: seed.timezone ?? 'America/Denver',
    },
    afterHoursAction: seed.afterHoursAction ?? 'VOICEMAIL_AND_TASK',
    queueLimit: seed.queueLimit,
    maxWaitSeconds: seed.maxWaitSeconds,
    escalateAfterSeconds: seed.escalateAfterSeconds,
    escalateToUserId: seed.escalateToUserId,
    status: seed.status ?? 'ACTIVE',
    updatedAt: minutesAgo(seed.updatedDaysAgo * 1440),
    updatedByUserId: seed.updatedByUserId,
  }))
}

const team = (id: string, label: string): RoutingDestination => ({ kind: 'TEAM', id, label })
const person = (id: string, label: string): RoutingDestination => ({ kind: 'USER', id, label })
const queue = (id: string, label: string): RoutingDestination => ({ kind: 'QUEUE', id, label })
const is = (field: RoutingCondition['field'], value: string): RoutingCondition => ({
  field,
  operator: 'IS',
  value,
})

/**
 * Mock call-routing rules, one separate set per CRM. Rules taken from the generated package keep their
 * id in `sourceRuleId` (call_routing_rule_002 to 006 are tenant rules; 001 is the platform default and is
 * given to each CRM as its own default queue). The rest are mock-only examples. No telephony is involved.
 */
export const mortgageRoutingRules: readonly RoutingRule[] = rules('mortgage', [
  {
    id: 'rt_mtg_001',
    sourceRuleId: 'call_routing_rule_002',
    tenantId: 'tenant_001',
    name: 'BluePeak lending line',
    description: 'Inbound calls to the BluePeak lending line, shared evenly across the east lending team.',
    priority: 1,
    strategy: 'ROUND_ROBIN',
    destination: team('team_002', 'Lending Team East'),
    queueLimit: 8,
    maxWaitSeconds: 45,
    escalateAfterSeconds: 45,
    escalateToUserId: 'user_011',
    updatedDaysAgo: 24,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_mtg_002',
    sourceRuleId: 'call_routing_rule_003',
    tenantId: 'tenant_001',
    name: 'BluePeak processing desk',
    description: 'Borrowers with an open loan file go straight to their processor.',
    priority: 2,
    conditions: [is('CALLER_TYPE', 'Borrower with an open loan file')],
    strategy: 'FIXED_ASSIGNEE',
    destination: person('user_014', 'Grace Kim'),
    queueLimit: 4,
    maxWaitSeconds: 120,
    escalateAfterSeconds: 120,
    escalateToUserId: 'user_010',
    updatedDaysAgo: 24,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_mtg_003',
    sourceRuleId: 'call_routing_rule_005',
    tenantId: 'tenant_003',
    name: 'Riverbend underwriting calls',
    description: 'Underwriting questions go to the underwriter whose skills fit the loan type.',
    priority: 3,
    conditions: [is('INQUIRY_TYPE', 'Underwriting question')],
    strategy: 'SKILL_BASED',
    destination: team('team_007', 'Riverbend Underwriting'),
    timezone: 'America/New_York',
    queueLimit: 10,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 60,
    escalateToUserId: 'user_033',
    updatedDaysAgo: 31,
    updatedByUserId: 'user_002',
  },
  {
    id: 'rt_mtg_004',
    sourceRuleId: 'call_routing_rule_006',
    tenantId: 'tenant_004',
    name: 'Lakeshore new borrower inquiries',
    description: 'First calls from website leads go to whoever has been free the longest.',
    priority: 4,
    conditions: [is('LEAD_SOURCE', 'Website form')],
    strategy: 'LONGEST_IDLE',
    destination: team('team_008', 'Lakeshore Mortgage'),
    timezone: 'America/Chicago',
    queueLimit: 5,
    maxWaitSeconds: 75,
    escalateAfterSeconds: 75,
    escalateToUserId: 'user_040',
    updatedDaysAgo: 17,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_mtg_005',
    tenantId: 'tenant_006',
    name: 'Pinnacle lending queue',
    description: 'All inbound calls for Pinnacle Mortgage Advisors, shared across the lending team.',
    priority: 5,
    strategy: 'ROUND_ROBIN',
    destination: team('team_011', 'Pinnacle Lending'),
    timezone: 'America/New_York',
    queueLimit: 6,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 60,
    escalateToUserId: 'user_060',
    updatedDaysAgo: 12,
    updatedByUserId: 'user_002',
  },
  {
    id: 'rt_mtg_006',
    tenantId: 'tenant_001',
    name: 'Spanish-language borrowers',
    description: 'Callers who asked for Spanish are matched to a loan officer with the language skill.',
    priority: 6,
    conditions: [is('LANGUAGE', 'Spanish')],
    strategy: 'SKILL_BASED',
    destination: team('team_002', 'Lending Team East'),
    days: EXTENDED,
    queueLimit: 4,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 90,
    escalateToUserId: 'user_011',
    updatedDaysAgo: 8,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_mtg_007',
    tenantId: 'tenant_007',
    name: 'Granite lending queue',
    description: 'Switched off while the Granite State Lending tenant is suspended.',
    priority: 7,
    strategy: 'ROUND_ROBIN',
    destination: team('team_012', 'Granite Lending'),
    timezone: 'America/New_York',
    queueLimit: 5,
    maxWaitSeconds: 75,
    escalateAfterSeconds: 75,
    escalateToUserId: 'user_070',
    status: 'INACTIVE',
    updatedDaysAgo: 19,
    updatedByUserId: 'user_002',
  },
  {
    id: 'rt_mtg_008',
    sourceRuleId: 'call_routing_rule_001',
    tenantId: null,
    name: 'Mortgage default inbound queue',
    description: 'Platform default for Mortgage CRM calls that match no other rule.',
    priority: 9,
    strategy: 'LONGEST_IDLE',
    destination: queue('queue_mtg_default', 'Default mortgage queue'),
    afterHoursAction: 'VOICEMAIL',
    queueLimit: 20,
    maxWaitSeconds: 90,
    escalateAfterSeconds: 90,
    escalateToUserId: 'user_007',
    updatedDaysAgo: 172,
    updatedByUserId: 'user_001',
  },
])

export const realtorRoutingRules: readonly RoutingRule[] = rules('realtor', [
  {
    id: 'rt_rlt_001',
    sourceRuleId: 'call_routing_rule_004',
    tenantId: 'tenant_002',
    name: 'Keystone buyer inquiries',
    description: 'Calls from people looking to buy are shared evenly across the buyers team.',
    priority: 1,
    conditions: [is('INQUIRY_TYPE', 'Buyer')],
    strategy: 'ROUND_ROBIN',
    destination: team('team_004', 'Keystone Buyers Team'),
    days: EXTENDED,
    start: '09:00',
    end: '19:00',
    queueLimit: 6,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 60,
    escalateToUserId: 'user_020',
    updatedDaysAgo: 22,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_rlt_002',
    tenantId: 'tenant_002',
    name: 'Keystone listing calls',
    description:
      'Sellers and people calling about a listing go to the listings team member free the longest.',
    priority: 2,
    conditions: [is('INQUIRY_TYPE', 'Seller')],
    strategy: 'LONGEST_IDLE',
    destination: team('team_005', 'Keystone Listings Team'),
    days: EXTENDED,
    start: '09:00',
    end: '19:00',
    queueLimit: 6,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 60,
    escalateToUserId: 'user_021',
    updatedDaysAgo: 22,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_rlt_003',
    tenantId: 'tenant_004',
    name: 'Lakeshore Realty inbound',
    description: 'Inbound calls to the Lakeshore Realty line.',
    priority: 3,
    strategy: 'LONGEST_IDLE',
    destination: team('team_009', 'Lakeshore Realty'),
    timezone: 'America/Chicago',
    queueLimit: 5,
    maxWaitSeconds: 75,
    escalateAfterSeconds: 75,
    escalateToUserId: 'user_042',
    updatedDaysAgo: 14,
    updatedByUserId: 'user_002',
  },
  {
    id: 'rt_rlt_004',
    tenantId: 'tenant_005',
    name: 'Cedar Grove agents',
    description: 'Switched off until the Cedar Grove Realty trial ends.',
    priority: 4,
    strategy: 'ROUND_ROBIN',
    destination: team('team_010', 'Cedar Grove Agents'),
    timezone: 'America/Los_Angeles',
    queueLimit: 4,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 60,
    escalateToUserId: 'user_050',
    status: 'INACTIVE',
    updatedDaysAgo: 6,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_rlt_005',
    tenantId: 'tenant_002',
    name: 'Open house callbacks',
    description: 'People who signed in at an open house are called back by the listing agent.',
    priority: 5,
    conditions: [is('LEAD_SOURCE', 'Open house')],
    strategy: 'FIXED_ASSIGNEE',
    destination: person('user_021', 'Ethan Calloway'),
    days: ['SAT', 'SUN'],
    start: '10:00',
    end: '17:00',
    queueLimit: 3,
    maxWaitSeconds: 90,
    escalateAfterSeconds: 90,
    escalateToUserId: 'user_020',
    updatedDaysAgo: 9,
    updatedByUserId: 'user_002',
  },
  {
    id: 'rt_rlt_006',
    tenantId: 'tenant_002',
    name: 'Spanish-language callers',
    description: 'Callers who asked for Spanish are matched to an agent with the language skill.',
    priority: 6,
    conditions: [is('LANGUAGE', 'Spanish')],
    strategy: 'SKILL_BASED',
    destination: team('team_004', 'Keystone Buyers Team'),
    queueLimit: 3,
    maxWaitSeconds: 60,
    escalateAfterSeconds: 90,
    escalateToUserId: 'user_020',
    updatedDaysAgo: 5,
    updatedByUserId: 'user_001',
  },
  {
    id: 'rt_rlt_007',
    sourceRuleId: 'call_routing_rule_001',
    tenantId: null,
    name: 'Realtor default inbound queue',
    description: 'Platform default for Realtor CRM calls that match no other rule.',
    priority: 9,
    strategy: 'LONGEST_IDLE',
    destination: queue('queue_rlt_default', 'Default realtor queue'),
    afterHoursAction: 'VOICEMAIL',
    queueLimit: 20,
    maxWaitSeconds: 90,
    escalateAfterSeconds: 90,
    escalateToUserId: 'user_007',
    updatedDaysAgo: 172,
    updatedByUserId: 'user_001',
  },
])

type EventSeed = [
  ruleId: string,
  minutesBefore: number,
  callerSuffix: string,
  routedToUserId: string | null,
  outcome: RoutingOutcome,
  waitSeconds: number,
]

function events(crm: CrmModule, prefix: string, seeds: readonly EventSeed[]): RoutingEvent[] {
  return seeds.map(
    ([ruleId, minutesBefore, suffix, routedToUserId, outcome, waitSeconds], index): RoutingEvent => ({
      id: `${prefix}_${String(index + 1).padStart(3, '0')}`,
      crm,
      ruleId,
      occurredAt: minutesAgo(minutesBefore),
      caller: `+1-303-555-01${suffix}`,
      routedToUserId,
      outcome,
      waitSeconds,
    }),
  )
}

/** Recent routing activity. The caller numbers use the reserved 555-01XX fictional range. */
export const mortgageRoutingEvents: readonly RoutingEvent[] = events('mortgage', 'rte_mtg', [
  ['rt_mtg_001', 6, '14', 'user_012', 'ANSWERED', 11],
  ['rt_mtg_002', 19, '27', 'user_014', 'ANSWERED', 8],
  ['rt_mtg_001', 33, '31', 'user_013', 'ANSWERED', 17],
  ['rt_mtg_004', 48, '42', 'user_041', 'ANSWERED', 9],
  ['rt_mtg_003', 72, '56', null, 'VOICEMAIL', 60],
  ['rt_mtg_001', 95, '63', 'user_011', 'ESCALATED', 46],
  ['rt_mtg_006', 130, '71', 'user_013', 'ANSWERED', 22],
  ['rt_mtg_005', 205, '80', 'user_061', 'ANSWERED', 14],
  ['rt_mtg_008', 260, '92', null, 'ABANDONED', 38],
  ['rt_mtg_002', 410, '05', 'user_010', 'ESCALATED', 121],
  ['rt_mtg_004', 700, '18', 'user_043', 'ANSWERED', 19],
  ['rt_mtg_001', 1340, '36', 'user_012', 'ANSWERED', 12],
  ['rt_mtg_003', 2790, '49', 'user_033', 'ANSWERED', 24],
])

export const realtorRoutingEvents: readonly RoutingEvent[] = events('realtor', 'rte_rlt', [
  ['rt_rlt_001', 8, '12', 'user_022', 'ANSWERED', 10],
  ['rt_rlt_002', 27, '29', 'user_021', 'ANSWERED', 13],
  ['rt_rlt_003', 41, '34', 'user_042', 'ANSWERED', 7],
  ['rt_rlt_001', 66, '45', 'user_020', 'ESCALATED', 61],
  ['rt_rlt_005', 150, '58', 'user_021', 'ANSWERED', 18],
  ['rt_rlt_007', 215, '66', null, 'VOICEMAIL', 90],
  ['rt_rlt_006', 330, '73', 'user_023', 'ANSWERED', 26],
  ['rt_rlt_002', 520, '81', null, 'ABANDONED', 44],
  ['rt_rlt_001', 905, '97', 'user_022', 'ANSWERED', 9],
  ['rt_rlt_003', 1280, '08', 'user_042', 'ANSWERED', 15],
  ['rt_rlt_005', 2950, '16', 'user_021', 'ANSWERED', 11],
])
