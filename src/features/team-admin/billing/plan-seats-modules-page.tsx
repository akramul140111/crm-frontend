'use client'

import { PackageIcon, PlusIcon, UsersIcon, XIcon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { moduleHref, type PlanTab } from '@/features/team-admin/billing/billing-hrefs'
import { billingCrumbs } from '@/features/team-admin/billing/billing-ui'
import {
  CHANGE_KIND_LABEL,
  CREDIT_LABEL,
  CYCLE_LABEL,
  MODULE_GROUP_ORDER,
  annualSaving,
  creditAmount,
  largestPool,
  money,
  moneyShort,
  planChangeBlockers,
  type ModuleGroup,
} from '@/features/team-admin/billing/billing-model'
import { ModulesTab } from '@/features/team-admin/billing/modules-tab'
import { PlanDetailsDialog } from '@/features/team-admin/billing/plan-details-dialog'
import { RequestDialog } from '@/features/team-admin/billing/request-dialog'
import { SeatRequestDialog } from '@/features/team-admin/billing/seat-request-dialog'
import {
  LICENSE_LABEL,
  planName,
  useChangeRequests,
  type Ask,
  type License,
} from '@/features/team-admin/billing/use-change-requests'
import { useTenantBilling, type TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { ChangeRequest } from '@/redux/team-admin/billing-slice'
import type { SubscriptionPlan } from '@/mocks/modules/tenant-management'

const TABS: readonly PlanTab[] = ['plan', 'seats', 'modules', 'requests']

/**
 * The plan, the seats and the modules of the account (documentation 1.2 Tier C seat re-allocation, 1.3 module manager and
 * 1.5 add-on pricing). The plan, the seats and the modules are switched by the platform or the partner, so a Team Admin
 * reads about each one (a plan's details, a module's own page), asks for a change, and can withdraw the request.
 */
export function PlanSeatsModulesPage() {
  const billing = useTenantBilling()
  if (!billing) return <ComingSoonSkeleton />
  return <PlanView billing={billing} />
}

/** What a request in the Requests list is for, in words. */
function requestTarget(c: ChangeRequest, billing: TenantBilling): string {
  if (c.kind === 'PLAN')
    return planName(billing.plans.find((p) => p.id === c.targetId) ?? { name: c.targetId })
  if (c.kind === 'SEATS')
    return `${LICENSE_LABEL[c.targetId] ?? c.targetId}: ${c.quantity ?? 0} extra ${c.quantity === 1 ? 'seat' : 'seats'}`
  return billing.moduleRows.find((m) => m.id === c.targetId)?.name ?? c.targetId
}

function PlanView({ billing }: { billing: TenantBilling }) {
  const { people, sub, plan, plans, moduleRows, changes, seats } = billing
  const canEdit = people.can('billing:update')
  const canSeats = canEdit && people.can('seat:update')
  const requests = useChangeRequests(billing)
  const { pending, pendingFor, pendingOf } = requests
  const params = useSearchParams()
  const askedTab = params.get('tab')
  const askedGroup = params.get('group')?.toUpperCase()
  const [ask, setAsk] = useState<Ask | null>(null)
  const [seatFor, setSeatFor] = useState<License | null>(null)
  const [viewing, setViewing] = useState<SubscriptionPlan | null>(null)
  const initialGroup = MODULE_GROUP_ORDER.find((g) => g === askedGroup) ?? 'PLAN'

  const modulesOn = moduleRows.filter((m) => m.status === 'ACTIVE' || m.status === 'TRIAL').length
  const totalSeats = seats.reduce((n, s) => n + s.purchased, 0)
  const usedSeats = seats.reduce((n, s) => n + s.used, 0)

  const blockersOf = useMemo(
    () => (p: SubscriptionPlan) =>
      planChangeBlockers({
        plan: p,
        tenantVerticals: billing.verticals,
        tenantResellerId: sub?.resellerId ?? null,
        largestSeatPool: largestPool(people.seats),
      }),
    [billing.verticals, sub?.resellerId, people.seats],
  )

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Plan, Seats & Modules"
        description={`What ${people.tenantName} pays for: the plan, the seats bought for each CRM, and the modules and add-ons switched on.`}
        crumbs={billingCrumbs(people, 'Plan, Seats & Modules')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      <StatGrid>
        <StatCard
          label="Plan"
          value={plan ? planName(plan) : 'None'}
          hint={sub ? CYCLE_LABEL[sub.billingCycle] : undefined}
          icon={PackageIcon}
        />
        <StatCard
          label="Seats in use"
          value={`${usedSeats} of ${totalSeats}`}
          hint="Across the CRMs"
          icon={UsersIcon}
        />
        <StatCard
          label="Modules on"
          value={modulesOn}
          hint={`${moduleRows.length} available to the organization`}
          icon={PackageIcon}
        />
        <StatCard
          label="Requests waiting"
          value={pending.length}
          hint="Plan, seat and module changes"
          icon={PackageIcon}
          valueClassName={pending.length > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <Tabs defaultValue={TABS.find((t) => t === askedTab) ?? 'plan'} className="gap-6">
        <TabsList aria-label="Plan views">
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="seats">Seats</TabsTrigger>
          <TabsTrigger value="modules">Modules</TabsTrigger>
          <TabsTrigger value="requests">
            Requests
            <span className="text-muted-foreground ml-1.5 text-xs tabular-nums">{changes.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="plan" className="flex flex-col gap-6">
          {plan && (
            <Card>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {planName(plan)}
                  <Badge variant="secondary">
                    {plan.tier.toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                  </Badge>
                  {plan.isCustomPackage && <Badge variant="outline">Partner package</Badge>}
                </CardTitle>
                <CardDescription>
                  {money(plan.priceMonthly)} a month, or {money(plan.priceAnnual)} a year (saves{' '}
                  {annualSaving(plan)}%).
                  {sub ? ` You pay ${CYCLE_LABEL[sub.billingCycle].toLowerCase()}.` : ''}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-3">
                <div>
                  <h3 className="mb-2 text-sm font-medium">Seats</h3>
                  <p className="text-muted-foreground text-sm">
                    {plan.includedSeats} included, up to {plan.maxUsers} users. An extra seat costs{' '}
                    {money(plan.pricePerExtraSeatMonthly)} a month.
                  </p>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-medium">Credit every period</h3>
                  <ul className="text-muted-foreground text-sm">
                    {Object.entries(plan.includedAllocations).map(([type, n]) => (
                      <li key={type}>
                        {creditAmount(type, n as number)} {CREDIT_LABEL[type]?.toLowerCase() ?? type}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-medium">Limits</h3>
                  <p className="text-muted-foreground text-sm">
                    {plan.apiRateLimitPerMinute} API calls a minute.
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {plan.includedModuleIds.length} modules included.
                  </p>
                </div>
                <div className="md:col-span-3">
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`View details of ${planName(plan)}`}
                    onClick={() => setViewing(plan)}
                  >
                    View details
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Compare plans</CardTitle>
              <CardDescription>
                The plans offered to this organization. Open a plan&apos;s details to read everything it
                gives, then ask for it. A change is confirmed by the platform
                {billing.resellerName ? ` or ${billing.resellerName}` : ''}; until then the current plan
                stays.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable<SubscriptionPlan>
                caption="Plans"
                rows={plans.filter((p) => p.status === 'ACTIVE' || p.id === plan?.id)}
                getKey={(p) => p.id}
                empty="No plan is offered."
                columns={[
                  { header: 'Plan', cell: (p) => <span className="font-medium">{planName(p)}</span> },
                  { header: 'Monthly', cell: (p) => moneyShort(p.priceMonthly), className: 'tabular-nums' },
                  {
                    header: 'Yearly',
                    cell: (p) => `${moneyShort(p.priceAnnual)} (-${annualSaving(p)}%)`,
                    className: 'tabular-nums whitespace-nowrap',
                  },
                  {
                    header: 'Seats',
                    cell: (p) => `${p.includedSeats} (max ${p.maxUsers})`,
                    className: 'tabular-nums',
                  },
                  {
                    header: 'SMS',
                    cell: (p) => creditAmount('SMS_CREDITS', p.includedAllocations.SMS_CREDITS),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Minutes',
                    cell: (p) => creditAmount('CALL_MINUTES', p.includedAllocations.CALL_MINUTES),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'AI tokens',
                    cell: (p) => creditAmount('AI_TOKENS', p.includedAllocations.AI_TOKENS),
                    className: 'tabular-nums',
                  },
                  {
                    header: 'Details',
                    cell: (p) => (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`View details of ${planName(p)}`}
                        onClick={() => setViewing(p)}
                      >
                        View details
                      </Button>
                    ),
                  },
                  {
                    header: 'Action',
                    cell: (p) => {
                      if (p.id === plan?.id) return <StatusBadge tone="success">Current plan</StatusBadge>
                      if (pendingFor('PLAN', p.id)) {
                        const req = pendingOf('PLAN', p.id)
                        return (
                          <span className="flex items-center gap-2">
                            <StatusBadge tone="warning">Requested</StatusBadge>
                            {canEdit && req && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  requests.withdraw(req.id, `The request for ${planName(p)} was withdrawn.`)
                                }
                              >
                                Withdraw
                              </Button>
                            )}
                          </span>
                        )
                      }
                      if (!canEdit) return '-'
                      return (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Request ${planName(p)}`}
                          onClick={() => setAsk({ kind: 'PLAN', plan: p })}
                        >
                          Request
                        </Button>
                      )
                    },
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="seats" className="flex flex-col gap-6">
          {seats.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">This organization has no seats.</p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {seats.map((s) => {
                const waiting = pendingOf('SEATS', s.licenseType)
                return (
                  <li key={s.licenseType}>
                    <Card className="h-full">
                      <CardHeader>
                        <CardTitle>{LICENSE_LABEL[s.licenseType]}</CardTitle>
                        <CardDescription>
                          {s.used} of {s.purchased} seats in use, {s.available} free.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-4">
                        <Progress
                          value={s.purchased === 0 ? 0 : Math.round((s.used / s.purchased) * 100)}
                          aria-label={`${LICENSE_LABEL[s.licenseType]} seats used`}
                        />
                        <p className="text-muted-foreground text-sm">
                          {plan
                            ? `The plan includes ${plan.includedSeats} and allows ${plan.maxUsers}. Each extra seat adds ${money(plan.pricePerExtraSeatMonthly)} a month.`
                            : ''}
                        </p>
                        {waiting ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone="warning">
                              {waiting.quantity} extra {waiting.quantity === 1 ? 'seat' : 'seats'} requested
                            </StatusBadge>
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Withdraw the seats request for ${LICENSE_LABEL[s.licenseType]}`}
                                onClick={() =>
                                  requests.withdraw(
                                    waiting.id,
                                    `The request for extra ${LICENSE_LABEL[s.licenseType]} seats was withdrawn.`,
                                  )
                                }
                              >
                                <XIcon data-icon="inline-start" aria-hidden />
                                Withdraw
                              </Button>
                            )}
                          </div>
                        ) : (
                          canSeats && (
                            <div>
                              <Button variant="outline" onClick={() => setSeatFor(s.licenseType)}>
                                <PlusIcon data-icon="inline-start" aria-hidden />
                                Request seats
                              </Button>
                            </div>
                          )
                        )}
                      </CardContent>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="text-muted-foreground text-sm">
            Ask only for the seats you are missing: with 16 seats and 2 more people to add, ask for 2. The
            seats stay as they are until the platform confirms the request, and the new ones are added to the
            next invoice.
          </p>
        </TabsContent>

        <TabsContent value="modules">
          <ModulesTab
            billing={billing}
            canEdit={canEdit}
            initialGroup={initialGroup as ModuleGroup}
            pending={pending}
            pendingFor={pendingFor}
            onAsk={setAsk}
            onWithdraw={requests.withdraw}
          />
        </TabsContent>

        <TabsContent value="requests">
          <Card>
            <CardHeader>
              <CardTitle>Requests</CardTitle>
              <CardDescription>
                Changes asked for and not yet confirmed by the platform. Withdraw one while it waits.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Plan and module requests"
                rows={changes}
                getKey={(c) => c.id}
                empty="No request has been made."
                columns={[
                  {
                    header: 'Request',
                    cell: (c) => <span className="font-medium">{CHANGE_KIND_LABEL[c.kind]}</span>,
                  },
                  {
                    header: 'For',
                    cell: (c) =>
                      c.kind === 'ADDON_ADD' || c.kind === 'ADDON_REMOVE' ? (
                        <Link
                          href={moduleHref(people.crm, c.targetId)}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {requestTarget(c, billing)}
                        </Link>
                      ) : (
                        requestTarget(c, billing)
                      ),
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
                  {
                    header: 'Action',
                    cell: (c) =>
                      c.status === 'PENDING' && canEdit ? (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Withdraw request ${c.id}`}
                          onClick={() => requests.withdraw(c.id)}
                        >
                          <XIcon data-icon="inline-start" aria-hidden />
                          Withdraw
                        </Button>
                      ) : (
                        '-'
                      ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <PlanDetailsDialog
        plan={viewing}
        billing={billing}
        blockers={viewing ? blockersOf(viewing) : []}
        current={viewing?.id === plan?.id}
        requested={viewing ? pendingFor('PLAN', viewing.id) : false}
        canRequest={canEdit}
        onClose={() => setViewing(null)}
        onRequest={(p) => {
          setViewing(null)
          setAsk({ kind: 'PLAN', plan: p })
        }}
        onWithdraw={(p) => {
          const req = pendingOf('PLAN', p.id)
          if (req && requests.withdraw(req.id, `The request for ${planName(p)} was withdrawn.`))
            setViewing(null)
        }}
      />
      <RequestDialog
        ask={ask}
        blockers={ask?.kind === 'PLAN' ? blockersOf(ask.plan) : []}
        billing={billing}
        onClose={() => setAsk(null)}
        onConfirm={(a, note) => {
          if (requests.request(a, note)) setAsk(null)
        }}
      />
      <SeatRequestDialog
        license={seatFor}
        billing={billing}
        onClose={() => setSeatFor(null)}
        onSend={(license, extra, note) => {
          const sent = requests.requestSeats(license, extra, note)
          if (sent) setSeatFor(null)
          return sent
        }}
      />
    </div>
  )
}
