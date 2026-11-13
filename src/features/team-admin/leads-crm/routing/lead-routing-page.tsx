'use client'

import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  GaugeIcon,
  InboxIcon,
  PencilIcon,
  PlusIcon,
  RouteIcon,
  ShuffleIcon,
  UserRoundXIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { notify } from '@/components/admin/notify'
import { formatMinutes } from '@/features/team-admin/dashboard/dashboard-data'
import { leadsCrumbs } from '@/features/team-admin/leads-crm/leads/leads-page'
import {
  METHOD_HELP,
  METHOD_LABEL,
  OPEN_LEAD_STATUSES,
  describeConditions,
  rulePerformance,
} from '@/features/team-admin/leads-crm/leads-data'
import { ruleHref } from '@/features/team-admin/leads-crm/routing/rule-href'
import { RuleFormDialog } from '@/features/team-admin/leads-crm/routing/rule-form-dialog'
import { ROUTING_METHODS, type RoutingRule } from '@/features/team-admin/leads-crm/types'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { useAppDispatch } from '@/redux/hooks'
import { rulePriorityMoved, ruleToggled } from '@/redux/team-admin/leads-slice'

/** Who gets which lead: the routing rules in the order they are tried, and how each has done. */
export function LeadRoutingPage() {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  return <RoutingView scope={scope} />
}

function RoutingView({ scope }: { scope: TenantLeads }) {
  const dispatch = useAppDispatch()
  const { people, rules } = scope
  const [form, setForm] = useState<{ rule: RoutingRule | null } | null>(null)
  const canCreate = people.can('lead_routing_rule:create')
  const canUpdate = people.can('lead_routing_rule:update')
  const nameOf = (id: string) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Unknown user'
  }

  const performance = useMemo(
    () => new Map(rules.map((r) => [r.id, rulePerformance(r.id, scope.assignments, scope.leads)])),
    [rules, scope.assignments, scope.leads],
  )
  const routed = [...performance.values()].reduce((sum, p) => sum + p.assigned, 0)
  const responses = rules.flatMap((r) => {
    const p = performance.get(r.id)
    return p && p.avgResponseMinutes != null && p.assigned > 0
      ? Array(p.assigned).fill(p.avgResponseMinutes)
      : []
  })
  const avg =
    responses.length === 0 ? null : responses.reduce((a: number, b: number) => a + b, 0) / responses.length
  const waiting = scope.leads.filter(
    (l) => l.primaryAgentUserId === null && OPEN_LEAD_STATUSES.has(l.status),
  ).length
  const active = rules.filter((r) => r.isActive).length
  const teamName = (id: string | null) =>
    id ? (people.teams.find((t) => t.id === id)?.name ?? 'A team') : 'Whole organization'

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Lead Routing"
        description={`How new ${crmOption(people.crm).label} leads find their owner: the rules in the order they are tried, and how each performs.`}
        crumbs={leadsCrumbs(scope, 'Lead Routing')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setForm({ rule: null })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add rule
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Active rules" value={active} hint={`${rules.length} in all`} icon={ShuffleIcon} />
        <StatCard
          label="Leads routed by rules"
          value={routed}
          hint="Handed to an owner by a rule"
          icon={RouteIcon}
        />
        <StatCard
          label="Avg first response"
          value={avg == null ? 'No data' : formatMinutes(avg)}
          hint="On leads a rule routed"
          icon={GaugeIcon}
        />
        <StatCard
          label="Waiting for an owner"
          value={waiting}
          hint={waiting === 0 ? 'Every open lead has an owner' : 'Open leads with nobody yet'}
          icon={UserRoundXIcon}
          valueClassName={waiting > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Routing rules</CardTitle>
          <CardDescription>
            The first active rule that fits a lead decides its owner. Move a rule up to try it earlier.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rules.length === 0 ? (
            <EmptyResults
              icon={InboxIcon}
              title="No routing rules yet"
              description="Without a rule, new leads wait for someone to assign them."
              action={
                canCreate ? (
                  <Button size="sm" onClick={() => setForm({ rule: null })}>
                    <PlusIcon data-icon="inline-start" aria-hidden />
                    Add rule
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ol className="flex flex-col gap-3" aria-label="Routing rules in order">
              {rules.map((rule, index) => {
                const perf = performance.get(rule.id)
                return (
                  <li
                    key={rule.id}
                    className="bg-card flex flex-col gap-3 rounded-xl border p-4 shadow-xs"
                    data-active={rule.isActive}
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <span
                        aria-hidden
                        className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg text-sm font-semibold tabular-nums"
                      >
                        {index + 1}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base">
                            <Link
                              href={ruleHref(people.crm, rule.id)}
                              className="hover:text-primary underline-offset-4 hover:underline"
                            >
                              {rule.name}
                            </Link>
                          </h3>
                          <Badge variant="outline">{METHOD_LABEL[rule.method]}</Badge>
                          {!rule.isActive && <StatusBadge tone="neutral">Off</StatusBadge>}
                        </div>
                        <p className="text-muted-foreground text-sm">{METHOD_HELP[rule.method]}</p>
                        <p className="text-sm">
                          <span className="text-muted-foreground">For </span>
                          {teamName(rule.teamId)}
                          <span className="text-muted-foreground"> · When </span>
                          {describeConditions(rule)}
                        </p>
                        <ul className="flex flex-wrap gap-1.5" aria-label={`People on ${rule.name}`}>
                          {rule.memberUserIds.length === 0 && (
                            <li className="text-muted-foreground text-xs">No one is set to receive leads.</li>
                          )}
                          {rule.memberUserIds.map((id) => (
                            <li key={id}>
                              <Badge variant="secondary">{nameOf(id)}</Badge>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex items-center gap-1">
                        <Link
                          href={ruleHref(people.crm, rule.id)}
                          aria-label={`Open details of ${rule.name}`}
                          className={buttonVariants({ variant: 'outline', size: 'sm' })}
                        >
                          Details
                          <ArrowRightIcon data-icon="inline-end" aria-hidden />
                        </Link>
                      </div>
                      {canUpdate && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${rule.name} up`}
                            disabled={index === 0}
                            onClick={() => dispatch(rulePriorityMoved({ id: rule.id, direction: 'up' }))}
                          >
                            <ArrowUpIcon aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${rule.name} down`}
                            disabled={index === rules.length - 1}
                            onClick={() => dispatch(rulePriorityMoved({ id: rule.id, direction: 'down' }))}
                          >
                            <ArrowDownIcon aria-hidden />
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setForm({ rule })}>
                            <PencilIcon data-icon="inline-start" aria-hidden />
                            Edit
                          </Button>
                          <Switch
                            aria-label={`${rule.name} is on`}
                            checked={rule.isActive}
                            onCheckedChange={() => {
                              dispatch(ruleToggled(rule.id))
                              notify.success(
                                rule.isActive ? 'Rule turned off' : 'Rule turned on',
                                `${rule.name} in this session only.`,
                              )
                            }}
                          />
                        </div>
                      )}
                    </div>
                    <dl className="grid grid-cols-3 gap-3 border-t pt-3 text-sm">
                      <div>
                        <dt className="text-muted-foreground text-xs">Leads routed</dt>
                        <dd className="font-semibold tabular-nums">{perf?.assigned ?? 0}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground text-xs">Converted</dt>
                        <dd className="font-semibold tabular-nums">
                          {perf?.conversionPct == null ? '—' : `${perf.conversionPct}%`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground text-xs">Avg first response</dt>
                        <dd className="font-semibold tabular-nums">
                          {perf?.avgResponseMinutes == null ? '—' : formatMinutes(perf.avgResponseMinutes)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                )
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Routing methods</CardTitle>
          <CardDescription>The four ways leads can be shared out, and the rules using each.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 sm:grid-cols-2">
            {ROUTING_METHODS.filter((m) => m !== 'PARTNER_FIXED').map((m) => {
              const count = rules.filter((r) => r.method === m && r.isActive).length
              return (
                <li key={m} className="flex flex-col gap-1 rounded-xl border p-3">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{METHOD_LABEL[m]}</span>
                    <Badge variant={count > 0 ? 'secondary' : 'outline'}>{count} active</Badge>
                  </span>
                  <span className="text-muted-foreground text-sm">{METHOD_HELP[m]}</span>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      <RuleFormDialog
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
        scope={scope}
        rule={form?.rule ?? null}
      />
    </div>
  )
}
