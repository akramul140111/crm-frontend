import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { leadActivities, leadSources, leads } from '@/mocks/modules/lead-management'
import { SAMPLE_RECORDS, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import { loanConditions } from '@/mocks/modules/loan-processing'
import { appointments } from '@/mocks/modules/communication'
import { escalations, pipelineStages } from '@/mocks/modules/pipeline-workflow'
import { propertyShowings } from '@/mocks/modules/property-management'
import { openHouseEvents } from '@/mocks/modules/realtor-crm'
import { attendanceCorrections, attendanceRecords } from '@/mocks/modules/hr-team-communication'
import { invoices } from '@/mocks/modules/billing-finance'
import { commissionRecords, processingFees, usageWallets } from '@/mocks/modules/financial-governance'
import { tasks } from '@/mocks/modules/task-management'
import { modules } from '@/mocks/modules/platform-administration'
import { tenantModuleActivations, tenants } from '@/mocks/modules/tenant-management'
import { teams, users } from '@/mocks/modules/users-roles-permissions'

/**
 * The numbers on the Team Admin dashboard, worked out from the sample data for one organization (tenant) in one CRM.
 * Everything is scoped by `tenantId`, so an organization never sees another's numbers, and the CRM decides which
 * product figures are shown (loan files for Mortgage, listings and deals for Realtor). "Now" is the moment the sample
 * data was taken, so the page reads the same on the server and in the browser.
 */

const DAY = 24 * 3600 * 1000

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export interface Kpi {
  id: string
  label: string
  value: string
  hint: string
  /** Page (as in the navigation) the card opens. */
  href: string
  /** Permission key that shows the card; null for every tenant user. */
  permission: string | null
  tone?: Tone
  /** When the things it counts happened, for the chart in the corner of the card. */
  moments?: string[]
}

export interface AttentionItem {
  id: string
  label: string
  count: number
  tone: Tone
  href: string
  permission: string | null
}

export interface CountPoint {
  name: string
  count: number
}

export interface TrendPoint {
  label: string
  leads: number
}

export interface StatusRow {
  id: string
  label: string
  count: number
  /** Money shown beside the count, when the rows have one. */
  amount: number | null
}

export interface TeamRow {
  userId: string
  name: string
  title: string
  leads: number
  converted: number
  openTasks: number
  overdueTasks: number
}

export interface UpcomingItem {
  id: string
  title: string
  detail: string
  at: string
  kind: 'appointment' | 'closing' | 'showing' | 'open-house'
}

export interface ActivityItem {
  id: string
  summary: string
  actor: string
  at: string
}

/** One credit wallet: what the plan and purchases give this period, what has been used and what is left. */
export interface CreditMeter {
  id: string
  /** "AI credits", "SMS credits", "Voice call credits". */
  label: string
  /** What one credit is: "tokens", "credits", "minutes". */
  unit: string
  total: number
  used: number
  /** Negative when the wallet has gone over what it holds. */
  remaining: number
  usedPct: number
  /** "612,500 left" or "160 over". */
  balanceText: string
  tone: Tone
}

/** An add-on or an optional module the organization has switched on. */
export interface ModuleUse {
  id: string
  name: string
  status: 'Active' | 'Trial' | 'Read only'
  /** "Included in the plan" or "Added on". */
  source: string
  /** "Up to 2,500 actions a month", or null when there is no cap. */
  cap: string | null
}

export interface RevenueSummary {
  /** Commissions paid or earned plus processing fees charged. */
  earned: number
  /** Commissions still projected plus processing fees still pending. */
  projected: number
}

export interface AttendanceToday {
  date: string
  present: number
  late: number
  onLeave: number
  absent: number
  total: number
}

export interface TeamAdminDashboardData {
  tenantName: string
  kpis: Kpi[]
  leadTrend: TrendPoint[]
  leadStages: CountPoint[]
  leadSources: CountPoint[]
  productTitle: string
  productRows: StatusRow[]
  attention: AttentionItem[]
  team: TeamRow[]
  upcoming: UpcomingItem[]
  activity: ActivityItem[]
  credits: CreditMeter[]
  revenue: RevenueSummary
  addOns: ModuleUse[]
  optionalModules: ModuleUse[]
  seats: { used: number; limit: number }
  attendance: AttendanceToday | null
}

const MONEY = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** "$1.2M", "$840K". */
export const formatMoney = (value: number) => MONEY.format(value)

/** "4h 5m", "45m". */
export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

const MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' })

const OPEN_LEAD_STATUSES = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'APPOINTMENT_SET', 'NURTURE'])
const LOST_LEAD_STATUSES = new Set(['DEAD', 'MERGED'])
const CLOSED_LOAN_STATUSES = new Set(['CLOSED', 'WITHDRAWN', 'DENIED', 'SUSPENDED'])
const DONE_TASK_STATUSES = new Set(['COMPLETED', 'CANCELLED'])

/** Loan statuses in the order a file moves through them, with the label the Team Admin sees. */
const LOAN_FLOW: readonly (readonly [string, string])[] = [
  ['SCENARIO_ANALYSIS', 'Scenario analysis'],
  ['PRE_QUALIFICATION', 'Pre-qualification'],
  ['PRE_APPROVED', 'Pre-approved'],
  ['PROCESSING', 'Processing'],
  ['UNDERWRITING', 'Underwriting'],
  ['CONDITIONALLY_APPROVED', 'Conditionally approved'],
  ['CLEAR_TO_CLOSE', 'Clear to close'],
  ['CLOSED', 'Closed'],
]

const LISTING_FLOW: readonly (readonly [string, string])[] = [
  ['COMING_SOON', 'Coming soon'],
  ['ACTIVE', 'Active'],
  ['UNDER_CONTRACT', 'Under contract'],
  ['PENDING', 'Pending'],
  ['SOLD', 'Sold'],
]

/** The three credit wallets, in the order they are shown, with how each is named and counted. */
const CREDIT_WALLETS: readonly (readonly [creditType: string, label: string, unit: string])[] = [
  ['AI_TOKENS', 'AI credits', 'tokens'],
  ['SMS_CREDITS', 'SMS credits', 'credits'],
  ['CALL_MINUTES', 'Voice call credits', 'minutes'],
]

/** Commission types that are the organization's own earnings. A referral partner's commission is paid out, not earned. */
const EARNED_COMMISSION_TYPES = new Set(['LO_COMPENSATION', 'AGENT_COMMISSION', 'TEAM_OVERRIDE'])

/** Activation statuses that count as in use. A module that is suspended is not. */
const MODULE_STATUS: Record<string, ModuleUse['status']> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  READ_ONLY: 'Read only',
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)
/** The moments that are known: a record with no date is left out of a chart. */
const dates = (values: ReadonlyArray<string | null | undefined>) =>
  values.filter((v): v is string => typeof v === 'string' && v !== '')
const inWindow = (iso: string | null | undefined, from: number, to: number) => {
  if (!iso) return false
  const t = Date.parse(iso)
  return t >= from && t <= to
}

function userName(userId: string | null | undefined): string {
  return users.find((u) => u.id === userId)?.fullName ?? 'System'
}

/** The last six calendar months up to the month of `now`, oldest first, with the leads created in each. */
function leadTrendFor(createdAt: readonly string[], now: number): TrendPoint[] {
  const end = new Date(now)
  return Array.from({ length: 6 }, (_, i) => {
    const start = Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - (5 - i), 1)
    const next = Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - (5 - i) + 1, 1)
    return {
      label: MONTH.format(new Date(start)),
      leads: createdAt.filter((c) => Date.parse(c) >= start && Date.parse(c) < next).length,
    }
  })
}

/**
 * The figures of the dashboard that change while the app runs: the tasks, the escalations, the attendance and the stages of the
 * pipelines. A figure left out is read from the sample data, so the dashboard can also be worked out without the stores.
 */
/** The fields of a task, an attendance record or a correction that the dashboard reads. */
export interface LiveTask {
  tenantId: string
  status: string
  dueAt: string | null
  createdAt: string
  assignedUserId: string | null
}
export interface LiveAttendance {
  tenantId: string
  date: string
  status: string
}

export interface DashboardLive {
  tasks?: readonly LiveTask[]
  escalations?: ReadonlyArray<{ tenantId: string; status: string }>
  attendanceRecords?: readonly LiveAttendance[]
  attendanceCorrections?: ReadonlyArray<{ tenantId: string; status: string }>
  /** Every stage of the pipelines, with its place in its pipeline, for the names under "Leads by pipeline stage". */
  stages?: ReadonlyArray<{ id: string; name: string; order: number }>
  /** The loan files, listings, offers and deals, with the ones made from a lead in this tab. */
  records?: RecordsData
}

export function computeTeamAdminDashboard(
  tenantId: string | null,
  crm: CrmModule,
  now: number = MOCK_NOW,
  live: DashboardLive = {},
): TeamAdminDashboardData {
  // Some sample records (the platform's own staff) have no tenant, so no tenant must match nothing, not those.
  const scope = tenantId ?? '__no_tenant__'
  const tenant = tenants.find((t) => t.id === tenantId)
  const vertical = crm === 'mortgage' ? 'MORTGAGE' : 'REALTOR'

  const myLeads = leads.filter((l) => l.tenantId === scope && l.vertical === vertical)
  const openLeads = myLeads.filter((l) => OPEN_LEAD_STATUSES.has(l.status))
  const myTasks = (live.tasks ?? tasks).filter((t) => t.tenantId === scope)
  const isOverdue = (t: (typeof myTasks)[number]) =>
    !DONE_TASK_STATUSES.has(t.status) &&
    (t.status === 'OVERDUE' || (t.dueAt ? Date.parse(t.dueAt) < now : false))
  const openTasks = myTasks.filter((t) => !DONE_TASK_STATUSES.has(t.status))
  const overdueTasks = myTasks.filter(isOverdue)
  const year = new Date(now).getUTCFullYear()
  const horizon = now + 30 * DAY

  // Product figures: loan files for Mortgage, listings and deals for Realtor.
  const {
    loans: mortgageLoans,
    listings: propertyListings,
    offers,
    transactions,
  } = live.records ?? SAMPLE_RECORDS
  const myLoans = mortgageLoans.filter((l) => l.tenantId === scope)
  const activeLoans = myLoans.filter((l) => !CLOSED_LOAN_STATUSES.has(l.status))
  const loansClosingSoon = activeLoans.filter((l) => inWindow(l.expectedClosingDate, now - 7 * DAY, horizon))
  const closedLoans = myLoans.filter(
    (l) =>
      l.status === 'CLOSED' && new Date(l.closedAt ?? l.fundedAt ?? l.updatedAt).getUTCFullYear() === year,
  )

  const myListings = propertyListings.filter((l) => l.tenantId === scope)
  const activeListings = myListings.filter((l) => l.status === 'ACTIVE' || l.status === 'COMING_SOON')
  const myOffers = offers.filter((o) => o.tenantId === scope)
  const pendingOffers = myOffers.filter((o) => o.status === 'SUBMITTED')
  const myDeals = transactions.filter((t) => t.tenantId === scope)
  const underContract = myDeals.filter((t) => t.status === 'UNDER_CONTRACT')
  const dealsClosingSoon = underContract.filter((t) =>
    inWindow(t.scheduledClosingDate, now - 7 * DAY, horizon),
  )
  const closedDeals = myDeals.filter(
    (t) =>
      t.status === 'CLOSED' &&
      new Date(t.actualClosingDate ?? t.scheduledClosingDate).getUTCFullYear() === year,
  )

  const responseTimes = myLeads.flatMap((l) =>
    l.firstResponseMinutes == null ? [] : [l.firstResponseMinutes],
  )
  const avgResponse = responseTimes.length ? sum(responseTimes) / responseTimes.length : null
  const newLeads = myLeads.filter((l) => inWindow(l.createdAt, now - 30 * DAY, now))

  const myUsers = users.filter((u) => u.tenantId === scope)
  const activeUsers = myUsers.filter((u) => u.status === 'ACTIVE').length
  const myTeams = teams.filter((team) => team.tenantId === scope)

  const myCommissions = commissionRecords.filter(
    (c) => c.tenantId === scope && EARNED_COMMISSION_TYPES.has(c.commissionType),
  )
  const myFees = processingFees.filter((fee) => fee.tenantId === scope)
  const revenue: RevenueSummary = {
    earned:
      sum(myCommissions.filter((c) => c.status === 'PAID' || c.status === 'EARNED').map((c) => c.amount)) +
      sum(myFees.filter((fee) => fee.status === 'CHARGED').map((fee) => fee.amount)),
    projected:
      sum(myCommissions.filter((c) => c.status === 'PROJECTED').map((c) => c.amount)) +
      sum(myFees.filter((fee) => fee.status === 'PENDING').map((fee) => fee.amount)),
  }

  // Add-ons and optional modules the organization uses: its activations, by what the module catalogue calls them.
  const moduleUse = (category: 'ADD_ON' | 'OPTIONAL'): ModuleUse[] =>
    tenantModuleActivations
      .filter((a) => a.tenantId === scope && a.status in MODULE_STATUS)
      .flatMap((a) => {
        const mod = modules.find((m) => m.id === a.moduleId)
        if (!mod || mod.category !== category) return []
        return [
          {
            id: mod.id,
            name: mod.name,
            status: MODULE_STATUS[a.status],
            source: a.source === 'PLAN' ? 'Included in the plan' : 'Added on',
            cap: a.usageCap
              ? `Up to ${a.usageCap.value.toLocaleString('en-US')} ${humanize(a.usageCap.unit).toLowerCase()}`
              : null,
          },
        ]
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  const addOns = moduleUse('ADD_ON')
  const optionalModules = moduleUse('OPTIONAL')

  const productKpis: Kpi[] =
    crm === 'mortgage'
      ? [
          {
            id: 'active-loans',
            label: 'Active loan files',
            value: String(activeLoans.length),
            hint: `${formatMoney(sum(activeLoans.map((l) => l.loanAmount)))} in the pipeline`,
            href: '/team-admin/loan-files',
            permission: 'mortgage_loan:read',
            moments: dates(activeLoans.map((l) => l.createdAt)),
          },
          {
            id: 'loans-closing',
            label: 'Closing in 30 days',
            value: String(loansClosingSoon.length),
            hint: `${formatMoney(sum(loansClosingSoon.map((l) => l.loanAmount)))} expected`,
            href: '/team-admin/loan-files',
            permission: 'mortgage_loan:read',
            tone: 'info',
          },
          {
            id: 'loans-closed',
            label: `Closed in ${year}`,
            value: String(closedLoans.length),
            hint: `${formatMoney(sum(closedLoans.map((l) => l.loanAmount)))} funded`,
            href: '/team-admin/loan-files',
            permission: 'mortgage_loan:read',
            moments: dates(closedLoans.map((l) => l.closedAt ?? l.fundedAt ?? l.updatedAt)),
            tone: 'success',
          },
          {
            id: 'loan-conditions',
            label: 'Open loan conditions',
            value: String(
              loanConditions.filter(
                (c) => c.tenantId === scope && ['OPEN', 'REQUESTED', 'SUBMITTED'].includes(c.status),
              ).length,
            ),
            hint: 'Waiting on a document or a review',
            href: '/team-admin/loan-files',
            permission: 'mortgage_loan:read',
            tone: 'warning',
          },
        ]
      : [
          {
            id: 'active-listings',
            label: 'Active listings',
            value: String(activeListings.length),
            hint: `${formatMoney(sum(activeListings.map((l) => l.listPrice)))} listed`,
            href: '/team-admin/listings-transactions',
            permission: 'listing:read',
            moments: dates(activeListings.map((l) => l.createdAt)),
          },
          {
            id: 'pending-offers',
            label: 'Offers awaiting reply',
            value: String(pendingOffers.length),
            hint: `${formatMoney(sum(pendingOffers.map((o) => o.currentAmount)))} offered`,
            href: '/team-admin/listings-transactions',
            permission: 'offer:read',
            moments: dates(pendingOffers.map((o) => o.submittedAt ?? o.createdAt)),
            tone: 'warning',
          },
          {
            id: 'under-contract',
            label: 'Under contract',
            value: String(underContract.length),
            hint: `${dealsClosingSoon.length} closing in 30 days`,
            href: '/team-admin/listings-transactions',
            permission: 'transaction:read',
            moments: dates(underContract.map((t) => t.contractDate)),
            tone: 'info',
          },
          {
            id: 'closed-sales',
            label: `Closed in ${year}`,
            value: String(closedDeals.length),
            hint: `${formatMoney(sum(closedDeals.map((t) => t.salePrice)))} in sales`,
            href: '/team-admin/listings-transactions',
            permission: 'transaction:read',
            moments: dates(closedDeals.map((t) => t.actualClosingDate)),
            tone: 'success',
          },
        ]

  // Duplicates that were merged into another lead are not leads of their own.
  const totalLeads = myLeads.filter((l) => l.status !== 'MERGED')

  const kpis: Kpi[] = [
    {
      id: 'total-leads',
      label: 'Total leads',
      value: String(totalLeads.length),
      hint: `${openLeads.length} open, ${newLeads.length} new in 30 days`,
      href: '/team-admin/leads',
      permission: 'lead:read',
      moments: dates(totalLeads.map((l) => l.createdAt)),
    },
    ...productKpis,
    {
      id: 'new-leads',
      label: 'New leads, 30 days',
      value: String(newLeads.length),
      hint: `${openLeads.length} open leads in all`,
      href: '/team-admin/leads',
      permission: 'lead:read',
      moments: dates(newLeads.map((l) => l.createdAt)),
    },
    {
      id: 'open-tasks',
      label: 'Open tasks',
      value: String(openTasks.length),
      hint: `${overdueTasks.length} overdue`,
      href: '/team-admin/tasks',
      permission: 'task:read',
      moments: dates(openTasks.map((t) => t.createdAt)),
      tone: overdueTasks.length > 0 ? 'warning' : 'neutral',
    },
    {
      id: 'response',
      label: 'First response time',
      value: avgResponse == null ? 'No data' : formatMinutes(avgResponse),
      hint: 'Average, from lead to first contact',
      href: '/team-admin/team-performance',
      permission: 'report:read',
    },
    {
      id: 'revenue',
      label: 'Total revenue',
      value: formatMoney(revenue.earned),
      hint: `${formatMoney(revenue.projected)} more projected`,
      href: '/team-admin/revenue-forecast',
      permission: 'report:read',
      tone: 'success',
    },
    {
      id: 'users',
      label: 'Total users',
      value: String(myUsers.length),
      hint: `${activeUsers} active, ${myUsers.length - activeUsers} invited or inactive`,
      href: '/team-admin/users',
      permission: 'user:read',
      moments: dates(myUsers.map((u) => u.createdAt)),
    },
    {
      id: 'teams',
      label: 'Total teams',
      value: String(myTeams.length),
      hint: `${sum(myTeams.map((t) => t.memberCount))} members in all`,
      href: '/team-admin/teams-branches',
      permission: 'team:read',
      moments: dates(myTeams.map((t) => t.createdAt)),
    },
    {
      id: 'add-ons',
      label: 'Add-ons in use',
      value: String(addOns.length),
      hint:
        addOns.length === 0
          ? 'None switched on'
          : `${addOns.filter((m) => m.status === 'Trial').length} on trial`,
      href: '/team-admin/plan-seats-modules',
      permission: 'module_activation:read',
    },
    {
      id: 'optional-modules',
      label: 'Optional modules in use',
      value: String(optionalModules.length),
      hint:
        optionalModules.length === 0
          ? 'None switched on'
          : `${optionalModules.filter((m) => m.status === 'Trial').length} on trial`,
      href: '/team-admin/plan-seats-modules',
      permission: 'module_activation:read',
    },
  ]

  // Lead pipeline: the open and converted leads by the stage they are in, stages in pipeline order.
  const stageById = new Map((live.stages ?? pipelineStages).map((s) => [s.id, s]))
  const stageCounts = new Map<string, { count: number; order: number }>()
  for (const lead of myLeads.filter((l) => !LOST_LEAD_STATUSES.has(l.status))) {
    const stage = stageById.get(lead.stageId)
    if (!stage) continue
    const entry = stageCounts.get(stage.name) ?? { count: 0, order: stage.order }
    entry.count += 1
    entry.order = Math.min(entry.order, stage.order)
    stageCounts.set(stage.name, entry)
  }
  const leadStages = [...stageCounts.entries()]
    .sort((a, b) => a[1].order - b[1].order)
    .map(([name, { count }]) => ({ name, count }))

  const sourceName = new Map(leadSources.map((s) => [s.id, s.name]))
  const sourceCounts = new Map<string, number>()
  for (const lead of myLeads) {
    const name = sourceName.get(lead.sourceId) ?? 'Other'
    sourceCounts.set(name, (sourceCounts.get(name) ?? 0) + 1)
  }
  const sortedSources = [...sourceCounts.entries()].sort((a, b) => b[1] - a[1])
  const topSources = sortedSources.slice(0, 5).map(([name, count]) => ({ name, count }))
  const restCount = sum(sortedSources.slice(5).map(([, count]) => count))
  const leadSourcesOut =
    restCount > 0 ? [...topSources, { name: 'Other sources', count: restCount }] : topSources

  const productFlow = crm === 'mortgage' ? LOAN_FLOW : LISTING_FLOW
  const productRows: StatusRow[] = productFlow.map(([status, label]) => {
    if (crm === 'mortgage') {
      const rows = myLoans.filter((l) => l.status === status)
      return { id: status, label, count: rows.length, amount: sum(rows.map((l) => l.loanAmount)) }
    }
    const rows = myListings.filter((l) => l.status === status)
    return { id: status, label, count: rows.length, amount: sum(rows.map((l) => l.listPrice)) }
  })

  // What needs a look today.
  const attention: AttentionItem[] = [
    {
      id: 'overdue-tasks',
      label: 'Overdue tasks',
      count: overdueTasks.length,
      tone: 'danger',
      href: '/team-admin/tasks',
      permission: 'task:read',
    },
    {
      id: 'escalations',
      label: 'Open escalations',
      count: (live.escalations ?? escalations).filter((e) => e.tenantId === scope && e.status === 'OPEN')
        .length,
      tone: 'danger',
      href: '/team-admin/sla-escalations',
      permission: 'workflow_automation:read',
    },
    {
      id: 'stuck-leads',
      label: 'Stuck leads',
      count: myLeads.filter((l) => l.isStuck && OPEN_LEAD_STATUSES.has(l.status)).length,
      tone: 'warning',
      href: '/team-admin/leads',
      permission: 'lead:read',
    },
    {
      id: 'invoices',
      label: 'Invoices to pay',
      count: invoices.filter(
        (i) => i.tenantId === scope && (i.status === 'OPEN' || i.status === 'PAST_DUE') && i.amountDue > 0,
      ).length,
      tone: 'warning',
      href: '/team-admin/invoices',
      permission: 'invoice:read',
    },
    {
      id: 'wallet-alerts',
      label: 'Credit wallets at their limit',
      count: usageWallets.filter(
        (w) => w.tenantId === scope && (w.thresholdState !== 'NONE' || w.isAutoLocked),
      ).length,
      tone: 'warning',
      href: '/team-admin/wallet-credits',
      permission: 'usage_wallet:read',
    },
    {
      id: 'corrections',
      label: 'Attendance corrections to approve',
      count: (live.attendanceCorrections ?? attendanceCorrections).filter(
        (c) => c.tenantId === scope && c.status === 'PENDING',
      ).length,
      tone: 'info',
      href: '/team-admin/attendance',
      permission: 'attendance:approve',
    },
  ]

  // Who is doing what.
  const teamRows: TeamRow[] = users
    .filter((u) => u.tenantId === scope && u.status === 'ACTIVE')
    .map((u) => {
      const mine = myLeads.filter((l) => l.primaryAgentUserId === u.id)
      const theirOpenTasks = openTasks.filter((t) => t.assignedUserId === u.id)
      return {
        userId: u.id,
        name: u.fullName,
        title: u.title ?? humanize(u.roleId.replace('role_', '')),
        leads: mine.length,
        converted: mine.filter((l) => l.status === 'CONVERTED').length,
        openTasks: theirOpenTasks.length,
        overdueTasks: theirOpenTasks.filter(isOverdue).length,
      }
    })
    .filter((row) => row.leads > 0 || row.openTasks > 0)
    .sort((a, b) => b.leads - a.leads || b.openTasks - a.openTasks)
    .slice(0, 6)

  // What is coming up next: appointments plus closings (Mortgage) or showings, open houses and closings (Realtor).
  const upcoming: UpcomingItem[] = [
    ...appointments
      .filter(
        (a) =>
          a.tenantId === scope &&
          (a.status === 'SCHEDULED' || a.status === 'CONFIRMED') &&
          Date.parse(a.scheduledStart) >= now,
      )
      .map<UpcomingItem>((a) => ({
        id: a.id,
        title: humanize(a.appointmentType),
        detail: `${humanize(a.channel)} with ${userName(a.userId)}`,
        at: a.scheduledStart,
        kind: 'appointment',
      })),
    ...(crm === 'mortgage'
      ? activeLoans
          .filter((l) => l.expectedClosingDate && Date.parse(l.expectedClosingDate) >= now - DAY)
          .map<UpcomingItem>((l) => ({
            id: l.id,
            title: `Closing: ${l.loanNumber}`,
            detail: `${formatMoney(l.loanAmount)}, ${humanize(l.status)}`,
            at: `${l.expectedClosingDate}T12:00:00Z`,
            kind: 'closing',
          }))
      : [
          ...underContract
            .filter((t) => Date.parse(t.scheduledClosingDate) >= now - DAY)
            .map<UpcomingItem>((t) => ({
              id: t.id,
              title: `Closing: ${formatMoney(t.salePrice)} sale`,
              detail: `${humanize(t.side)} side with ${userName(t.agentUserId)}`,
              at: `${t.scheduledClosingDate}T12:00:00Z`,
              kind: 'closing',
            })),
          ...propertyShowings
            .filter(
              (s) =>
                s.tenantId === scope &&
                (s.status === 'REQUESTED' || s.status === 'CONFIRMED') &&
                Date.parse(s.scheduledStart) >= now,
            )
            .map<UpcomingItem>((s) => ({
              id: s.id,
              title: 'Property showing',
              detail: `${humanize(s.status)}, with ${userName(s.showingAgentUserId)}`,
              at: s.scheduledStart,
              kind: 'showing',
            })),
          ...openHouseEvents
            .filter((o) => o.tenantId === scope && o.status === 'SCHEDULED' && Date.parse(o.startsAt) >= now)
            .map<UpcomingItem>((o) => ({
              id: o.id,
              title: 'Open house',
              detail: `Hosted by ${userName(o.hostUserId)}`,
              at: o.startsAt,
              kind: 'open-house',
            })),
        ]),
  ]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(0, 6)

  const activity: ActivityItem[] = leadActivities
    .filter((a) => a.tenantId === scope)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, 6)
    .map((a) => ({ id: a.id, summary: a.summary, actor: userName(a.actorUserId), at: a.occurredAt }))

  const credits: CreditMeter[] = CREDIT_WALLETS.flatMap(([creditType, label, unit]) => {
    const w = usageWallets.find((x) => x.tenantId === scope && x.creditType === creditType)
    if (!w) return []
    const total = w.includedAllocation + w.purchasedCredits
    const usedPct = total > 0 ? (w.consumedThisPeriod / total) * 100 : 0
    const tone: Tone = w.isAutoLocked || usedPct >= 100 ? 'danger' : usedPct >= 80 ? 'warning' : 'success'
    return [
      {
        id: w.id,
        label,
        unit,
        total,
        used: w.consumedThisPeriod,
        remaining: w.balance,
        usedPct,
        balanceText:
          w.balance < 0
            ? `${Math.abs(w.balance).toLocaleString('en-US')} over`
            : `${w.balance.toLocaleString('en-US')} left`,
        tone,
      },
    ]
  })

  const myAttendance = (live.attendanceRecords ?? attendanceRecords).filter(
    (r) => r.tenantId === scope && Date.parse(r.date) <= now,
  )
  const latestDate = myAttendance
    .map((r) => r.date)
    .sort()
    .at(-1)
  const today = latestDate ? myAttendance.filter((r) => r.date === latestDate) : []
  const attendance: AttendanceToday | null = latestDate
    ? {
        date: latestDate,
        present: today.filter((r) => ['PRESENT', 'REMOTE', 'ON_BREAK', 'BACK_FROM_BREAK'].includes(r.status))
          .length,
        late: today.filter((r) => r.status === 'LATE').length,
        onLeave: today.filter((r) => r.status === 'LEAVE' || r.status === 'HALF_DAY').length,
        absent: today.filter((r) => r.status === 'ABSENT').length,
        total: today.length,
      }
    : null

  return {
    tenantName: tenant?.name ?? 'Your organization',
    kpis,
    leadTrend: leadTrendFor(
      myLeads.filter((l) => l.status !== 'MERGED').map((l) => l.createdAt),
      now,
    ),
    leadStages,
    leadSources: leadSourcesOut,
    productTitle: crm === 'mortgage' ? 'Loan files by status' : 'Listings by status',
    productRows,
    attention,
    team: teamRows,
    upcoming,
    activity,
    credits,
    revenue,
    addOns,
    optionalModules,
    seats: { used: tenant?.activeUserCount ?? 0, limit: tenant?.seatLimit ?? 0 },
    attendance,
  }
}
