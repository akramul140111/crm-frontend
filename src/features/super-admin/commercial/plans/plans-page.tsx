'use client'

import {
  CheckCircle2Icon,
  CreditCardIcon,
  EyeIcon,
  FlaskConicalIcon,
  LayersIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  UsersIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { PlanFormDialog } from '@/features/super-admin/commercial/plans/plan-form-dialog'
import { subscribersOf, summarizePlans } from '@/features/super-admin/commercial/plans/plans'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { BILLING_INTERVALS, type Plan } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { planStatusChanged, selectPlans, selectSubscriptions } from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 6

type Filters = { status: string; interval: string; trial: string }
const INITIAL_FILTERS: Filters = { status: ALL, interval: ALL, trial: ALL }

const searchText = (p: Plan) => `${p.name} ${p.id} ${p.description} ${p.features.join(' ')}`

const sortValues = {
  name: (p: Plan) => p.name,
  price: (p: Plan) => p.priceMonthly,
  updated: (p: Plan) => p.updatedAt,
}

const filterPredicates = {
  status: (p: Plan, value: string) => p.status === value,
  interval: (p: Plan, value: string) => p.interval === value,
  trial: (p: Plan, value: string) => (value === 'yes' ? p.trialDays > 0 : p.trialDays === 0),
}

/**
 * The subscription plans of one CRM product, with their prices, features, limits and subscribers. Plans of
 * the other CRM are kept apart. Changes only affect this browser tab: no real billing system is changed.
 */
export function PlansPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const subscriptions = useAppSelector((state) => selectSubscriptions(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [creating, setCreating] = useState(false)
  const [toSwitch, setToSwitch] = useState<Plan | null>(null)

  const summary = useMemo(() => summarizePlans(plans, subscriptions), [plans, subscriptions])
  const table = useTableState({
    rows: plans,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'price', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = plans.find((p) => p.id === selectedId) ?? null
  const selectedSubscribers = selected ? subscribersOf(subscriptions, selected.id) : []
  const crmLabel = crmOption(crm).label

  const setStatus = (plan: Plan, status: Plan['status']) => {
    dispatch(planStatusChanged({ crm, id: plan.id, status, at: new Date().toISOString() }))
    notify.success(
      status === 'ACTIVE' ? 'Plan activated' : 'Plan deactivated',
      `${plan.name} was ${status === 'ACTIVE' ? 'activated' : 'deactivated'} in this session only.`,
    )
  }
  const subscribersToSwitch = toSwitch ? subscribersOf(subscriptions, toSwitch.id).length : 0

  const menuFor = (plan: Plan): RowAction[] => [
    { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(plan.id) },
    { label: 'Edit plan', icon: PencilIcon, onSelect: () => setEditing(plan) },
    plan.status === 'ACTIVE'
      ? {
          label: 'Deactivate plan',
          icon: PowerOffIcon,
          destructive: true,
          separated: true,
          onSelect: () => setToSwitch(plan),
        }
      : {
          label: 'Activate plan',
          icon: PowerIcon,
          separated: true,
          onSelect: () => setStatus(plan, 'ACTIVE'),
        },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Plans"
        description={`The subscription plans of the ${crmLabel}: price, billing interval, included features, usage limits and subscribers. Plans of the other CRM are kept apart.`}
        crumbs={commercialCrumbs(crm, 'Plans')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New plan
          </Button>
        }
      />

      <StatGrid>
        <StatCard label="Total plans" value={summary.total} hint="Active and inactive" icon={LayersIcon} />
        <StatCard label="Active plans" value={summary.active} hint="Can be chosen" icon={CheckCircle2Icon} />
        <StatCard
          label="Inactive plans"
          value={summary.inactive}
          hint="Retired or switched off"
          icon={PowerOffIcon}
        />
        <StatCard
          label="Paid subscriptions"
          value={summary.paidSubscriptions}
          hint="Active and paying"
          icon={CreditCardIcon}
        />
        <StatCard
          label="Trial subscriptions"
          value={summary.trialSubscriptions}
          hint="Not billed yet"
          icon={FlaskConicalIcon}
        />
        <StatCard
          label="Plans with subscribers"
          value={summary.plansWithSubscribers}
          hint="Have an active or trial subscription"
          icon={UsersIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Plans</CardTitle>
          <CardDescription>Choose a plan to see its features, limits and subscribers.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search plans"
            searchPlaceholder="Search by name, identifier or feature"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Plan status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
            <FilterSelect
              label="Billing interval"
              value={table.filters.interval}
              onValueChange={(v) => table.setFilter('interval', v)}
              allLabel="All intervals"
              options={BILLING_INTERVALS.map((i) => ({ value: i, label: humanize(i) }))}
            />
            <FilterSelect
              label="Trial"
              value={table.filters.trial}
              onValueChange={(v) => table.setFilter('trial', v)}
              allLabel="With or without trial"
              options={[
                { value: 'yes', label: 'Has a trial' },
                { value: 'no', label: 'No trial' },
              ]}
            />
          </FilterBar>

          {result.rows.length === 0 ? (
            <EmptyResults
              icon={LayersIcon}
              title="No plans match"
              description="Nothing matches the search and filters. Try fewer filters."
              onReset={table.isFiltered ? table.reset : undefined}
            />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label={`Plans of the ${crmLabel}`}>
              {result.rows.map((plan) => {
                const subscribers = subscribersOf(subscriptions, plan.id).length
                return (
                  <li key={plan.id}>
                    <Card className="h-full" data-slot="plan-card">
                      <CardHeader>
                        <CardTitle className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className="text-primary text-left underline-offset-4 hover:underline"
                            onClick={() => setSelectedId(plan.id)}
                          >
                            {plan.name}
                          </button>
                          <CommercialStatusBadge domain="plan" value={plan.status} />
                        </CardTitle>
                        <CardDescription className="font-mono text-xs">{plan.id}</CardDescription>
                        <CardAction>
                          <RowActionsMenu label={plan.name} actions={menuFor(plan)} />
                        </CardAction>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-3 text-sm">
                        <p className="text-muted-foreground">{plan.description}</p>
                        <p>
                          <span className="text-2xl font-semibold tabular-nums">
                            {formatMoney(plan.priceMonthly, plan.currency)}
                          </span>
                          <span className="text-muted-foreground"> per month</span>
                          <span className="text-muted-foreground block text-xs">
                            {formatMoney(plan.priceAnnual, plan.currency)} billed yearly ·{' '}
                            {humanize(plan.interval)} by default
                          </span>
                        </p>
                        <ul className="flex flex-wrap gap-1" aria-label="Included features">
                          {plan.features.slice(0, 4).map((feature) => (
                            <li key={feature}>
                              <Badge variant="outline">{feature}</Badge>
                            </li>
                          ))}
                          {plan.features.length > 4 && (
                            <li>
                              <Badge variant="secondary">+{plan.features.length - 4} more</Badge>
                            </li>
                          )}
                        </ul>
                        <p className="text-muted-foreground text-xs">
                          {formatNumber(plan.limits.maxUsers)} users · {formatNumber(plan.limits.smsCredits)}{' '}
                          SMS · {formatNumber(plan.limits.callMinutes)} call minutes
                        </p>
                        <p className="flex items-center justify-between text-xs">
                          <span>
                            <strong className="tabular-nums">{subscribers}</strong>{' '}
                            {subscribers === 1 ? 'subscriber' : 'subscribers'}
                          </span>
                          <span className="text-muted-foreground">
                            {plan.trialDays > 0 ? `${plan.trialDays}-day trial` : 'No trial'}
                          </span>
                        </p>
                      </CardContent>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
          <TablePagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            from={result.from}
            to={result.to}
            noun="plans"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.name}</span>
              <CommercialStatusBadge domain="plan" value={selected.status} />
            </>
          )
        }
        description={selected ? selected.description : ''}
        footer={
          selected && (
            <Button variant="outline" onClick={() => setEditing(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit plan
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Plan identifier', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Monthly price', value: formatMoney(selected.priceMonthly, selected.currency) },
                { label: 'Annual price', value: formatMoney(selected.priceAnnual, selected.currency) },
                { label: 'Default interval', value: humanize(selected.interval) },
                { label: 'Currency', value: selected.currency },
                { label: 'Trial', value: selected.trialDays > 0 ? `${selected.trialDays} days` : 'No trial' },
                { label: 'Reseller package', value: selected.resellerId ?? 'No, a platform plan' },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            <DetailsSection title="Included features">
              <ul className="flex flex-wrap gap-1">
                {selected.features.map((feature) => (
                  <li key={feature}>
                    <Badge variant="outline">{feature}</Badge>
                  </li>
                ))}
              </ul>
            </DetailsSection>
            <DetailsSection title="Usage limits">
              <DetailList
                items={[
                  { label: 'Users', value: formatNumber(selected.limits.maxUsers) },
                  {
                    label: 'API requests per minute',
                    value: formatNumber(selected.limits.apiRequestsPerMinute),
                  },
                  { label: 'SMS credits', value: formatNumber(selected.limits.smsCredits) },
                  { label: 'Call minutes', value: formatNumber(selected.limits.callMinutes) },
                  { label: 'AI tokens', value: formatNumber(selected.limits.aiTokens) },
                ]}
              />
            </DetailsSection>
            <DetailsSection title="Subscribers">
              {selectedSubscribers.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No active or trial subscription is on this plan.
                </p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {selectedSubscribers.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span>{tenantName(s.tenantId)}</span>
                        <span className="text-muted-foreground text-xs">
                          {s.seats} seats · since {formatDate(s.startedAt)} · {humanize(s.billingCycle)}
                        </span>
                      </span>
                      <CommercialStatusBadge domain="subscription" value={s.status} />
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <PlanFormDialog
        crm={crm}
        plan={editing}
        plans={plans}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />

      <ConfirmDialog
        open={toSwitch !== null}
        onOpenChange={(open) => !open && setToSwitch(null)}
        title="Deactivate this plan?"
        description={
          <>
            {toSwitch?.name} will stop being offered to new customers.{' '}
            {subscribersToSwitch > 0
              ? `${subscribersToSwitch} active ${subscribersToSwitch === 1 ? 'subscription stays' : 'subscriptions stay'} on it. `
              : 'No active subscription is on it. '}
            You can activate it again at any time. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Deactivate plan"
        destructive
        onConfirm={() => toSwitch && setStatus(toSwitch, 'INACTIVE')}
      />
    </div>
  )
}
