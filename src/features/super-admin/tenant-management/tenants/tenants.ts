import { z } from 'zod'
import { round2 } from '@/features/super-admin/commercial/shared/format'
import { BUSINESS_TYPES } from '@/mocks/tenant-management/types'
import type { PlanChange } from '@/redux/tenant-management/tenant-management-slice'
import type { Plan } from '@/mocks/commercial/types'
import type { CrmModule } from '@/lib/crm-module'
import type { Tenant, TenantApplication, TenantStatus } from '@/mocks/tenant-management/types'

const DAY = 86_400_000

export interface TenantSummary {
  total: number
  active: number
  trial: number
  suspended: number
  cancelled: number
}

export function summarizeTenants(tenants: readonly Tenant[]): TenantSummary {
  const count = (status: TenantStatus) => tenants.filter((t) => t.status === status).length
  return {
    total: tenants.length,
    active: count('ACTIVE'),
    trial: count('TRIAL'),
    suspended: count('SUSPENDED'),
    cancelled: count('CANCELLED'),
  }
}

/** What can be done to a tenant in each status (features PDF 1.2 Tier A: activation and suspension logic). */
export const TENANT_ACTIONS: Record<
  TenantStatus,
  { suspend: boolean; activate: boolean; cancel: boolean; changePlan: boolean }
> = {
  ACTIVE: { suspend: true, activate: false, cancel: true, changePlan: true },
  TRIAL: { suspend: true, activate: true, cancel: true, changePlan: true },
  SUSPENDED: { suspend: false, activate: true, cancel: true, changePlan: false },
  CANCELLED: { suspend: false, activate: true, cancel: false, changePlan: false },
}

export const planName = (plans: readonly Plan[], planId: string) =>
  plans.find((p) => p.id === planId)?.name ?? planId

/**
 * The plans a tenant can be on: the active plans of its own CRM that are for everyone, plus the custom package
 * of the white-label partner the tenant belongs to. A package of another partner is never offered.
 */
export const planOptionsFor = (plans: readonly Plan[], resellerId: string | null) =>
  plans.filter((p) => p.status === 'ACTIVE' && (p.resellerId === null || p.resellerId === resellerId))

/** Letters and digits only, lower case: the tenant's short name and the start of its domain. */
export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** A short name that no tenant of the CRM has: "ironwood", then "ironwood2", "ironwood3". */
export function uniqueSlug(name: string, tenants: readonly Tenant[]): string {
  const base = slugify(name) || 'tenant'
  const taken = new Set(tenants.map((t) => t.slug))
  if (!taken.has(base)) return base
  for (let n = 2; ; n += 1) if (!taken.has(`${base}${n}`)) return `${base}${n}`
}

/** An id that no tenant has: `tenant_<m or r>_<n>`, counting on from the highest one of the product. */
export function nextTenantId(crm: CrmModule, existingIds: readonly string[]): string {
  const prefix = `tenant_${crm[0]}_`
  const highest = existingIds.reduce((max, id) => {
    if (!id.startsWith(prefix)) return max
    const n = Number(id.slice(prefix.length))
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}${highest + 1}`
}

export const tenantNameTaken = (tenants: readonly Tenant[], name: string, exceptId?: string) =>
  tenants.some((t) => t.id !== exceptId && t.name.trim().toLowerCase() === name.trim().toLowerCase())

const PHONE = /^$|^\+?[0-9(][0-9 ().-]{6,19}$/

const contactFields = {
  name: z.string().trim().min(1, 'Enter the company name').max(80, 'Use 80 characters or fewer'),
  contactName: z.string().trim().min(1, 'Enter the contact person').max(60, 'Use 60 characters or fewer'),
  contactEmail: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .max(120, 'Use 120 characters or fewer'),
  contactPhone: z.string().trim().regex(PHONE, 'Enter a phone number such as +1-303-555-0100'),
  businessType: z.enum(BUSINESS_TYPES, { error: 'Choose a business type' }),
  city: z.string().trim().min(1, 'Enter the city').max(60, 'Use 60 characters or fewer'),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use the two-letter state, such as CO'),
  timezone: z.string().min(1, 'Choose a time zone'),
}

/** Editing a tenant: its company, contact and place. The plan and the status have their own actions. */
export const tenantEditSchema = z.object(contactFields)
export type TenantEditValues = z.infer<typeof tenantEditSchema>
export type TenantEditInput = z.input<typeof tenantEditSchema>

/** Creating a tenant: the same, plus the plan, the partner and how it starts. */
export const tenantCreateSchema = z.object({
  ...contactFields,
  planId: z.string().min(1, 'Choose a plan'),
  resellerId: z.string(),
  status: z.enum(['TRIAL', 'ACTIVE']),
})
export type TenantCreateValues = z.infer<typeof tenantCreateSchema>
export type TenantCreateInput = z.input<typeof tenantCreateSchema>

/** The value of the partner select that means a direct tenant. */
export const DIRECT = 'DIRECT'

export const emptyTenantForm = (crm: CrmModule): TenantCreateInput => ({
  name: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  businessType: crm === 'mortgage' ? 'MORTGAGE_BROKER' : 'REALTOR_BROKERAGE',
  city: '',
  state: '',
  timezone: 'America/Chicago',
  planId: '',
  resellerId: DIRECT,
  status: 'TRIAL',
})

export const tenantToForm = (tenant: Tenant): TenantEditInput => ({
  name: tenant.name,
  contactName: tenant.contactName,
  contactEmail: tenant.contactEmail,
  contactPhone: tenant.contactPhone,
  businessType: tenant.businessType,
  city: tenant.headquarters.city,
  state: tenant.headquarters.state,
  timezone: tenant.timezone,
})

/** The record fields an edit form changes. The short name and domain follow the company name. */
export function editToChanges(values: TenantEditValues, tenants: readonly Tenant[], current: Tenant) {
  const renamed = values.name.trim().toLowerCase() !== current.name.toLowerCase()
  const slug = renamed
    ? uniqueSlug(
        values.name,
        tenants.filter((t) => t.id !== current.id),
      )
    : current.slug
  return {
    name: values.name.trim(),
    slug,
    primaryDomain: renamed ? `${slug}.example.com` : current.primaryDomain,
    contactName: values.contactName.trim(),
    contactEmail: values.contactEmail.trim(),
    contactPhone: values.contactPhone.trim(),
    businessType: values.businessType,
    headquarters: { city: values.city.trim(), state: values.state },
    timezone: values.timezone,
  }
}

/** The tenant a provisioning form makes. A trial ends after the plan's trial days. */
export function buildTenant(input: {
  crm: CrmModule
  values: TenantCreateValues
  plan: Plan
  existing: readonly Tenant[]
  actorUserId: string
  at: string
  applicationId?: string | null
}): Tenant {
  const { crm, values, plan, existing, actorUserId, at } = input
  const slug = uniqueSlug(values.name, existing)
  const trial = values.status === 'TRIAL'
  return {
    id: nextTenantId(
      crm,
      existing.map((t) => t.id),
    ),
    crm,
    name: values.name.trim(),
    slug,
    contactName: values.contactName.trim(),
    contactEmail: values.contactEmail.trim(),
    contactPhone: values.contactPhone.trim(),
    businessType: values.businessType,
    planId: plan.id,
    resellerId: values.resellerId === DIRECT ? null : values.resellerId,
    status: values.status,
    headquarters: { city: values.city.trim(), state: values.state },
    timezone: values.timezone,
    primaryDomain: `${slug}.example.com`,
    seatLimit: plan.limits.maxUsers,
    activeUserCount: 0,
    activeModules: plan.features.length,
    onboardingStatus: 'NOT_STARTED',
    onboardingPercent: 0,
    trialEndsAt: trial ? new Date(Date.parse(at) + plan.trialDays * DAY).toISOString() : null,
    suspendedAt: null,
    suspensionReason: null,
    cancelledAt: null,
    downgradedFromPlanId: null,
    readOnlyFeatures: [],
    applicationId: input.applicationId ?? null,
    provisionedByUserId: actorUserId,
    createdAt: at,
    lastActivityAt: null,
    updatedAt: at,
  }
}

/**
 * The tenant that approving an application creates, in the application's own CRM: a trial on the plan that
 * was asked for, under the partner that referred the applicant, with a setup wizard that has not started.
 */
export function tenantFromApplication(input: {
  application: TenantApplication
  plan: Plan
  existing: readonly Tenant[]
  actorUserId: string
  at: string
}): Tenant {
  const { application, plan, existing, actorUserId, at } = input
  return buildTenant({
    crm: application.crm,
    values: {
      name: application.companyName,
      contactName: application.contactName,
      contactEmail: application.contactEmail,
      contactPhone: application.contactPhone,
      businessType: application.businessType,
      city: application.headquarters.city,
      state: application.headquarters.state.toUpperCase(),
      timezone: 'America/Chicago',
      planId: plan.id,
      resellerId: application.referredByResellerId ?? DIRECT,
      status: 'TRIAL',
    },
    plan,
    existing,
    actorUserId,
    at,
    applicationId: application.id,
  })
}

export type PlanChangeResult =
  { ok: true; change: PlanChange; downgrade: boolean } | { ok: false; error: string }

/**
 * What moving a tenant to another plan does. A plan with fewer seats than the tenant has users is refused.
 * A move to a cheaper plan is a downgrade: the features the old plan had and the new one lacks become
 * read-only (features PDF 1.2 Tier A: downgrade read-only). A move to a dearer plan clears that.
 */
export function planChange(tenant: Tenant, current: Plan | undefined, next: Plan): PlanChangeResult {
  if (next.id === tenant.planId) return { ok: false, error: 'The tenant is on this plan already' }
  if (next.limits.maxUsers < tenant.activeUserCount) {
    return {
      ok: false,
      error: `${next.name} allows ${next.limits.maxUsers} users and the tenant has ${tenant.activeUserCount}`,
    }
  }
  const downgrade = round2(next.priceMonthly) < round2(current?.priceMonthly ?? 0)
  const kept = new Set(next.features)
  return {
    ok: true,
    downgrade,
    change: {
      planId: next.id,
      seatLimit: next.limits.maxUsers,
      downgradedFromPlanId: downgrade ? (current?.id ?? null) : null,
      readOnlyFeatures: downgrade ? (current?.features ?? []).filter((f) => !kept.has(f)) : [],
    },
  }
}
