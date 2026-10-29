'use client'

import Link from 'next/link'
import {
  ActivityIcon,
  ArrowRightIcon,
  BlocksIcon,
  GaugeIcon,
  KeyRoundIcon,
  PaletteIcon,
  PhoneForwardedIcon,
  PuzzleIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UserRoundCogIcon,
  UsersIcon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { OUTCOME_LABEL } from '@/features/super-admin/platform-control/call-routing/routing'
import {
  OVERVIEW_RANGES,
  computeOverview,
  type OverviewRange,
} from '@/features/super-admin/platform-control/overview/overview'
import { LoginsChart, RolesChart } from '@/features/super-admin/platform-control/overview/overview-charts'
import { UtilizationBar } from '@/features/super-admin/platform-control/rate-limits/utilization-bar'
import { platformCrumbs } from '@/features/super-admin/platform-control/shared/crumbs'
import { formatAgo, formatNumber, formatPercent } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { rateLimitEventsFor, routingEventsFor } from '@/mocks/platform-control/by-crm'
import {
  ecosystemModuleCounts,
  moduleTotal,
  type EcosystemModuleCount,
} from '@/mocks/platform-control/ecosystem-modules'
import { useAppSelector } from '@/redux/hooks'
import { selectRoutingRules } from '@/redux/platform-control/call-routing-slice'
import { selectPlatformTeams, selectPlatformUsers } from '@/redux/platform-control/directory-slice'
import { selectLoginAsSessions } from '@/redux/platform-control/login-as-slice'
import { selectRateLimitPolicies } from '@/redux/platform-control/rate-limits-slice'

const MODULE_ICONS: Record<EcosystemModuleCount['id'], LucideIcon> = {
  'add-ons': PuzzleIcon,
  'optional-modules': BlocksIcon,
  'team-admins': UserRoundCogIcon,
  'white-label-admins': PaletteIcon,
}

const RANGE_OPTIONS = OVERVIEW_RANGES.map((days) => ({ value: String(days), label: `Last ${days} days` }))

interface QuickLink {
  slug: string
  title: string
  description: string
  icon: LucideIcon
}

const QUICK_LINKS: QuickLink[] = [
  {
    slug: 'users',
    title: 'Users and Team Management',
    description: 'Accounts and teams across the platform.',
    icon: UsersIcon,
  },
  {
    slug: 'roles',
    title: 'Global Role and Permissions',
    description: 'Platform rules, roles and the permission matrix.',
    icon: ShieldCheckIcon,
  },
  {
    slug: 'rate-limits',
    title: 'Rate Limits',
    description: 'How many requests each part accepts.',
    icon: GaugeIcon,
  },
  {
    slug: 'impersonation',
    title: 'Login As Sessions',
    description: 'A record of administrator Login As sessions.',
    icon: UserCogIcon,
  },
  {
    slug: 'call-routing',
    title: 'Call Routing',
    description: 'Where inbound calls go, in priority order.',
    icon: PhoneForwardedIcon,
  },
]

/**
 * The platform overview. One page for both CRMs: the numbers, charts and lists are the selected CRM's,
 * worked out from the same sample data as the other five pages, so a change made there shows up here.
 */
export function OverviewPage({ crm }: { crm: CrmModule }) {
  const [range, setRange] = useState<OverviewRange>(30)
  const users = useAppSelector(selectPlatformUsers)
  const teams = useAppSelector(selectPlatformTeams)
  const policies = useAppSelector((state) => selectRateLimitPolicies(state, crm))
  const loginAsSessions = useAppSelector((state) => selectLoginAsSessions(state, crm))
  const routingRules = useAppSelector((state) => selectRoutingRules(state, crm))

  const data = useMemo(
    () =>
      computeOverview({
        crm,
        rangeDays: range,
        users,
        teams,
        policies,
        rateLimitEvents: rateLimitEventsFor(crm),
        loginAsSessions,
        routingRules,
        routingEvents: routingEventsFor(crm),
      }),
    [crm, range, users, teams, policies, loginAsSessions, routingRules],
  )
  const crmLabel = crmOption(crm).label
  const outcomeTotal = data.routing.outcomes.reduce((sum, item) => sum + item.count, 0)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Overview"
        description={`A snapshot of the platform for the ${crmLabel}: its users and teams, sign-ins, limits, call routing and recent activity.`}
        crumbs={platformCrumbs(crm, 'Overview')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <FilterSelect
            label="Date range"
            value={String(range)}
            onValueChange={(value) => setRange(Number(value) as OverviewRange)}
            options={RANGE_OPTIONS}
          />
        }
      />

      <StatGrid>
        <StatCard
          label="Users"
          value={data.users.total}
          hint={`${data.users.active} active, ${data.users.inactive} inactive`}
          icon={UsersIcon}
        />
        <StatCard
          label="Teams"
          value={data.teams.total}
          hint={`${data.teams.active} active, ${data.teams.members} people`}
          icon={UsersRoundIcon}
        />
        <StatCard
          label="Sign-ins"
          value={data.logins.total}
          hint={`Last ${range} days, ${data.logins.activeNow} active now`}
          icon={KeyRoundIcon}
        />
        <StatCard
          label="Login As sessions"
          value={data.loginAs.active}
          hint={`Active now, ${data.loginAs.attention} need attention`}
          icon={UserCogIcon}
        />
        <StatCard
          label="Invited accounts"
          value={data.users.invited}
          hint="Have not accepted yet"
          icon={UsersIcon}
        />
        <StatCard
          label="Ended early"
          value={data.logins.endedEarly}
          hint={`Expired or forced out, last ${range} days`}
          icon={ActivityIcon}
        />
        <StatCard
          label="Rate-limit utilization"
          value={formatPercent(data.rateLimits.averageUtilization)}
          hint={`${data.rateLimits.violations24h} violations in 24 hours`}
          icon={GaugeIcon}
        />
        <StatCard
          label="Routing rules"
          value={data.routing.activeRules}
          hint={`${data.routing.totalRules} in all, ${data.routing.routed24h} calls in 24 hours`}
          icon={PhoneForwardedIcon}
        />
        {ecosystemModuleCounts.map((item) => (
          <StatCard
            key={item.id}
            label={item.label}
            value={`${item.active}/${moduleTotal(item)}`}
            hint={
              <span className="flex flex-wrap gap-x-3 gap-y-1">
                <StatusBadge tone="success">{item.active} active</StatusBadge>
                <StatusBadge tone="neutral">{item.inactive} inactive</StatusBadge>
              </span>
            }
            icon={MODULE_ICONS[item.id]}
          />
        ))}
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <LoginsChart series={data.logins.series} rangeDays={range} />
        <RolesChart byRole={data.users.byRole} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rate-limit utilization</CardTitle>
            <CardDescription>
              {formatNumber(data.rateLimits.requests24h)} requests in the last 24 hours across{' '}
              {data.rateLimits.activePolicies} active policies.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.rateLimits.topPolicies.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">No active policies.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.rateLimits.topPolicies.map((policy) => (
                  <li key={policy.id} className="flex flex-col gap-1">
                    <span className="text-sm">{policy.name}</span>
                    <UtilizationBar pct={policy.utilization} label={`${policy.name} utilization`} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Call routing</CardTitle>
            <CardDescription>
              {data.routing.activeRules} of {data.routing.totalRules} rules active, sending calls to{' '}
              {data.routing.destinations} destinations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {outcomeTotal === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">No calls have been routed yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.routing.outcomes.map((item) => (
                  <li key={item.outcome} className="flex flex-col gap-1">
                    <span className="flex justify-between text-sm">
                      <span>{OUTCOME_LABEL[item.outcome]}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {item.count} ({formatPercent((item.count / outcomeTotal) * 100)})
                      </span>
                    </span>
                    <div className="bg-muted h-2 overflow-hidden rounded-full" aria-hidden>
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${(item.count / outcomeTotal) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent platform activity</CardTitle>
            <CardDescription>The latest recorded actions for this CRM and the platform.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.activity.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Nothing was recorded in the last {range} days.
              </p>
            ) : (
              <ul className="flex flex-col divide-y">
                {data.activity.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <span className="flex min-w-0 flex-col">
                      <span>{item.title}</span>
                      <span className="text-muted-foreground text-xs">
                        {item.actor} · {item.place}
                      </span>
                    </span>
                    <span className="text-muted-foreground shrink-0 text-xs">{formatAgo(item.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent sign-ins</CardTitle>
            <CardDescription>The latest sessions of users who can work in this CRM.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.logins.recent.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Nobody signed in during the last {range} days.
              </p>
            ) : (
              <ul className="flex flex-col divide-y">
                {data.logins.recent.map((login) => (
                  <li key={login.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <span className="flex min-w-0 flex-col">
                      <span>{login.user}</span>
                      <span className="text-muted-foreground text-xs">
                        {login.place} · {login.device}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge tone={login.status === 'Active' ? 'success' : 'neutral'}>
                        {login.status}
                      </StatusBadge>
                      <span className="text-muted-foreground text-xs">{formatAgo(login.at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="quick-links">
        <h2 id="quick-links" className="text-xl">
          Manage
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {QUICK_LINKS.map((link) => (
            <li key={link.slug}>
              <Link
                href={crmPath(crm, `/super-admin/${link.slug}`)}
                className="bg-card hover:bg-muted/50 focus-visible:ring-ring/50 group flex h-full flex-col gap-3 rounded-xl border p-4 transition-colors outline-none focus-visible:ring-3"
              >
                <span aria-hidden className="bg-muted text-primary grid size-9 place-items-center rounded-lg">
                  <link.icon className="size-5" />
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-sm font-medium">{link.title}</span>
                  <span className="text-muted-foreground text-xs">{link.description}</span>
                </span>
                <ArrowRightIcon
                  aria-hidden
                  className="text-muted-foreground group-hover:text-primary size-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
