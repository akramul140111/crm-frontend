import { z } from 'zod'
import { slugify, sameName, nextPartnerId } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner, PartnerStatus } from '@/mocks/white-label/types'

export interface PartnerSummary {
  total: number
  active: number
  pending: number
  suspended: number
}

export function summarizePartners(partners: readonly Partner[]): PartnerSummary {
  const count = (status: PartnerStatus) => partners.filter((p) => p.status === status).length
  return {
    total: partners.length,
    active: count('ACTIVE'),
    pending: count('PENDING'),
    suspended: count('SUSPENDED'),
  }
}

/** What can be done to a partner in each status (features PDF 1.2 Tier A: provision and suspend partners). */
export const PARTNER_ACTIONS: Record<
  PartnerStatus,
  { activate: boolean; suspend: boolean; reactivate: boolean }
> = {
  PENDING: { activate: true, suspend: false, reactivate: false },
  ACTIVE: { activate: false, suspend: true, reactivate: false },
  SUSPENDED: { activate: false, suspend: false, reactivate: true },
}

export const partnerNameTaken = (partners: readonly Partner[], name: string, exceptId?: string) =>
  partners.some((p) => p.id !== exceptId && sameName(p.name, name))

const PHONE = /^$|^\+?[0-9(][0-9 ().-]{6,19}$/

const fields = {
  name: z.string().trim().min(1, 'Enter the partner name').max(80, 'Use 80 characters or fewer'),
  legalName: z.string().trim().min(1, 'Enter the company name').max(100, 'Use 100 characters or fewer'),
  contactName: z.string().trim().min(1, 'Enter the contact person').max(60, 'Use 60 characters or fewer'),
  contactEmail: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .max(120, 'Use 120 characters or fewer'),
  contactPhone: z.string().trim().regex(PHONE, 'Enter a phone number such as +1-303-555-0100'),
  billingEmail: z.string().trim().email('Enter a valid billing email address'),
  supportEmail: z.string().trim().email('Enter a valid support email address'),
  platformSharePercent: z.coerce
    .number({ error: 'Enter the share as a number' })
    .min(1, 'The platform share must be at least 1%')
    .max(60, 'The platform share cannot be more than 60%'),
  maxSubTenants: z.coerce
    .number({ error: 'Enter the limit as a number' })
    .int('Use a whole number')
    .min(1, 'Allow at least 1 sub-tenant')
    .max(500, 'Use 500 or fewer'),
}

/** Editing a partner: its names, contact, emails, platform share and limit. */
export const partnerEditSchema = z.object(fields)
export type PartnerEditValues = z.infer<typeof partnerEditSchema>
export type PartnerEditInput = z.input<typeof partnerEditSchema>

/** Provisioning a partner: the same, plus the platform tier its default package is made from. */
export const partnerCreateSchema = z.object({
  ...fields,
  tierPlanId: z.string().min(1, 'Choose a platform plan'),
})
export type PartnerCreateValues = z.infer<typeof partnerCreateSchema>
export type PartnerCreateInput = z.input<typeof partnerCreateSchema>

/** The platform share a new partner starts with: the generated partners have 20 or 25 percent. */
export const DEFAULT_PLATFORM_SHARE = 20

export const emptyPartnerForm: PartnerCreateInput = {
  name: '',
  legalName: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  billingEmail: '',
  supportEmail: '',
  platformSharePercent: DEFAULT_PLATFORM_SHARE,
  maxSubTenants: 10,
  tierPlanId: '',
}

export const partnerToForm = (partner: Partner): PartnerEditInput => ({
  name: partner.name,
  legalName: partner.legalName,
  contactName: partner.contactName,
  contactEmail: partner.contactEmail,
  contactPhone: partner.contactPhone,
  billingEmail: partner.billingEmail,
  supportEmail: partner.supportEmail,
  platformSharePercent: partner.platformSharePercent,
  maxSubTenants: partner.maxSubTenants,
})

export const editToChanges = (values: PartnerEditValues) => ({
  name: values.name.trim(),
  legalName: values.legalName.trim(),
  contactName: values.contactName.trim(),
  contactEmail: values.contactEmail.trim(),
  contactPhone: values.contactPhone.trim(),
  billingEmail: values.billingEmail.trim(),
  supportEmail: values.supportEmail.trim(),
  platformSharePercent: values.platformSharePercent,
  maxSubTenants: values.maxSubTenants,
})

/**
 * The default package a new partner gets: a copy of the platform tier it was based on, with its own id, owner and
 * name, at the tier's price. The partner can customize it afterwards (name, price, seats, features) on the All
 * Plans page.
 */
export function defaultPackage(
  crm: CrmModule,
  partner: Partner,
  tier: Plan,
  existingPlanIds: readonly string[],
  at: string,
): Plan {
  const base = `${crm}_plan_${slugify(partner.name)}_default`
  let id = base
  for (let n = 2; existingPlanIds.includes(id); n += 1) id = `${base}${n}`
  return {
    ...structuredClone(tier),
    id,
    name: `${partner.name} Default (custom package)`,
    description: `The default package made when the partner was created: a copy of ${tier.name}.`,
    trialDays: 30,
    status: 'ACTIVE',
    resellerId: partner.id,
    createdAt: at,
    updatedAt: at,
  }
}

/** The partner a provisioning form makes: pending until it is activated, with its own default package. */
export function buildPartner(input: {
  crm: CrmModule
  values: PartnerCreateValues
  existing: readonly Partner[]
  actorUserId: string
  at: string
  applicationId?: string | null
}): Partner {
  const { crm, values, existing, actorUserId, at } = input
  return {
    id: nextPartnerId(
      crm,
      existing.map((p) => p.id),
    ),
    crm,
    name: values.name.trim(),
    legalName: values.legalName.trim(),
    contactName: values.contactName.trim(),
    contactEmail: values.contactEmail.trim(),
    contactPhone: values.contactPhone.trim(),
    billingEmail: values.billingEmail.trim(),
    supportEmail: values.supportEmail.trim(),
    status: 'PENDING',
    platformSharePercent: values.platformSharePercent,
    maxSubTenants: values.maxSubTenants,
    planId: null,
    gatewayStatus: 'DISCONNECTED',
    applicationId: input.applicationId ?? null,
    provisionedByUserId: actorUserId,
    createdAt: at,
    suspendedAt: null,
    suspensionReason: null,
    updatedAt: at,
  }
}

/** A partner and its default package, made together so the partner never starts without a plan. */
export function provisionPartner(input: {
  crm: CrmModule
  values: PartnerCreateValues
  tier: Plan
  existing: readonly Partner[]
  existingPlanIds: readonly string[]
  actorUserId: string
  at: string
  applicationId?: string | null
}): { partner: Partner; plan: Plan } {
  const partner = buildPartner(input)
  const plan = defaultPackage(input.crm, partner, input.tier, input.existingPlanIds, input.at)
  return { partner: { ...partner, planId: plan.id }, plan }
}
