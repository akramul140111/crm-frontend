import { z } from 'zod'
import { nextSubTenantId, plansForPartner, sameName } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { TenantStatus } from '@/mocks/tenant-management/types'
import type { Partner, SubTenant } from '@/mocks/white-label/types'

export interface SubTenantSummary {
  total: number
  active: number
  trial: number
  suspended: number
  cancelled: number
}

export function summarizeSubTenants(subTenants: readonly SubTenant[]): SubTenantSummary {
  const count = (status: TenantStatus) => subTenants.filter((s) => s.status === status).length
  return {
    total: subTenants.length,
    active: count('ACTIVE'),
    trial: count('TRIAL'),
    suspended: count('SUSPENDED'),
    cancelled: count('CANCELLED'),
  }
}

/** What can be done to a sub-tenant in each status (the tenant statuses of the generated data). */
export const SUB_TENANT_ACTIONS: Record<
  TenantStatus,
  { activate: boolean; suspend: boolean; cancel: boolean }
> = {
  ACTIVE: { activate: false, suspend: true, cancel: true },
  TRIAL: { activate: true, suspend: true, cancel: true },
  SUSPENDED: { activate: true, suspend: false, cancel: true },
  CANCELLED: { activate: true, suspend: false, cancel: false },
}

export const subTenantNameTaken = (subTenants: readonly SubTenant[], name: string, exceptId?: string) =>
  subTenants.some((s) => s.id !== exceptId && sameName(s.name, name))

const PHONE = /^$|^\+?[0-9(][0-9 ().-]{6,19}$/

const fields = {
  name: z.string().trim().min(1, 'Enter the company name').max(80, 'Use 80 characters or fewer'),
  contactName: z.string().trim().min(1, 'Enter the contact person').max(60, 'Use 60 characters or fewer'),
  contactEmail: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .max(120, 'Use 120 characters or fewer'),
  contactPhone: z.string().trim().regex(PHONE, 'Enter a phone number such as +1-303-555-0100'),
  city: z.string().trim().min(1, 'Enter the city').max(60, 'Use 60 characters or fewer'),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use the two-letter state, such as CO'),
  planId: z.string().min(1, 'Choose a plan'),
}

/** Editing a sub-tenant: its company, contact, place and plan. The partner stays. */
export const subTenantEditSchema = z.object(fields)
export type SubTenantEditValues = z.infer<typeof subTenantEditSchema>
export type SubTenantEditInput = z.input<typeof subTenantEditSchema>

/** Creating a sub-tenant: the same, plus the partner it goes under and how it starts. */
export const subTenantCreateSchema = z.object({
  ...fields,
  partnerId: z.string().min(1, 'Choose a partner'),
  status: z.enum(['TRIAL', 'ACTIVE']),
})
export type SubTenantCreateValues = z.infer<typeof subTenantCreateSchema>
export type SubTenantCreateInput = z.input<typeof subTenantCreateSchema>

export const emptySubTenantForm: SubTenantCreateInput = {
  name: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  city: '',
  state: '',
  planId: '',
  partnerId: '',
  status: 'TRIAL',
}

export const subTenantToForm = (sub: SubTenant): SubTenantEditInput => ({
  name: sub.name,
  contactName: sub.contactName,
  contactEmail: sub.contactEmail,
  contactPhone: sub.contactPhone,
  city: sub.headquarters.city,
  state: sub.headquarters.state,
  planId: sub.planId,
})

/** The partners a sub-tenant can be added under: the active ones that are below their limit. */
export function partnersWithRoom(partners: readonly Partner[], subTenants: readonly SubTenant[]) {
  return partners.filter(
    (p) => p.status === 'ACTIVE' && subTenants.filter((s) => s.partnerId === p.id).length < p.maxSubTenants,
  )
}

export type AddCheck =
  | { ok: true; plan: Plan; partner: Partner }
  | { ok: false; field: 'partnerId' | 'planId' | 'name'; error: string }

/**
 * Whether a sub-tenant can be added: the partner must be an active partner of this CRM with room left, the plan
 * must be one it may offer in this CRM (a platform tier or its own package), and the name must be free.
 */
export function addCheck(
  values: Pick<SubTenantCreateValues, 'name' | 'partnerId' | 'planId'>,
  partners: readonly Partner[],
  subTenants: readonly SubTenant[],
  plans: readonly Plan[],
): AddCheck {
  const partner = partners.find((p) => p.id === values.partnerId)
  if (!partner) return { ok: false, field: 'partnerId', error: 'Choose a partner of this product' }
  if (partner.status !== 'ACTIVE') {
    return {
      ok: false,
      field: 'partnerId',
      error: `${partner.name} is not active, so it cannot have new sub-tenants`,
    }
  }
  const used = subTenants.filter((s) => s.partnerId === partner.id).length
  if (used >= partner.maxSubTenants) {
    return {
      ok: false,
      field: 'partnerId',
      error: `${partner.name} is at its limit of ${partner.maxSubTenants} sub-tenants`,
    }
  }
  const plan = plansForPartner(plans, partner.id).find((p) => p.id === values.planId)
  if (!plan) return { ok: false, field: 'planId', error: `Choose a plan ${partner.name} can offer` }
  if (subTenantNameTaken(subTenants, values.name)) {
    return { ok: false, field: 'name', error: 'Another sub-tenant of this product already has this name' }
  }
  return { ok: true, plan, partner }
}

const DAY = 86_400_000

export function buildSubTenant(input: {
  crm: CrmModule
  values: SubTenantCreateValues
  plan: Plan
  existing: readonly SubTenant[]
  at: string
}): SubTenant {
  const { crm, values, plan, existing, at } = input
  return {
    id: nextSubTenantId(
      crm,
      existing.map((s) => s.id),
    ),
    crm,
    partnerId: values.partnerId,
    name: values.name.trim(),
    contactName: values.contactName.trim(),
    contactEmail: values.contactEmail.trim(),
    contactPhone: values.contactPhone.trim(),
    planId: plan.id,
    status: values.status,
    headquarters: { city: values.city.trim(), state: values.state },
    activeUserCount: 0,
    trialEndsAt:
      values.status === 'TRIAL' ? new Date(Date.parse(at) + plan.trialDays * DAY).toISOString() : null,
    suspendedAt: null,
    suspensionReason: null,
    cancelledAt: null,
    createdAt: at,
    lastActivityAt: null,
    updatedAt: at,
  }
}
