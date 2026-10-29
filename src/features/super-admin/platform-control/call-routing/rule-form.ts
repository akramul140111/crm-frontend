import { z } from 'zod'
import {
  AFTER_HOURS_ACTIONS,
  ROUTING_CONDITION_FIELDS,
  ROUTING_STRATEGIES,
  WEEKDAYS,
  type RoutingDestination,
  type RoutingRule,
} from '@/mocks/platform-control/types'

const seconds = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a whole number of seconds`)
    .refine(
      (value) => Number(value) >= 5 && Number(value) <= 3600,
      `${label} must be between 5 and 3,600 seconds`,
    )

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the 24-hour format, for example 08:00')

export const ruleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Enter a name of at least 3 characters')
      .max(60, 'Use 60 characters or fewer'),
    description: z.string().trim().max(200, 'Use 200 characters or fewer'),
    priority: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Priority must be a whole number')
      .refine((value) => Number(value) >= 1 && Number(value) <= 99, 'Priority must be between 1 and 99'),
    tenantId: z.string(),
    conditions: z
      .array(
        z.object({
          field: z.enum(ROUTING_CONDITION_FIELDS),
          operator: z.enum(['IS', 'IS_NOT']),
          value: z.string().trim().min(1, 'Enter a value').max(60, 'Use 60 characters or fewer'),
        }),
      )
      .max(3, 'A rule can have up to 3 conditions'),
    strategy: z.enum(ROUTING_STRATEGIES),
    /** `TEAM:team_002`, `USER:user_014` or `QUEUE:queue_mtg_default`. */
    destination: z.string().min(1, 'Choose where the calls go'),
    days: z.array(z.enum(WEEKDAYS)).min(1, 'Choose at least one day'),
    start: time,
    end: time,
    timezone: z.string().min(1, 'Choose a time zone'),
    afterHoursAction: z.enum(AFTER_HOURS_ACTIONS),
    queueLimit: z
      .string()
      .trim()
      .regex(/^\d+$/, 'The queue limit must be a whole number')
      .refine(
        (value) => Number(value) >= 1 && Number(value) <= 100,
        'The queue limit must be between 1 and 100',
      ),
    maxWaitSeconds: seconds('The wait'),
    escalateAfterSeconds: seconds('The escalation time'),
    escalateToUserId: z.string(),
    active: z.boolean(),
  })
  .refine((rule) => rule.start < rule.end, {
    path: ['end'],
    message: 'The end time must be after the start time',
  })
  .refine((rule) => rule.strategy !== 'FIXED_ASSIGNEE' || rule.destination.startsWith('USER:'), {
    path: ['destination'],
    message: 'A fixed assignee rule sends calls to one person',
  })
  .refine((rule) => rule.strategy === 'FIXED_ASSIGNEE' || !rule.destination.startsWith('USER:'), {
    path: ['destination'],
    message: 'Choose a team or a queue for this strategy',
  })

export type RuleFormValues = z.infer<typeof ruleSchema>

export const PLATFORM_DEFAULT = 'PLATFORM'
/** The form value for "no escalation" and the value used for a rule that is not limited to a tenant. */
export const NO_ESCALATION = 'NONE'

export const emptyRuleForm = (priority: number): RuleFormValues => ({
  name: '',
  description: '',
  priority: String(priority),
  tenantId: PLATFORM_DEFAULT,
  conditions: [],
  strategy: 'ROUND_ROBIN',
  destination: '',
  days: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
  start: '08:00',
  end: '18:00',
  timezone: 'America/Denver',
  afterHoursAction: 'VOICEMAIL_AND_TASK',
  queueLimit: '8',
  maxWaitSeconds: '60',
  escalateAfterSeconds: '60',
  escalateToUserId: NO_ESCALATION,
  active: true,
})

export const destinationValue = (destination: RoutingDestination) => `${destination.kind}:${destination.id}`

export const ruleToForm = (rule: RoutingRule): RuleFormValues => ({
  name: rule.name,
  description: rule.description,
  priority: String(rule.priority),
  tenantId: rule.tenantId ?? PLATFORM_DEFAULT,
  conditions: rule.conditions.map((c) => ({ ...c })),
  strategy: rule.strategy,
  destination: destinationValue(rule.destination),
  days: [...rule.businessHours.days],
  start: rule.businessHours.start,
  end: rule.businessHours.end,
  timezone: rule.businessHours.timezone,
  afterHoursAction: rule.afterHoursAction,
  queueLimit: String(rule.queueLimit),
  maxWaitSeconds: String(rule.maxWaitSeconds),
  escalateAfterSeconds: String(rule.escalateAfterSeconds),
  escalateToUserId: rule.escalateToUserId ?? NO_ESCALATION,
  active: rule.status === 'ACTIVE',
})

/** The priority another rule of the same CRM already uses, if any. */
export function priorityOwner(
  rules: readonly RoutingRule[],
  priority: number,
  exceptId?: string,
): RoutingRule | undefined {
  return rules.find((rule) => rule.id !== exceptId && rule.priority === priority)
}
