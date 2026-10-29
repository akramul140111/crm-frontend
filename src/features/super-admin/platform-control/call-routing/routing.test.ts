import { describe, expect, it } from 'vitest'
import {
  destinationFromValue,
  destinationOptions,
  escalationOptions,
  tenantOptions,
} from '@/features/super-admin/platform-control/call-routing/destinations'
import {
  emptyRuleForm,
  priorityOwner,
  ruleSchema,
  ruleToForm,
} from '@/features/super-admin/platform-control/call-routing/rule-form'
import {
  describeCondition,
  describeConditions,
  describeDays,
  describeHours,
  flowSteps,
  nextRuleId,
  ruleStats,
  summarizeRouting,
} from '@/features/super-admin/platform-control/call-routing/routing'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import {
  buildPlatformTeams,
  buildPlatformUsers,
} from '@/features/super-admin/platform-control/users-teams/directory'
import {
  mortgageRoutingEvents,
  mortgageRoutingRules,
  realtorRoutingEvents,
  realtorRoutingRules,
} from '@/mocks/platform-control/call-routing'
import type { RoutingEvent, RoutingRule } from '@/mocks/platform-control/types'

const teams = buildPlatformTeams()
const users = buildPlatformUsers()

describe('describing a rule', () => {
  it('writes a condition and says "Any call" with none', () => {
    expect(describeCondition({ field: 'LANGUAGE', operator: 'IS', value: 'Spanish' })).toBe(
      'Language is Spanish',
    )
    expect(describeCondition({ field: 'LEAD_SOURCE', operator: 'IS_NOT', value: 'Open house' })).toBe(
      'Lead source is not Open house',
    )
    expect(describeConditions([])).toBe('Any call')
    expect(
      describeConditions([
        { field: 'LANGUAGE', operator: 'IS', value: 'Spanish' },
        { field: 'CALLER_TYPE', operator: 'IS', value: 'Buyer' },
      ]),
    ).toBe('Language is Spanish and Caller type is Buyer')
  })

  it.each([
    [['MON', 'TUE', 'WED', 'THU', 'FRI'], 'Mon to Fri'],
    [['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], 'Every day'],
    [['SAT', 'SUN'], 'Sat, Sun'],
    [['MON', 'WED', 'FRI'], 'Mon, Wed, Fri'],
    [['FRI', 'MON', 'TUE'], 'Mon, Tue, Fri'],
    [['MON'], 'Mon'],
    [[], 'No days'],
  ] as const)('writes the days %j as "%s"', (days, text) => {
    expect(describeDays(days)).toBe(text)
  })

  it('writes the business hours with the time zone', () => {
    expect(
      describeHours({
        days: ['MON', 'TUE', 'WED'],
        start: '08:00',
        end: '18:00',
        timezone: 'America/Denver',
      }),
    ).toBe('Mon to Wed, 08:00 to 18:00 (America/Denver)')
  })
})

describe('flowSteps', () => {
  const rule = mortgageRoutingRules[0]

  it('goes from the call through hours and strategy to the destination and the escalation', () => {
    const steps = flowSteps(rule)
    expect(steps.map((s) => s.id)).toEqual(['call', 'hours', 'strategy', 'destination', 'escalate'])
    expect(steps[3].title).toBe(rule.destination.label)
    expect(steps[4].detail).toContain(`${rule.escalateAfterSeconds} seconds`)
  })

  it('leaves out the escalation when a rule has none', () => {
    const steps = flowSteps({ ...rule, escalateToUserId: null })
    expect(steps.map((s) => s.id)).not.toContain('escalate')
  })

  it('shows the conditions in the first step', () => {
    expect(flowSteps({ ...rule, conditions: [] })[0].detail).toBe('Any call')
  })
})

describe('summarizeRouting', () => {
  const event = (over: Partial<RoutingEvent> = {}): RoutingEvent => ({
    ...mortgageRoutingEvents[0],
    ...over,
  })

  it('counts rules, active rules and the different destinations of active rules', () => {
    const rules = [
      { ...mortgageRoutingRules[0], status: 'ACTIVE' as const },
      { ...mortgageRoutingRules[1], status: 'INACTIVE' as const },
      {
        ...mortgageRoutingRules[2],
        status: 'ACTIVE' as const,
        destination: mortgageRoutingRules[0].destination,
      },
    ]
    expect(summarizeRouting(rules, [])).toMatchObject({ totalRules: 3, activeRules: 2, destinations: 1 })
  })

  it('counts calls routed by its own rules in the last 24 hours', () => {
    const rules = [mortgageRoutingRules[0]]
    const events = [
      event({ ruleId: rules[0].id, occurredAt: new Date(MOCK_NOW - 60_000).toISOString() }),
      event({ ruleId: rules[0].id, occurredAt: new Date(MOCK_NOW - 3 * 86_400_000).toISOString() }),
      event({ ruleId: 'someone_elses', occurredAt: new Date(MOCK_NOW - 60_000).toISOString() }),
    ]
    expect(summarizeRouting(rules, events).routed24h).toBe(1)
  })

  it('is all zeros with nothing', () => {
    expect(summarizeRouting([], [])).toEqual({ totalRules: 0, activeRules: 0, destinations: 0, routed24h: 0 })
  })

  it.each([
    [mortgageRoutingRules, mortgageRoutingEvents],
    [realtorRoutingRules, realtorRoutingEvents],
  ])('matches the sample data of each CRM', (rules, events) => {
    const s = summarizeRouting(rules, events)
    expect(s.totalRules).toBe(rules.length)
    expect(s.activeRules).toBe(rules.filter((r) => r.status === 'ACTIVE').length)
    expect(s.routed24h).toBeLessThanOrEqual(events.length)
  })
})

describe('nextRuleId', () => {
  it('follows the highest id of the CRM, with its own prefix', () => {
    expect(nextRuleId('mortgage', mortgageRoutingRules)).toBe('rt_mtg_009')
    expect(nextRuleId('realtor', realtorRoutingRules)).toBe('rt_rlt_008')
    expect(nextRuleId('realtor', [])).toBe('rt_rlt_001')
  })
})

describe('priorityOwner', () => {
  it('finds the other rule that uses a priority, and skips the rule being edited', () => {
    expect(priorityOwner(mortgageRoutingRules, 1)?.id).toBe('rt_mtg_001')
    expect(priorityOwner(mortgageRoutingRules, 1, 'rt_mtg_001')).toBeUndefined()
    expect(priorityOwner(mortgageRoutingRules, 50)).toBeUndefined()
  })
})

describe('destinationOptions', () => {
  it.each(['mortgage', 'realtor'] as const)(
    'offers only %s teams, people and its own default queue',
    (crm) => {
      const options = destinationOptions(crm, teams, users)
      const teamIds = options.filter((o) => o.destination.kind === 'TEAM').map((o) => o.destination.id)
      expect(teamIds.length).toBeGreaterThan(0)
      for (const id of teamIds) expect(teams.find((t) => t.id === id)?.crm).toBe(crm)
      const queues = options.filter((o) => o.destination.kind === 'QUEUE')
      expect(queues).toHaveLength(1)
      expect(queues[0].destination.id).toBe(crm === 'mortgage' ? 'queue_mtg_default' : 'queue_rlt_default')
      for (const o of options.filter((o) => o.destination.kind === 'USER')) {
        const person = users.find((u) => u.id === o.destination.id)
        expect(person?.crms).toEqual([crm])
        expect(person?.status).toBe('ACTIVE')
      }
    },
  )

  it('does not offer an inactive team', () => {
    const inactive = teams.map((t) => (t.id === 'team_001' ? { ...t, status: 'INACTIVE' as const } : t))
    const options = destinationOptions('mortgage', inactive, users)
    expect(options.some((o) => o.destination.id === 'team_001')).toBe(false)
  })

  it('labels each option with its kind, and finds the destination for a value', () => {
    const options = destinationOptions('mortgage', teams, users)
    const team = options.find((o) => o.destination.kind === 'TEAM')
    expect(team?.label.startsWith('Team: ')).toBe(true)
    expect(destinationFromValue(team?.value ?? '', options)).toEqual(team?.destination)
    expect(destinationFromValue('TEAM:team_004', options)).toBeUndefined() // a Realtor team
    expect(destinationFromValue('', options)).toBeUndefined()
  })
})

describe('escalation and tenant options', () => {
  it('start with "No escalation" and then only active people who work in the CRM', () => {
    const options = escalationOptions('realtor', users)
    expect(options[0]).toEqual({ value: 'NONE', label: 'No escalation' })
    for (const o of options.slice(1)) {
      const person = users.find((u) => u.id === o.value)
      expect(person?.crms).toContain('realtor')
      expect(person?.status).toBe('ACTIVE')
    }
  })

  it('offer the platform default and only the tenants that have the CRM', () => {
    expect(tenantOptions('realtor').map((o) => o.value)).toEqual([
      'PLATFORM',
      'tenant_002',
      'tenant_004',
      'tenant_005',
    ])
    expect(tenantOptions('mortgage').map((o) => o.value)).toEqual([
      'PLATFORM',
      'tenant_001',
      'tenant_003',
      'tenant_004',
      'tenant_006',
      'tenant_007',
    ])
  })
})

describe('ruleSchema', () => {
  const valid = {
    ...ruleToForm(mortgageRoutingRules[0]),
    name: 'A rule',
  }

  it('accepts an existing rule’s values', () => {
    expect(ruleSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['name', 'ab', 'Enter a name of at least 3 characters'],
    ['priority', '0', 'Priority must be between 1 and 99'],
    ['priority', '100', 'Priority must be between 1 and 99'],
    ['priority', 'first', 'Priority must be a whole number'],
    ['destination', '', 'Choose where the calls go'],
    ['days', [], 'Choose at least one day'],
    ['start', '8am', 'Use the 24-hour format, for example 08:00'],
    ['start', '24:00', 'Use the 24-hour format, for example 08:00'],
    ['queueLimit', '0', 'The queue limit must be between 1 and 100'],
    ['maxWaitSeconds', '4', 'The wait must be between 5 and 3,600 seconds'],
    ['escalateAfterSeconds', '3601', 'The escalation time must be between 5 and 3,600 seconds'],
  ])('rejects %s = %j', (field, value, message) => {
    const result = ruleSchema.safeParse({ ...valid, [field]: value })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.message)).toContain(message)
  })

  it('needs the end time to be after the start time', () => {
    const result = ruleSchema.safeParse({ ...valid, start: '18:00', end: '08:00' })
    expect(result.error?.issues.map((i) => i.message)).toContain('The end time must be after the start time')
    expect(ruleSchema.safeParse({ ...valid, start: '09:00', end: '09:00' }).success).toBe(false)
  })

  it('needs a fixed assignee rule to go to one person, and other rules not to', () => {
    const toPerson = { ...valid, strategy: 'FIXED_ASSIGNEE', destination: 'USER:user_014' }
    expect(ruleSchema.safeParse(toPerson).success).toBe(true)
    const fixedToTeam = ruleSchema.safeParse({
      ...valid,
      strategy: 'FIXED_ASSIGNEE',
      destination: 'TEAM:team_002',
    })
    expect(fixedToTeam.error?.issues.map((i) => i.message)).toContain(
      'A fixed assignee rule sends calls to one person',
    )
    const roundRobinToPerson = ruleSchema.safeParse({
      ...valid,
      strategy: 'ROUND_ROBIN',
      destination: 'USER:user_014',
    })
    expect(roundRobinToPerson.error?.issues.map((i) => i.message)).toContain(
      'Choose a team or a queue for this strategy',
    )
  })

  it('allows up to 3 conditions and no more', () => {
    const c = { field: 'LANGUAGE', operator: 'IS', value: 'Spanish' }
    expect(ruleSchema.safeParse({ ...valid, conditions: [c, c, c] }).success).toBe(true)
    expect(ruleSchema.safeParse({ ...valid, conditions: [c, c, c, c] }).success).toBe(false)
  })

  it('needs a value for every condition', () => {
    const result = ruleSchema.safeParse({
      ...valid,
      conditions: [{ field: 'LANGUAGE', operator: 'IS', value: ' ' }],
    })
    expect(result.success).toBe(false)
  })

  it('starts a new rule with the next priority', () => {
    expect(emptyRuleForm(7).priority).toBe('7')
    expect(ruleToForm(mortgageRoutingRules[0]).active).toBe(true)
    expect(ruleToForm({ ...mortgageRoutingRules[0], status: 'INACTIVE' }).active).toBe(false)
    expect(
      ruleToForm({ ...mortgageRoutingRules[0], escalateToUserId: null } as RoutingRule).escalateToUserId,
    ).toBe('NONE')
  })
})

describe('ruleStats', () => {
  const event = (
    id: string,
    ruleId: string,
    outcome: RoutingEvent['outcome'],
    waitSeconds: number,
  ): RoutingEvent => ({
    id,
    crm: 'mortgage',
    ruleId,
    occurredAt: '2026-10-20T10:00:00Z',
    caller: '+1-555-0100',
    routedToUserId: null,
    outcome,
    waitSeconds,
  })

  it('counts how the calls of one rule ended, and the average wait, ignoring other rules', () => {
    const events = [
      event('a', 'r1', 'ANSWERED', 10),
      event('b', 'r1', 'ANSWERED', 20),
      event('c', 'r1', 'ESCALATED', 40),
      event('d', 'r1', 'ABANDONED', 30),
      event('e', 'r2', 'VOICEMAIL', 999),
    ]
    expect(ruleStats(events, 'r1')).toEqual({
      total: 4,
      answered: 2,
      escalated: 1,
      voicemail: 0,
      abandoned: 1,
      answeredPercent: 50,
      averageWait: 25,
    })
  })

  it('is all zeros for a rule with no calls', () => {
    expect(ruleStats([], 'r1')).toMatchObject({ total: 0, answeredPercent: 0, averageWait: 0 })
  })
})
