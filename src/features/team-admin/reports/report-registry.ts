import {
  EXCEPTION_LABEL,
  addDays,
  attendanceSummary,
  exceptionRows,
} from '@/features/team-admin/attendance/attendance-model'
import type { TenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import {
  FEE_STATUS_LABEL,
  OUTCOME_LABEL,
  PARTNER_TYPE_LABEL,
  lenderMetrics,
} from '@/features/team-admin/partners/partner-model'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import {
  PERIOD_LABEL,
  commissionByPerson,
  commissionTotals,
  projectionOf,
  rangeOf,
  teamPerformance,
  type PeriodKind,
} from '@/features/team-admin/reports/report-model'
import type { TenantReports } from '@/features/team-admin/reports/use-tenant-reports'
import {
  MODULE_LABEL,
  dailyReport,
  monthlyReport,
  weekStartOf,
  weeklyReport,
} from '@/features/team-admin/tasks/task-model'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { marketingCampaigns } from '@/mocks/modules/marketing'
import { transactions } from '@/mocks/modules/offers-transactions'
import type { CrmModule } from '@/lib/crm-module'

export type Cell = string | number | null
export interface ReportColumn {
  key: string
  label: string
  /** Numbers read better on the right. */
  numeric?: boolean
}
/** A report as it was run: its columns and its rows, with every id already written as a name. */
export interface ReportOutput {
  columns: ReportColumn[]
  rows: Array<Record<string, Cell>>
}

/** What a report asks for before it runs. */
export type ParamKind = 'NONE' | 'PERIOD' | 'DATE' | 'RANGE' | 'MONTH' | 'YEAR'
export interface ReportParams {
  period: PeriodKind
  date: string
  from: string
  to: string
  month: string
  year: string
}

export const defaultParams = (today: string): ReportParams => ({
  period: 'YTD',
  date: today,
  from: addDays(today, -7),
  to: today,
  month: today.slice(0, 7),
  year: today.slice(0, 4),
})

/** The parameters a report is saved with, the same shape the sample's saved reports have. */
export function savedParams(kind: ParamKind, p: ReportParams): Record<string, string> {
  switch (kind) {
    case 'PERIOD':
      return { period: p.period }
    case 'DATE':
      return { date: p.date }
    case 'RANGE':
      return { from: p.from, to: p.to }
    case 'MONTH':
      return { month: p.month }
    case 'YEAR':
      return { year: p.year }
    default:
      return {}
  }
}

/** The parameters in words, such as "Year to date" or "2026-10-12 to 2026-10-19". */
export function paramsText(kind: ParamKind, p: ReportParams | Record<string, string | number>): string {
  const v = p as Record<string, string | number>
  switch (kind) {
    case 'PERIOD':
      return PERIOD_LABEL[v.period as PeriodKind] ?? String(v.period)
    case 'DATE':
      return String(v.date)
    case 'RANGE':
      return `${v.from} to ${v.to}`
    case 'MONTH':
      return String(v.month)
    case 'YEAR':
      return String(v.year)
    default:
      return 'As of today'
  }
}

/** Everything a report can be worked out from. */
export interface ReportContext {
  reports: TenantReports
  tasks: TenantTasks
  attendance: TenantAttendance
  partners: TenantPartners
}

export type ReportCategory =
  'TEAM' | 'FINANCE' | 'TASKS' | 'HR' | 'PARTNERS' | 'LENDERS' | 'MARKETING' | 'REALTOR'

export const CATEGORY_LABEL: Record<ReportCategory, string> = {
  TEAM: 'Team',
  FINANCE: 'Finance',
  TASKS: 'Tasks',
  HR: 'HR',
  PARTNERS: 'Partners',
  LENDERS: 'Lenders',
  MARKETING: 'Marketing',
  REALTOR: 'Realtor',
}

export interface ReportSpec {
  /** The id of the report definition in the sample. */
  id: string
  params: ParamKind
  /** The CRM the report belongs to, or null for both. */
  crm: CrmModule | null
  /** What the report shows, in a line. */
  summary: string
  run: (ctx: ReportContext, p: ReportParams) => ReportOutput
}

const num = (key: string, label: string): ReportColumn => ({ key, label, numeric: true })
const txt = (key: string, label: string): ReportColumn => ({ key, label })
const round1 = (n: number) => Math.round(n * 10) / 10
const pct = (a: number, b: number) => (b === 0 ? null : Math.round((a / b) * 1000) / 10)
const dayOf = (at: string | null) => (at ? at.slice(0, 10) : null)

/** The people who work leads or tasks at the organization: everyone active. */
const staffIds = (ctx: ReportContext) =>
  ctx.reports.leads.people.users.filter((u) => u.status === 'ACTIVE').map((u) => u.id)

export const REPORT_SPECS: readonly ReportSpec[] = [
  {
    id: 'report_team_performance',
    params: 'PERIOD',
    crm: null,
    summary: 'Response time, activity and conversion of each person.',
    run: (ctx, p) => {
      const range = rangeOf(p.period, ctx.reports.today)
      const rows = teamPerformance(
        staffIds(ctx),
        ctx.reports.perfLeads,
        ctx.reports.activities,
        ctx.reports.deals,
        range,
      ).filter((r) => r.leads > 0 || r.outbound > 0)
      return {
        columns: [
          txt('person', 'Person'),
          num('leads', 'Leads'),
          num('converted', 'Converted'),
          num('conversion', 'Conversion (%)'),
          num('response', 'Avg first response (min)'),
          num('calls', 'Calls'),
          num('emails', 'Emails'),
          num('texts', 'Texts'),
          num('outbound', 'Outbound activity'),
          num('deals', 'Deals closed'),
          num('revenue', 'Revenue closed ($)'),
        ],
        rows: rows.map((r) => ({
          person: ctx.reports.nameOf(r.userId),
          leads: r.leads,
          converted: r.converted,
          conversion: r.conversion,
          response: r.avgFirstResponse,
          calls: r.calls,
          emails: r.emails,
          texts: r.texts,
          outbound: r.outbound,
          deals: r.dealsClosed,
          revenue: r.revenueClosed,
        })),
      }
    },
  },
  {
    id: 'report_revenue_projection',
    params: 'PERIOD',
    crm: null,
    summary: 'Closed and projected revenue for the company, each team and each person.',
    run: (ctx, p) => {
      const r = ctx.reports
      const range = rangeOf(p.period, r.today)
      const scopes = [
        { label: 'Company', scope: { type: 'COMPANY' as const, teamId: null, userId: null } },
        ...r.leads.people.teams.map((t) => ({
          label: `Team: ${t.name}`,
          scope: { type: 'TEAM' as const, teamId: t.id, userId: null },
        })),
        ...staffIds(ctx).map((id) => ({
          label: r.nameOf(id),
          scope: { type: 'INDIVIDUAL' as const, teamId: null, userId: id },
        })),
      ]
      const rows = scopes
        .map((s) => ({
          label: s.label,
          ...projectionOf(r.perfLeads, r.deals, r.probability, s.scope, range),
        }))
        .filter((x) => x.closedUnits > 0 || x.pipelineCount > 0)
      return {
        columns: [
          txt('scope', 'Scope'),
          num('closed', 'Closed revenue ($)'),
          num('units', 'Closed units'),
          num('projected', 'Projected revenue ($)'),
          num('projectedUnits', 'Projected units'),
          num('pipeline', 'Leads in pipeline'),
        ],
        rows: rows.map((x) => ({
          scope: x.label,
          closed: x.closedRevenue,
          units: x.closedUnits,
          projected: x.projectedRevenue,
          projectedUnits: x.projectedUnits,
          pipeline: x.pipelineCount,
        })),
      }
    },
  },
  {
    id: 'report_commission_production',
    params: 'YEAR',
    crm: null,
    summary: 'Commission paid and projected, and the production behind it, for each person.',
    run: (ctx, p) => {
      const r = ctx.reports
      const mine = r.commissions.filter((c) => c.period.startsWith(p.year))
      const production = teamPerformance(staffIds(ctx), r.perfLeads, r.activities, r.deals, {
        from: `${p.year}-01-01`,
        to: `${p.year}-12-31`,
      })
      const rows = commissionByPerson(mine).map((c) => {
        const prod = production.find((x) => x.userId === c.userId)
        return {
          person: r.nameOf(c.userId),
          deals: prod?.dealsClosed ?? 0,
          production: prod?.revenueClosed ?? 0,
          paid: c.paid,
          projected: c.projected,
          total: c.total,
        }
      })
      const totals = commissionTotals(mine.filter((c) => c.userId === null))
      if (totals.total > 0) {
        rows.push({
          person: 'Partners (paid out)',
          deals: 0,
          production: 0,
          paid: totals.paid,
          projected: totals.projected,
          total: totals.total,
        })
      }
      return {
        columns: [
          txt('person', 'Person'),
          num('deals', 'Deals closed'),
          num('production', 'Production ($)'),
          num('paid', 'Commission paid ($)'),
          num('projected', 'Commission projected ($)'),
          num('total', 'Total ($)'),
        ],
        rows,
      }
    },
  },
  {
    id: 'report_attendance_summary',
    params: 'RANGE',
    crm: null,
    summary: 'The days at work, late, on leave and absent, and the hours worked, of each person.',
    run: (ctx, p) => {
      const a = ctx.attendance
      const ids = a.staff.map((u) => u.id)
      const rows = attendanceSummary(ids, p.from, p.to, a.records, a.leaves, a.holidays, a.today)
      return {
        columns: [
          txt('person', 'Person'),
          num('expected', 'Expected days'),
          num('onTime', 'On time'),
          num('late', 'Late'),
          num('remote', 'Remote'),
          num('leave', 'Leave'),
          num('absent', 'Absent'),
          num('hours', 'Hours worked'),
          num('rate', 'Attendance rate (%)'),
        ],
        rows: rows.map((x) => ({
          person: a.nameOf(x.userId),
          expected: x.workdays,
          onTime: x.present,
          late: x.late,
          remote: x.remote,
          leave: x.leave,
          absent: x.absent,
          hours: x.hours,
          rate: x.rate,
        })),
      }
    },
  },
  {
    id: 'report_attendance_exception',
    params: 'RANGE',
    crm: null,
    summary: 'The days that need a look: late, absent, half days and days with no record.',
    run: (ctx, p) => {
      const a = ctx.attendance
      const ids = a.staff.map((u) => u.id)
      const rows = exceptionRows(ids, p.from, p.to, a.records, a.leaves, a.holidays, a.today)
      return {
        columns: [
          txt('day', 'Day'),
          txt('person', 'Person'),
          txt('exception', 'Exception'),
          txt('detail', 'Detail'),
        ],
        rows: rows.map((x) => ({
          day: x.date,
          person: a.nameOf(x.userId),
          exception: EXCEPTION_LABEL[x.kind],
          detail: x.detail,
        })),
      }
    },
  },
  {
    id: 'report_task_daily',
    params: 'DATE',
    crm: null,
    summary: 'What each person has due, finished and overdue on a day.',
    run: (ctx, p) => {
      const t = ctx.tasks
      const rows = dailyReport(t.tasks, p.date, staffIds(ctx), t.now)
      return {
        columns: [
          txt('person', 'Person'),
          num('due', 'Due'),
          num('done', 'Completed'),
          num('overdue', 'Overdue'),
        ],
        rows: rows.map((x) => ({
          person: t.nameOf(x.userId),
          due: x.dueToday,
          done: x.completedToday,
          overdue: x.overdue,
        })),
      }
    },
  },
  {
    id: 'report_task_weekly',
    params: 'DATE',
    crm: null,
    summary: 'The tasks due in a week, how many are done and overdue, for each person.',
    run: (ctx, p) => {
      const t = ctx.tasks
      const rows = weeklyReport(t.tasks, weekStartOf(p.date), staffIds(ctx), t.now)
      return {
        columns: [
          txt('person', 'Person'),
          num('due', 'Due'),
          num('done', 'Completed'),
          num('overdue', 'Overdue'),
          num('rate', 'Completion (%)'),
        ],
        rows: rows.map((x) => ({
          person: t.nameOf(x.userId),
          due: x.due,
          done: x.completed,
          overdue: x.overdue,
          rate: x.completionRate === null ? null : Math.round(x.completionRate * 10) / 10,
        })),
      }
    },
  },
  {
    id: 'report_task_monthly_completion',
    params: 'MONTH',
    crm: null,
    summary: 'The tasks due in a month and how many are completed, by area.',
    run: (ctx, p) => {
      const rows = monthlyReport(ctx.tasks.tasks, p.month)
      return {
        columns: [
          txt('area', 'Area'),
          num('total', 'Due in the month'),
          num('done', 'Completed'),
          num('rate', 'Completion (%)'),
        ],
        rows: rows.map((x) => ({
          area: MODULE_LABEL[x.relatedModule],
          total: x.total,
          done: x.completed,
          rate: pct(x.completed, x.total),
        })),
      }
    },
  },
  {
    id: 'report_referral_fee',
    params: 'NONE',
    crm: null,
    summary: 'Every referral fee: who earned it, the amount and whether it is paid.',
    run: (ctx) => {
      const pa = ctx.partners
      return {
        columns: [
          txt('partner', 'Partner'),
          txt('type', 'Fee'),
          num('amount', 'Amount ($)'),
          txt('status', 'Status'),
          txt('triggered', 'Earned'),
          txt('paid', 'Paid'),
          txt('reference', 'Payment reference'),
        ],
        rows: pa.fees.map((f) => ({
          partner: pa.partnerName(f.partnerId),
          type: f.feeType === 'FLAT' ? 'Flat' : `${f.feeValue}% of the basis`,
          amount: f.amount,
          status: FEE_STATUS_LABEL[f.status],
          triggered: dayOf(f.triggeredAt),
          paid: dayOf(f.paidAt),
          reference: f.paymentReference,
        })),
      }
    },
  },
  {
    id: 'report_outbound_referral',
    params: 'NONE',
    crm: null,
    summary: 'The leads the team sent to a partner, and how each came out.',
    run: (ctx) => {
      const pa = ctx.partners
      const leadName = (id: string) =>
        pa.leads.allLeads.find((l) => l.id === id) && pa.leads.leads.find((l) => l.id === id)?.contactName
      return {
        columns: [
          txt('lead', 'Lead'),
          txt('partner', 'Partner'),
          txt('from', 'Sent by'),
          txt('referred', 'Sent'),
          txt('outcome', 'Outcome'),
        ],
        rows: pa.outbound.map((o) => ({
          lead: leadName(o.leadId) ?? o.leadId,
          partner: pa.partnerName(o.partnerId),
          from: pa.nameOf(o.fromUserId),
          referred: dayOf(o.referredAt),
          outcome: OUTCOME_LABEL[o.outcome],
        })),
      }
    },
  },
  {
    id: 'report_partner_pipeline',
    params: 'NONE',
    crm: null,
    summary: 'The leads each partner has sent, and where they stand.',
    run: (ctx) => {
      const pa = ctx.partners
      return {
        columns: [
          txt('partner', 'Partner'),
          txt('type', 'Type'),
          num('sent', 'Leads sent'),
          num('open', 'Open'),
          num('closed', 'Closed'),
          num('dead', 'Lost'),
        ],
        rows: pa.partners.map((x) => {
          const leads = pa.leadsOf(x.id)
          const closed = leads.filter((l) => ctx.reports.deals.get(l.id)?.closed).length
          const dead = leads.filter((l) => l.status === 'DEAD').length
          return {
            partner: x.fullName,
            type: PARTNER_TYPE_LABEL[x.partnerType],
            sent: leads.length,
            open: leads.length - closed - dead,
            closed,
            dead,
          }
        }),
      }
    },
  },
  {
    id: 'report_partner_conversion',
    params: 'NONE',
    crm: null,
    summary: 'The share of each partner’s leads that reached a closing.',
    run: (ctx) => {
      const pa = ctx.partners
      return {
        columns: [
          txt('partner', 'Partner'),
          num('submitted', 'Submitted'),
          num('closed', 'Closed'),
          num('rate', 'Submission to close (%)'),
        ],
        rows: pa.partners.map((x) => {
          const leads = pa.leadsOf(x.id)
          const closed = leads.filter((l) => ctx.reports.deals.get(l.id)?.closed).length
          return { partner: x.fullName, submitted: leads.length, closed, rate: pct(closed, leads.length) }
        }),
      }
    },
  },
  {
    id: 'report_partner_activity',
    params: 'YEAR',
    crm: null,
    summary: 'When each partner last signed in and sent a lead, and how active they were.',
    run: (ctx, p) => {
      const pa = ctx.partners
      return {
        columns: [
          txt('partner', 'Partner'),
          txt('login', 'Last sign-in'),
          txt('lastLead', 'Last lead sent'),
          num('leads', 'Leads sent in the year'),
          num('events', 'Activity events'),
        ],
        rows: pa.partners.map((x) => {
          const mine = pa.activity.filter((a) => a.partnerId === x.id && a.occurredAt.startsWith(p.year))
          const submitted = mine.filter((a) => a.activityType === 'LEAD_SUBMITTED')
          return {
            partner: x.fullName,
            login: dayOf(x.lastLoginAt),
            lastLead: dayOf(
              submitted
                .map((a) => a.occurredAt)
                .sort()
                .at(-1) ?? null,
            ),
            leads: submitted.length,
            events: mine.length,
          }
        }),
      }
    },
  },
  {
    id: 'report_lender_submission_success',
    params: 'NONE',
    crm: 'mortgage',
    summary: 'The loans sent to each lender, how many were approved and how long an answer took.',
    run: (ctx) => {
      const pa = ctx.partners
      return {
        columns: [
          txt('lender', 'Lender'),
          num('submissions', 'Submissions'),
          num('approvals', 'Approvals'),
          num('rate', 'Approval rate (%)'),
          num('days', 'Avg days to an answer'),
        ],
        rows: pa.lenders.map((l) => {
          const m = lenderMetrics(l.id, pa.submissions)
          return {
            lender: l.name,
            submissions: m.submissions,
            approvals: m.approvals,
            rate: m.approvalRate,
            days: m.avgTurnaround,
          }
        }),
      }
    },
  },
  {
    id: 'report_realtor_volume',
    params: 'YEAR',
    crm: 'realtor',
    summary: 'The sales volume closed and expected each month, and the commission on it.',
    run: (ctx, p) => {
      const tenantId = ctx.reports.leads.people.tenantId
      const mine = transactions.filter((t) => t.tenantId === tenantId)
      const rows = Array.from({ length: 12 }, (_, i) => {
        const month = `${p.year}-${String(i + 1).padStart(2, '0')}`
        const closed = mine.filter(
          (t) => t.status === 'CLOSED' && (t.actualClosingDate ?? '').startsWith(month),
        )
        const expected = mine.filter(
          (t) =>
            t.status !== 'CLOSED' &&
            t.status !== 'CANCELLED' &&
            (t.scheduledClosingDate ?? '').startsWith(month),
        )
        return {
          month,
          closedVolume: closed.reduce((n, t) => n + t.salePrice, 0),
          projectedVolume: expected.reduce((n, t) => n + t.salePrice, 0),
          totalCommission: round1(closed.reduce((n, t) => n + (t.grossCommission ?? 0), 0)),
        }
      })
      return {
        columns: [
          txt('month', 'Month'),
          num('closedVolume', 'Closed volume ($)'),
          num('projectedVolume', 'Projected volume ($)'),
          num('totalCommission', 'Total commission ($)'),
        ],
        rows,
      }
    },
  },
  {
    id: 'report_campaign_performance',
    params: 'NONE',
    crm: null,
    summary: 'How each campaign performed: sent, opened, replied and the leads it generated.',
    run: (ctx) => {
      const tenantId = ctx.reports.leads.people.tenantId
      return {
        columns: [
          txt('campaign', 'Campaign'),
          txt('status', 'Status'),
          num('recipients', 'Recipients'),
          num('sent', 'Sent'),
          num('delivered', 'Delivered'),
          num('opened', 'Opened'),
          num('replied', 'Replied'),
          num('suppressed', 'Suppressed'),
          num('leads', 'Leads generated'),
        ],
        rows: marketingCampaigns
          .filter((c) => c.tenantId === tenantId)
          .map((c) => ({
            campaign: c.name,
            status: c.status,
            recipients: c.metrics.recipients,
            sent: c.metrics.sent,
            delivered: c.metrics.delivered,
            opened: c.metrics.opened,
            replied: c.metrics.replied,
            suppressed: c.metrics.suppressed,
            leads: c.metrics.leadsGenerated,
          })),
      }
    },
  },
]

export const specOf = (id: string) => REPORT_SPECS.find((s) => s.id === id)
