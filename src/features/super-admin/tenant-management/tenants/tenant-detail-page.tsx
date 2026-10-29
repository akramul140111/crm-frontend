'use client'

import {
  ArrowLeftIcon,
  BotMessageSquareIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  LogInIcon,
  MailIcon,
  MessageSquareTextIcon,
  PencilIcon,
  PuzzleIcon,
  RepeatIcon,
  UsersIcon,
  UsersRoundIcon,
  VoicemailIcon,
  TargetIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { targetName } from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import {
  BUSINESS_TYPE_LABEL,
  TenantStatusBadge,
  resellerName,
  suspensionLabel,
} from '@/features/super-admin/tenant-management/shared/labels'
import { LoginAsDialog } from '@/features/super-admin/tenant-management/tenants/login-as-dialog'
import { canLoginAs, loginAsProblem } from '@/features/super-admin/tenant-management/tenants/login-as'
import { ChangePlanDialog } from '@/features/super-admin/tenant-management/tenants/tenant-action-dialogs'
import { TenantFormDialog } from '@/features/super-admin/tenant-management/tenants/tenant-form-dialog'
import {
  buildTenantProfile,
  type Meter,
  type MeterKey,
  type ModuleUse,
} from '@/features/super-admin/tenant-management/tenants/tenant-profile'
import { TENANT_ACTIONS, planName } from '@/features/super-admin/tenant-management/tenants/tenants'
import type { CrmModule } from '@/lib/crm-module'
import { useAppSelector } from '@/redux/hooks'
import { selectPlans, selectSubscriptions } from '@/redux/commercial/commercial-slice'
import { selectLoginAsSessions } from '@/redux/platform-control/login-as-slice'
import { selectTenants } from '@/redux/tenant-management/tenant-management-slice'

const METER_ICON: Record<MeterKey, LucideIcon> = {
  ai: BotMessageSquareIcon,
  sms: MessageSquareTextIcon,
  email: MailIcon,
  voicemail: VoicemailIcon,
}

const MODULE_TONE: Record<ModuleUse['status'], StatusTone> = {
  ACTIVE: 'success',
  TRIAL: 'info',
  READ_ONLY: 'warning',
  SUSPENDED: 'neutral',
}
const MODULE_STATUS_LABEL: Record<ModuleUse['status'], string> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  READ_ONLY: 'Read only',
  SUSPENDED: 'Suspended',
}

/** The credits used, as a bar that turns amber near the limit and red at it. */
function MeterCard({ meter }: { meter: Meter }) {
  const Icon = METER_ICON[meter.key]
  const tone =
    meter.percent >= 90 ? 'bg-destructive' : meter.percent >= 75 ? 'bg-sidebar-primary' : 'bg-primary'
  return (
    <li className="flex flex-col gap-3 rounded-xl border p-4" aria-label={meter.label}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span aria-hidden className="bg-muted text-primary grid size-8 place-items-center rounded-lg">
            <Icon className="size-4" />
          </span>
          {meter.label}
        </span>
        <span className="text-muted-foreground text-sm tabular-nums">{meter.percent}% used</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${meter.label} used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={meter.percent}
        className="bg-muted h-2 w-full overflow-hidden rounded-full"
      >
        <div
          className={`h-full rounded-full transition-all ${tone}`}
          style={{ width: `${meter.percent}%` }}
        />
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs">Total</dt>
          <dd className="tabular-nums">{formatNumber(meter.total)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Used</dt>
          <dd className="tabular-nums">{formatNumber(meter.used)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Left</dt>
          <dd className="tabular-nums">{formatNumber(meter.remaining)}</dd>
        </div>
      </dl>
      <p className="text-muted-foreground text-xs">Counted in {meter.unit}.</p>
    </li>
  )
}

function ModuleList({ title, empty, items }: { title: string; empty: string; items: readonly ModuleUse[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{items.length === 0 ? empty : `${items.length} in use`}</CardDescription>
      </CardHeader>
      {items.length > 0 && (
        <CardContent>
          <ul className="flex flex-col divide-y" aria-label={title}>
            {items.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium">{m.name}</span>
                  <span className="text-muted-foreground text-xs">{m.description}</span>
                  <span className="text-muted-foreground text-xs">
                    {m.source === 'ADD_ON' ? 'Bought on top of the plan' : 'Included in the plan'}
                    {m.activatedAt ? ` · since ${formatDate(m.activatedAt)}` : ''}
                  </span>
                </div>
                <StatusBadge tone={MODULE_TONE[m.status]}>{MODULE_STATUS_LABEL[m.status]}</StatusBadge>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  )
}

/**
 * One tenant of one CRM on its own page: its plan and the dates it runs between, the credits it has and has used (AI,
 * text, email, voicemail), the add-ons and optional modules it uses, and its teams, users and leads. A Super Admin can
 * log in as the tenant from here. Usage, credits and totals are sample data.
 */
export function TenantDetailPage({ crm, tenantId }: { crm: CrmModule; tenantId: string }) {
  const tenants = useAppSelector((state) => selectTenants(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const subscriptions = useAppSelector((state) => selectSubscriptions(state, crm))
  const sessions = useAppSelector((state) => selectLoginAsSessions(state, crm))
  const [editing, setEditing] = useState(false)
  const [changingPlan, setChangingPlan] = useState(false)
  const [loggingIn, setLoggingIn] = useState(false)

  const tenant = tenants.find((t) => t.id === tenantId) ?? null
  const plan = tenant ? plans.find((p) => p.id === tenant.planId) : undefined
  const subscription = tenant ? subscriptions.find((s) => s.tenantId === tenant.id) : undefined
  const profile = useMemo(
    () => (tenant ? buildTenantProfile({ tenant, crm, plan, subscription }) : null),
    [tenant, crm, plan, subscription],
  )
  const listPath = crmPath(crm, '/super-admin/tenants')
  const crmLabel = crmOption(crm).label

  if (!tenant || !profile) {
    return (
      <div className="flex w-full flex-col gap-6" data-crm={crm}>
        <PageHeader
          title="Tenant not found"
          description={`There is no tenant with this ID in the ${crmLabel}. Tenants of the other CRM are kept apart.`}
          crumbs={[
            { label: 'Super Admin', href: crmPath(crm, '/super-admin/dashboard') },
            { label: 'Tenants' },
            { label: 'All Tenants', href: listPath },
            { label: 'Not found' },
          ]}
          badge={<CrmBadge crm={crm} />}
        />
        <EmptyResults
          icon={UsersRoundIcon}
          title="No such tenant"
          description="It may belong to the other CRM, or it may not exist."
        />
        <div>
          <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to all tenants
          </Link>
        </div>
      </div>
    )
  }

  const problem = loginAsProblem(tenant)
  const tenantSessions = sessions.filter((s) => s.targetTenantId === tenant.id).slice(0, 5)
  const { period } = profile
  const price = plan ? `${formatMoney(plan.priceMonthly, plan.currency)} per month` : '–'

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title={tenant.name}
        description={`${BUSINESS_TYPE_LABEL[tenant.businessType]} in ${tenant.headquarters.city}, ${tenant.headquarters.state}. Tenant ${tenant.id} of the ${crmLabel}.`}
        crumbs={[
          { label: 'Super Admin', href: crmPath(crm, '/super-admin/dashboard') },
          { label: 'Tenants' },
          { label: 'All Tenants', href: listPath },
          { label: tenant.name },
        ]}
        badge={<TenantStatusBadge status={tenant.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              All tenants
            </Link>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit tenant
            </Button>
            {TENANT_ACTIONS[tenant.status].changePlan && (
              <Button variant="outline" onClick={() => setChangingPlan(true)}>
                <RepeatIcon data-icon="inline-start" aria-hidden />
                Change plan
              </Button>
            )}
            <Button onClick={() => setLoggingIn(true)} disabled={!canLoginAs(tenant)}>
              <LogInIcon data-icon="inline-start" aria-hidden />
              Login as tenant
            </Button>
          </div>
        }
      />
      {problem && (
        <Alert>
          <LogInIcon aria-hidden />
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}

      <StatGrid>
        <StatCard
          label="Total users"
          value={formatNumber(profile.users)}
          hint={`of ${formatNumber(profile.seatLimit)} seats`}
          icon={UsersIcon}
        />
        <StatCard
          label="Total teams"
          value={formatNumber(profile.teams)}
          hint="In this CRM"
          icon={UsersRoundIcon}
        />
        <StatCard
          label="Total leads"
          value={formatNumber(profile.leads)}
          hint="In this CRM"
          icon={TargetIcon}
        />
        <StatCard
          label="Add-ons and modules"
          value={profile.addOns.length + profile.optionalModules.length}
          hint={`${profile.addOns.length} add-ons, ${profile.optionalModules.length} optional`}
          icon={PuzzleIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Plan</CardTitle>
          <CardDescription>The plan the tenant is on now, and the dates it runs between.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex items-start gap-3 rounded-xl border p-4">
              <CalendarDaysIcon aria-hidden className="text-primary mt-0.5 size-5" />
              <div className="flex flex-col">
                <span className="text-muted-foreground text-xs">Plan start date</span>
                <span className="font-medium">{formatDate(period.startsAt)}</span>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border p-4">
              <CalendarClockIcon aria-hidden className="text-primary mt-0.5 size-5" />
              <div className="flex flex-col">
                <span className="text-muted-foreground text-xs">Plan end date</span>
                <span className="font-medium">{period.endsAt ? formatDate(period.endsAt) : '–'}</span>
                <span className="text-muted-foreground text-xs">
                  {period.endsLabel}
                  {period.daysLeft !== null ? ` · ${period.daysLeft} days left` : ''}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border p-4">
              <RepeatIcon aria-hidden className="text-primary mt-0.5 size-5" />
              <div className="flex flex-col">
                <span className="text-muted-foreground text-xs">Active plan</span>
                <span className="font-medium">{planName(plans, tenant.planId)}</span>
                <span className="text-muted-foreground text-xs">
                  {price}, billed {period.interval === 'ANNUAL' ? 'yearly' : 'monthly'}
                </span>
              </div>
            </div>
          </div>
          {tenant.downgradedFromPlanId && (
            <p className="text-sm">
              Downgraded from {planName(plans, tenant.downgradedFromPlanId)}.
              {tenant.readOnlyFeatures.length > 0 && ' Read-only now:'}
            </p>
          )}
          {tenant.readOnlyFeatures.length > 0 && (
            <ul className="flex flex-wrap gap-1" aria-label="Read-only features">
              {tenant.readOnlyFeatures.map((f) => (
                <li key={f}>
                  <Badge variant="outline">{f}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Credits and usage</CardTitle>
          <CardDescription>
            What the plan gives and what the tenant has used. Sample usage: nothing here is metered.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-4 md:grid-cols-2" aria-label="Credits and usage">
            {profile.meters.map((m) => (
              <MeterCard key={m.key} meter={m} />
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <ModuleList title="Add-ons in use" empty="No add-on is in use." items={profile.addOns} />
        <ModuleList
          title="Optional modules in use"
          empty="No optional module is in use."
          items={profile.optionalModules}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tenant</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <DetailList
              items={[
                { label: 'Tenant ID', value: <span className="font-mono text-xs">{tenant.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Business type', value: BUSINESS_TYPE_LABEL[tenant.businessType] },
                { label: 'Domain', value: tenant.primaryDomain },
                { label: 'Time zone', value: tenant.timezone },
                {
                  label: 'Partner',
                  value: tenant.resellerId ? resellerName(tenant.resellerId) : 'Direct, no partner',
                },
                { label: 'Contact person', value: tenant.contactName },
                { label: 'Email', value: tenant.contactEmail || '–' },
                { label: 'Phone', value: tenant.contactPhone || '–' },
                {
                  label: 'Setup wizard',
                  value: `${tenant.onboardingPercent}%, ${tenant.onboardingStatus.toLowerCase().replace('_', ' ')}`,
                },
              ]}
            />
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>History</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                items={[
                  { label: 'Created', value: formatDateTime(tenant.createdAt) },
                  { label: 'Provisioned by', value: userName(tenant.provisionedByUserId) },
                  {
                    label: 'Application',
                    value: tenant.applicationId ? (
                      <span className="font-mono text-xs">{tenant.applicationId}</span>
                    ) : (
                      'Created by an admin'
                    ),
                  },
                  {
                    label: 'Last activity',
                    value: tenant.lastActivityAt ? formatDateTime(tenant.lastActivityAt) : 'None yet',
                  },
                  ...(tenant.trialEndsAt
                    ? [{ label: 'Trial ends', value: formatDateTime(tenant.trialEndsAt) }]
                    : []),
                  ...(tenant.suspendedAt
                    ? [
                        { label: 'Suspended', value: formatDateTime(tenant.suspendedAt) },
                        { label: 'Reason', value: suspensionLabel(tenant.suspensionReason) },
                      ]
                    : []),
                  ...(tenant.cancelledAt
                    ? [{ label: 'Cancelled', value: formatDateTime(tenant.cancelledAt) }]
                    : []),
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Login As sessions</CardTitle>
              <CardDescription>
                {tenantSessions.length === 0
                  ? 'No Super Admin has logged in as this tenant yet.'
                  : 'The latest times a Super Admin logged in as this tenant.'}
              </CardDescription>
            </CardHeader>
            {tenantSessions.length > 0 && (
              <CardContent>
                <ul className="flex flex-col divide-y" aria-label="Login As sessions">
                  {tenantSessions.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        {userName(s.adminUserId)} as {targetName(s)}
                        <span className="text-muted-foreground block text-xs">
                          {formatDateTime(s.startedAt)}
                        </span>
                      </span>
                      <Badge variant="outline">{s.status === 'ACTIVE' ? 'Active' : 'Ended'}</Badge>
                    </li>
                  ))}
                </ul>
              </CardContent>
            )}
          </Card>
        </div>
      </div>

      <TenantFormDialog
        crm={crm}
        tenant={tenant}
        tenants={tenants}
        plans={plans}
        open={editing}
        onOpenChange={setEditing}
      />
      <ChangePlanDialog
        crm={crm}
        tenant={tenant}
        plans={plans}
        open={changingPlan}
        onOpenChange={setChangingPlan}
      />
      <LoginAsDialog crm={crm} tenant={tenant} open={loggingIn} onOpenChange={setLoggingIn} />
    </div>
  )
}
