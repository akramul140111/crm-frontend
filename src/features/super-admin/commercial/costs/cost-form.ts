import { z } from 'zod'
import { round2 } from '@/features/super-admin/commercial/shared/format'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { tenants } from '@/mocks/modules/tenant-management'
import { COST_STATUSES, type CostCategory, type CostRecord } from '@/mocks/commercial/types'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The first day the sample costs cover, and today in the sample data: a cost can be added for a day in between. */
export const COST_DATE_MIN = '2025-11-01'
export const COST_DATE_MAX = new Date(MOCK_NOW).toISOString().slice(0, 10)

/** Payment processing fees are worked out from the transactions, so they cannot be added by hand. */
export const COST_ENTRY_CATEGORIES = [
  'INFRASTRUCTURE',
  'AWS',
  'AI_USAGE',
  'COMMUNICATIONS',
  'STORAGE_BANDWIDTH',
  'THIRD_PARTY',
  'SUPPORT_OPERATIONS',
  'OTHER',
] as const satisfies readonly CostCategory[]

/** The value of the customer select that means the cost belongs to no customer in particular. */
export const NO_TENANT = 'NONE'

export const costSchema = z.object({
  category: z.enum(COST_ENTRY_CATEGORIES, {
    error: 'Choose a category',
  }),
  description: z.string().trim().min(1, 'Describe the cost').max(120, 'Use 120 characters or fewer'),
  provider: z.string().trim().min(1, 'Enter the provider').max(60, 'Use 60 characters or fewer'),
  amount: z.coerce
    .number({ error: 'Enter the amount as a number' })
    .gt(0, 'Enter an amount greater than 0')
    .max(1_000_000, 'Use 1,000,000 or less'),
  incurredOn: z
    .string()
    .regex(DATE, { error: 'Enter the cost date', abort: true })
    .refine(
      (value) => value >= COST_DATE_MIN,
      `Use a date from ${COST_DATE_MIN}: earlier days are not covered`,
    )
    .refine((value) => value <= COST_DATE_MAX, 'The cost date cannot be in the future'),
  status: z.enum(COST_STATUSES),
  tenantId: z.string(),
  notes: z.string().trim().max(200, 'Use 200 characters or fewer'),
})

export type CostFormValues = z.infer<typeof costSchema>
export type CostFormInput = z.input<typeof costSchema>

export const emptyCostForm: CostFormInput = {
  category: 'AWS',
  description: '',
  provider: 'Amazon Web Services (AWS)',
  amount: '',
  incurredOn: COST_DATE_MAX,
  status: 'POSTED',
  tenantId: NO_TENANT,
  notes: '',
}

/** The customers of one product that a cost can be attributed to. */
export const costTenantOptions = (crm: CrmModule) =>
  tenants
    .filter((t) => t.verticals.includes(crm.toUpperCase()))
    .map((t) => ({ value: t.id, label: t.name }))
    .sort((a, b) => a.label.localeCompare(b.label))

/** An id that no cost of the product has: the added costs count up from 1. */
export function nextCostId(crm: CrmModule, costs: readonly CostRecord[]): string {
  const prefix = `cost_${crm[0]}_added_`
  const highest = costs.reduce((max, c) => {
    if (!c.id.startsWith(prefix)) return max
    const n = Number(c.id.slice(prefix.length))
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}${highest + 1}`
}

/** The cost record a valid form makes: the whole amount falls on the chosen day, in US dollars. */
export function formToCost(
  crm: CrmModule,
  values: CostFormValues,
  id: string,
  recordedAt: string,
): CostRecord {
  return {
    id,
    crm,
    category: values.category,
    description: values.description.trim(),
    provider: values.provider.trim(),
    amount: round2(values.amount),
    currency: 'USD',
    period: values.incurredOn.slice(0, 7),
    incurredOn: values.incurredOn,
    status: values.status,
    recordedAt,
    tenantId: values.tenantId === NO_TENANT ? null : values.tenantId,
    ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
  }
}

/** The provider the form suggests for a category, so an AWS cost does not have to be typed out. */
export const DEFAULT_PROVIDER: Partial<Record<CostCategory, string>> = {
  AWS: 'Amazon Web Services (AWS)',
}

/** The provider to show after the category changes: a typed one is kept, a suggested or empty one follows the category. */
export function providerAfterCategory(category: CostCategory, current: string): string {
  const suggested = Object.values(DEFAULT_PROVIDER)
  return current.trim() === '' || suggested.includes(current) ? (DEFAULT_PROVIDER[category] ?? '') : current
}
