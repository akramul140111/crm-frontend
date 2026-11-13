'use client'

import { ListChecksIcon, TargetIcon, UserPlusIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { trendProps } from '@/lib/trend'
import { communicationNow } from '@/redux/communication/clock'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  LeadSourcesChart,
  LeadTrendChart,
  PipelineChart,
} from '@/features/team-admin/dashboard/dashboard-charts'
import { computeTeamAdminDashboard } from '@/features/team-admin/dashboard/dashboard-data'
import { useDashboardLive } from '@/features/team-admin/dashboard/use-dashboard-live'
import {
  ActivityPanel,
  AttentionPanel,
  CreditCards,
  ModulesPanel,
  ProductPanel,
  TeamPanel,
  UpcomingPanel,
  UsagePanel,
} from '@/features/team-admin/dashboard/dashboard-widgets'
import { TEAM_ADMIN_HOME, crmPath } from '@/features/team-admin/navigation/paths'
import { useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'
import type { CrmModule } from '@/lib/crm-module'

const QUICK_ACTIONS = [
  { href: '/team-admin/leads', label: 'Leads', icon: TargetIcon, permission: 'lead:read' },
  { href: '/team-admin/tasks', label: 'Tasks', icon: ListChecksIcon, permission: 'task:read' },
  { href: '/team-admin/invitations', label: 'Invite a user', icon: UserPlusIcon, permission: 'user:create' },
] as const

/**
 * The Team Admin dashboard for one CRM: the whole account at a glance. Headline numbers first, then lead flow, what needs
 * attention, the product pipeline (loan files or listings), the team, what is coming up, recent activity and usage. It reads
 * the signed-in user's role and organization from the session: every figure is that organization's own, and a card or panel
 * the role has no permission for is left out, as the sidebar leaves out its page.
 */
export function TeamAdminDashboard({ crm }: { crm: CrmModule }) {
  const session = useTeamAdminSession()
  const tenantId = session.status === 'ready' ? session.user.tenantId : null
  const live = useDashboardLive(crm)
  const data = useMemo(() => computeTeamAdminDashboard(tenantId, crm, undefined, live), [tenantId, crm, live])

  if (session.status !== 'ready') return <ComingSoonSkeleton />

  const { access, user } = session
  const can = (permission: string | null) => permission === null || access.permissions.has(permission)
  const firstName = user.fullName.split(' ')[0]
  const option = crmOption(crm)
  const product = crm === 'mortgage' ? 'mortgage_loan:read' : 'listing:read'
  const kpis = data.kpis.filter((k) => can(k.permission))
  const attention = data.attention.filter((a) => can(a.permission))
  const showLeads = can('lead:read')

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={`${session.tenantName} at a glance: leads, work in progress, the team and usage.`}
        badge={<Badge variant="secondary">{option.label}</Badge>}
        crumbs={[{ label: 'Team Admin', href: crmPath(crm, TEAM_ADMIN_HOME) }, { label: 'Dashboard' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {QUICK_ACTIONS.filter((a) => can(a.permission)).map((a) => (
              <Link
                key={a.href}
                href={crmPath(crm, a.href)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <a.icon aria-hidden />
                {a.label}
              </Link>
            ))}
          </div>
        }
      />

      {kpis.length > 0 && (
        <section aria-label="Key numbers">
          <StatGrid>
            {kpis.map((k) => (
              <Link
                key={k.id}
                href={crmPath(crm, k.href)}
                className="rounded-xl outline-none focus-visible:ring-2"
              >
                <StatCard
                  label={k.label}
                  value={k.value}
                  hint={k.hint}
                  className="h-full"
                  {...trendProps(k.moments ?? [], communicationNow())}
                />
              </Link>
            ))}
          </StatGrid>
        </section>
      )}

      {can('usage_wallet:read') && data.credits.length > 0 && <CreditCards credits={data.credits} />}

      {(showLeads || attention.length > 0) && (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
          {showLeads && <LeadTrendChart series={data.leadTrend} className="lg:col-span-2" />}
          {attention.length > 0 && (
            <div className={showLeads ? undefined : 'lg:col-span-3'}>
              <AttentionPanel items={attention} crm={crm} />
            </div>
          )}
        </div>
      )}

      {showLeads && (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
          <PipelineChart stages={data.leadStages} className="lg:col-span-2" />
          <LeadSourcesChart sources={data.leadSources} />
        </div>
      )}

      {(can(product) || can('report:read')) && (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
          {can(product) && (
            <ProductPanel
              title={data.productTitle}
              rows={data.productRows}
              description={
                crm === 'mortgage'
                  ? 'Every loan file of the account, with its loan amount.'
                  : 'Every listing of the account, with its list price.'
              }
            />
          )}
          {can('report:read') && (
            <div className={can(product) ? 'lg:col-span-2' : 'lg:col-span-3'}>
              <TeamPanel rows={data.team} />
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 *:min-w-0 lg:grid-cols-3">
        {showLeads && <UpcomingPanel items={data.upcoming} />}
        {showLeads && <ActivityPanel items={data.activity} />}
        {(can('user:read') || can('attendance:read')) && (
          <UsagePanel
            seats={data.seats}
            attendance={data.attendance}
            showSeats={can('user:read')}
            showAttendance={can('attendance:read')}
          />
        )}
      </div>

      {can('module_activation:read') && (data.addOns.length > 0 || data.optionalModules.length > 0) && (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-2">
          {data.addOns.length > 0 && (
            <ModulesPanel
              kind="add-on"
              title="Add-ons in use"
              description="Extra features added to the plan."
              modules={data.addOns}
            />
          )}
          {data.optionalModules.length > 0 && (
            <ModulesPanel
              kind="optional"
              title="Optional modules in use"
              description="Optional modules switched on for this account."
              modules={data.optionalModules}
            />
          )}
        </div>
      )}
    </div>
  )
}
