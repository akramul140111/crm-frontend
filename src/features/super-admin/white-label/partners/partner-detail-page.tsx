'use client'

import {
  ArrowLeftIcon,
  BotMessageSquareIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CoinsIcon,
  HandshakeIcon,
  LayersIcon,
  LogInIcon,
  MailIcon,
  MessageSquareTextIcon,
  PencilIcon,
  PercentIcon,
  PuzzleIcon,
  TriangleAlertIcon,
  UsersIcon,
  UsersRoundIcon,
  VoicemailIcon,
  WalletIcon,
  Building2Icon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { type Column, DataTable } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatMoney, formatMoneyWhole } from '@/features/super-admin/commercial/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { formatDate, formatNumber, initials } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import {
  TenantStatusBadge,
  tenantStatusOptions,
} from '@/features/super-admin/tenant-management/shared/labels'
import type { MeterKey } from '@/features/super-admin/tenant-management/tenants/tenant-profile'
import { PartnerFormDialog } from '@/features/super-admin/white-label/partners/partner-form-dialog'
import {
  buildPartnerProfile,
  type PartnerMeter,
  type PartnerModule,
  type SubTenantRow,
} from '@/features/super-admin/white-label/partners/partner-profile'
import { usePartnerImpersonation } from '@/features/super-admin/white-label/partners/use-partner-impersonation'
import {
  GATEWAY_LABEL,
  PartnerStatusBadge,
  suspensionLabel,
} from '@/features/super-admin/white-label/shared/labels'
import { planName } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import { useAppSelector } from '@/redux/hooks'
import { selectTenants } from '@/redux/tenant-management/tenant-management-slice'
import {
  selectPartnerPlans,
  selectPartners,
  selectRevenue,
  selectSubTenants,
} from '@/redux/white-label/white-label-slice'

const METER_ICON: Record<MeterKey, LucideIcon> = {
  ai: BotMessageSquareIcon,
  sms: MessageSquareTextIcon,
  email: MailIcon,
  voicemail: VoicemailIcon,
}
const METER_HELP: Record<MeterKey, string> = {
  ai: 'AI tokens the partner plan allows each month.',
  sms: 'Text messages the partner plan allows each month.',
  email: 'Emails each month: 5 for every text credit of the plan.',
  voicemail: 'Voicemail drops each month: 1 for every 5 call minutes of the plan.',
}
const PLAN_STATUS_TONE: Record<string, StatusTone> = { ACTIVE: 'success', INACTIVE: 'neutral' }
const PAGE_SIZE = 5
const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact' })

type SubFilters = { status: string; plan: string }
const INITIAL_SUB_FILTERS: SubFilters = { status: ALL, plan: ALL }

/** A bar of what has been used, amber from 75% and red from 90%. */
function UsageBar({ label, percent }: { label: string; percent: number }) {
  const tone = percent >= 90 ? 'bg-destructive' : percent >= 75 ? 'bg-sidebar-primary' : 'bg-primary'
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="bg-muted h-2 w-full overflow-hidden rounded-full"
    >
      <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${percent}%` }} />
    </div>
  )
}

/** One credit: the allowance, what is used and left, a bar, a warning when it runs low, and the months so far. */
function CreditCard({ meter }: { meter: PartnerMeter }) {
  const Icon = METER_ICON[meter.key]
  const chartConfig = { used: { label: `${meter.label} used`, color: 'var(--chart-1)' } }
  const none = meter.total === 0
  return (
    <Card aria-label={`${meter.label} and usage`}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span aria-hidden className="bg-muted text-primary grid size-8 place-items-center rounded-lg">
            <Icon className="size-4" />
          </span>
          {meter.label}
        </CardTitle>
        <CardDescription>{METER_HELP[meter.key]}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {none ? (
          <p className="text-muted-foreground text-sm">
            No credits are allocated, because the partner has no plan package yet.
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Usage this period</span>
              <span className="font-medium tabular-nums">{meter.percent}% used</span>
            </div>
            <UsageBar label={`${meter.label} used`} percent={meter.percent} />
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground text-xs">Allocated</dt>
                <dd className="tabular-nums">{formatNumber(meter.total)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Used</dt>
                <dd className="tabular-nums">{formatNumber(meter.used)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Remaining</dt>
                <dd className="tabular-nums">{formatNumber(meter.remaining)}</dd>
              </div>
            </dl>
            {meter.percent >= 90 ? (
              <Alert variant="destructive">
                <TriangleAlertIcon aria-hidden />
                <AlertDescription>
                  Almost out: {meter.percent}% of the {meter.label} is used.
                </AlertDescription>
              </Alert>
            ) : meter.percent >= 75 ? (
              <Alert>
                <TriangleAlertIcon aria-hidden />
                <AlertDescription>High usage: {meter.percent}% of the allowance is used.</AlertDescription>
              </Alert>
            ) : null}
            <ChartContainer config={chartConfig} className="h-36 w-full">
              <BarChart accessibilityLayer data={meter.history} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={(v) => COMPACT.format(Number(v))}
                />
                <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                <Bar dataKey="used" fill="var(--color-used)" radius={4} />
              </BarChart>
            </ChartContainer>
            <p className="text-muted-foreground text-xs">
              Counted in {meter.unit}. The allowance resets every month, on the renewal date of the partner
              plan. Sample usage: nothing here is metered.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function ModuleCard({
  title,
  badge,
  empty,
  items,
}: {
  title: string
  badge: string
  empty: string
  items: readonly PartnerModule[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {items.length === 0 ? empty : `${items.length} assigned to this partner`}
        </CardDescription>
      </CardHeader>
      {items.length > 0 && (
        <CardContent>
          <ul className="flex flex-col divide-y" aria-label={title}>
            {items.map((m) => (
              <li key={m.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {m.name}
                    <Badge variant="secondary">{badge}</Badge>
                  </span>
                  <StatusBadge tone={m.enabled ? 'success' : 'neutral'}>
                    {m.enabled ? 'Enabled' : 'Disabled'}
                  </StatusBadge>
                </div>
                <p className="text-muted-foreground text-xs">{m.description}</p>
                <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Pricing</dt>
                    <dd>{m.pricing}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Assigned</dt>
                    <dd>{m.assignedAt ? formatDate(m.assignedAt) : '–'}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">Available to {m.subTenants.length} sub-tenants</dt>
                    <dd>{m.subTenants.join(', ')}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  )
}

/**
 * One white-label partner of one CRM on its own page: who it is, its statistics (sub-tenants, teams, users, activation
 * date, revenue and the Super Admin's commission), its own plan against the plans of its sub-tenants, its AI, text, email
 * and voicemail credits with usage, its add-ons and optional modules, and its sub-tenants. Everything is read from the
 * records of this partner. A Super Admin can log in as the partner (a mock session) from here.
 */
export function PartnerDetailPage({ crm, partnerId }: { crm: CrmModule; partnerId: string }) {
  const partners = useAppSelector((state) => selectPartners(state, crm))
  const plans = useAppSelector((state) => selectPartnerPlans(state, crm))
  const subTenants = useAppSelector((state) => selectSubTenants(state, crm))
  const revenue = useAppSelector((state) => selectRevenue(state, crm))
  const tenants = useAppSelector((state) => selectTenants(state, crm))
  const [editing, setEditing] = useState(false)
  const impersonation = usePartnerImpersonation(crm)

  const partner = partners.find((p) => p.id === partnerId) ?? null
  const profile = useMemo(
    () => (partner ? buildPartnerProfile({ partner, crm, plans, subTenants, revenue, tenants }) : null),
    [partner, crm, plans, subTenants, revenue, tenants],
  )
  const listPath = crmPath(crm, '/super-admin/white-label-partners')
  const crmLabel = crmOption(crm).label
  const crumbs = (last: string) => [
    { label: 'Super Admin', href: crmPath(crm, '/super-admin/dashboard') },
    { label: 'White Label Partners', href: listPath },
    { label: last },
  ]

  const subSearch = (r: SubTenantRow) => `${r.name} ${r.id} ${planName(plans, r.planId)}`
  const subSort = useMemo(
    () => ({
      name: (r: SubTenantRow) => r.name,
      status: (r: SubTenantRow) => r.status,
      plan: (r: SubTenantRow) => planName(plans, r.planId),
      teams: (r: SubTenantRow) => r.teams,
      users: (r: SubTenantRow) => r.users,
      revenue: (r: SubTenantRow) => r.revenue,
      since: (r: SubTenantRow) => r.activeSince ?? '',
    }),
    [plans],
  )
  const table = useTableState({
    rows: profile?.subTenantRows ?? [],
    searchText: subSearch,
    filterPredicates: {
      status: (r: SubTenantRow, v: string) => r.status === v,
      plan: (r: SubTenantRow, v: string) => r.planId === v,
    },
    initialFilters: INITIAL_SUB_FILTERS,
    sortValues: subSort,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  if (!partner || !profile) {
    return (
      <div className="flex w-full flex-col gap-6" data-crm={crm}>
        <PageHeader
          title="Partner not found"
          description={`There is no white-label partner with this ID in the ${crmLabel}. Partners of the other CRM are kept apart.`}
          crumbs={crumbs('Not found')}
          badge={<CrmBadge crm={crm} />}
        />
        <EmptyResults
          icon={HandshakeIcon}
          title="No such partner"
          description="It may belong to the other CRM, or it may not exist."
        />
        <div>
          <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to White Label Partners
          </Link>
        </div>
      </div>
    )
  }

  const { stats, period, ownPlan } = profile
  const { result } = table
  const planOptions = profile.planMix.map((m) => ({ value: m.planId, label: planName(plans, m.planId) }))
  const subColumns: Column<SubTenantRow>[] = [
    {
      id: 'name',
      header: 'Sub-tenant',
      sortable: true,
      className: 'whitespace-normal',
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          {r.tenantId ? (
            <Link
              href={crmPath(crm, `/super-admin/tenants/${r.tenantId}`)}
              className="text-primary underline-offset-4 hover:underline"
            >
              {r.name}
            </Link>
          ) : (
            <span>{r.name}</span>
          )}
          <span className="text-muted-foreground font-mono text-xs">{r.id}</span>
        </div>
      ),
    },
    { id: 'status', header: 'Status', sortable: true, cell: (r) => <TenantStatusBadge status={r.status} /> },
    {
      id: 'plan',
      header: 'Plan',
      sortable: true,
      hideBelow: 'sm',
      className: 'whitespace-normal',
      cell: (r) => planName(plans, r.planId),
    },
    {
      id: 'teams',
      header: 'Teams',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (r) => r.teams,
    },
    {
      id: 'users',
      header: 'Users',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (r) => r.users,
    },
    {
      id: 'revenue',
      header: 'Revenue',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => formatMoney(r.revenue),
    },
    {
      id: 'since',
      header: 'Active since',
      sortable: true,
      hideBelow: 'lg',
      cell: (r) => (r.activeSince ? formatDate(r.activeSince) : 'Trial'),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title={partner.name}
        description={`${partner.legalName}. Partner ${partner.id} of the ${crmLabel}.`}
        crumbs={crumbs(partner.name)}
        badge={<PartnerStatusBadge status={partner.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to White Label Partners
            </Link>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit partner
            </Button>
            <Button onClick={() => impersonation.request(partner)}>
              <LogInIcon data-icon="inline-start" aria-hidden />
              Login as partner
            </Button>
          </div>
        }
      />

      <StatGrid className="xl:grid-cols-3">
        <StatCard
          label="Total Sub-Tenants"
          value={stats.subTenants}
          hint={`of ${partner.maxSubTenants} allowed`}
          icon={Building2Icon}
        />
        <StatCard
          label="Total Teams"
          value={formatNumber(stats.teams)}
          hint="Across its sub-tenants"
          icon={UsersRoundIcon}
        />
        <StatCard
          label="Total Users"
          value={formatNumber(stats.users)}
          hint={`${stats.partnerStaff} partner staff, ${stats.subTenantUsers} in sub-tenants`}
          icon={UsersIcon}
        />
        <StatCard
          label="Account Activation Date"
          value={profile.activatedAt ? formatDate(profile.activatedAt) : 'Not yet'}
          hint={profile.activatedAt ? 'The day the partner went live' : 'Pending activation'}
          icon={CalendarDaysIcon}
        />
        <StatCard
          label="Total Revenue"
          value={formatMoneyWhole(stats.revenue.total)}
          hint={`Paid by its sub-tenants. The partner keeps ${formatMoneyWhole(stats.revenue.partnerShare)}`}
          icon={WalletIcon}
        />
        <StatCard
          label="Total Commission for Super Admin"
          value={formatMoneyWhole(stats.revenue.commission)}
          hint={`The ${partner.platformSharePercent}% platform share of every payment`}
          icon={PercentIcon}
        />
      </StatGrid>

      <Tabs defaultValue="overview" className="gap-4">
        <TabsList>
          <TabsTrigger value="overview">
            <HandshakeIcon aria-hidden />
            Overview
          </TabsTrigger>
          <TabsTrigger value="plans">
            <LayersIcon aria-hidden />
            Plans
          </TabsTrigger>
          <TabsTrigger value="credits">
            <CoinsIcon aria-hidden />
            Credits and usage
          </TabsTrigger>
          <TabsTrigger value="modules">
            <PuzzleIcon aria-hidden />
            Add-ons and modules
          </TabsTrigger>
          <TabsTrigger value="subtenants">
            <Building2Icon aria-hidden />
            Sub-tenants
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-3">
                <span
                  aria-hidden
                  className="bg-primary text-primary-foreground grid size-12 place-items-center rounded-xl text-lg font-semibold"
                >
                  {initials(partner.name)}
                </span>
                <span className="flex flex-col">
                  <span>{partner.name}</span>
                  <span className="text-muted-foreground text-sm font-normal">{partner.legalName}</span>
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 lg:grid-cols-2">
              <DetailList
                items={[
                  { label: 'Partner ID', value: <span className="font-mono text-xs">{partner.id}</span> },
                  { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                  { label: 'Account status', value: <PartnerStatusBadge status={partner.status} /> },
                  { label: 'Created', value: formatDate(partner.createdAt) },
                  {
                    label: 'Account activation',
                    value: profile.activatedAt ? formatDate(profile.activatedAt) : 'Not activated yet',
                  },
                  { label: 'Provisioned by', value: userName(partner.provisionedByUserId) },
                  {
                    label: 'Application',
                    value: partner.applicationId ? (
                      <span className="font-mono text-xs">{partner.applicationId}</span>
                    ) : (
                      'Created by an admin'
                    ),
                  },
                  ...(partner.suspendedAt
                    ? [
                        { label: 'Suspended', value: formatDate(partner.suspendedAt) },
                        { label: 'Reason', value: suspensionLabel(partner.suspensionReason) },
                      ]
                    : []),
                ]}
              />
              <DetailList
                items={[
                  { label: 'Contact person', value: partner.contactName },
                  { label: 'Email', value: <span className="break-all">{partner.contactEmail}</span> },
                  { label: 'Phone', value: partner.contactPhone || '–' },
                  {
                    label: 'Billing email',
                    value: <span className="break-all">{partner.billingEmail}</span>,
                  },
                  {
                    label: 'Support email',
                    value: <span className="break-all">{partner.supportEmail}</span>,
                  },
                  {
                    label: 'Partner plan',
                    value: ownPlan
                      ? `${ownPlan.name} (${formatMoney(ownPlan.priceMonthly, ownPlan.currency)} per month)`
                      : 'No package yet',
                  },
                  {
                    label: 'Sub-tenant plans',
                    value:
                      profile.planMix.length === 0
                        ? 'No sub-tenants yet'
                        : profile.planMix.map((m) => `${planName(plans, m.planId)} (${m.count})`).join(', '),
                  },
                  { label: 'Platform share', value: `${partner.platformSharePercent}% of each payment` },
                  { label: 'Payment gateway', value: GATEWAY_LABEL[partner.gatewayStatus] },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Revenue split</CardTitle>
              <CardDescription>
                What the sub-tenants paid, and how it is shared between the partner and the Super Admin.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DetailList
                items={[
                  { label: 'Total revenue (gross)', value: formatMoney(stats.revenue.total) },
                  { label: 'Partner share', value: formatMoney(stats.revenue.partnerShare) },
                  { label: 'Super Admin commission', value: formatMoney(stats.revenue.commission) },
                  { label: 'Partner share held (pending)', value: formatMoney(stats.revenue.pending) },
                ]}
              />
              <p className="text-muted-foreground mt-3 text-xs">
                Commission is the platform share deducted from each payment, {partner.platformSharePercent}%
                for this partner. Total revenue is the partner&apos;s sub-tenants&apos; payments, not the
                Super Admin&apos;s income.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="plans" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Partner&apos;s own plan
                <Badge variant="secondary">Billed to the partner</Badge>
              </CardTitle>
              <CardDescription>
                The plan package the partner itself is on. It is not the plan of its sub-tenants.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!ownPlan ? (
                <p className="text-muted-foreground text-sm">This partner has no plan package yet.</p>
              ) : (
                <>
                  <DetailList
                    items={[
                      { label: 'Plan', value: ownPlan.name },
                      {
                        label: 'Status',
                        value: (
                          <StatusBadge tone={PLAN_STATUS_TONE[ownPlan.status] ?? 'neutral'}>
                            {ownPlan.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                          </StatusBadge>
                        ),
                      },
                      {
                        label: 'Price',
                        value: `${formatMoney(ownPlan.priceMonthly, ownPlan.currency)} per month, ${formatMoney(ownPlan.priceAnnual, ownPlan.currency)} per year`,
                      },
                      { label: 'Billing cycle', value: period.interval === 'ANNUAL' ? 'Yearly' : 'Monthly' },
                      {
                        label: 'Subscription start',
                        value: period.startsAt ? formatDate(period.startsAt) : 'Not started',
                      },
                      {
                        label: period.endsAt ? period.endsLabel : 'Renewal',
                        value: period.endsAt
                          ? `${formatDate(period.endsAt)}${period.daysLeft !== null ? ` (${period.daysLeft} days left)` : ''}`
                          : period.endsLabel,
                      },
                      { label: 'Upgrade or downgrade', value: 'No plan change recorded' },
                    ]}
                  />
                  <div className="grid gap-4 md:grid-cols-2">
                    <DetailList
                      items={[
                        { label: 'Users per sub-tenant', value: formatNumber(ownPlan.limits.maxUsers) },
                        { label: 'SMS credits', value: formatNumber(ownPlan.limits.smsCredits) },
                        { label: 'Call minutes', value: formatNumber(ownPlan.limits.callMinutes) },
                        { label: 'AI tokens', value: formatNumber(ownPlan.limits.aiTokens) },
                        {
                          label: 'API requests per minute',
                          value: formatNumber(ownPlan.limits.apiRequestsPerMinute),
                        },
                      ]}
                    />
                    <div className="flex flex-col gap-2">
                      <span className="text-muted-foreground text-xs">Included features</span>
                      <ul className="flex flex-wrap gap-1" aria-label="Included features">
                        {ownPlan.features.map((f) => (
                          <li key={f}>
                            <Badge variant="outline">{f}</Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Plans of its sub-tenants
                <Badge variant="secondary">Chosen for each sub-tenant</Badge>
              </CardTitle>
              <CardDescription>
                Sub-tenants are not all on the partner&apos;s plan: each one is on a platform tier or the
                partner&apos;s package.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {profile.planMix.length === 0 ? (
                <p className="text-muted-foreground text-sm">No sub-tenants yet, so no plan is assigned.</p>
              ) : (
                <>
                  <div
                    role="img"
                    aria-label={`Sub-tenant plan distribution: ${profile.planMix.map((m) => `${planName(plans, m.planId)} ${m.percent}%`).join(', ')}`}
                    className="flex h-3 w-full overflow-hidden rounded-full"
                  >
                    {profile.planMix.map((m, i) => (
                      <span
                        key={m.planId}
                        style={{ width: `${m.percent}%`, background: `var(--chart-${(i % 5) + 1})` }}
                        title={`${planName(plans, m.planId)}: ${m.count}`}
                      />
                    ))}
                  </div>
                  <ul className="flex flex-col divide-y" aria-label="Sub-tenant plan distribution">
                    {profile.planMix.map((m, i) => (
                      <li key={m.planId} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-medium">
                            <span
                              aria-hidden
                              className="size-2.5 rounded-full"
                              style={{ background: `var(--chart-${(i % 5) + 1})` }}
                            />
                            {planName(plans, m.planId)}
                            {m.plan?.resellerId && <Badge variant="outline">Partner package</Badge>}
                          </span>
                          <span className="text-muted-foreground text-sm tabular-nums">
                            {m.count} sub-tenants · {m.percent}%
                          </span>
                        </div>
                        {m.plan ? (
                          <p className="text-muted-foreground text-xs">
                            {m.plan.status === 'ACTIVE' ? 'Active' : 'Inactive'} ·{' '}
                            {formatMoney(m.plan.priceMonthly, m.plan.currency)} per month,{' '}
                            {m.plan.interval === 'ANNUAL' ? 'billed yearly' : 'billed monthly'} ·{' '}
                            {formatNumber(m.plan.limits.maxUsers)} users,{' '}
                            {formatNumber(m.plan.limits.smsCredits)} texts,{' '}
                            {formatNumber(m.plan.limits.aiTokens)} AI tokens · {m.plan.features.length}{' '}
                            features
                            {m.downgraded > 0 ? ` · ${m.downgraded} downgraded` : ''}
                          </p>
                        ) : (
                          <p className="text-muted-foreground text-xs">This plan is no longer in the list.</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="credits" className="flex flex-col gap-4">
          <Alert>
            <CalendarClockIcon aria-hidden />
            <AlertDescription>
              {period.endsAt
                ? `Credits come from the partner's own plan and reset on ${formatDate(period.endsAt)} (${period.endsLabel.toLowerCase()}).`
                : 'Credits start when the partner is activated.'}{' '}
              Usage is sample data.
            </AlertDescription>
          </Alert>
          <div className="grid gap-4 lg:grid-cols-2">
            {profile.meters.map((m) => (
              <CreditCard key={m.key} meter={m} />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="modules" className="grid gap-6 lg:grid-cols-2">
          <ModuleCard
            title="Add-ons"
            badge="Add-on"
            empty="No add-on is assigned to this partner."
            items={profile.addOns}
          />
          <ModuleCard
            title="Optional modules"
            badge="Optional module"
            empty="No optional module is assigned to this partner."
            items={profile.optionalModules}
          />
        </TabsContent>

        <TabsContent value="subtenants">
          <Card>
            <CardHeader>
              <CardTitle>Sub-tenants</CardTitle>
              <CardDescription>Only the sub-tenants of {partner.name}.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <FilterBar
                search={table.search}
                onSearchChange={table.setSearch}
                searchLabel="Search sub-tenants"
                searchPlaceholder="Search by name, ID or plan"
                canReset={table.isFiltered}
                onReset={table.reset}
              >
                <FilterSelect
                  label="Sub-tenant status"
                  value={table.filters.status}
                  onValueChange={(v) => table.setFilter('status', v)}
                  allLabel="All statuses"
                  options={tenantStatusOptions}
                />
                <FilterSelect
                  label="Sub-tenant plan"
                  value={table.filters.plan}
                  onValueChange={(v) => table.setFilter('plan', v)}
                  allLabel="All plans"
                  options={planOptions}
                />
              </FilterBar>
              <DataTable
                rows={result.rows}
                columns={subColumns}
                getRowId={(r) => r.id}
                sort={table.sort}
                onSort={table.toggleSort}
                caption={`Sub-tenants of ${partner.name}`}
                empty={
                  <EmptyResults
                    icon={Building2Icon}
                    title={profile.subTenantRows.length === 0 ? 'No sub-tenants yet' : 'No sub-tenants match'}
                    description={
                      profile.subTenantRows.length === 0
                        ? 'This partner has not created a sub-tenant.'
                        : 'Nothing matches the search and filters.'
                    }
                    onReset={table.isFiltered ? table.reset : undefined}
                  />
                }
              />
              <TablePagination
                page={result.page}
                pageCount={result.pageCount}
                total={result.total}
                from={result.from}
                to={result.to}
                noun="sub-tenants"
                onPageChange={table.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <PartnerFormDialog
        crm={crm}
        partner={editing ? partner : null}
        partners={partners}
        plans={plans}
        open={editing}
        onOpenChange={setEditing}
      />
      {impersonation.dialog}
    </div>
  )
}
