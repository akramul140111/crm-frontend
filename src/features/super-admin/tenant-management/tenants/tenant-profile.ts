import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { verticalToCrm } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { moduleRows, type ModuleRow } from '@/mocks/admin-ops/modules'
import type { Plan, Subscription } from '@/mocks/commercial/types'
import { leads } from '@/mocks/modules/lead-management'
import { tenantModuleActivations, tenants as generatedTenants } from '@/mocks/modules/tenant-management'
import { teams } from '@/mocks/modules/users-roles-permissions'
import type { Tenant } from '@/mocks/tenant-management/types'

const DAY = 86_400_000

/** The four kinds of credit a tenant spends. */
export type MeterKey = 'ai' | 'sms' | 'email' | 'voicemail'

export interface Meter {
  key: MeterKey
  label: string
  /** What one credit is: a token, a text, an email, a voicemail drop. */
  unit: string
  total: number
  used: number
  remaining: number
  /** Share of the credits used, 0 to 100. */
  percent: number
}

export interface PlanPeriod {
  startsAt: string
  /** The end of the current period, or null when there is none to show. */
  endsAt: string | null
  /** What the end date is: the renewal, the end of the trial, or the day the tenant left. */
  endsLabel: string
  /** Whole days from the sample moment to the end, never negative; null with no end date. */
  daysLeft: number | null
  interval: 'MONTHLY' | 'ANNUAL'
}

export interface ModuleUse {
  id: string
  name: string
  description: string
  status: 'ACTIVE' | 'TRIAL' | 'READ_ONLY' | 'SUSPENDED'
  /** Included in the plan, or bought on top of it. */
  source: 'PLAN' | 'ADD_ON'
  activatedAt: string | null
}

export interface TenantProfile {
  period: PlanPeriod
  meters: Meter[]
  addOns: ModuleUse[]
  optionalModules: ModuleUse[]
  teams: number
  users: number
  seatLimit: number
  leads: number
}

/**
 * Email credits and voicemail credits are not part of a plan in the sample data (a plan has text credits, call
 * minutes and AI tokens), so they are worked out from it: five emails for every text credit, and one voicemail drop
 * for every five call minutes. An assumption for the sample, not a price list.
 */
export const EMAILS_PER_SMS_CREDIT = 5
export const CALL_MINUTES_PER_VOICEMAIL = 5

/** A small, stable hash of text, so the same tenant always has the same sample usage. */
export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** A stable number between 0 and 1 for a tenant and a meter. */
export const unitFraction = (seed: string) => (hash(seed) % 1000) / 1000

/** The date `months` calendar months after `from`, on the same day (or the last day of a shorter month). */
export function addMonths(from: Date, months: number): Date {
  const result = new Date(from.getTime())
  const day = result.getUTCDate()
  result.setUTCDate(1)
  result.setUTCMonth(result.getUTCMonth() + months)
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate()
  result.setUTCDate(Math.min(day, last))
  return result
}

/**
 * The plan period of a tenant: when it started, and when the current period ends. A trial ends on its trial date,
 * a cancelled tenant on the day it left, and any other tenant at its next renewal, counted from the start in steps
 * of one billing cycle.
 */
export function planPeriod(
  tenant: Tenant,
  plan: Plan | undefined,
  subscription: Subscription | undefined,
  now = MOCK_NOW,
): PlanPeriod {
  const startsAt = subscription?.startedAt ?? tenant.createdAt
  const interval = subscription?.billingCycle ?? plan?.interval ?? 'MONTHLY'
  const step = interval === 'ANNUAL' ? 12 : 1
  let endsAt: string | null
  let endsLabel: string
  if (tenant.status === 'CANCELLED') {
    endsAt = tenant.cancelledAt ?? subscription?.cancelledAt ?? null
    endsLabel = 'Ended on'
  } else if (tenant.status === 'TRIAL') {
    endsAt = tenant.trialEndsAt ?? subscription?.trialEndsAt ?? null
    endsLabel = 'Trial ends on'
  } else {
    let end = addMonths(new Date(startsAt), step)
    for (let i = 0; end.getTime() <= now && i < 1200; i += 1) end = addMonths(end, step)
    endsAt = end.toISOString()
    endsLabel = tenant.status === 'SUSPENDED' ? 'Period ends on' : 'Renews on'
  }
  const daysLeft =
    endsAt && tenant.status !== 'CANCELLED' ? Math.max(0, Math.ceil((Date.parse(endsAt) - now) / DAY)) : null
  return { startsAt, endsAt, endsLabel, daysLeft, interval }
}

/**
 * One credit with what has been used of it. `seed` makes the amount used stable for one account; `scale` lowers it
 * for an account that has barely started.
 */
export function buildMeter(
  seed: string,
  key: MeterKey,
  label: string,
  unit: string,
  total: number,
  scale = 1,
): Meter {
  const used = Math.min(total, Math.round(total * (0.08 + unitFraction(`${seed}:${key}`) * 0.88) * scale))
  return {
    key,
    label,
    unit,
    total,
    used,
    remaining: total - used,
    percent: total === 0 ? 0 : Math.round((used / total) * 100),
  }
}

/** The four credits a plan allows: AI tokens, texts, emails and voicemails, derived as documented above. */
export function creditAllowances(limits: Plan['limits'] | undefined) {
  return {
    ai: limits?.aiTokens ?? 0,
    sms: limits?.smsCredits ?? 0,
    email: (limits?.smsCredits ?? 0) * EMAILS_PER_SMS_CREDIT,
    voicemail: Math.round((limits?.callMinutes ?? 0) / CALL_MINUTES_PER_VOICEMAIL),
  }
}

export const METER_LABEL: Record<MeterKey, { label: string; unit: string }> = {
  ai: { label: 'AI credits', unit: 'tokens' },
  sms: { label: 'SMS credits', unit: 'texts' },
  email: { label: 'Email credits', unit: 'emails' },
  voicemail: { label: 'Voicemail credits', unit: 'voicemails' },
}

/** The four credits a plan gives, with what the tenant has used. A tenant without a known plan has none. */
export function creditMeters(tenant: Tenant, plan: Plan | undefined): Meter[] {
  // A tenant on a trial has barely started, so it has used less.
  const scale = tenant.status === 'TRIAL' ? 0.35 : 1
  const total = creditAllowances(plan?.limits)
  return (Object.keys(METER_LABEL) as MeterKey[]).map((key) =>
    buildMeter(tenant.id, key, METER_LABEL[key].label, METER_LABEL[key].unit, total[key], scale),
  )
}

export const isGenerated = (tenantId: string) => generatedTenants.some((t) => t.id === tenantId)

/** The add-ons and optional modules a tenant uses in one CRM, with how each came to be on. */
export function tenantModules(
  tenant: Pick<Tenant, 'id' | 'status' | 'activeModules' | 'createdAt'>,
  crm: CrmModule,
): { addOns: ModuleUse[]; optional: ModuleUse[] } {
  const product = crm.toUpperCase() as 'MORTGAGE' | 'REALTOR'
  const catalogue = moduleRows.filter((m) => m.kind !== 'CORE' && m.products.includes(product))
  let uses: Array<{ mod: ModuleRow; use: ModuleUse }>
  if (isGenerated(tenant.id)) {
    uses = tenantModuleActivations
      .filter((a) => a.tenantId === tenant.id)
      .flatMap((a) => {
        const mod = catalogue.find((m) => m.id === a.moduleId)
        return mod
          ? [
              {
                mod,
                use: {
                  id: mod.id,
                  name: mod.name,
                  description: mod.description,
                  status: a.status as ModuleUse['status'],
                  source: a.source as ModuleUse['source'],
                  activatedAt: a.activatedAt ?? null,
                },
              },
            ]
          : []
      })
  } else {
    // A sample tenant with no activation records: pick as many modules as it says it has, the same ones every time.
    const status: ModuleUse['status'] =
      tenant.status === 'TRIAL' ? 'TRIAL' : tenant.status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED'
    uses = [...catalogue]
      .sort((a, b) => hash(`${tenant.id}:${a.id}`) - hash(`${tenant.id}:${b.id}`))
      .slice(0, Math.min(tenant.activeModules, catalogue.length))
      .map((mod) => ({
        mod,
        use: {
          id: mod.id,
          name: mod.name,
          description: mod.description,
          status,
          source: mod.pricing === 'MONTHLY_FEE' ? 'ADD_ON' : 'PLAN',
          activatedAt: tenant.createdAt,
        },
      }))
  }
  const byName = (a: ModuleUse, b: ModuleUse) => a.name.localeCompare(b.name)
  return {
    addOns: uses
      .filter((u) => u.mod.kind === 'ADD_ON')
      .map((u) => u.use)
      .sort(byName),
    optional: uses
      .filter((u) => u.mod.kind === 'OPTIONAL')
      .map((u) => u.use)
      .sort(byName),
  }
}

/** Teams, users and leads of a tenant in one CRM. A new sample tenant has none on record, so they follow its users. */
export function tenantTotals(tenant: Tenant, crm: CrmModule) {
  const users = tenant.activeUserCount
  if (isGenerated(tenant.id)) {
    return {
      users,
      teams: teams.filter((t) => t.tenantId === tenant.id && verticalToCrm(t.vertical) === crm).length,
      leads: leads.filter((l) => l.tenantId === tenant.id && verticalToCrm(l.vertical) === crm).length,
    }
  }
  return {
    users,
    teams: users === 0 ? 0 : Math.max(1, Math.ceil(users / 5)),
    leads: users * 12 + (hash(tenant.id) % 20),
  }
}

export function buildTenantProfile(input: {
  tenant: Tenant
  crm: CrmModule
  plan: Plan | undefined
  subscription: Subscription | undefined
  now?: number
}): TenantProfile {
  const { tenant, crm, plan, subscription, now } = input
  const modules = tenantModules(tenant, crm)
  return {
    period: planPeriod(tenant, plan, subscription, now),
    meters: creditMeters(tenant, plan),
    addOns: modules.addOns,
    optionalModules: modules.optional,
    seatLimit: tenant.seatLimit,
    ...tenantTotals(tenant, crm),
  }
}
