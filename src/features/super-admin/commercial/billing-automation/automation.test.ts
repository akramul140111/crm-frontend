import { describe, expect, it } from 'vitest'
import {
  ALL_PLANS,
  describeSchedule,
  emptyRuleForm,
  executionsOf,
  ruleNameTaken,
  ruleSchema,
  ruleToForm,
  summarizeAutomation,
} from '@/features/super-admin/commercial/billing-automation/automation'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')

describe('summarizeAutomation', () => {
  it('counts rules, active rules and scheduled jobs', () => {
    const s = summarizeAutomation(mortgage.rules, mortgage.executions)
    expect(s.totalRules).toBe(mortgage.rules.length)
    expect(s.activeRules).toBe(mortgage.rules.filter((r) => r.status === 'ACTIVE').length)
    expect(s.scheduledJobs).toBe(
      mortgage.rules.filter((r) => r.status === 'ACTIVE' && r.frequency !== 'ON_EVENT').length,
    )
    expect(s.activeRules).toBeLessThan(s.totalRules) // one is paused
  })

  it('counts successful and failed runs from the history', () => {
    const s = summarizeAutomation(mortgage.rules, mortgage.executions)
    expect(s.succeededRuns).toBe(mortgage.executions.filter((e) => e.status === 'SUCCEEDED').length)
    expect(s.failedRuns).toBe(mortgage.executions.filter((e) => e.status === 'FAILED').length)
    expect(s.failedRuns).toBeGreaterThan(0)
  })

  it('counts upcoming events within seven days, for active scheduled rules only', () => {
    const now = Date.parse('2026-10-20T16:00:00Z')
    const s = summarizeAutomation(mortgage.rules, mortgage.executions, now)
    expect(s.upcoming).toBeGreaterThan(0)
    expect(s.upcoming).toBeLessThanOrEqual(s.scheduledJobs)
    expect(summarizeAutomation(mortgage.rules, mortgage.executions, now - 90 * 86_400_000).upcoming).toBe(0)
  })

  it('has separate figures for each CRM', () => {
    expect(summarizeAutomation(realtor.rules, realtor.executions).totalRules).not.toBe(
      summarizeAutomation(mortgage.rules, mortgage.executions).totalRules,
    )
  })

  it('is all zero for nothing', () => {
    expect(summarizeAutomation([], [])).toEqual({
      totalRules: 0,
      activeRules: 0,
      scheduledJobs: 0,
      succeededRuns: 0,
      failedRuns: 0,
      upcoming: 0,
    })
  })
})

describe('executionsOf', () => {
  it('lists one rule’s runs, latest first', () => {
    const rule = mortgage.rules[0]
    const runs = executionsOf(mortgage.executions, rule.id)
    expect(runs.length).toBeGreaterThan(1)
    expect(runs.every((r) => r.ruleId === rule.id)).toBe(true)
    for (let i = 1; i < runs.length; i += 1) expect(runs[i - 1].startedAt >= runs[i].startedAt).toBe(true)
  })

  it('has the latest run as the rule’s last execution', () => {
    for (const rule of mortgage.rules.filter((r) => r.lastRunAt)) {
      expect(executionsOf(mortgage.executions, rule.id)[0].startedAt).toBe(rule.lastRunAt)
    }
  })
})

describe('describeSchedule', () => {
  it('says when a rule runs', () => {
    expect(describeSchedule({ frequency: 'DAILY', runHourUtc: 6 })).toBe('Daily at 06:00 UTC')
    expect(describeSchedule({ frequency: 'WEEKLY', runHourUtc: 7 })).toBe('Weekly on Monday at 07:00 UTC')
    expect(describeSchedule({ frequency: 'MONTHLY', runHourUtc: 18 })).toBe('Monthly on the 1st at 18:00 UTC')
    expect(describeSchedule({ frequency: 'ON_EVENT', runHourUtc: 0 })).toBe('When the event happens')
  })
})

describe('ruleSchema', () => {
  const valid = { ...emptyRuleForm, name: 'Retry failed cards', trigger: 'A charge failed' }

  it('accepts a complete rule', () => {
    expect(ruleSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['no name', { name: '' }],
    ['a name over 80 characters', { name: 'x'.repeat(81) }],
    ['no trigger', { trigger: '' }],
    ['an hour of 24', { runHourUtc: 24 }],
    ['a negative hour', { runHourUtc: -1 }],
    ['a fractional hour', { runHourUtc: 6.5 }],
    ['an hour that is not a number', { runHourUtc: 'noon' }],
  ])('rejects %s', (_label, change) => {
    expect(ruleSchema.safeParse({ ...valid, ...change }).success).toBe(false)
  })

  it('accepts the hours 0 and 23 and a number typed as text', () => {
    expect(ruleSchema.safeParse({ ...valid, runHourUtc: 0 }).success).toBe(true)
    expect(ruleSchema.safeParse({ ...valid, runHourUtc: '23' }).success).toBe(true)
  })

  it('turns a rule into a form and back to "every plan"', () => {
    const rule = mortgage.rules.find((r) => r.planId === null)!
    expect(ruleToForm(rule).planId).toBe(ALL_PLANS)
    const limited = mortgage.rules.find((r) => r.planId !== null)!
    expect(ruleToForm(limited).planId).toBe(limited.planId)
  })

  it('finds a name another rule has, but not the rule’s own', () => {
    const rule = mortgage.rules[0]
    expect(ruleNameTaken(mortgage.rules, rule.name.toUpperCase())).toBe(true)
    expect(ruleNameTaken(mortgage.rules, rule.name, rule.id)).toBe(false)
  })
})
