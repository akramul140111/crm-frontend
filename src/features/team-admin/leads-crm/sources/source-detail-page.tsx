'use client'

import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CheckIcon,
  CircleAlertIcon,
  GaugeIcon,
  KeyRoundIcon,
  MegaphoneIcon,
  PlugZapIcon,
  TrendingUpIcon,
  UnplugIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  formatAgo,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { formatMinutes } from '@/features/team-admin/dashboard/dashboard-data'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import {
  FieldGrid,
  MiniTable,
  SectionCard,
  Status,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { LeadStatusBadge } from '@/features/team-admin/leads-crm/leads/leads-ui'
import { sourceCategoryLabel } from '@/features/team-admin/leads-crm/leads-data'
import { SourceConnectDialog } from '@/features/team-admin/leads-crm/sources/source-connect-dialog'
import {
  MODE_LABEL,
  STATE_LABEL,
  STATE_TONE,
  connectSteps,
  connectionState,
  howLeadsArrive,
  integrationOf,
  leadsOfSource,
  maskCredential,
  maskKey,
  sourceActivity,
  syncLogsOf,
} from '@/features/team-admin/leads-crm/sources/source-detail-data'
import type { LeadSource } from '@/features/team-admin/leads-crm/types'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { connectionDisconnected, sourceToggled } from '@/redux/team-admin/leads-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'
import { cn } from '@/lib/utils'

const NEWEST = 5
const ALL_LEADS = 25

function Kpi({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof UsersIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="source-kpi">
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
 * One lead source's own page, `/team-admin/<crm>/lead-sources/<id>`, for both CRMs: how its leads do, how they arrive,
 * and for a source behind an outside service how to connect it (the steps, the account, the credential masked, who set it
 * up and when), its sync history and its leads. A person with permission to update leads can turn the source on or off
 * and connect, reconnect or disconnect its service. A source that does not serve this CRM or does not exist is "not found".
 */
export function SourceDetailPage({ sourceId }: { sourceId: string }) {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  const source = scope.sources.find((s) => s.id === sourceId)
  if (!source) return <SourceNotFound scope={scope} />
  return <SourceDetailView scope={scope} source={source} />
}

function SourceNotFound({ scope }: { scope: TenantLeads }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.people.crm}>
      <EmptyResults
        icon={PlugZapIcon}
        title="Lead source not found"
        description="This source does not exist, or does not serve this CRM."
        action={
          <Link
            href={crmPath(scope.people.crm, '/team-admin/lead-sources')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Lead Sources
          </Link>
        }
      />
    </div>
  )
}

function SourceDetailView({ scope, source }: { scope: TenantLeads; source: LeadSource }) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const canUpdate = people.can('lead:update')
  const integration = integrationOf(source)
  const connection = source.integrationId
    ? (scope.connections.find((c) => c.integrationId === source.integrationId) ?? null)
    : null
  const state = connectionState(source, scope.connections)
  const on = !scope.switchedOff.has(source.id)
  const activity = useMemo(() => sourceActivity(source.id, scope.leads), [source.id, scope.leads])
  const leads = useMemo(() => leadsOfSource(source.id, scope.leads), [source.id, scope.leads])
  const logs = syncLogsOf(connection?.id ?? null, people.tenantId)
  const steps = connectSteps({
    mode: integration?.phase1Mode ?? null,
    provider: integration?.name ?? null,
    state,
    hasSynced: Boolean(connection?.lastSyncAt),
    on,
  })

  const tabs = [
    { value: 'overview', label: 'Overview' },
    ...(integration
      ? [
          { value: 'connection', label: 'Connection' },
          { value: 'sync', label: 'Sync history' },
        ]
      : []),
    { value: 'leads', label: 'Leads' },
  ]
  const asked = useSearchParams().get('tab')
  const [tab, setTab] = useState(() => tabs.find((t) => t.value === asked)?.value ?? 'overview')
  const [connecting, setConnecting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const nameOf = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Not recorded'
  }
  const agentName = (id: string | null) => (id ? nameOf(id) : 'Not assigned')
  const provider = integration?.name ?? null

  const toggle = () => {
    dispatch(sourceToggled({ tenantId: people.tenantId, sourceId: source.id }))
    notify.success(on ? 'Source turned off' : 'Source turned on', `${source.name} in this session only.`)
  }
  const disconnect = () => {
    if (!connection || !integration) return
    dispatch(connectionDisconnected({ tenantId: people.tenantId, integrationId: integration.id }))
    dispatch(
      auditLogged({
        tenantId: people.tenantId,
        action: 'INTEGRATION_DISCONNECTED',
        category: 'CONFIGURATION',
        entityType: 'INTEGRATION_CONFIGURATION',
        entityId: connection.id,
        changes: [{ field: 'status', oldValue: connection.status, newValue: 'DISCONNECTED' }],
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Disconnected', `${integration.name} is disconnected in this session only.`)
  }

  const newestLeadsTable = (rows: typeof leads, caption: string) => (
    <MiniTable
      caption={caption}
      rows={rows}
      getKey={(l) => l.id}
      empty="No lead has come from this source yet."
      columns={[
        {
          header: 'Lead',
          cell: (l) => (
            <Link
              href={leadHref(people.crm, l.id)}
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              {l.contactName}
            </Link>
          ),
        },
        { header: 'Status', cell: (l) => <LeadStatusBadge status={l.status} /> },
        { header: 'Owner', cell: (l) => agentName(l.primaryAgentUserId) },
        {
          header: 'Value',
          cell: (l) => (l.estimatedValue == null ? '—' : usd(l.estimatedValue)),
          className: 'tabular-nums',
        },
        { header: 'Came in', cell: (l) => formatDate(l.createdAt) },
      ]}
    />
  )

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
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/lead-sources')} />}>
              Lead Sources
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{source.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="source-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              {source.category === 'PAID_ADS' ? (
                <MegaphoneIcon aria-hidden className="size-7" />
              ) : (
                <PlugZapIcon aria-hidden className="size-7" />
              )}
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{source.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{sourceCategoryLabel(source.category)}</Badge>
                <StatusBadge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</StatusBadge>
                <StatusBadge tone={on ? 'success' : 'neutral'}>{on ? 'Taking leads' : 'Off'}</StatusBadge>
                <Badge variant="secondary">
                  {source.isSystem ? 'Built in to the platform' : 'Added by you'}
                </Badge>
              </div>
              <p className="text-muted-foreground max-w-prose text-sm">{howLeadsArrive(source, provider)}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={crmPath(people.crm, '/team-admin/lead-sources')}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to Lead Sources
            </Link>
            {canUpdate && (
              <label className="flex items-center gap-2 text-sm font-medium">
                <Switch aria-label={`${source.name} takes leads`} checked={on} onCheckedChange={toggle} />
                {on ? 'On' : 'Off'}
              </label>
            )}
          </div>
        </div>
        <div
          role="group"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
          aria-label="How the source has done"
        >
          <Kpi icon={UsersIcon} label="Leads" value={activity.leads} note="From this source" />
          <Kpi
            icon={TrendingUpIcon}
            label="Converted"
            value={activity.conversionPct == null ? '—' : `${activity.conversionPct}%`}
            note={`${activity.converted} of ${activity.leads} leads`}
          />
          <Kpi
            icon={WalletIcon}
            label="Pipeline value"
            value={activity.value === 0 ? '—' : usd(activity.value)}
          />
          <Kpi
            icon={GaugeIcon}
            label="Avg first response"
            value={
              activity.avgFirstResponseMinutes == null ? '—' : formatMinutes(activity.avgFirstResponseMinutes)
            }
          />
          <Kpi
            icon={CalendarClockIcon}
            label="Last lead"
            value={activity.lastLeadAt ? formatDate(activity.lastLeadAt) : 'None yet'}
          />
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Lead source sections" className="max-w-full">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <SectionCard
              id="source-how"
              title="How leads arrive"
              description={howLeadsArrive(source, provider)}
            >
              <FieldGrid
                className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                items={[
                  { label: 'Kind', value: sourceCategoryLabel(source.category) },
                  { label: 'Connection', value: STATE_LABEL[state] },
                  { label: 'Service', value: provider },
                  {
                    label: 'How it connects',
                    value: integration
                      ? (MODE_LABEL[integration.phase1Mode] ?? humanize(integration.phase1Mode))
                      : null,
                  },
                  { label: 'Taking leads', value: on ? 'Yes' : 'No: its new leads are not taken in' },
                  { label: 'Serves', value: source.verticals.map(humanize).join(' and ') },
                ]}
              />
            </SectionCard>

            <SectionCard
              id="source-status"
              title="Where its leads stand"
              description={
                activity.leads === 0
                  ? 'No lead has come from this source yet.'
                  : `${activity.leads} leads by status.`
              }
            >
              {activity.byStatus.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nothing to show until a lead comes in.</p>
              ) : (
                <ul className="flex flex-col gap-3" aria-label="Leads by status">
                  {activity.byStatus.map((s) => (
                    <li key={s.status} className="flex flex-col gap-1">
                      <span className="flex items-center justify-between gap-3 text-sm">
                        <span>{s.label}</span>
                        <span className="font-medium tabular-nums">{s.count}</span>
                      </span>
                      <span className="bg-muted h-2 overflow-hidden rounded-full" aria-hidden>
                        <span
                          className="bg-primary block h-full rounded-full"
                          style={{ width: `${Math.round((s.count / activity.leads) * 100)}%` }}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <SectionCard
            id="source-newest"
            title="Newest leads"
            action={
              leads.length > NEWEST ? (
                <Button variant="ghost" size="sm" onClick={() => setTab('leads')}>
                  See all {leads.length}
                </Button>
              ) : undefined
            }
          >
            {newestLeadsTable(leads.slice(0, NEWEST), 'Newest leads')}
          </SectionCard>
        </TabsContent>

        {integration && (
          <TabsContent value="connection" className="flex flex-col gap-6">
            {state === 'ATTENTION' && (
              <Alert variant="destructive">
                <CircleAlertIcon aria-hidden />
                <AlertDescription>
                  {connection?.lastError ??
                    `This connection is ${humanize(connection?.status ?? 'unknown').toLowerCase()}.`}{' '}
                  Reconnect {integration.name} to take its leads in again.
                </AlertDescription>
              </Alert>
            )}
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <SectionCard
                id="source-connection"
                title="Connection"
                description={`${integration.name} · ${MODE_LABEL[integration.phase1Mode] ?? humanize(integration.phase1Mode)}`}
                action={
                  canUpdate ? (
                    <span className="flex gap-2">
                      <Button
                        size="sm"
                        variant={connection ? 'outline' : 'default'}
                        onClick={() => setConnecting(true)}
                      >
                        <KeyRoundIcon data-icon="inline-start" aria-hidden />
                        {connection ? 'Reconnect' : 'Connect'}
                      </Button>
                      {state === 'CONNECTED' && (
                        <Button size="sm" variant="outline" onClick={() => setDisconnecting(true)}>
                          <UnplugIcon data-icon="inline-start" aria-hidden />
                          Disconnect
                        </Button>
                      )}
                    </span>
                  ) : undefined
                }
              >
                {connection ? (
                  <FieldGrid
                    className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                    items={[
                      {
                        label: 'Status',
                        value: (
                          <StatusBadge tone={connection.status === 'CONNECTED' ? 'success' : 'danger'}>
                            {humanize(connection.status)}
                          </StatusBadge>
                        ),
                      },
                      {
                        label: 'Account',
                        value: (connection.settings.accountName as string | undefined) ?? null,
                      },
                      {
                        label: 'Credential',
                        value: <span className="font-mono">{maskCredential(connection.credentialRef)}</span>,
                      },
                      {
                        label: 'API key',
                        value: <span className="font-mono">{maskKey(connection.keyHint)}</span>,
                      },
                      { label: 'Connected by', value: nameOf(connection.connectedByUserId) },
                      {
                        label: 'Connected on',
                        value: connection.connectedAt ? formatDateTime(connection.connectedAt) : null,
                      },
                      {
                        label: 'Last sync',
                        value: connection.lastSyncAt
                          ? `${formatAgo(connection.lastSyncAt)} (${formatDateTime(connection.lastSyncAt)})`
                          : 'Never synced',
                      },
                      ...Object.entries(connection.settings)
                        .filter(([k]) => k !== 'accountName')
                        .map(([k, v]) => ({ label: humanize(k), value: String(v) })),
                    ]}
                  />
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {integration.name} is not connected. Choose Connect and follow the steps to bring its
                    leads in.
                  </p>
                )}
                <p className="text-muted-foreground text-xs">
                  The key is never kept here: only a reference to where it is stored and its last four
                  characters.
                </p>
              </SectionCard>

              <SectionCard id="source-steps" title="How to connect" description="Follow the steps in order.">
                <ol className="flex flex-col gap-4" aria-label="Steps to connect">
                  {steps.map((s, i) => (
                    <li key={s.id} className="flex gap-3" data-done={s.done}>
                      <span
                        aria-hidden
                        className={cn(
                          'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular-nums',
                          s.done
                            ? 'bg-success text-primary-foreground border-transparent'
                            : 'text-muted-foreground',
                        )}
                      >
                        {s.done ? <CheckIcon className="size-3.5" /> : i + 1}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium">
                          {s.title}
                          {s.done && <span className="sr-only"> (done)</span>}
                        </span>
                        <span className="text-muted-foreground text-xs">{s.detail}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </SectionCard>
            </div>
          </TabsContent>
        )}

        {integration && (
          <TabsContent value="sync" className="flex flex-col gap-6">
            <SectionCard
              id="source-sync"
              title="Sync history"
              description="Each time the connection brought records in, newest first."
            >
              <MiniTable
                caption="Sync history"
                rows={logs}
                getKey={(l) => l.id}
                empty={
                  connection ? 'This connection has not synced yet.' : 'Connect the service to see its syncs.'
                }
                columns={[
                  { header: 'Started', cell: (l) => formatDateTime(l.startedAt) },
                  { header: 'Direction', cell: (l) => humanize(l.direction) },
                  { header: 'Result', cell: (l) => <Status value={l.status} /> },
                  { header: 'Records', cell: (l) => l.recordsProcessed, className: 'tabular-nums' },
                  { header: 'Failed', cell: (l) => l.recordsFailed, className: 'tabular-nums' },
                  {
                    header: 'Note',
                    cell: (l) =>
                      l.errorMessage ? (
                        <span className="text-destructive text-xs">{l.errorMessage}</span>
                      ) : (
                        '—'
                      ),
                  },
                ]}
              />
            </SectionCard>
          </TabsContent>
        )}

        <TabsContent value="leads" className="flex flex-col gap-6">
          <SectionCard
            id="source-leads"
            title="Leads from this source"
            description={
              leads.length > ALL_LEADS
                ? `The newest ${ALL_LEADS} of ${leads.length}.`
                : `${leads.length} in all, newest first.`
            }
          >
            {newestLeadsTable(leads.slice(0, ALL_LEADS), 'Leads from this source')}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {integration && (
        <>
          <SourceConnectDialog
            open={connecting}
            onOpenChange={setConnecting}
            scope={scope}
            integration={integration}
            connection={connection}
          />
          <ConfirmDialog
            open={disconnecting}
            onOpenChange={setDisconnecting}
            title={`Disconnect ${integration.name}?`}
            description="Its leads stop coming in. The leads it already sent stay, and you can connect it again."
            confirmLabel="Disconnect"
            destructive
            onConfirm={disconnect}
          />
        </>
      )}
    </div>
  )
}
