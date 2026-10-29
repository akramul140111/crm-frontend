/**
 * Billing automation rules and their execution history, one set per CRM product. The workflows (recurring
 * billing, invoice generation, retries, failure handling, reminders, prorations, anomaly detection) come
 * from the features PDF (1.2 Tier A, "Billing & Invoicing Automation"; 1.5 "Automated Billing Lifecycle");
 * their exact triggers, timings and counts are illustrative assumptions, not confirmed business rules.
 */
import type { CrmModule } from '@/lib/crm-module'
import { nextRunAfter } from '@/mocks/commercial/schedule'
import { mortgagePlans, realtorPlans } from '@/mocks/commercial/plans'
import type {
  BillingExecution,
  BillingRule,
  ExecutionStatus,
  RuleFrequency,
  RuleStatus,
  RuleType,
} from '@/mocks/commercial/types'
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'

const NOW = Date.parse(MOCK_SNAPSHOT_TIMESTAMP)
const DAY = 86_400_000

interface RuleSpec {
  name: string
  type: RuleType
  frequency: RuleFrequency
  trigger: string
  hour: number
  status?: RuleStatus
  /** The plan (by generated source id) the rule is limited to. */
  sourcePlanId?: string
  /** For a paused rule: how many days ago it was paused. */
  pausedDaysAgo?: number
  /** How many items a run usually processes. */
  typicalItems: number
  /** Every n-th run fails, and every m-th is partial. */
  failEvery?: number
  partialEvery?: number
}

const SPECS: Record<CrmModule, RuleSpec[]> = {
  mortgage: [
    {
      name: 'Monthly subscription billing',
      type: 'RECURRING_BILLING',
      frequency: 'MONTHLY',
      trigger: 'The billing day of each monthly subscription',
      hour: 6,
      typicalItems: 6,
    },
    {
      name: 'Invoice generation three days before renewal',
      type: 'INVOICE_GENERATION',
      frequency: 'DAILY',
      trigger: 'A subscription renews in three days',
      hour: 5,
      typicalItems: 2,
    },
    {
      name: 'Payment retry: three attempts in seven days',
      type: 'PAYMENT_RETRY',
      frequency: 'DAILY',
      trigger: 'A charge failed and attempts are left',
      hour: 8,
      typicalItems: 2,
      failEvery: 6,
    },
    {
      name: 'Suspend account 30 days after due date',
      type: 'FAILURE_HANDLING',
      frequency: 'DAILY',
      trigger: 'An invoice is more than 30 days overdue',
      hour: 9,
      typicalItems: 1,
    },
    {
      name: 'Renewal reminder seven days before',
      type: 'RENEWAL_REMINDER',
      frequency: 'DAILY',
      trigger: 'A subscription renews in seven days',
      hour: 10,
      typicalItems: 3,
      partialEvery: 9,
    },
    {
      name: 'Annual Enterprise renewals',
      type: 'UPCOMING_RENEWAL',
      frequency: 'WEEKLY',
      trigger: 'Enterprise plans renewing within 60 days',
      hour: 7,
      sourcePlanId: 'plan_enterprise',
      typicalItems: 1,
    },
    {
      name: 'Proration on plan change',
      type: 'PRORATION',
      frequency: 'ON_EVENT',
      trigger: 'A tenant changes plan in the middle of a period',
      hour: 0,
      typicalItems: 1,
    },
    {
      name: 'Billing anomaly detection',
      type: 'ANOMALY_DETECTION',
      frequency: 'DAILY',
      trigger: 'Duplicate charges and unusual invoice totals',
      hour: 4,
      status: 'PAUSED',
      pausedDaysAgo: 12,
      typicalItems: 28,
      failEvery: 11,
    },
    {
      name: 'Update invoice status from the gateway',
      type: 'STATUS_UPDATE',
      frequency: 'ON_EVENT',
      trigger: 'A payment gateway reports a payment result',
      hour: 0,
      typicalItems: 4,
      failEvery: 8,
    },
  ],
  realtor: [
    {
      name: 'Monthly subscription billing',
      type: 'RECURRING_BILLING',
      frequency: 'MONTHLY',
      trigger: 'The billing day of each monthly subscription',
      hour: 6,
      typicalItems: 3,
    },
    {
      name: 'Invoice generation three days before renewal',
      type: 'INVOICE_GENERATION',
      frequency: 'DAILY',
      trigger: 'A subscription renews in three days',
      hour: 5,
      typicalItems: 1,
    },
    {
      name: 'Payment retry: two attempts in five days',
      type: 'PAYMENT_RETRY',
      frequency: 'DAILY',
      trigger: 'A charge failed and attempts are left',
      hour: 8,
      typicalItems: 1,
      failEvery: 5,
    },
    {
      name: 'Trial ending: convert to paid',
      type: 'UPCOMING_RENEWAL',
      frequency: 'DAILY',
      trigger: 'A trial ends in seven days',
      hour: 9,
      sourcePlanId: 'plan_harbor_starter',
      typicalItems: 1,
    },
    {
      name: 'Renewal reminder seven days before',
      type: 'RENEWAL_REMINDER',
      frequency: 'DAILY',
      trigger: 'A subscription renews in seven days',
      hour: 10,
      typicalItems: 2,
      partialEvery: 8,
    },
    {
      name: 'Proration on plan change',
      type: 'PRORATION',
      frequency: 'ON_EVENT',
      trigger: 'A tenant changes plan in the middle of a period',
      hour: 0,
      typicalItems: 1,
    },
    {
      name: 'Billing anomaly detection',
      type: 'ANOMALY_DETECTION',
      frequency: 'DAILY',
      trigger: 'Duplicate charges and unusual invoice totals',
      hour: 4,
      typicalItems: 12,
      failEvery: 13,
    },
  ],
}

const plansOf = (crm: CrmModule) => (crm === 'mortgage' ? mortgagePlans : realtorPlans)

/** A small, fixed spread so every run is not the same: no random numbers, so server and browser agree. */
const spread = (seed: number, base: number) => Math.max(1, Math.round(base * (0.7 + ((seed * 37) % 7) / 10)))

function build(crm: CrmModule): { rules: BillingRule[]; executions: BillingExecution[] } {
  const rules: BillingRule[] = []
  const executions: BillingExecution[] = []
  const plans = plansOf(crm)
  let executionSeq = 0

  SPECS[crm].forEach((spec, ruleIndex) => {
    const ruleId = `rule_${crm[0]}_${String(ruleIndex + 1).padStart(2, '0')}`
    const status = spec.status ?? 'ACTIVE'
    const stopAt = spec.pausedDaysAgo ? NOW - spec.pausedDaysAgo * DAY : NOW
    const stepDays =
      spec.frequency === 'DAILY' ? 1 : spec.frequency === 'WEEKLY' ? 7 : spec.frequency === 'MONTHLY' ? 30 : 3
    const runCount =
      spec.frequency === 'DAILY' ? 14 : spec.frequency === 'WEEKLY' ? 8 : spec.frequency === 'MONTHLY' ? 5 : 8
    const own: BillingExecution[] = []
    for (let run = 0; run < runCount; run += 1) {
      const startedMs = Math.floor(stopAt / DAY) * DAY - run * stepDays * DAY + spec.hour * 3_600_000
      if (startedMs > stopAt) continue
      const n = run + 1 + ruleIndex
      const failed = spec.failEvery ? n % spec.failEvery === 0 : false
      const partial = !failed && spec.partialEvery ? n % spec.partialEvery === 0 : false
      const processed = spread(n + ruleIndex, spec.typicalItems)
      const outcome: ExecutionStatus = failed ? 'FAILED' : partial ? 'PARTIAL' : 'SUCCEEDED'
      executionSeq += 1
      own.push({
        id: `exec_${crm[0]}_${String(executionSeq).padStart(3, '0')}`,
        crm,
        ruleId,
        startedAt: new Date(startedMs).toISOString().replace('.000Z', 'Z'),
        durationSeconds: 4 + ((n * 7) % 41),
        status: outcome,
        trigger: 'SCHEDULED',
        itemsProcessed: failed ? 0 : processed,
        itemsFailed: failed ? processed : partial ? 1 : 0,
        message:
          outcome === 'FAILED'
            ? 'The run stopped: the gateway did not answer (sample message).'
            : outcome === 'PARTIAL'
              ? 'One item could not be processed and was left for the next run (sample message).'
              : 'Completed without errors (sample message).',
      })
    }
    executions.push(...own)
    const latest = own[0] ?? null
    const frequency = spec.frequency
    const created = '2026-02-03T12:00:00Z'
    rules.push({
      id: ruleId,
      crm,
      name: spec.name,
      type: spec.type,
      frequency,
      planId: spec.sourcePlanId
        ? (plans.find((p) => p.sourcePlanId === spec.sourcePlanId)?.id ?? null)
        : null,
      trigger: spec.trigger,
      status,
      runHourUtc: spec.hour,
      nextRunAt: status === 'ACTIVE' ? nextRunAfter({ frequency, runHourUtc: spec.hour }, NOW) : null,
      lastRunAt: latest?.startedAt ?? null,
      lastStatus: latest?.status ?? null,
      createdAt: created,
      updatedAt: spec.pausedDaysAgo
        ? new Date(NOW - spec.pausedDaysAgo * DAY).toISOString().replace('.000Z', 'Z')
        : '2026-08-11T10:00:00Z',
    })
  })

  return { rules, executions }
}

const mortgage = build('mortgage')
const realtor = build('realtor')

export const mortgageBillingRules = mortgage.rules
export const mortgageBillingExecutions = mortgage.executions
export const realtorBillingRules = realtor.rules
export const realtorBillingExecutions = realtor.executions
