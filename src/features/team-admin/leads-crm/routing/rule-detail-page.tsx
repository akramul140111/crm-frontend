'use client'

import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CalendarClockIcon,
  GaugeIcon,
  InboxIcon,
  PencilIcon,
  RouteIcon,
  TrendingUpIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, initials } from '@/features/super-admin/platform-control/shared/format'
import { formatMinutes } from '@/features/team-admin/dashboard/dashboard-data'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { LeadStatusBadge } from '@/features/team-admin/leads-crm/leads/leads-ui'
import {
  METHOD_HELP,
  METHOD_LABEL,
  OPEN_LEAD_STATUSES,
  rulePerformance,
} from '@/features/team-admin/leads-crm/leads-data'
import {
  conditionItems,
  memberLoads,
  placeOf,
  routedLeads,
} from '@/features/team-admin/leads-crm/routing/rule-detail-data'
import { ruleHref } from '@/features/team-admin/leads-crm/routing/rule-href'
import { RuleFormDialog } from '@/features/team-admin/leads-crm/routing/rule-form-dialog'
import type { RoutingRule } from '@/features/team-admin/leads-crm/types'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { fullName } from '@/features/team-admin/people/people-data'
import { useAppDispatch } from '@/redux/hooks'
import { rulePriorityMoved, ruleToggled } from '@/redux/team-admin/leads-slice'

const RECENT = 10

function Kpi({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof RouteIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="rule-kpi">
      <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
        <p className="text-xl leading-tight font-semibold tabular-nums">{value}</p>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
    </div>
  )
}

/**
 * One routing rule's own page, `/team-admin/<crm>/lead-routing/<id>`, for both CRMs: what the rule does and when it is
 * used, who gets its leads, the leads it routed and how they went, and where it stands in the order the rules are tried.
 * A person with permission to update rules can turn it on or off, move it in the order and edit it. A rule of another
 * organization or CRM, or one that does not exist, is "not found".
 */
export function RuleDetailPage({ ruleId }: { ruleId: string }) {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  const rule = scope.rules.find((r) => r.id === ruleId)
  if (!rule) return <RuleNotFound scope={scope} />
  return <RuleDetailView scope={scope} rule={rule} />
}

function RuleNotFound({ scope }: { scope: TenantLeads }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.people.crm}>
      <EmptyResults
        icon={InboxIcon}
        title="Routing rule not found"
        description="This rule does not exist, or does not belong to your organization or this CRM."
        action={
          <Link
            href={crmPath(scope.people.crm, '/team-admin/lead-routing')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Lead Routing
          </Link>
        }
      />
    </div>
  )
}

function RuleDetailView({ scope, rule }: { scope: TenantLeads; rule: RoutingRule }) {
  const dispatch = useAppDispatch()
  const { people, rules } = scope
  const [editing, setEditing] = useState(false)
  const canUpdate = people.can('lead_routing_rule:update')
  const nameOf = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Unknown user'
  }
  const teamName = rule.teamId
    ? (people.teams.find((t) => t.id === rule.teamId)?.name ?? 'A team')
    : 'Whole organization'
  const place = placeOf(rule.id, rules)

  const perf = useMemo(
    () => rulePerformance(rule.id, scope.assignments, scope.leads),
    [rule.id, scope.assignments, scope.leads],
  )
  const routed = useMemo(
    () => routedLeads(rule.id, scope.assignments, scope.allLeads),
    [rule.id, scope.assignments, scope.allLeads],
  )
  const loads = useMemo(() => memberLoads(rule, routed, scope.leads), [rule, routed, scope.leads])
  const stillOpen = routed.filter((r) => OPEN_LEAD_STATUSES.has(r.status)).length
  const sourceName = (id: string) => scope.sources.find((s) => s.id === id)?.name ?? 'Unknown source'

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Leads &amp; CRM</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/lead-routing')} />}>
              Lead Routing
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{rule.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="rule-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <RouteIcon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{rule.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{METHOD_LABEL[rule.method]}</Badge>
                <StatusBadge tone={rule.isActive ? 'success' : 'neutral'}>
                  {rule.isActive ? 'On' : 'Off'}
                </StatusBadge>
                {place && (
                  <Badge variant="secondary">
                    Tried {place.position === 1 ? 'first' : `number ${place.position}`} of {place.total}
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground text-sm">
                {teamName} · Created by {nameOf(rule.createdByUserId)} on {formatDate(rule.createdAt)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={crmPath(people.crm, '/team-admin/lead-routing')}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to Lead Routing
            </Link>
            {canUpdate && (
              <>
                <Button size="sm" onClick={() => setEditing(true)}>
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  Edit rule
                </Button>
                <label className="flex items-center gap-2 text-sm font-medium">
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
                  {rule.isActive ? 'On' : 'Off'}
                </label>
              </>
            )}
          </div>
        </div>
        <div
          role="group"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
          aria-label="How the rule has done"
        >
          <Kpi
            icon={RouteIcon}
            label="Leads routed"
            value={perf.assigned}
            note="Given an owner by this rule"
          />
          <Kpi
            icon={TrendingUpIcon}
            label="Converted"
            value={perf.conversionPct == null ? '—' : `${perf.conversionPct}%`}
            note={`${perf.converted} of ${routed.length} leads`}
          />
          <Kpi
            icon={GaugeIcon}
            label="Avg first response"
            value={perf.avgResponseMinutes == null ? '—' : formatMinutes(perf.avgResponseMinutes)}
          />
          <Kpi icon={UsersIcon} label="Still open" value={stillOpen} note="Routed leads not yet closed out" />
          <Kpi
            icon={CalendarClockIcon}
            label="Last routed"
            value={routed[0] ? formatDate(routed[0].assignedAt) : 'Never'}
          />
        </div>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <SectionCard id="rule-how" title="How this rule works" description={METHOD_HELP[rule.method]}>
            <FieldGrid
              items={[
                { label: 'Method', value: METHOD_LABEL[rule.method] },
                ...conditionItems(rule, teamName),
                {
                  label: 'Status',
                  value: rule.isActive ? 'On: it is tried for new leads' : 'Off: it is skipped',
                },
                { label: 'Created', value: formatDate(rule.createdAt) },
              ]}
            />
            <p className="text-muted-foreground text-sm">
              The first active rule that fits a lead decides its owner, so a rule higher in the order is tried
              before this one.
            </p>
          </SectionCard>

          <SectionCard
            id="rule-leads"
            title="Leads routed by this rule"
            description={
              routed.length > RECENT
                ? `The newest ${RECENT} of ${routed.length}.`
                : 'Every lead this rule has given an owner, newest first.'
            }
          >
            <MiniTable
              caption="Routed leads"
              rows={routed.slice(0, RECENT)}
              getKey={(r) => r.assignmentId}
              empty="This rule has not routed any lead yet."
              columns={[
                {
                  header: 'Lead',
                  cell: (r) => (
                    <Link
                      href={leadHref(people.crm, r.leadId)}
                      className="text-primary font-medium underline-offset-4 hover:underline"
                    >
                      {r.leadName}
                    </Link>
                  ),
                },
                { header: 'Given to', cell: (r) => nameOf(r.toUserId) },
                { header: 'Source', cell: (r) => sourceName(r.sourceId) },
                { header: 'Status', cell: (r) => <LeadStatusBadge status={r.status} /> },
                { header: 'Routed', cell: (r) => formatDate(r.assignedAt) },
                {
                  header: 'First response',
                  cell: (r) => (r.firstResponseMinutes == null ? '—' : formatMinutes(r.firstResponseMinutes)),
                  className: 'tabular-nums',
                },
              ]}
            />
          </SectionCard>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <SectionCard
            id="rule-people"
            title="Who gets leads"
            description={`${loads.length} ${loads.length === 1 ? 'person' : 'people'} on this rule`}
          >
            {loads.length === 0 ? (
              <p className="text-muted-foreground text-sm">No one is set to receive leads.</p>
            ) : (
              <ul className="flex flex-col gap-3" aria-label="People on this rule">
                {loads.map((m) => (
                  <li key={m.userId} className="flex items-center gap-3">
                    <Avatar>
                      <AvatarFallback className="bg-secondary text-secondary-foreground text-xs font-semibold">
                        {initials(nameOf(m.userId))}
                      </AvatarFallback>
                    </Avatar>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{nameOf(m.userId)}</span>
                      <span className="text-muted-foreground text-xs">
                        {m.routed} routed by this rule · {m.open} open now
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            id="rule-order"
            title="Order of the rules"
            description="Rules are tried from the top."
            action={
              canUpdate && place ? (
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${rule.name} up`}
                    disabled={place.position === 1}
                    onClick={() => dispatch(rulePriorityMoved({ id: rule.id, direction: 'up' }))}
                  >
                    <ArrowUpIcon aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${rule.name} down`}
                    disabled={place.position === place.total}
                    onClick={() => dispatch(rulePriorityMoved({ id: rule.id, direction: 'down' }))}
                  >
                    <ArrowDownIcon aria-hidden />
                  </Button>
                </span>
              ) : undefined
            }
          >
            <ol className="flex flex-col gap-1" aria-label="Routing order">
              {rules.map((r, i) => (
                <li key={r.id}>
                  {r.id === rule.id ? (
                    <span
                      aria-current="page"
                      className="bg-primary/10 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold"
                    >
                      <span className="text-primary tabular-nums">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    </span>
                  ) : (
                    <Link
                      href={ruleHref(people.crm, r.id)}
                      className="hover:bg-muted flex items-center gap-3 rounded-lg px-3 py-2 text-sm"
                    >
                      <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      {!r.isActive && <StatusBadge tone="neutral">Off</StatusBadge>}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>
      </div>

      <RuleFormDialog open={editing} onOpenChange={setEditing} scope={scope} rule={rule} />
    </div>
  )
}
