// Modules 25 (dashboards & reporting - computed from the dataset) and 26 (notifications, support, audit log emission)
import {
  table,
  all,
  at,
  addDays,
  addMinutes,
  addHours,
  r2,
  pct,
  SNAPSHOT,
  SNAPSHOT_DATE,
} from '../lib/ctx.mjs'
import { audit, notify } from '../lib/collectors.mjs'

const OPEN_TASK = (t) => !['COMPLETED', 'CANCELLED'].includes(t.status)

export function run() {
  const leads = all('Lead')
  const stages = all('PipelineStage')
  const loans = all('MortgageLoan')
  const txs = all('Transaction')
  const tasks = all('Task')
  const users = all('User')
  const tenants = all('Tenant')
  const prob = (l) => stages.find((s) => s.id === l.stageId).probabilityPercent / 100
  const openLeads = leads.filter((l) => l.outcome === 'OPEN' && !['DEAD', 'MERGED'].includes(l.status))

  // ---------------- goals & projections ----------------
  const goals = [
    ['COMPANY', 'tenant_001', null, null, 'YEARLY', '2026-01-01', 45000, 15],
    ['COMPANY', 'tenant_001', null, null, 'MONTHLY', '2026-10-01', 4000, 2],
    ['COMPANY', 'tenant_002', null, null, 'YEARLY', '2026-01-01', 90000, 10],
    ['COMPANY', 'tenant_002', null, null, 'MONTHLY', '2026-10-01', 9000, 1],
    ['COMPANY', 'tenant_003', null, null, 'YEARLY', '2026-01-01', 30000, 8],
    ['COMPANY', 'tenant_004', null, null, 'YEARLY', '2026-01-01', 25000, 4],
    ['TEAM', 'tenant_001', 'team_002', null, 'YEARLY', '2026-01-01', 40000, 13],
    ['TEAM', 'tenant_002', 'team_004', null, 'YEARLY', '2026-01-01', 50000, 6],
    ['INDIVIDUAL', 'tenant_001', null, 'user_012', 'YEARLY', '2026-01-01', 25000, 8],
    ['INDIVIDUAL', 'tenant_001', null, 'user_013', 'YEARLY', '2026-01-01', 15000, 5],
    ['INDIVIDUAL', 'tenant_002', null, 'user_021', 'YEARLY', '2026-01-01', 45000, 5],
    ['INDIVIDUAL', 'tenant_002', null, 'user_022', 'YEARLY', '2026-01-01', 40000, 5],
    ['INDIVIDUAL', 'tenant_003', null, 'user_031', 'YEARLY', '2026-01-01', 30000, 8],
  ]
  const goalRows = table(
    {
      path: '25-dashboard-reporting/production-goals.json',
      module: 'Dashboard & Reporting',
      entity: 'ProductionGoal',
      description:
        'Admin-entered monthly / yearly projections (goals) at individual, team and company level.',
      fk: { tenantId: 'Tenant^', teamId: 'Team?', userId: 'User?', setByUserId: 'User' },
      enums: { scopeType: ['COMPANY', 'TEAM', 'INDIVIDUAL'], period: ['MONTHLY', 'YEARLY'] },
      sourceType: 'PDF',
      pdfRefs: ['7.4 Revenue & Projection - admin will add their monthly / yearly projection'],
    },
    goals.map(([scope, tenantId, teamId, userId, period, start, revenue, units], i) => ({
      id: `production_goal_${String(i + 1).padStart(3, '0')}`,
      scopeType: scope,
      tenantId,
      teamId,
      userId,
      period,
      periodStart: start,
      periodEnd: period === 'YEARLY' ? '2026-12-31' : '2026-10-31',
      revenueGoal: revenue,
      unitsGoal: units,
      setByUserId: users.find((u) => u.tenantId === tenantId && u.roleId === 'role_team_admin').id,
      setAt: at(addDays(start, -10), '15:00'),
    })),
  )
  const inScope = (g, rec) =>
    rec.tenantId === g.tenantId &&
    (g.scopeType === 'COMPANY' ||
      (g.scopeType === 'TEAM' && rec.teamId === g.teamId) ||
      (g.scopeType === 'INDIVIDUAL' && rec.userId === g.userId))
  const closedDeals = [
    ...loans
      .filter((l) => l.closedAt)
      .map((l) => ({
        tenantId: l.tenantId,
        teamId: l.teamId,
        userId: l.loanOfficerId,
        revenue: l.estimatedRevenue,
        closedAt: l.closedAt,
        id: l.id,
      })),
    ...txs
      .filter((t) => t.status === 'CLOSED')
      .map((t) => ({
        tenantId: t.tenantId,
        teamId: users.find((u) => u.id === t.agentUserId).primaryTeamId,
        userId: t.agentUserId,
        revenue: t.grossCommission,
        closedAt: at(t.actualClosingDate, '20:00'),
        id: t.id,
      })),
  ]
  const pipe = openLeads.map((l) => ({
    tenantId: l.tenantId,
    teamId: l.teamId,
    userId: l.primaryAgentUserId,
    revenue: l.estimatedRevenue || 0,
    p: prob(l),
    id: l.id,
  }))
  table(
    {
      path: '25-dashboard-reporting/revenue-projections.json',
      module: 'Dashboard & Reporting',
      entity: 'RevenueProjection',
      description:
        'Closed vs projected revenue and units per goal (Individual / Team / Company, MTD or YTD). Projected = sum(open lead estimatedRevenue x stage probability). Computed from this dataset.',
      fk: { goalId: 'ProductionGoal1^', tenantId: 'Tenant', pipelineLeadIds: '[Lead]' },
      sourceType: 'PDF',
      pdfRefs: [
        '7.4 Reporting - Closed Revenue, Projected Revenue, Closed Units, Projected Units, Goal Achievement %, Remaining to Goal',
      ],
    },
    goalRows.map((g, i) => {
      const from = g.period === 'MONTHLY' ? '2026-10-01T00:00:00Z' : '2026-01-01T00:00:00Z'
      const closed = closedDeals.filter((d) => inScope(g, d) && d.closedAt >= from && d.closedAt <= SNAPSHOT)
      const open = pipe.filter((d) => inScope(g, d))
      const closedRevenue = r2(closed.reduce((a, d) => a + d.revenue, 0))
      const projectedRevenue = r2(open.reduce((a, d) => a + d.revenue * d.p, 0))
      return {
        id: `revenue_projection_${String(i + 1).padStart(3, '0')}`,
        goalId: g.id,
        tenantId: g.tenantId,
        scopeType: g.scopeType,
        window: g.period === 'MONTHLY' ? 'MTD' : 'YTD',
        closedRevenue,
        closedUnits: closed.length,
        projectedRevenue,
        projectedUnits: r2(open.reduce((a, d) => a + d.p, 0)),
        activePipelineCount: open.length,
        goalRevenue: g.revenueGoal,
        goalAchievementPercent: pct(closedRevenue, g.revenueGoal),
        remainingToGoal: r2(Math.max(0, g.revenueGoal - closedRevenue)),
        closedDealIds: closed.map((d) => d.id),
        pipelineLeadIds: open.map((d) => d.id),
        computedAt: SNAPSHOT,
      }
    }),
  )

  // ---------------- dashboard metrics ----------------
  const metrics = []
  const M = (tenantId, dashboard, key, value, unit, rule, related = []) =>
    metrics.push({
      id: `dashboard_metric_${String(metrics.length + 1).padStart(3, '0')}`,
      tenantId,
      dashboard,
      metricKey: key,
      value,
      unit,
      relatedEntityIds: related,
      computationRule: rule,
      computedAt: SNAPSHOT,
    })
  const preds = all('AiConversionPrediction')
  const insights = all('AiInsight')
  const flags = all('RiskFlag')
  const att = all('AttendanceRecord')
  for (const t of tenants) {
    const tt = tasks.filter((x) => x.tenantId === t.id)
    const nonCancelled = tt.filter((x) => x.status !== 'CANCELLED')
    M(t.id, 'TASK', 'openTasks', tt.filter(OPEN_TASK).length, 'COUNT', 'status NOT IN (COMPLETED, CANCELLED)')
    M(
      t.id,
      'TASK',
      'overdueTasks',
      tt.filter((x) => x.status === 'OVERDUE').length,
      'COUNT',
      'status = OVERDUE',
      tt.filter((x) => x.status === 'OVERDUE').map((x) => x.id),
    )
    M(
      t.id,
      'TASK',
      'dueToday',
      tt.filter((x) => OPEN_TASK(x) && x.dueDate === SNAPSHOT_DATE).length,
      'COUNT',
      `open AND dueDate = ${SNAPSHOT_DATE}`,
    )
    M(
      t.id,
      'TASK',
      'completionRatePercent',
      nonCancelled.length ? pct(tt.filter((x) => x.status === 'COMPLETED').length, nonCancelled.length) : 0,
      'PERCENT',
      'COMPLETED / non-cancelled tasks',
    )
    const byMod = {}
    for (const x of tt.filter((y) => y.status === 'OVERDUE'))
      byMod[x.relatedModule] = (byMod[x.relatedModule] || 0) + 1
    M(t.id, 'TASK', 'overdueByModule', byMod, 'BREAKDOWN', 'count OVERDUE grouped by relatedModule')
    const byUser = {}
    for (const x of tt.filter((y) => y.status === 'OVERDUE'))
      byUser[x.assignedUserId || 'UNASSIGNED'] = (byUser[x.assignedUserId || 'UNASSIGNED'] || 0) + 1
    M(t.id, 'TASK', 'overdueByAssignee', byUser, 'BREAKDOWN', 'count OVERDUE grouped by assignedUserId')
    const ta = att.filter((a) => a.tenantId === t.id)
    if (ta.length) {
      const today = ta.filter((a) => a.date === SNAPSHOT_DATE)
      M(
        t.id,
        'HR',
        'presentToday',
        today.filter((a) =>
          ['PRESENT', 'LATE', 'REMOTE', 'ON_BREAK', 'BACK_FROM_BREAK', 'MANUAL_CORRECTION_PENDING'].includes(
            a.status,
          ),
        ).length,
        'COUNT',
        'today status in present-like statuses',
      )
      M(
        t.id,
        'HR',
        'absentToday',
        today.filter((a) => ['ABSENT', 'LEAVE'].includes(a.status)).length,
        'COUNT',
        'today status ABSENT or LEAVE',
      )
      M(
        t.id,
        'HR',
        'lateToday',
        today.filter((a) => a.status === 'LATE').length,
        'COUNT',
        'today status LATE',
      )
      M(
        t.id,
        'HR',
        'hoursWorkedLastWeek',
        r2(
          ta
            .filter((a) => a.date >= '2026-10-12' && a.date <= '2026-10-16')
            .reduce((s, a) => s + (a.totalWorkMinutes || 0), 0) / 60,
        ),
        'HOURS',
        'sum totalWorkMinutes 2026-10-12..16 / 60',
      )
    }
    const tl = openLeads.filter((l) => l.tenantId === t.id)
    if (t.verticals.includes('MORTGAGE')) {
      const ml = tl.filter((l) => l.vertical === 'MORTGAGE')
      const ranked = preds
        .filter((p) => ml.find((l) => l.id === p.leadId))
        .sort((a, b) => b.probability30Day - a.probability30Day)
        .slice(0, 5)
      M(
        t.id,
        'MORTGAGE',
        'aiRankedPriorityLeads',
        ranked.length,
        'LIST',
        'top 5 open mortgage leads by AI 30-day probability',
        ranked.map((p) => p.leadId),
      )
      const hot = ml.filter((l) => l.temperature === 'HOT')
      M(
        t.id,
        'MORTGAGE',
        'hotBorrowers',
        hot.length,
        'COUNT',
        'open mortgage leads with temperature HOT',
        hot.map((l) => l.id),
      )
      const risk = [
        ...new Set([
          ...insights
            .filter(
              (x) =>
                x.tenantId === t.id && x.insightType === 'DEAL_AT_RISK' && x.entityType === 'MORTGAGE_LOAN',
            )
            .map((x) => x.entityId),
          ...loans.filter((l) => l.tenantId === t.id && l.status === 'SUSPENDED').map((l) => l.id),
        ]),
      ]
      M(
        t.id,
        'MORTGAGE',
        'dealsAtRisk',
        risk.length,
        'COUNT',
        'loans with DEAL_AT_RISK insight or status SUSPENDED',
        risk,
      )
      const pf = flags.filter((f) => f.tenantId === t.id && f.status === 'OPEN')
      M(
        t.id,
        'MORTGAGE',
        'processingAlerts',
        pf.length,
        'COUNT',
        'risk flags with status OPEN',
        pf.map((f) => f.id),
      )
      const req = all('PortalActivity').filter(
        (a) =>
          a.tenantId === t.id &&
          a.action === 'VIEW_LOAN_STATUS' &&
          all('PortalAccount').find((p) => p.id === a.portalAccountId).subjectType === 'REFERRAL_PARTNER',
      )
      M(
        t.id,
        'MORTGAGE',
        'realtorUpdateRequests',
        req.length,
        'COUNT',
        'partner portal VIEW_LOAN_STATUS activities',
        req.map((a) => a.id),
      )
    }
    if (t.verticals.includes('REALTOR')) {
      const rl = tl.filter((l) => l.vertical === 'REALTOR')
      const ranked = preds
        .filter((p) => rl.find((l) => l.id === p.leadId))
        .sort((a, b) => b.probability30Day - a.probability30Day)
        .slice(0, 5)
      M(
        t.id,
        'REALTOR',
        'aiRankedActiveLeads',
        ranked.length,
        'LIST',
        'top 5 open realtor leads by AI 30-day probability',
        ranked.map((p) => p.leadId),
      )
      const hot = rl.filter((l) => l.temperature === 'HOT' && ['BUYER', 'SELLER'].includes(l.leadType))
      M(
        t.id,
        'REALTOR',
        'hotBuyersAndSellers',
        hot.length,
        'COUNT',
        'open buyer/seller leads with temperature HOT',
        hot.map((l) => l.id),
      )
      const dim = txs.filter((x) => x.tenantId === t.id && x.status === 'UNDER_CONTRACT')
      M(
        t.id,
        'REALTOR',
        'dealsInMotion',
        dim.length,
        'COUNT',
        'transactions UNDER_CONTRACT',
        dim.map((x) => x.id),
      )
      const fu = rl.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= '2026-10-21T23:59:59Z')
      M(
        t.id,
        'REALTOR',
        'followUpRequired',
        fu.length,
        'COUNT',
        'open realtor leads with nextFollowUpAt <= tomorrow',
        fu.map((l) => l.id),
      )
      const past = leads.filter((l) => l.tenantId === t.id && l.outcome === 'WON' && l.vertical === 'REALTOR')
      M(
        t.id,
        'REALTOR',
        'referralOpportunities',
        past.length,
        'COUNT',
        'past clients (WON realtor leads) eligible for referral asks',
        past.map((l) => l.id),
      )
    }
    const camps = all('MarketingCampaign').filter(
      (c) => c.tenantId === t.id && c.metrics && c.metrics.sent > 0,
    )
    if (camps.length)
      M(
        t.id,
        'SHARED',
        'campaignOpenRatePercent',
        pct(
          camps.reduce((a, c) => a + c.metrics.opened, 0),
          camps.reduce((a, c) => a + c.metrics.delivered, 0),
        ),
        'PERCENT',
        'sum opened / sum delivered across sent campaigns',
        camps.map((c) => c.id),
      )
  }
  const subs = all('Subscription')
  M(
    null,
    'PLATFORM',
    'monthlyRecurringRevenue',
    r2(subs.filter((s) => s.status === 'ACTIVE').reduce((a, s) => a + s.monthlyRecurringRevenue, 0)),
    'USD',
    'sum MRR of ACTIVE subscriptions',
  )
  M(
    null,
    'PLATFORM',
    'activeTenants',
    tenants.filter((x) => x.status === 'ACTIVE').length,
    'COUNT',
    'tenants with status ACTIVE',
  )
  M(
    null,
    'PLATFORM',
    'suspendedTenants',
    tenants.filter((x) => x.status === 'SUSPENDED').length,
    'COUNT',
    'tenants with status SUSPENDED',
  )
  M(
    null,
    'PLATFORM',
    'resellerPlatformShareYtd',
    r2(
      all('ResellerRevenueShare')
        .filter((s) => s.deductedAt >= '2026-01-01')
        .reduce((a, s) => a + s.platformAmount, 0),
    ),
    'USD',
    'sum platformAmount 2026',
  )
  M(
    null,
    'PLATFORM',
    'pastDueInvoices',
    all('Invoice').filter((i) => i.status === 'PAST_DUE').length,
    'COUNT',
    'invoices with status PAST_DUE',
  )
  table(
    {
      path: '25-dashboard-reporting/dashboard-metrics.json',
      module: 'Dashboard & Reporting',
      entity: 'DashboardMetric',
      description:
        'Action-first dashboard metrics computed from this dataset at the snapshot time (task, HR, mortgage, realtor, shared and platform dashboards). Each metric documents its computation rule; relatedEntityIds point at the underlying records.',
      fk: { tenantId: 'Tenant?' },
      enums: {
        dashboard: ['TASK', 'HR', 'MORTGAGE', 'REALTOR', 'SHARED', 'PLATFORM'],
        unit: ['COUNT', 'PERCENT', 'HOURS', 'USD', 'LIST', 'BREAKDOWN'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '7.1 Mortgage CRM Dashboard',
        '7.2 Realtor CRM Dashboard',
        '7.3 Shared Dashboards',
        '8.2.3 Dashboard Requirements',
        '1.2 Tier A real-time financial dashboard',
      ],
    },
    metrics,
  )

  table(
    {
      path: '25-dashboard-reporting/dashboard-layouts.json',
      module: 'Dashboard & Reporting',
      entity: 'DashboardLayout',
      description: 'Customizable per-user dashboards (widgets and positions).',
      fk: { userId: 'User^', tenantId: 'Tenant?' },
      enums: { dashboardType: ['MORTGAGE', 'REALTOR', 'TASK', 'HR', 'UNDERWRITING', 'PLATFORM', 'RESELLER'] },
      sourceType: 'PDF',
      pdfRefs: [
        'Layer 7 Customers can customize their dashboard',
        '5.2 Dashboard to Underwriter, AE, Processor, Manager',
      ],
    },
    [
      [
        'user_012',
        'MORTGAGE',
        ['aiRankedPriorityLeads', 'hotBorrowers', 'dealsAtRisk', 'tasksDueToday', 'revenueProjection'],
      ],
      [
        'user_014',
        'MORTGAGE',
        ['processingAlerts', 'conditionsDue', 'tasksDueToday', 'realtorUpdateRequests'],
      ],
      [
        'user_010',
        'TASK',
        ['openTasks', 'overdueByAssignee', 'teamProductivity', 'presentToday', 'usageWallet'],
      ],
      [
        'user_022',
        'REALTOR',
        ['aiRankedActiveLeads', 'hotBuyersAndSellers', 'followUpRequired', 'dealsInMotion'],
      ],
      [
        'user_021',
        'REALTOR',
        ['dealsInMotion', 'listingPerformance', 'referralOpportunities', 'campaignPerformance'],
      ],
      ['user_033', 'UNDERWRITING', ['filesInUnderwriting', 'riskFlags', 'ofacRechecksDue', 'conditionsDue']],
      ['user_030', 'HR', ['presentToday', 'absentToday', 'lateToday', 'attendanceVsProductivity']],
      [
        'user_001',
        'PLATFORM',
        ['monthlyRecurringRevenue', 'activeTenants', 'resellerPlatformShareYtd', 'pastDueInvoices'],
      ],
      ['user_004', 'RESELLER', ['subTenantRevenue', 'usageAnalytics', 'openSupportTickets']],
    ].map(([uid, type, widgets], i) => ({
      id: `dashboard_layout_${String(i + 1).padStart(3, '0')}`,
      userId: uid,
      tenantId: users.find((u) => u.id === uid).tenantId,
      dashboardType: type,
      widgets: widgets.map((w, k) => ({ widgetKey: w, position: k, size: k === 0 ? 'LARGE' : 'MEDIUM' })),
      updatedAt: at(addDays('2026-09-01', i * 4), '15:00'),
    })),
  )
  table(
    {
      path: '25-dashboard-reporting/dashboard-widget-visibility.json',
      module: 'Dashboard & Reporting',
      entity: 'DashboardWidgetVisibility',
      description: 'Admin/CRM owner defines which dashboard data is visible per role.',
      fk: { tenantId: 'Tenant^', roleId: 'Role^', configuredByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: ['Layer 7 Admin/CRM owner defines what data is visible per role'],
    },
    [
      ['tenant_001', 'role_loan_officer', 'revenueProjection', true],
      ['tenant_001', 'role_assistant_lo', 'revenueProjection', false],
      ['tenant_001', 'role_loan_processor', 'processingAlerts', true],
      ['tenant_001', 'role_loan_processor', 'commissionAnalytics', false],
      ['tenant_001', 'role_branch_manager', 'teamPerformance', true],
      ['tenant_002', 'role_realtor', 'commissionAnalytics', true],
      ['tenant_002', 'role_assistant', 'commissionAnalytics', false],
      ['tenant_003', 'role_underwriter', 'riskFlags', true],
      ['tenant_003', 'role_loan_officer', 'riskFlags', false],
      ['tenant_004', 'role_realtor', 'mortgagePipeline', true],
    ].map(([tenantId, roleId, widget, visible], i) => ({
      id: `widget_visibility_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      roleId,
      widgetKey: widget,
      isVisible: visible,
      configuredByUserId: users.find((u) => u.tenantId === tenantId && u.roleId === 'role_team_admin').id,
    })),
  )

  // ---------------- reports ----------------
  const defs = [
    ['PARTNER_PIPELINE', 'Partner Pipeline Report', 'PARTNERS', '1.4 Reporting'],
    [
      'PARTNER_CONVERSION',
      'Conversion Report (submission-to-close per partner)',
      'PARTNERS',
      '1.4 Reporting',
    ],
    ['REFERRAL_FEE', 'Referral Fee Report', 'PARTNERS', '1.4 Reporting'],
    ['OUTBOUND_REFERRAL', 'Outbound Referral Report', 'PARTNERS', '1.4 Reporting'],
    ['PARTNER_ACTIVITY', 'Partner Activity Report', 'PARTNERS', '1.4 Reporting'],
    ['TASK_DAILY', 'Daily task report', 'TASKS', '8.2.4'],
    ['TASK_WEEKLY', 'Weekly task report', 'TASKS', '8.2.4'],
    ['TASK_MONTHLY_COMPLETION', 'Monthly task completion report', 'TASKS', '8.2.4'],
    ['ATTENDANCE_SUMMARY', 'Attendance summary report', 'HR', '8.2.4'],
    ['ATTENDANCE_EXCEPTION', 'Attendance exception report', 'HR', '8.2.4'],
    ['CAMPAIGN_PERFORMANCE', 'Campaign performance', 'MARKETING', '7.3; 9.2'],
    ['COMMISSION_PRODUCTION', 'Commission & production analytics', 'FINANCE', '7.3'],
    ['LENDER_SUBMISSION_SUCCESS', 'Lender submission / success report', 'LENDERS', '5.2'],
    ['REVENUE_PROJECTION', 'Revenue & projection (MTD / YTD)', 'FINANCE', '7.4'],
    ['TEAM_PERFORMANCE', 'Team performance (response time, activity, conversion)', 'TEAM', '7.3'],
    ['PLATFORM_FINANCIAL', 'Platform financial report & revenue insights', 'FINANCE', '1.2 Tier A'],
    [
      'REALTOR_VOLUME',
      'Realtor volume & total commission (monthly / yearly)',
      'REALTOR',
      '8.1 Reports & Analytics',
    ],
  ]
  const defRows = table(
    {
      path: '25-dashboard-reporting/report-definitions.json',
      module: 'Dashboard & Reporting',
      entity: 'ReportDefinition',
      description: 'Report catalog from the PDF with allowed roles and schedule.',
      fk: { allowedRoleIds: '[Role]' },
      enums: {
        category: ['PARTNERS', 'TASKS', 'HR', 'MARKETING', 'FINANCE', 'LENDERS', 'TEAM', 'REALTOR'],
        schedule: ['ON_DEMAND', 'DAILY', 'WEEKLY', 'MONTHLY'],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.4 Reporting', '7.3', '7.4', '8.2.4', '9.2', '5.2', '8.1'],
    },
    defs.map(([key, name, cat, ref]) => ({
      id: `report_${key.toLowerCase()}`,
      key,
      name,
      category: cat,
      pdfReference: ref,
      schedule: key.includes('DAILY')
        ? 'DAILY'
        : key.includes('WEEKLY')
          ? 'WEEKLY'
          : key.includes('MONTHLY')
            ? 'MONTHLY'
            : 'ON_DEMAND',
      allowedRoleIds:
        cat === 'FINANCE' && key === 'PLATFORM_FINANCIAL'
          ? ['role_super_admin', 'role_platform_accounting']
          : cat === 'HR'
            ? ['role_team_admin', 'role_branch_manager']
            : ['role_team_admin', 'role_branch_manager', 'role_loan_officer', 'role_realtor'],
    })),
  )
  void defRows
  const results = []
  const R = (key, tenantId, params, rows) =>
    results.push({
      id: `report_result_${String(results.length + 1).padStart(3, '0')}`,
      reportDefinitionId: `report_${key.toLowerCase()}`,
      tenantId,
      parameters: params,
      rows,
      rowCount: rows.length,
      generatedByUserId: tenantId
        ? users.find((u) => u.tenantId === tenantId && u.roleId === 'role_team_admin').id
        : 'user_001',
      generatedAt: SNAPSHOT,
    })
  const partners = all('ReferralPartner')
  const fees = all('ReferralFee')
  const obs = all('OutboundReferral')
  const plogs = all('PartnerActivityLog')
  for (const tid of ['tenant_001', 'tenant_002', 'tenant_003']) {
    const ps = partners.filter((p) => p.tenantId === tid)
    R(
      'PARTNER_PIPELINE',
      tid,
      { asOf: SNAPSHOT_DATE },
      ps.map((p) => {
        const ls = leads.filter((l) => l.referralPartnerId === p.id)
        const byStage = {}
        for (const l of ls) {
          const s = stages.find((x) => x.id === l.stageId).name
          byStage[s] = (byStage[s] || 0) + 1
        }
        return { partnerId: p.id, leadsSubmitted: ls.length, leadsByStage: byStage }
      }),
    )
    R(
      'PARTNER_CONVERSION',
      tid,
      { period: '2026-YTD' },
      ps.map((p) => {
        const ls = leads.filter((l) => l.referralPartnerId === p.id)
        const won = ls.filter((l) => l.outcome === 'WON').length
        return {
          partnerId: p.id,
          submitted: ls.length,
          closed: won,
          conversionRatePercent: ls.length ? pct(won, ls.length) : 0,
        }
      }),
    )
  }
  R(
    'REFERRAL_FEE',
    null,
    { scope: 'ALL_TENANTS' },
    fees.map((f) => ({
      feeId: f.id,
      tenantId: f.tenantId,
      partnerId: f.partnerId,
      amount: f.amount,
      status: f.status,
      paidAt: f.paidAt,
    })),
  )
  R(
    'OUTBOUND_REFERRAL',
    null,
    { scope: 'ALL_TENANTS' },
    obs.map((o) => ({
      referralId: o.id,
      tenantId: o.tenantId,
      fromUserId: o.fromUserId,
      partnerId: o.partnerId,
      outcome: o.outcome,
    })),
  )
  R(
    'PARTNER_ACTIVITY',
    'tenant_001',
    { year: 2026 },
    partners
      .filter((p) => p.tenantId === 'tenant_001')
      .map((p) => ({
        partnerId: p.id,
        lastLoginAt: p.lastLoginAt,
        lastLeadSubmittedAt:
          leads
            .filter((l) => l.referralPartnerId === p.id)
            .map((l) => l.createdAt)
            .sort()
            .slice(-1)[0] || null,
        totalLeadsYtd: leads.filter((l) => l.referralPartnerId === p.id && l.createdAt >= '2026-01-01')
          .length,
        activityEvents: plogs.filter((x) => x.partnerId === p.id).length,
      })),
  )
  const t1Users = users.filter((u) => u.tenantId === 'tenant_001')
  R(
    'TASK_DAILY',
    'tenant_001',
    { date: SNAPSHOT_DATE },
    t1Users.map((u) => ({
      userId: u.id,
      dueToday: tasks.filter((t) => t.assignedUserId === u.id && t.dueDate === SNAPSHOT_DATE).length,
      completedToday: tasks.filter(
        (t) => t.assignedUserId === u.id && t.completedAt && t.completedAt.startsWith(SNAPSHOT_DATE),
      ).length,
      overdue: tasks.filter((t) => t.assignedUserId === u.id && t.status === 'OVERDUE').length,
    })),
  )
  R(
    'TASK_MONTHLY_COMPLETION',
    'tenant_001',
    { month: '2026-10' },
    ['MORTGAGE', 'LEADS', 'HR', 'ADMIN', 'COMPLIANCE'].map((m) => {
      const ts = tasks.filter(
        (t) =>
          t.tenantId === 'tenant_001' &&
          t.relatedModule === m &&
          t.dueDate &&
          t.dueDate.startsWith('2026-10'),
      )
      return {
        relatedModule: m,
        total: ts.length,
        completed: ts.filter((t) => t.status === 'COMPLETED').length,
      }
    }),
  )
  for (const tid of ['tenant_001', 'tenant_003']) {
    const ta = att.filter((a) => a.tenantId === tid && a.date >= '2026-10-12' && a.date <= '2026-10-16')
    R(
      'ATTENDANCE_SUMMARY',
      tid,
      { from: '2026-10-12', to: '2026-10-16' },
      [...new Set(ta.map((a) => a.userId))].map((uid) => {
        const mine = ta.filter((a) => a.userId === uid)
        return {
          userId: uid,
          daysPresent: mine.filter((a) => !['ABSENT', 'LEAVE', 'HOLIDAY'].includes(a.status)).length,
          lateDays: mine.filter((a) => a.status === 'LATE').length,
          hoursWorked: r2(mine.reduce((s, a) => s + (a.totalWorkMinutes || 0), 0) / 60),
        }
      }),
    )
  }
  R(
    'ATTENDANCE_EXCEPTION',
    null,
    { from: '2026-10-12', to: SNAPSHOT_DATE },
    att
      .filter((a) => ['LATE', 'ABSENT', 'MANUAL_CORRECTION_PENDING', 'HALF_DAY'].includes(a.status))
      .map((a) => ({
        attendanceRecordId: a.id,
        tenantId: a.tenantId,
        userId: a.userId,
        date: a.date,
        status: a.status,
      })),
  )
  R(
    'CAMPAIGN_PERFORMANCE',
    'tenant_002',
    { period: '2026-Q4' },
    all('MarketingCampaign')
      .filter((c) => c.tenantId === 'tenant_002')
      .map((c) => ({ campaignId: c.id, ...c.metrics })),
  )
  const comm = all('CommissionRecord')
  R(
    'COMMISSION_PRODUCTION',
    'tenant_002',
    { year: 2026 },
    users
      .filter((u) => u.tenantId === 'tenant_002' && u.roleId === 'role_realtor')
      .map((u) => ({
        userId: u.id,
        paid: r2(
          comm.filter((c) => c.userId === u.id && c.status === 'PAID').reduce((a, c) => a + c.amount, 0),
        ),
        projected: r2(
          comm.filter((c) => c.userId === u.id && c.status === 'PROJECTED').reduce((a, c) => a + c.amount, 0),
        ),
      })),
  )
  R(
    'LENDER_SUBMISSION_SUCCESS',
    'tenant_001',
    { year: 2026 },
    all('LenderPerformanceScore')
      .filter((s) => s.tenantId === 'tenant_001')
      .map((s) => ({
        lenderId: s.lenderId,
        submissions: s.submissions,
        approvals: s.approvals,
        approvalRatePercent: s.approvalRatePercent,
        avgTurnaroundDays: s.avgTurnaroundDays,
      })),
  )
  R(
    'REVENUE_PROJECTION',
    'tenant_001',
    { window: 'YTD' },
    all('RevenueProjection')
      .filter((p) => p.tenantId === 'tenant_001')
      .map((p) => ({
        projectionId: p.id,
        scopeType: p.scopeType,
        closedRevenue: p.closedRevenue,
        projectedRevenue: p.projectedRevenue,
        goalAchievementPercent: p.goalAchievementPercent,
      })),
  )
  const commsAll = all('Communication')
  R(
    'TEAM_PERFORMANCE',
    'tenant_001',
    { period: '2026-10' },
    t1Users
      .filter((u) => ['role_loan_officer'].includes(u.roleId))
      .map((u) => {
        const ls = leads.filter((l) => l.primaryAgentUserId === u.id && l.firstResponseMinutes !== null)
        return {
          userId: u.id,
          avgFirstResponseMinutes: ls.length
            ? r2(ls.reduce((a, l) => a + l.firstResponseMinutes, 0) / ls.length)
            : null,
          outboundActivities: commsAll.filter((c) => c.userId === u.id && c.direction === 'OUTBOUND').length,
          conversionRatePercent: pct(
            leads.filter((l) => l.primaryAgentUserId === u.id && l.status === 'CONVERTED').length,
            leads.filter((l) => l.primaryAgentUserId === u.id).length,
          ),
        }
      }),
  )
  R(
    'PLATFORM_FINANCIAL',
    null,
    { year: 2026 },
    [
      'PAYMENT_RECEIVED',
      'REFUND_ISSUED',
      'PLATFORM_FEE_DEDUCTED',
      'PROCESSING_FEE_CHARGED',
      'REFERRAL_FEE_PAID',
    ].map((type) => ({
      entryType: type,
      total: r2(
        all('FinancialLedgerEntry')
          .filter((e) => e.entryType === type && e.occurredAt >= '2026-01-01')
          .reduce((a, e) => a + e.amount, 0),
      ),
    })),
  )
  R(
    'REALTOR_VOLUME',
    'tenant_002',
    { year: 2026 },
    ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((m) => {
      const ts = txs.filter(
        (t) =>
          t.tenantId === 'tenant_002' &&
          t.status !== 'CANCELLED' &&
          (t.actualClosingDate || t.scheduledClosingDate).startsWith(m),
      )
      return {
        month: m,
        closedVolume: ts.filter((t) => t.status === 'CLOSED').reduce((a, t) => a + t.salePrice, 0),
        projectedVolume: ts.filter((t) => t.status === 'UNDER_CONTRACT').reduce((a, t) => a + t.salePrice, 0),
        totalCommission: r2(ts.reduce((a, t) => a + t.grossCommission, 0)),
      }
    }),
  )
  table(
    {
      path: '25-dashboard-reporting/report-results.json',
      module: 'Dashboard & Reporting',
      entity: 'ReportResult',
      description:
        'Report outputs computed from this dataset at the snapshot time (rows reference real record IDs).',
      fk: { reportDefinitionId: 'ReportDefinition^', tenantId: 'Tenant?', generatedByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: ['1.4 Reporting', '7.3', '7.4', '8.2.4'],
    },
    results,
  )

  // ---------------- 26 SUPPORT ----------------
  const tickets = [
    [
      'tenant_001',
      null,
      'user_014',
      'user_007',
      'BUG',
      'HIGH',
      'RESOLVED',
      'PLATFORM',
      'Checklist items not syncing after document upload',
      '2026-10-14T14:30:00Z',
    ],
    [
      'tenant_004',
      'reseller_001',
      'user_040',
      'user_004',
      'CONFIGURATION',
      'NORMAL',
      'IN_PROGRESS',
      'RESELLER',
      'Custom portal domain stuck in pending DNS',
      '2026-10-15T15:00:00Z',
    ],
    [
      'tenant_002',
      'reseller_001',
      'user_022',
      'user_007',
      'BUG',
      'HIGH',
      'ESCALATED',
      'PLATFORM',
      'Seller portal offer comparison shows wrong contingencies',
      '2026-10-16T16:00:00Z',
    ],
    [
      'tenant_005',
      'reseller_002',
      'user_050',
      'user_005',
      'HOW_TO',
      'LOW',
      'RESOLVED',
      'RESELLER',
      'How do I import my contacts during the trial?',
      '2026-10-03T15:00:00Z',
    ],
    [
      'tenant_006',
      'reseller_002',
      'user_060',
      'user_002',
      'BILLING',
      'NORMAL',
      'CLOSED',
      'PLATFORM',
      'E-signature became read-only after downgrade',
      '2026-10-02T18:00:00Z',
    ],
    [
      'tenant_004',
      'reseller_001',
      'user_042',
      'user_002',
      'BUG',
      'URGENT',
      'OPEN',
      'PLATFORM',
      'Showing scheduler double-booked two buyers',
      '2026-10-20T14:30:00Z',
    ],
    [
      'tenant_007',
      null,
      'user_070',
      'user_007',
      'BILLING',
      'URGENT',
      'WAITING_ON_CUSTOMER',
      'PLATFORM',
      'Account suspended - need a payment link',
      '2026-10-08T13:00:00Z',
    ],
    [
      'tenant_003',
      null,
      'user_030',
      'user_002',
      'INTEGRATION',
      'HIGH',
      'OPEN',
      'PLATFORM',
      'Underwriting decision webhook failing',
      '2026-10-19T15:00:00Z',
    ],
  ]
  const tRows = table(
    {
      path: '26-notifications-support/support-tickets.json',
      module: 'Notifications & Support',
      entity: 'SupportTicket',
      description:
        'Support & escalation tickets: tenant -> reseller (White Label Admin) -> platform escalation model.',
      fk: {
        tenantId: 'Tenant^',
        resellerId: 'Reseller?',
        openedByUserId: 'User^',
        assignedToUserId: 'User^!',
      },
      enums: {
        category: ['BUG', 'CONFIGURATION', 'HOW_TO', 'BILLING', 'INTEGRATION'],
        priority: ['LOW', 'NORMAL', 'HIGH', 'URGENT'],
        status: ['OPEN', 'IN_PROGRESS', 'WAITING_ON_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'],
        escalationLevel: ['TENANT', 'RESELLER', 'PLATFORM'],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.8 Support & Escalation Access (support ticket system / internal helpdesk)'],
    },
    tickets.map(([tenantId, resellerId, by, to, cat, pr, status, lvl, subject, opened], i) => ({
      id: `support_ticket_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      resellerId,
      openedByUserId: by,
      assignedToUserId: to,
      category: cat,
      priority: pr,
      status,
      escalationLevel: lvl,
      subject,
      openedAt: opened,
      firstResponseAt: addMinutes(opened, 25 + i * 7),
      resolvedAt: ['RESOLVED', 'CLOSED'].includes(status) ? addHours(opened, 26) : null,
      slaDueAt: addHours(opened, pr === 'URGENT' ? 4 : pr === 'HIGH' ? 8 : 24),
    })),
  )
  const msgs = []
  for (const t of tRows) {
    msgs.push({
      ticketId: t.id,
      tenantId: t.tenantId,
      authorUserId: t.openedByUserId,
      body: `${t.subject}. Steps to reproduce attached.`,
      isInternal: false,
      createdAt: t.openedAt,
    })
    msgs.push({
      ticketId: t.id,
      tenantId: t.tenantId,
      authorUserId: t.assignedToUserId,
      body: 'Thanks - we are looking into it.',
      isInternal: false,
      createdAt: t.firstResponseAt,
    })
    if (t.status === 'ESCALATED')
      msgs.push({
        ticketId: t.id,
        tenantId: t.tenantId,
        authorUserId: 'user_004',
        body: 'Escalating to platform engineering (reproduced on reseller sandbox).',
        isInternal: true,
        createdAt: addHours(t.openedAt, 2),
      })
    if (['RESOLVED', 'CLOSED'].includes(t.status))
      msgs.push({
        ticketId: t.id,
        tenantId: t.tenantId,
        authorUserId: t.assignedToUserId,
        body:
          t.category === 'BILLING'
            ? 'Explained: features from the previous package are read-only after downgrade.'
            : 'Fixed and verified.',
        isInternal: false,
        createdAt: t.resolvedAt,
      })
  }
  table(
    {
      path: '26-notifications-support/support-ticket-messages.json',
      module: 'Notifications & Support',
      entity: 'SupportTicketMessage',
      description: 'Conversation on support tickets (public replies and internal notes).',
      fk: { ticketId: 'SupportTicket^', tenantId: 'Tenant', authorUserId: 'User^!' },
      sourceType: 'PDF',
      pdfRefs: ['1.8 Support & Escalation Access'],
    },
    msgs.map((m, i) => ({ id: `ticket_message_${String(i + 1).padStart(3, '0')}`, ...m })),
  )

  // ---------------- audit log events (config, impersonation, settings) ----------------
  for (const s of all('ImpersonationSession')) {
    audit({
      tenantId: s.targetTenantId,
      actorUserId: s.adminUserId,
      impersonationSessionId: s.id,
      action: 'IMPERSONATION_STARTED',
      entityType: 'USER',
      entityId: s.targetUserId,
      changes: [],
      occurredAt: s.startedAt,
      category: 'SECURITY',
    })
    if (s.endedAt)
      audit({
        tenantId: s.targetTenantId,
        actorUserId: s.adminUserId,
        impersonationSessionId: s.id,
        action: 'IMPERSONATION_ENDED',
        entityType: 'USER',
        entityId: s.targetUserId,
        changes: [],
        occurredAt: s.endedAt,
        category: 'SECURITY',
      })
  }
  const s1 = all('ImpersonationSession')[0]
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_014',
    impersonatedByUserId: 'user_001',
    impersonationSessionId: s1.id,
    action: 'CHECKLIST_REFRESHED',
    entityType: 'MORTGAGE_LOAN',
    entityId: 'loan_001',
    changes: [],
    occurredAt: addMinutes(s1.startedAt, 5),
    category: 'USER_ACTION',
  })
  for (const p of all('PlatformSetting').slice(0, 5))
    audit({
      tenantId: null,
      actorUserId: p.updatedByUserId,
      action: 'PLATFORM_SETTING_UPDATED',
      entityType: 'PLATFORM_SETTING',
      entityId: p.id,
      changes: [{ field: p.key, oldValue: null, newValue: p.value }],
      occurredAt: p.updatedAt,
      category: 'CONFIGURATION',
    })
  for (const ts of all('TenantSetting').slice(0, 4))
    audit({
      tenantId: ts.tenantId,
      actorUserId: ts.updatedByUserId,
      action: 'TENANT_SETTING_UPDATED',
      entityType: 'TENANT_SETTING',
      entityId: ts.id,
      changes: [
        {
          field: 'frequencyCaps.smsPerContactPerWeek',
          oldValue: 7,
          newValue: ts.frequencyCaps.smsPerContactPerWeek,
        },
      ],
      occurredAt: ts.updatedAt,
      category: 'CONFIGURATION',
    })
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_010',
    action: 'ROLE_PERMISSION_CHANGED',
    entityType: 'ROLE',
    entityId: 'role_assistant_lo',
    changes: [{ field: 'perm_credit_report_read', oldValue: 'ALLOW', newValue: 'DENY' }],
    occurredAt: at('2026-02-14', '15:05'),
    category: 'PERMISSION',
  })
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_010',
    action: 'SEAT_REALLOCATED',
    entityType: 'USER',
    entityId: 'user_016',
    changes: [{ field: 'licenseType', oldValue: 'NONE', newValue: 'MORTGAGE' }],
    occurredAt: at('2026-10-11', '15:00'),
    category: 'PERMISSION',
  })
  audit({
    tenantId: 'tenant_002',
    actorUserId: 'user_020',
    action: 'USER_DEACTIVATED',
    entityType: 'USER',
    entityId: 'user_024',
    changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'DEACTIVATED' }],
    occurredAt: at('2026-07-31', '22:00'),
    category: 'PERMISSION',
  })
  audit({
    tenantId: null,
    actorUserId: 'user_001',
    action: 'RESELLER_SUSPENDED',
    entityType: 'RESELLER',
    entityId: 'reseller_003',
    changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'SUSPENDED' }],
    occurredAt: at('2026-09-02', '12:00'),
    category: 'CONFIGURATION',
  })
  audit({
    tenantId: null,
    actorUserId: 'user_001',
    action: 'MODULE_STATUS_CHANGED',
    entityType: 'MODULE',
    entityId: 'module_ai_voice',
    changes: [{ field: 'globalStatus', oldValue: 'SUSPENDED', newValue: 'TRIAL' }],
    occurredAt: at('2026-01-13', '15:00'),
    category: 'CONFIGURATION',
  })
  audit({
    tenantId: null,
    actorUserId: 'user_001',
    action: 'AI_MODEL_DEPLOYED',
    entityType: 'AI_MODEL',
    entityId: 'ai_model_002',
    changes: [{ field: 'status', oldValue: 'TESTING', newValue: 'DEPLOYED' }],
    occurredAt: at('2026-03-21', '16:00'),
    category: 'AI_GOVERNANCE',
  })
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_010',
    action: 'BULK_EXPORT',
    entityType: 'TENANT',
    entityId: 'tenant_001',
    changes: [{ field: 'export', oldValue: null, newValue: 'leads+communications CSV' }],
    occurredAt: at('2026-10-01', '17:00'),
    category: 'DATA_EXPORT',
  })
  audit({
    tenantId: 'tenant_004',
    actorUserId: 'user_042',
    action: 'ACCESS_DENIED',
    entityType: 'MORTGAGE_LOAN',
    entityId: 'loan_012',
    changes: [],
    occurredAt: at('2026-10-20', '14:20'),
    category: 'SECURITY',
  })

  table({
    path: '19-compliance/audit-logs.json',
    module: 'Compliance',
    entity: 'AuditLog',
    description:
      'Immutable, append-only action audit: who changed what (old vs new values) for configuration, permission, financial, AI governance, security and user actions, including impersonation context.',
    fk: {
      tenantId: 'Tenant?',
      actorUserId: 'User?',
      impersonatedByUserId: 'User?',
      impersonationSessionId: 'ImpersonationSession?',
    },
    poly: [{ type: 'entityType', id: 'entityId', typeMap: { AI_MODEL: 'AiModel' } }],
    enums: {
      actorType: ['USER', 'SYSTEM', 'PORTAL_ACCOUNT', 'AI'],
      category: [
        'USER_ACTION',
        'CONFIGURATION',
        'PERMISSION',
        'FINANCIAL',
        'SECURITY',
        'AI_GOVERNANCE',
        'DATA_EXPORT',
      ],
    },
    appendOnly: true,
    sourceType: 'PDF',
    pdfRefs: [
      '1.6 Action Audit - Who Changed What',
      '1.1 impersonation logged in immutable audit trail',
      '1.3 All updates logged with User ID, Timestamp, Previous Values',
    ],
  })
  table({
    path: '26-notifications-support/notifications.json',
    module: 'Notifications & Support',
    entity: 'Notification',
    description:
      'Multi-channel notifications (in-app, SMS, email, push) to users and portal accounts with priority tiers; each links to its source record.',
    fk: { tenantId: 'Tenant?' },
    poly: [
      { type: 'recipientType', id: 'recipientId' },
      { type: 'sourceEntityType', id: 'sourceEntityId', nullable: true },
    ],
    enums: {
      recipientType: ['USER', 'PORTAL_ACCOUNT'],
      channel: ['IN_APP', 'SMS', 'EMAIL', 'PUSH'],
      priority: ['LOW', 'NORMAL', 'HIGH', 'CRITICAL'],
      status: ['UNREAD', 'READ', 'SENT', 'FAILED'],
    },
    sourceType: 'PDF',
    pdfRefs: [
      '6.3 4.5 Notification System',
      '1.5 Email notification system / portal alert banners',
      '1.4 Stage-change notifications',
    ],
  })
  void notify
}
