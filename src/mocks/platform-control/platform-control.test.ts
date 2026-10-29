import { describe, expect, it } from 'vitest'
import { CRM_MODULES } from '@/lib/crm-module'
import supportTickets from '@/mocks/26-notifications-support/support-tickets.json'
import { tenants } from '@/mocks/modules/tenant-management'
import { teams, users } from '@/mocks/modules/users-roles-permissions'
import { rateLimitEventsFor, routingEventsFor } from '@/mocks/platform-control/by-crm'
import {
  mortgageRoutingEvents,
  mortgageRoutingRules,
  realtorRoutingEvents,
  realtorRoutingRules,
} from '@/mocks/platform-control/call-routing'
import { globalRules } from '@/mocks/platform-control/global-rules'
import { extraLoginAsSessions } from '@/mocks/platform-control/login-as-sessions'
import {
  mortgageRateLimitEvents,
  mortgageRateLimitPolicies,
  realtorRateLimitEvents,
  realtorRateLimitPolicies,
} from '@/mocks/platform-control/rate-limits'

const userIds = new Set(users.map((u) => u.id))
const teamIds = new Set(teams.map((t) => t.id))
const tenantIds = new Set(tenants.map((t) => t.id))
const ticketIds = new Set(supportTickets.map((t) => t.id))
const unique = (values: readonly string[]) => new Set(values).size === values.length

const tenantCrms = (tenantId: string) =>
  (tenants.find((t) => t.id === tenantId)?.verticals ?? []).map((v) => v.toLowerCase())

describe('global rules', () => {
  it('have unique ids and names', () => {
    expect(unique(globalRules.map((r) => r.id))).toBe(true)
    expect(unique(globalRules.map((r) => r.name.toLowerCase()))).toBe(true)
  })

  it('apply to at least one real CRM and were updated by a real user', () => {
    for (const rule of globalRules) {
      expect(rule.crms.length, rule.id).toBeGreaterThan(0)
      for (const crm of rule.crms) expect(CRM_MODULES, rule.id).toContain(crm)
      expect(userIds.has(rule.updatedByUserId), rule.id).toBe(true)
    }
  })

  it('include shared rules and rules for one CRM only, with every status', () => {
    expect(globalRules.some((r) => r.crms.length === 2)).toBe(true)
    expect(globalRules.some((r) => r.crms.length === 1 && r.crms[0] === 'mortgage')).toBe(true)
    expect(globalRules.some((r) => r.crms.length === 1 && r.crms[0] === 'realtor')).toBe(true)
    expect(new Set(globalRules.map((r) => r.status))).toEqual(new Set(['ACTIVE', 'INACTIVE', 'DRAFT']))
  })

  it('say where they come from', () => {
    expect(globalRules.filter((r) => r.source === 'PLATFORM_SETTING').length).toBeGreaterThan(5)
    expect(globalRules.some((r) => r.source === 'MOCK')).toBe(true)
  })
})

describe('rate-limit policies', () => {
  const sets = [
    ['mortgage', mortgageRateLimitPolicies],
    ['realtor', realtorRateLimitPolicies],
  ] as const

  it.each(sets)('of the %s CRM all belong to it, with unique ids and names', (crm, policies) => {
    expect(policies.length).toBeGreaterThanOrEqual(8)
    for (const policy of policies) expect(policy.crm, policy.id).toBe(crm)
    expect(unique(policies.map((p) => p.id))).toBe(true)
    expect(unique(policies.map((p) => p.name))).toBe(true)
  })

  it('never share an id between the two CRMs', () => {
    const mortgage = new Set(mortgageRateLimitPolicies.map((p) => p.id))
    expect(realtorRateLimitPolicies.some((p) => mortgage.has(p.id))).toBe(false)
  })

  it('have sensible numbers and real people as editors', () => {
    for (const policy of [...mortgageRateLimitPolicies, ...realtorRateLimitPolicies]) {
      expect(policy.limit, policy.id).toBeGreaterThan(0)
      expect(policy.window.value, policy.id).toBeGreaterThan(0)
      expect(policy.currentRequests, policy.id).toBeGreaterThanOrEqual(0)
      expect(userIds.has(policy.updatedByUserId), policy.id).toBe(true)
    }
  })

  it('give a disabled policy no traffic', () => {
    for (const policy of [...mortgageRateLimitPolicies, ...realtorRateLimitPolicies]) {
      if (policy.status === 'DISABLED') expect(policy.requests24h, policy.id).toBe(0)
    }
  })

  it('use the platform default of 600 requests per minute, as in the platform settings', () => {
    for (const [, policies] of sets) {
      const base = policies.find((p) => p.name === 'Platform default API')
      expect(base).toMatchObject({ limit: 600, window: { value: 1, unit: 'MINUTE' } })
    }
  })
})

describe('rate-limit events', () => {
  const sets = [
    ['mortgage', mortgageRateLimitEvents, mortgageRateLimitPolicies],
    ['realtor', realtorRateLimitEvents, realtorRateLimitPolicies],
  ] as const

  it.each(sets)(
    'of the %s CRM refer to its own policies, with the policy’s limit',
    (crm, events, policies) => {
      const byId = new Map(policies.map((p) => [p.id, p]))
      expect(unique(events.map((e) => e.id))).toBe(true)
      for (const event of events) {
        expect(event.crm, event.id).toBe(crm)
        expect(byId.get(event.policyId)?.crm, event.id).toBe(crm)
        expect(event.limit, event.id).toBe(byId.get(event.policyId)?.limit)
        if (event.tenantId) {
          expect(tenantIds.has(event.tenantId), event.id).toBe(true)
          expect(tenantCrms(event.tenantId), event.id).toContain(crm)
        }
      }
    },
  )

  it('show requests over the limit when something was blocked or slowed down', () => {
    for (const event of [...mortgageRateLimitEvents, ...realtorRateLimitEvents]) {
      if (event.action !== 'WARNED') expect(event.observed, event.id).toBeGreaterThan(event.limit)
    }
  })

  it('are found by CRM, never mixed', () => {
    expect(rateLimitEventsFor('mortgage')).toBe(mortgageRateLimitEvents)
    expect(rateLimitEventsFor('realtor')).toBe(realtorRateLimitEvents)
  })
})

describe('call routing rules', () => {
  const sets = [
    ['mortgage', mortgageRoutingRules, teams.filter((t) => t.vertical === 'MORTGAGE')],
    ['realtor', realtorRoutingRules, teams.filter((t) => t.vertical === 'REALTOR')],
  ] as const

  it.each(sets)('of the %s CRM belong to it with unique ids and priorities', (crm, rules) => {
    expect(rules.length).toBeGreaterThanOrEqual(6)
    for (const rule of rules) expect(rule.crm, rule.id).toBe(crm)
    expect(unique(rules.map((r) => r.id))).toBe(true)
    expect(new Set(rules.map((r) => r.priority)).size).toBe(rules.length)
  })

  it.each(sets)('of the %s CRM send calls only to its own teams', (_crm, rules, crmTeams) => {
    const own = new Set(crmTeams.map((t) => t.id))
    for (const rule of rules) {
      if (rule.destination.kind === 'TEAM') expect(own.has(rule.destination.id), rule.id).toBe(true)
      if (rule.destination.kind === 'USER') expect(userIds.has(rule.destination.id), rule.id).toBe(true)
      if (rule.escalateToUserId) expect(userIds.has(rule.escalateToUserId), rule.id).toBe(true)
    }
  })

  it('only name tenants that have the CRM', () => {
    for (const rule of [...mortgageRoutingRules, ...realtorRoutingRules]) {
      if (rule.tenantId) expect(tenantCrms(rule.tenantId), rule.id).toContain(rule.crm)
    }
  })

  it('use the strategies of the generated rules, and a fixed assignee is one person', () => {
    for (const rule of [...mortgageRoutingRules, ...realtorRoutingRules]) {
      expect(['ROUND_ROBIN', 'LONGEST_IDLE', 'SKILL_BASED', 'FIXED_ASSIGNEE']).toContain(rule.strategy)
      if (rule.strategy === 'FIXED_ASSIGNEE') expect(rule.destination.kind, rule.id).toBe('USER')
      expect(rule.businessHours.start < rule.businessHours.end, rule.id).toBe(true)
    }
  })

  it('keep the id of the generated rule they were taken from', () => {
    const sources = [...mortgageRoutingRules, ...realtorRoutingRules]
      .map((r) => r.sourceRuleId)
      .filter((id): id is string => id !== null)
    expect(sources.length).toBeGreaterThan(3)
    expect(sources.every((id) => id.startsWith('call_routing_rule_'))).toBe(true)
  })

  it('have a platform default of their own for each CRM', () => {
    expect(mortgageRoutingRules.some((r) => r.tenantId === null && r.destination.kind === 'QUEUE')).toBe(true)
    expect(realtorRoutingRules.some((r) => r.tenantId === null && r.destination.kind === 'QUEUE')).toBe(true)
  })
})

describe('call routing events', () => {
  it.each([
    ['mortgage', mortgageRoutingEvents, mortgageRoutingRules],
    ['realtor', realtorRoutingEvents, realtorRoutingRules],
  ] as const)('of the %s CRM refer to its own rules and use fictional numbers', (crm, events, rules) => {
    const ids = new Set(rules.map((r) => r.id))
    expect(unique(events.map((e) => e.id))).toBe(true)
    for (const event of events) {
      expect(event.crm, event.id).toBe(crm)
      expect(ids.has(event.ruleId), event.id).toBe(true)
      expect(event.caller, event.id).toMatch(/^\+1-\d{3}-555-01\d{2}$/)
      if (event.routedToUserId) expect(userIds.has(event.routedToUserId), event.id).toBe(true)
      if (event.outcome === 'ANSWERED') expect(event.routedToUserId, event.id).not.toBeNull()
    }
  })

  it('are found by CRM, never mixed', () => {
    expect(routingEventsFor('mortgage')).toBe(mortgageRoutingEvents)
    expect(routingEventsFor('realtor')).toBe(realtorRoutingEvents)
  })
})

describe('extra Login As sessions', () => {
  it('have unique ids and real people, tenants and tickets', () => {
    expect(unique(extraLoginAsSessions.map((s) => s.id))).toBe(true)
    for (const session of extraLoginAsSessions) {
      expect(userIds.has(session.adminUserId), session.id).toBe(true)
      expect(userIds.has(session.targetUserId), session.id).toBe(true)
      expect(tenantIds.has(session.targetTenantId), session.id).toBe(true)
      if (session.supportTicketId) expect(ticketIds.has(session.supportTicketId), session.id).toBe(true)
    }
  })

  it('put the target user in the CRM of the session', () => {
    for (const session of extraLoginAsSessions) {
      const target = users.find((u) => u.id === session.targetUserId)
      expect(target?.tenantId, session.id).toBe(session.targetTenantId)
      expect(tenantCrms(session.targetTenantId), session.id).toContain(session.crm)
    }
  })

  it('only have an end time when they are not active, and end after they start', () => {
    for (const session of extraLoginAsSessions) {
      if (session.status === 'ACTIVE') expect(session.endedAt, session.id).toBeNull()
      else
        expect(Date.parse(session.endedAt ?? ''), session.id).toBeGreaterThan(Date.parse(session.startedAt))
      if (session.status === 'TERMINATED') expect(session.endedByUserId, session.id).not.toBeNull()
    }
  })

  it('cover every status in both CRMs’ records together', () => {
    expect(new Set(extraLoginAsSessions.map((s) => s.status))).toEqual(
      new Set(['ACTIVE', 'ENDED', 'EXPIRED', 'TERMINATED']),
    )
    expect(extraLoginAsSessions.some((s) => s.crm === 'mortgage')).toBe(true)
    expect(extraLoginAsSessions.some((s) => s.crm === 'realtor')).toBe(true)
  })

  it('refer only to teams that exist, through the routing rules', () => {
    for (const rule of [...mortgageRoutingRules, ...realtorRoutingRules]) {
      if (rule.destination.kind === 'TEAM') expect(teamIds.has(rule.destination.id)).toBe(true)
    }
  })
})
