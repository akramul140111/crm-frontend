import { z } from 'zod'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import {
  RULE_FREQUENCIES,
  RULE_TYPES,
  type BillingExecution,
  type BillingRule,
} from '@/mocks/commercial/types'

const DAY_MS = 86_400_000

export interface AutomationSummary {
  totalRules: number
  activeRules: number
  /** Active rules that run on a schedule (not on an event). */
  scheduledJobs: number
  succeededRuns: number
  failedRuns: number
  /** Active scheduled rules due to run within the next seven days. */
  upcoming: number
}

export function summarizeAutomation(
  rules: readonly BillingRule[],
  executions: readonly BillingExecution[],
  now = MOCK_NOW,
): AutomationSummary {
  const active = rules.filter((r) => r.status === 'ACTIVE')
  return {
    totalRules: rules.length,
    activeRules: active.length,
    scheduledJobs: active.filter((r) => r.frequency !== 'ON_EVENT').length,
    succeededRuns: executions.filter((e) => e.status === 'SUCCEEDED').length,
    failedRuns: executions.filter((e) => e.status === 'FAILED').length,
    upcoming: active.filter((r) => r.nextRunAt !== null && Date.parse(r.nextRunAt) <= now + 7 * DAY_MS)
      .length,
  }
}

/** The executions of one rule, latest first. */
export const executionsOf = (executions: readonly BillingExecution[], ruleId: string) =>
  executions.filter((e) => e.ruleId === ruleId).sort((a, b) => b.startedAt.localeCompare(a.startedAt))

/** "Daily at 06:00 UTC", "Weekly on Monday at 07:00 UTC", "Monthly on the 1st at 06:00 UTC", "On an event". */
export function describeSchedule(rule: Pick<BillingRule, 'frequency' | 'runHourUtc'>): string {
  const time = `${String(rule.runHourUtc).padStart(2, '0')}:00 UTC`
  if (rule.frequency === 'ON_EVENT') return 'When the event happens'
  if (rule.frequency === 'DAILY') return `Daily at ${time}`
  if (rule.frequency === 'WEEKLY') return `Weekly on Monday at ${time}`
  return `Monthly on the 1st at ${time}`
}

export const ruleSchema = z.object({
  name: z.string().trim().min(1, 'Enter a rule name').max(80, 'Use 80 characters or fewer'),
  type: z.enum(RULE_TYPES),
  frequency: z.enum(RULE_FREQUENCIES),
  /** A plan id, or "ALL" for every plan of the product. */
  planId: z.string().min(1),
  trigger: z.string().trim().min(1, 'Say what starts the rule').max(140, 'Use 140 characters or fewer'),
  runHourUtc: z.coerce
    .number()
    .int('Use a whole hour')
    .min(0, 'Use an hour from 0 to 23')
    .max(23, 'Use an hour from 0 to 23'),
  active: z.boolean(),
})

export type RuleFormValues = z.infer<typeof ruleSchema>
export type RuleFormInput = z.input<typeof ruleSchema>

export const ALL_PLANS = 'ALL'

export const emptyRuleForm: RuleFormInput = {
  name: '',
  type: 'RECURRING_BILLING',
  frequency: 'MONTHLY',
  planId: ALL_PLANS,
  trigger: '',
  runHourUtc: 6,
  active: true,
}

export const ruleToForm = (rule: BillingRule): RuleFormInput => ({
  name: rule.name,
  type: rule.type,
  frequency: rule.frequency,
  planId: rule.planId ?? ALL_PLANS,
  trigger: rule.trigger,
  runHourUtc: rule.runHourUtc,
  active: rule.status === 'ACTIVE',
})

/** True when another rule of the same product has this name. */
export const ruleNameTaken = (rules: readonly BillingRule[], name: string, exceptId?: string) =>
  rules.some((r) => r.id !== exceptId && r.name.toLowerCase() === name.trim().toLowerCase())
