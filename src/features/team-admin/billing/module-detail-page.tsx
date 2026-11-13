'use client'

import {
  ArrowLeftIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  FileSearchIcon,
  GaugeIcon,
  LayersIcon,
  MinusIcon,
  PackageIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { planPageHref } from '@/features/team-admin/billing/billing-hrefs'
import {
  CHANGE_KIND_LABEL,
  MODULE_STATUS_LABEL,
  MODULE_STATUS_TONE,
  groupModules,
  money,
  type ModuleGroup,
} from '@/features/team-admin/billing/billing-model'
import { guideOf } from '@/features/team-admin/billing/module-functions'
import { KIND_LABEL } from '@/features/team-admin/billing/modules-tab'
import { RequestDialog } from '@/features/team-admin/billing/request-dialog'
import { planName, useChangeRequests, type Ask } from '@/features/team-admin/billing/use-change-requests'
import {
  useTenantBilling,
  type ModuleRow,
  type TenantBilling,
} from '@/features/team-admin/billing/use-tenant-billing'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { Kpi } from '@/features/team-admin/outreach/detail-ui'
import type { CrmModule } from '@/lib/crm-module'
import type { SubscriptionPlan } from '@/mocks/modules/tenant-management'

const TABS = [
  { value: 'functions', label: 'Functionality' },
  { value: 'plans', label: 'Plans' },
  { value: 'requests', label: 'Requests' },
] as const

const capText = (cap: { unit: string; value: number } | null) =>
  cap ? `${cap.value.toLocaleString('en-US')} ${cap.unit.replace(/_/g, ' ').toLowerCase()}` : null

function Crumbs({ crm, last }: { crm: CrmModule; last: string }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/dashboard')} />}>
            Team Admin
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Wallet &amp; Billing</BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={planPageHref(crm, 'modules')} />}>
            Plan, Seats &amp; Modules
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{last}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

/**
 * One module's own page, `/team-admin/<crm>/plan-seats-modules/modules/<id>`: what the module does (every function), where
 * it shows in the app, what it means for this organization's plan (included or not, price, cap), which plans include it,
 * and the requests made for it. A Team Admin who may update billing can ask for the module, or for its removal, from here.
 */
export function ModuleDetailPage({ moduleId }: { moduleId: string }) {
  const billing = useTenantBilling()
  if (!billing) return <ComingSoonSkeleton />
  const row = billing.moduleRows.find((m) => m.id === moduleId)
  if (!row) {
    const crm = billing.people.crm
    return (
      <div className="flex w-full flex-col gap-6" data-crm={crm}>
        <EmptyResults
          icon={FileSearchIcon}
          title="Module not found"
          description="This organization has no module with this address."
          action={
            <Link
              href={planPageHref(crm, 'modules')}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Back to modules
            </Link>
          }
        />
      </div>
    )
  }
  return <ModuleView billing={billing} module={row} />
}

function ModuleView({ billing, module: m }: { billing: TenantBilling; module: ModuleRow }) {
  const { people, plan, plans, changes } = billing
  const crm = people.crm
  const canEdit = people.can('billing:update')
  const requests = useChangeRequests(billing)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [tab, setTab] = useState<string>('functions')

  const guide = guideOf(m.id)
  const groups = groupModules(billing.moduleRows, changes)
  const inPlanList = groups.PLAN.some((x) => x.id === m.id)
  const asked = requests.pendingOf('ADDON_ADD', m.id) ?? requests.pendingOf('ADDON_REMOVE', m.id)
  const on = m.status === 'ACTIVE' || m.status === 'TRIAL'
  const optional = m.category === 'ADD_ON' || m.category === 'OPTIONAL'
  const where: ModuleGroup = inPlanList ? 'PLAN' : 'REQUEST'
  const yourStatus = asked
    ? asked.kind === 'ADDON_REMOVE'
      ? 'Removal requested'
      : 'Requested'
    : inPlanList
      ? 'In the plan'
      : 'Not in the plan'
  const history = changes.filter(
    (c) => c.targetId === m.id && (c.kind === 'ADDON_ADD' || c.kind === 'ADDON_REMOVE'),
  )
  const cap = capText(m.usageCap) ?? capText(m.defaultCap)
  const price =
    m.priceMonthly > 0
      ? `${money(m.priceMonthly)} a month`
      : inPlanList
        ? 'Included'
        : 'Confirmed when it is switched on'

  const mainAction = () => {
    if (!canEdit || !optional) return null
    if (asked) {
      return (
        <Button
          variant="outline"
          size="sm"
          onClick={() => requests.withdraw(asked.id, `The request for ${m.name} was withdrawn.`)}
        >
          <XIcon data-icon="inline-start" aria-hidden />
          Withdraw request
        </Button>
      )
    }
    if (on && m.source === 'ADD_ON')
      return (
        <Button variant="outline" size="sm" onClick={() => setAsk({ kind: 'ADDON_REMOVE', module: m })}>
          <MinusIcon data-icon="inline-start" aria-hidden />
          Request removal
        </Button>
      )
    if (!inPlanList)
      return (
        <Button size="sm" onClick={() => setAsk({ kind: 'ADDON_ADD', module: m })}>
          <PlusIcon data-icon="inline-start" aria-hidden />
          Request this module
        </Button>
      )
    return null
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <Crumbs crm={crm} last={m.name} />

      <Card className="overflow-hidden py-0" data-slot="module-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <PackageIcon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{m.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={asked ? 'warning' : inPlanList ? 'success' : 'neutral'}>
                  {yourStatus}
                </StatusBadge>
                <Badge variant="outline">{KIND_LABEL[m.category] ?? m.category}</Badge>
                {inPlanList && (
                  <Badge variant="secondary">{m.source === 'ADD_ON' ? 'Add-on' : 'From the plan'}</Badge>
                )}
              </div>
              <p className="text-muted-foreground max-w-prose text-sm">{m.description}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={planPageHref(crm, 'modules', where)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to modules
            </Link>
            {mainAction()}
          </div>
        </div>
        <div
          role="group"
          aria-label="This module in your plan"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
        >
          <Kpi
            icon={LayersIcon}
            label="Your plan"
            value={plan ? planName(plan) : 'None'}
            note={m.inPlan ? 'Includes this module' : 'Does not include it'}
          />
          <Kpi
            icon={CheckCircle2Icon}
            label="Status for you"
            value={MODULE_STATUS_LABEL[m.status] ?? m.status}
            note={
              m.source === 'ADD_ON'
                ? 'Bought as an add-on'
                : m.source === 'PLAN'
                  ? 'Comes with the plan'
                  : 'Not switched on'
            }
          />
          <Kpi
            icon={BanknoteIcon}
            label="Price"
            value={m.priceMonthly > 0 ? money(m.priceMonthly) : inPlanList ? 'Included' : '-'}
            note={m.priceMonthly > 0 ? 'A month' : undefined}
          />
          <Kpi
            icon={GaugeIcon}
            label="Monthly cap"
            value={cap ?? 'None'}
            note={cap ? (m.usageCap ? 'Set for your organization' : 'Platform default') : 'No cap is set'}
          />
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Module sections" className="max-w-full">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
              {t.value === 'functions' && ` (${guide.functions.length})`}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="functions" className="grid gap-6 lg:grid-cols-3">
          <SectionCard
            id="module-functions"
            title={`What ${m.name} does`}
            description={
              inPlanList
                ? 'Everything this module gives your organization.'
                : 'Everything this module would give your organization once it is switched on.'
            }
            className="lg:col-span-2"
          >
            {guide.functions.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                The documents give no list of functions for this module.
              </p>
            ) : (
              <ul aria-label="Functions of this module" className="grid gap-3 sm:grid-cols-2">
                {guide.functions.map((f) => (
                  <li key={f.name} className="flex items-start gap-3 rounded-lg border p-3">
                    <CheckCircle2Icon aria-hidden className="text-success mt-0.5 size-4 shrink-0" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-medium">{f.name}</span>
                      <span className="text-muted-foreground text-xs">{f.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            id="module-where"
            title="Where it shows in the app"
            description={
              inPlanList ? 'The pages that use this module.' : 'The pages that open once the module is on.'
            }
          >
            {guide.pages.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                This module has no page of its own in the Team Admin yet.
              </p>
            ) : (
              <ul aria-label="Pages of this module" className="flex flex-col gap-2">
                {guide.pages.map((p) => (
                  <li key={p.href}>
                    {inPlanList ? (
                      <Link
                        href={crmPath(crm, p.href)}
                        className="text-primary text-sm font-medium underline-offset-4 hover:underline"
                      >
                        {p.label}
                      </Link>
                    ) : (
                      <span className="text-sm font-medium">{p.label}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            id="module-for-plan"
            title="For your plan"
            description="What this module means for the plan you have now."
            className="lg:col-span-3"
          >
            <FieldGrid
              className="xl:grid-cols-4"
              items={[
                { label: 'Your plan', value: plan ? planName(plan) : 'None' },
                { label: 'Included in your plan', value: m.inPlan ? 'Yes' : 'No' },
                {
                  label: 'Status for you',
                  value: (
                    <StatusBadge tone={MODULE_STATUS_TONE[m.status] ?? 'neutral'}>
                      {MODULE_STATUS_LABEL[m.status] ?? m.status}
                    </StatusBadge>
                  ),
                },
                {
                  label: 'Comes from',
                  value:
                    m.source === 'ADD_ON'
                      ? 'An add-on'
                      : m.source === 'PLAN'
                        ? 'The plan'
                        : 'Not switched on',
                },
                { label: 'Price', value: price },
                {
                  label: 'Monthly cap',
                  value: cap ? `${cap}${m.usageCap ? '' : ' (platform default)'}` : 'No cap',
                },
                { label: 'Kind', value: KIND_LABEL[m.category] ?? m.category },
                {
                  label: 'Platform status',
                  value: MODULE_STATUS_LABEL[m.platformStatus] ?? m.platformStatus,
                },
                { label: 'Documented in', value: m.reference },
              ]}
            />
            {m.note && <p className="text-muted-foreground text-sm">{m.note}</p>}
          </SectionCard>
        </TabsContent>

        <TabsContent value="plans">
          <SectionCard
            id="module-plans"
            title="Plans and this module"
            description="Which of the plans offered to your organization include it."
          >
            <MiniTable<SubscriptionPlan>
              caption="Plans and this module"
              rows={plans.filter((p) => p.status === 'ACTIVE' || p.id === plan?.id)}
              getKey={(p) => p.id}
              empty="No plan is offered."
              columns={[
                {
                  header: 'Plan',
                  cell: (p) => (
                    <span className="flex items-center gap-2 font-medium">
                      {planName(p)}
                      {p.id === plan?.id && <StatusBadge tone="success">Current plan</StatusBadge>}
                    </span>
                  ),
                },
                {
                  header: 'This module',
                  cell: (p) =>
                    p.includedModuleIds.includes(m.id) ? (
                      <StatusBadge tone="success">Included</StatusBadge>
                    ) : optional ? (
                      <span className="text-muted-foreground">Not included, can be added</span>
                    ) : (
                      <span className="text-muted-foreground">Not included</span>
                    ),
                },
                {
                  header: 'Modules in the plan',
                  cell: (p) => p.includedModuleIds.length,
                  className: 'tabular-nums',
                },
                { header: 'Monthly', cell: (p) => money(p.priceMonthly), className: 'tabular-nums' },
              ]}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="requests">
          <SectionCard
            id="module-requests"
            title="Requests for this module"
            description="What was asked for this module and whether it is still waiting."
          >
            <MiniTable
              caption="Requests for this module"
              rows={history}
              getKey={(c) => c.id}
              empty="No request has been made for this module."
              columns={[
                {
                  header: 'Request',
                  cell: (c) => <span className="font-medium">{CHANGE_KIND_LABEL[c.kind]}</span>,
                },
                { header: 'Note', cell: (c) => c.note ?? '-', className: 'text-muted-foreground' },
                { header: 'By', cell: (c) => billing.nameOf(c.requestedByUserId) },
                {
                  header: 'Asked',
                  cell: (c) => formatDateTime(c.requestedAt),
                  className: 'whitespace-nowrap',
                },
                {
                  header: 'Status',
                  cell: (c) => (
                    <StatusBadge tone={c.status === 'PENDING' ? 'warning' : 'neutral'}>
                      {c.status === 'PENDING' ? 'Waiting' : 'Withdrawn'}
                    </StatusBadge>
                  ),
                },
              ]}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>

      <RequestDialog
        ask={ask}
        blockers={[]}
        billing={billing}
        onClose={() => setAsk(null)}
        onConfirm={(a, note) => {
          if (requests.request(a, note)) setAsk(null)
        }}
      />
    </div>
  )
}
