import { z } from 'zod'
import type { CrmModule } from '@/lib/crm-module'
import { RATE_LIMIT_SCOPES, RATE_LIMIT_UNITS, type RateLimitPolicy } from '@/mocks/platform-control/types'

const wholeNumber = (label: string, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a whole number`)
    .refine((value) => Number(value) >= 1, `${label} must be at least 1`)
    .refine((value) => Number(value) <= max, `${label} must be ${max.toLocaleString('en-US')} or less`)

export const policySchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Enter a name of at least 3 characters')
    .max(60, 'Use 60 characters or fewer'),
  description: z.string().trim().max(200, 'Use 200 characters or fewer'),
  resource: z
    .string()
    .trim()
    .min(1, 'Enter the resource this policy covers')
    .max(80, 'Use 80 characters or fewer'),
  scope: z.enum(RATE_LIMIT_SCOPES),
  limit: wholeNumber('The limit', 1_000_000),
  windowValue: wholeNumber('The window', 1000),
  windowUnit: z.enum(RATE_LIMIT_UNITS),
  enabled: z.boolean(),
})

export type PolicyFormValues = z.infer<typeof policySchema>

export const emptyPolicyForm: PolicyFormValues = {
  name: '',
  description: '',
  resource: '',
  scope: 'TENANT',
  limit: '100',
  windowValue: '1',
  windowUnit: 'MINUTE',
  enabled: true,
}

export const policyToForm = (policy: RateLimitPolicy): PolicyFormValues => ({
  name: policy.name,
  description: policy.description,
  resource: policy.resource,
  scope: policy.scope,
  limit: String(policy.limit),
  windowValue: String(policy.window.value),
  windowUnit: policy.window.unit,
  enabled: policy.status === 'ACTIVE',
})

/** The next free policy id for a CRM, such as `rl_mtg_011`. */
export function nextPolicyId(crm: CrmModule, existing: readonly { id: string }[]): string {
  const prefix = crm === 'mortgage' ? 'rl_mtg' : 'rl_rlt'
  const highest = existing.reduce(
    (max, policy) => Math.max(max, Number(policy.id.replace(/\D/g, '')) || 0),
    0,
  )
  return `${prefix}_${String(highest + 1).padStart(3, '0')}`
}

/** Whether another policy of the same CRM already has this name, ignoring case. */
export function policyNameTaken(
  existing: readonly RateLimitPolicy[],
  name: string,
  exceptId?: string,
): boolean {
  const wanted = name.trim().toLowerCase()
  return existing.some((policy) => policy.id !== exceptId && policy.name.toLowerCase() === wanted)
}
