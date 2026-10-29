import { CURRENT_MONTH, monthShort } from '@/features/super-admin/commercial/shared/format'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { verticalToCrm } from '@/features/super-admin/platform-control/shared/lookups'
import {
  METER_LABEL,
  addMonths,
  buildMeter,
  creditAllowances,
  isGenerated,
  tenantModules,
  unitFraction,
  type Meter,
  type MeterKey,
} from '@/features/super-admin/tenant-management/tenants/tenant-profile'
import { summarizeRevenue, type RevenueSummary } from '@/features/super-admin/white-label/revenue/revenue'
import type { CrmModule } from '@/lib/crm-module'
import { moduleRows } from '@/mocks/admin-ops/modules'
import type { Plan } from '@/mocks/commercial/types'
import { teams, users } from '@/mocks/modules/users-roles-permissions'
import type { Tenant } from '@/mocks/tenant-management/types'
import type { Partner, RevenueRecord, SubTenant } from '@/mocks/white-label/types'

/** How many months of usage history the page shows, ending with the current month. */
export const HISTORY_MONTHS = 6

/** The day a partner went live, or null while it is pending. A partner with no recorded date counts from its creation. */
export const partnerActivatedAt = (partner: Partner): string | null =>
  partner.status === 'PENDING' ? null : (partner.activatedAt ?? partner.createdAt)

/** The date a sub-tenant became an active account: not a trial that has not started paying. */
export const subTenantActiveSince = (sub: Pick<SubTenant, 'status' | 'createdAt'>): string | null =>
  sub.status === 'TRIAL' ? null : sub.createdAt

export interface PartnerPeriod {
  startsAt: string | null
  endsAt: string | null
  /** What the end date is. */
  endsLabel: string
  /** Whole days to the end, never negative; null with no end date. */
  daysLeft: number | null
  interval: 'MONTHLY' | 'ANNUAL'
}

/**
 * The partner's own subscription period: it starts the day the partner went live and renews at the end of each billing
 * cycle of its plan package. A pending partner has not started.
 */
export function partnerPeriod(partner: Partner, plan: Plan | undefined, now = MOCK_NOW): PartnerPeriod {
  const interval = plan?.interval ?? 'MONTHLY'
  const startsAt = partnerActivatedAt(partner)
  if (!startsAt)
    return {
      startsAt: null,
      endsAt: null,
      endsLabel: 'Starts when the partner is activated',
      daysLeft: null,
      interval,
    }
  const step = interval === 'ANNUAL' ? 12 : 1
  let end = addMonths(new Date(startsAt), step)
  for (let i = 0; end.getTime() <= now && i < 1200; i += 1) end = addMonths(end, step)
  return {
    startsAt,
    endsAt: end.toISOString(),
    endsLabel: partner.status === 'SUSPENDED' ? 'Period ends on' : 'Renews on',
    daysLeft: Math.max(0, Math.ceil((end.getTime() - now) / 86_400_000)),
    interval,
  }
}

export interface UsagePoint {
  month: string
  label: string
  used: number
}

export interface PartnerMeter extends Meter {
  history: UsagePoint[]
}

/** The months of the history, oldest first, ending with the current month. */
export function historyMonths(count = HISTORY_MONTHS, current = CURRENT_MONTH): string[] {
  const [y, m] = current.split('-').map(Number)
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1))
    return d.toISOString().slice(0, 7)
  })
}

/**
 * The four credits of a partner's own plan package, with what it has used this period and in each of the last months.
 * The latest month is the amount used now, so the history ends where the balance stands. Months before the partner went
 * live have no usage. An account with no sub-tenants has barely used its credits, and a pending one none.
 */
export function partnerMeters(
  partner: Partner,
  plan: Plan | undefined,
  subTenantCount: number,
): PartnerMeter[] {
  const total = creditAllowances(plan?.limits)
  const activeFrom = partnerActivatedAt(partner)?.slice(0, 7) ?? null
  const scale = partner.status === 'PENDING' ? 0 : subTenantCount === 0 ? 0.1 : 1
  const months = historyMonths()
  return (Object.keys(METER_LABEL) as MeterKey[]).map((key) => {
    const seed = `${partner.crm}:${partner.id}`
    const meter = buildMeter(seed, key, METER_LABEL[key].label, METER_LABEL[key].unit, total[key], scale)
    const history = months.map((month, i) => {
      if (i === months.length - 1) return { month, label: monthShort(month), used: meter.used }
      const live = activeFrom !== null && month >= activeFrom
      const used = live
        ? Math.min(
            total[key],
            Math.round(total[key] * (0.08 + unitFraction(`${seed}:${key}:${month}`) * 0.88) * scale),
          )
        : 0
      return { month, label: monthShort(month), used }
    })
    return { ...meter, history }
  })
}

/** Teams of a sub-tenant: the generated records when it has them, else one team for every five users. */
export function teamsOfSubTenant(sub: Pick<SubTenant, 'id' | 'activeUserCount'>, crm: CrmModule): number {
  if (isGenerated(sub.id))
    return teams.filter((t) => t.tenantId === sub.id && verticalToCrm(t.vertical) === crm).length
  return sub.activeUserCount === 0 ? 0 : Math.max(1, Math.ceil(sub.activeUserCount / 5))
}

/** The partner's own staff who can sign in: its admins on record, or its contact person when there is no record. */
export function partnerStaffCount(partner: Partner): number {
  if (partner.status === 'PENDING') return 0
  const onRecord = users.filter((u) => u.resellerId === partner.id && u.status === 'ACTIVE').length
  return onRecord > 0 ? onRecord : 1
}

export interface SubTenantRow {
  id: string
  name: string
  status: SubTenant['status']
  planId: string
  teams: number
  users: number
  /** Gross revenue the sub-tenant has paid. */
  revenue: number
  activeSince: string | null
  /** The id of the tenant record to open, when the sub-tenant is also a tenant of the CRM. */
  tenantId: string | null
  /** The plan the sub-tenant was moved down from, when it was downgraded. */
  downgradedFromPlanId: string | null
}

export interface PlanShare {
  plan: Plan | undefined
  planId: string
  count: number
  percent: number
  downgraded: number
}

export interface PartnerModule {
  id: string
  name: string
  description: string
  enabled: boolean
  assignedAt: string | null
  /** How it is charged, in words. */
  pricing: string
  usageCap: number | null
  subTenants: string[]
}

export interface PartnerProfile {
  partner: Partner
  ownPlan: Plan | undefined
  period: PartnerPeriod
  activatedAt: string | null
  stats: {
    subTenants: number
    teams: number
    users: number
    partnerStaff: number
    subTenantUsers: number
    revenue: RevenueSummary
  }
  planMix: PlanShare[]
  meters: PartnerMeter[]
  addOns: PartnerModule[]
  optionalModules: PartnerModule[]
  subTenantRows: SubTenantRow[]
}

const moneyText = (n: number) => `$${n.toFixed(2)} per month`

/** The add-ons and optional modules used by a partner's sub-tenants, each with the sub-tenants that use it. */
export function partnerModules(
  subs: readonly SubTenant[],
  plans: readonly Plan[],
  tenants: readonly Tenant[],
  crm: CrmModule,
): { addOns: PartnerModule[]; optional: PartnerModule[] } {
  const byModule = new Map<string, PartnerModule>()
  for (const sub of subs) {
    const linked = tenants.find((t) => t.id === sub.id)
    const plan = plans.find((p) => p.id === sub.planId)
    const found = tenantModules(
      {
        id: sub.id,
        status: sub.status,
        createdAt: sub.createdAt,
        activeModules: linked?.activeModules ?? Math.min(plan?.features.length ?? 0, 6),
      },
      crm,
    )
    for (const use of [...found.addOns, ...found.optional]) {
      const row = moduleRows.find((m) => m.id === use.id)
      const live = use.status === 'ACTIVE' || use.status === 'TRIAL'
      const current = byModule.get(use.id)
      const next: PartnerModule = current ?? {
        id: use.id,
        name: use.name,
        description: use.description,
        enabled: false,
        assignedAt: use.activatedAt,
        pricing:
          row?.pricing === 'MONTHLY_FEE' && row.priceMonthly !== null
            ? moneyText(row.priceMonthly)
            : row?.pricing === 'USAGE_CAP' && row.usageCapActions !== null
              ? `Usage-based, ${row.usageCapActions.toLocaleString('en-US')} actions per month`
              : 'Included in the plan',
        usageCap: row?.usageCapActions ?? null,
        subTenants: [],
      }
      next.enabled = next.enabled || live
      if (use.activatedAt && (!next.assignedAt || use.activatedAt < next.assignedAt))
        next.assignedAt = use.activatedAt
      if (!next.subTenants.includes(sub.name)) next.subTenants.push(sub.name)
      byModule.set(use.id, next)
    }
  }
  const all = [...byModule.values()].sort((a, b) => a.name.localeCompare(b.name))
  const kindOf = (id: string) => moduleRows.find((m) => m.id === id)?.kind
  return {
    addOns: all.filter((m) => kindOf(m.id) === 'ADD_ON'),
    optional: all.filter((m) => kindOf(m.id) !== 'ADD_ON'),
  }
}

/** Everything the partner details page shows, worked out from the records of this partner only. */
export function buildPartnerProfile(input: {
  partner: Partner
  crm: CrmModule
  plans: readonly Plan[]
  subTenants: readonly SubTenant[]
  revenue: readonly RevenueRecord[]
  tenants: readonly Tenant[]
  now?: number
}): PartnerProfile {
  const { partner, crm, plans, tenants, now } = input
  const subs = input.subTenants.filter((s) => s.partnerId === partner.id)
  const records = input.revenue.filter((r) => r.partnerId === partner.id)
  const ownPlan = plans.find((p) => p.id === partner.planId)

  const subTenantRows: SubTenantRow[] = subs.map((s) => {
    const linked = tenants.find((t) => t.id === s.id)
    return {
      id: s.id,
      name: s.name,
      status: s.status,
      planId: s.planId,
      teams: teamsOfSubTenant(s, crm),
      users: s.activeUserCount,
      revenue: summarizeRevenue(records.filter((r) => r.subTenantId === s.id)).total,
      activeSince: subTenantActiveSince(s),
      tenantId: linked ? linked.id : null,
      downgradedFromPlanId: linked?.downgradedFromPlanId ?? null,
    }
  })

  const planIds = [...new Set(subs.map((s) => s.planId))]
  const planMix: PlanShare[] = planIds
    .map((planId) => {
      const rows = subTenantRows.filter((r) => r.planId === planId)
      return {
        plan: plans.find((p) => p.id === planId),
        planId,
        count: rows.length,
        percent: Math.round((rows.length / subs.length) * 100),
        downgraded: rows.filter((r) => r.downgradedFromPlanId !== null).length,
      }
    })
    .sort((a, b) => b.count - a.count || a.planId.localeCompare(b.planId))

  const modules = partnerModules(subs, plans, tenants, crm)
  const partnerStaff = partnerStaffCount(partner)
  const subTenantUsers = subTenantRows.reduce((n, r) => n + r.users, 0)

  return {
    partner,
    ownPlan,
    period: partnerPeriod(partner, ownPlan, now),
    activatedAt: partnerActivatedAt(partner),
    stats: {
      subTenants: subs.length,
      teams: subTenantRows.reduce((n, r) => n + r.teams, 0),
      users: partnerStaff + subTenantUsers,
      partnerStaff,
      subTenantUsers,
      revenue: summarizeRevenue(records),
    },
    planMix,
    meters: partnerMeters(partner, ownPlan, subs.length),
    addOns: modules.addOns,
    optionalModules: modules.optional,
    subTenantRows,
  }
}
