'use client'

import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeIcon,
  GaugeIcon,
  HeartPulseIcon,
  PlayIcon,
  RefreshCwIcon,
  ServerIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { StatusBadge as Pill } from '@/components/admin/status-badge'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { LineTrendCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import {
  incidentRows,
  jobRows,
  serviceRows,
  type IncidentRow,
  type IncidentStatus,
  type JobRow,
  type ServiceRow,
  type ServiceStatus,
} from '@/mocks/admin-ops/infra'

const STATUS_LABEL: Record<ServiceStatus, string> = {
  OPERATIONAL: 'Operational',
  DEGRADED: 'Degraded',
  OUTAGE: 'Outage',
}
const ServiceBadge = makeBadge(STATUS_LABEL, {
  OPERATIONAL: 'success',
  DEGRADED: 'warning',
  OUTAGE: 'danger',
})
const INCIDENT_LABEL: Record<IncidentStatus, string> = {
  INVESTIGATING: 'Investigating',
  MONITORING: 'Monitoring',
  RESOLVED: 'Resolved',
}
const IncidentBadge = makeBadge(INCIDENT_LABEL, {
  INVESTIGATING: 'danger',
  MONITORING: 'warning',
  RESOLVED: 'success',
})
const HOURS = Array.from({ length: 24 }, (_, i) => `${String((i + 16) % 24).padStart(2, '0')}:00`)

/**
 * System health, common to both CRMs. Every metric is mock/demo data generated for this prototype: nothing here is
 * connected to production infrastructure or measures a live system. "Run health check" and "Run now" are simulations.
 */
export function SystemHealthPage({ crm }: { crm: CrmModule }) {
  const services = useCollection<ServiceRow>('health-services', serviceRows)
  const incidents = useCollection<IncidentRow>('health-incidents', incidentRows)
  const jobs = useCollection<JobRow>('health-jobs', jobRows)
  const rows = services.rows
  const worst: ServiceStatus = rows.some((s) => s.status === 'OUTAGE')
    ? 'OUTAGE'
    : rows.some((s) => s.status === 'DEGRADED')
      ? 'DEGRADED'
      : 'OPERATIONAL'
  const avg = (pick: (s: ServiceRow) => number) =>
    rows.reduce((n, s) => n + pick(s), 0) / Math.max(1, rows.length)
  const latency = HOURS.map((label, i) => ({
    label,
    api: rows.find((s) => s.id === 'svc_api')?.latencySeries[i] ?? 0,
    database: rows.find((s) => s.id === 'svc_db')?.latencySeries[i] ?? 0,
    jobs: rows.find((s) => s.id === 'svc_jobs')?.latencySeries[i] ?? 0,
  }))
  const errors = HOURS.map((label, i) => ({
    label,
    api: rows.find((s) => s.id === 'svc_api')?.errorSeries[i] ?? 0,
    webhooks: rows.find((s) => s.id === 'svc_webhooks')?.errorSeries[i] ?? 0,
  }))
  const openIncidents = incidents.rows.filter((i) => i.status !== 'RESOLVED').length

  const check = () => {
    const at = services.now()
    for (const s of rows) services.patch(s.id, { lastCheckedAt: at })
    notify.success(
      'Health check finished (simulated)',
      'Every service was re-read from the sample data. No real system was checked.',
    )
  }
  const runJob = (job: JobRow) => {
    jobs.patch(job.id, { lastRunStatus: 'SUCCESS', lastRunAt: jobs.now(), lastError: null })
    notify.success('Job run (simulated)', `${job.name} was marked as run. Nothing was executed.`)
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="System Health"
        description="Service status, performance and incidents of the platform. Common to both CRMs."
        crumbs={sectionCrumbs(crm, 'Infrastructure & Settings', 'System Health')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button variant="outline" onClick={check}>
            <RefreshCwIcon data-icon="inline-start" aria-hidden />
            Run health check
          </Button>
        }
      />
      <Alert>
        <HeartPulseIcon aria-hidden />
        <AlertTitle>Demo data</AlertTitle>
        <AlertDescription>
          All metrics on this page are simulated. They are not measured from production and say nothing about
          the real platform.
        </AlertDescription>
      </Alert>
      <section
        aria-label="Overall status"
        className="flex flex-wrap items-center gap-3 rounded-xl border p-4"
      >
        <ServiceBadge value={worst} />
        <p className="text-sm">
          {worst === 'OPERATIONAL'
            ? 'All services are operational.'
            : worst === 'DEGRADED'
              ? `${rows.filter((s) => s.status !== 'OPERATIONAL').length} service(s) are degraded.`
              : 'A service is down.'}{' '}
          Last checked {formatDateTime(rows[0]?.lastCheckedAt)}.
        </p>
      </section>
      <StatGrid>
        <StatCard
          label="Services healthy"
          value={`${rows.filter((s) => s.status === 'OPERATIONAL').length} of ${rows.length}`}
          hint="Operational"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Average uptime (30 days)"
          value={`${avg((s) => s.uptime30d).toFixed(2)}%`}
          hint="Across services (mock)"
          icon={ServerIcon}
        />
        <StatCard
          label="API latency (p95)"
          value={`${rows.find((s) => s.id === 'svc_api')?.latencyP95Ms ?? 0} ms`}
          hint="API gateway (mock)"
          icon={GaugeIcon}
        />
        <StatCard
          label="Open incidents"
          value={openIncidents}
          hint="Investigating or monitoring"
          icon={AlertTriangleIcon}
          valueClassName={openIncidents ? 'text-destructive' : undefined}
        />
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-2">
        <LineTrendCard
          title="Latency, last 24 hours"
          description="Hourly p95 latency in milliseconds (mock)."
          data={latency}
          series={[
            { key: 'api', label: 'API gateway', color: 'var(--chart-1)' },
            { key: 'database', label: 'Database', color: 'var(--chart-3)' },
            { key: 'jobs', label: 'Background jobs', color: 'var(--chart-5)' },
          ]}
          isMoney={false}
        />
        <LineTrendCard
          title="Error rate, last 24 hours"
          description="Hourly error rate in percent (mock)."
          data={errors}
          series={[
            { key: 'api', label: 'API gateway', color: 'var(--chart-1)' },
            { key: 'webhooks', label: 'Webhook delivery', color: 'var(--chart-4)' },
          ]}
          isMoney={false}
        />
      </div>
      <Tabs defaultValue="services" className="gap-4">
        <TabsList>
          <TabsTrigger value="services">Services</TabsTrigger>
          <TabsTrigger value="incidents">Incident history</TabsTrigger>
          <TabsTrigger value="jobs">Background jobs</TabsTrigger>
        </TabsList>
        <TabsContent value="services">
          <ResourceView<ServiceRow>
            data={services}
            noun="services"
            caption="Service health"
            searchLabel="Search services"
            searchPlaceholder="Search by service or category"
            searchText={(s) => `${s.name} ${s.category} ${s.description}`}
            rowLabel={(s) => s.name}
            emptyIcon={ServerIcon}
            sortValues={{
              name: (s) => s.name,
              status: (s) => s.status,
              uptime: (s) => s.uptime30d,
              latency: (s) => s.latencyP95Ms,
              errors: (s) => s.errorRatePct,
            }}
            initialSort={{ columnId: 'name', direction: 'asc' }}
            filters={[
              {
                id: 'status',
                label: 'Status',
                allLabel: 'All statuses',
                options: optionsOf(STATUS_LABEL),
                predicate: (s, v) => s.status === v,
              },
            ]}
            columns={(view) => [
              {
                id: 'name',
                header: 'Service',
                sortable: true,
                className: 'whitespace-normal',
                cell: (s) => (
                  <div className="flex min-w-0 flex-col">
                    <button
                      type="button"
                      className="text-primary text-left underline-offset-4 hover:underline"
                      onClick={() => view.open(s)}
                    >
                      {s.name}
                    </button>
                    <span className="text-muted-foreground text-xs">{s.category}</span>
                  </div>
                ),
              },
              {
                id: 'status',
                header: 'Status',
                sortable: true,
                cell: (s) => <ServiceBadge value={s.status} />,
              },
              {
                id: 'uptime',
                header: 'Uptime (30d)',
                sortable: true,
                hideBelow: 'sm',
                className: 'tabular-nums',
                cell: (s) => `${s.uptime30d}%`,
              },
              {
                id: 'latency',
                header: 'p95 latency',
                sortable: true,
                hideBelow: 'md',
                className: 'tabular-nums',
                cell: (s) => `${s.latencyP95Ms} ms`,
              },
              {
                id: 'errors',
                header: 'Error rate',
                sortable: true,
                hideBelow: 'md',
                className: 'tabular-nums',
                cell: (s) => `${s.errorRatePct}%`,
              },
              {
                id: 'cpu',
                header: 'CPU / memory',
                hideBelow: 'xl',
                className: 'tabular-nums',
                cell: (s) => `${s.cpuPct}% / ${s.memoryPct}%`,
              },
            ]}
            actions={(s, view) => [{ label: 'View service', icon: EyeIcon, onSelect: () => view.open(s) }]}
            details={{
              title: (s) => (
                <>
                  <span>{s.name}</span>
                  <ServiceBadge value={s.status} />
                </>
              ),
              description: (s) => s.description,
              body: (s) => (
                <>
                  <DetailList
                    items={[
                      { label: 'Category', value: s.category },
                      { label: 'Uptime (30 days)', value: `${s.uptime30d}%` },
                      { label: 'p95 latency', value: `${s.latencyP95Ms} ms` },
                      { label: 'Error rate', value: `${s.errorRatePct}%` },
                      { label: 'CPU', value: `${s.cpuPct}%` },
                      { label: 'Memory', value: `${s.memoryPct}%` },
                      { label: 'Last checked', value: formatDateTime(s.lastCheckedAt) },
                    ]}
                  />
                  <DetailsSection title="Incidents">
                    <ul className="text-sm">
                      {incidents.rows
                        .filter((i) => i.serviceId === s.id)
                        .map((i) => (
                          <li key={i.id}>
                            {i.title} ({INCIDENT_LABEL[i.status].toLowerCase()})
                          </li>
                        ))}
                      {incidents.rows.every((i) => i.serviceId !== s.id) && (
                        <li className="text-muted-foreground">No incidents.</li>
                      )}
                    </ul>
                  </DetailsSection>
                  <Alert>
                    <AlertDescription>Mock/demo metrics. Not measured from a live system.</AlertDescription>
                  </Alert>
                </>
              ),
            }}
          />
        </TabsContent>
        <TabsContent value="incidents">
          <ResourceView<IncidentRow>
            data={incidents}
            noun="incidents"
            caption="Incident history"
            searchLabel="Search incidents"
            searchPlaceholder="Search by title or service"
            searchText={(i) =>
              `${i.title} ${i.summary} ${rows.find((s) => s.id === i.serviceId)?.name ?? ''}`
            }
            rowLabel={(i) => i.title}
            emptyIcon={AlertTriangleIcon}
            dateFilter={{ label: 'Started', value: (i) => i.startedAt }}
            sortValues={{
              started: (i) => Date.parse(i.startedAt),
              title: (i) => i.title,
              status: (i) => i.status,
            }}
            initialSort={{ columnId: 'started', direction: 'desc' }}
            filters={[
              {
                id: 'status',
                label: 'Incident status',
                allLabel: 'All statuses',
                options: optionsOf(INCIDENT_LABEL),
                predicate: (i, v) => i.status === v,
              },
              {
                id: 'severity',
                label: 'Severity',
                allLabel: 'Any severity',
                options: [
                  { value: 'MINOR', label: 'Minor' },
                  { value: 'MAJOR', label: 'Major' },
                ],
                predicate: (i, v) => i.severity === v,
              },
            ]}
            columns={(view) => [
              { id: 'started', header: 'Started', sortable: true, cell: (i) => formatDateTime(i.startedAt) },
              {
                id: 'title',
                header: 'Incident',
                sortable: true,
                className: 'whitespace-normal',
                cell: (i) => (
                  <button
                    type="button"
                    className="text-primary text-left underline-offset-4 hover:underline"
                    onClick={() => view.open(i)}
                  >
                    {i.title}
                  </button>
                ),
              },
              {
                id: 'service',
                header: 'Service',
                hideBelow: 'md',
                cell: (i) => rows.find((s) => s.id === i.serviceId)?.name,
              },
              { id: 'severity', header: 'Severity', hideBelow: 'sm', cell: (i) => humanize(i.severity) },
              {
                id: 'status',
                header: 'Status',
                sortable: true,
                cell: (i) => <IncidentBadge value={i.status} />,
              },
            ]}
            actions={(i) =>
              i.status === 'RESOLVED'
                ? []
                : [
                    {
                      label: 'Mark resolved',
                      icon: CheckCircle2Icon,
                      onSelect: () => {
                        incidents.patch(i.id, { status: 'RESOLVED', resolvedAt: incidents.now() })
                        notify.success('Incident resolved', 'Marked in this session only.')
                      },
                    },
                  ]
            }
            details={{
              title: (i) => (
                <>
                  <span>{i.title}</span>
                  <IncidentBadge value={i.status} />
                </>
              ),
              description: (i) => `${i.id} · ${rows.find((s) => s.id === i.serviceId)?.name}`,
              body: (i) => (
                <>
                  <p className="text-sm">{i.summary}</p>
                  <DetailList
                    items={[
                      { label: 'Severity', value: humanize(i.severity) },
                      { label: 'Started', value: formatDateTime(i.startedAt) },
                      {
                        label: 'Resolved',
                        value: i.resolvedAt ? formatDateTime(i.resolvedAt) : 'Not resolved',
                      },
                    ]}
                  />
                </>
              ),
            }}
          />
        </TabsContent>
        <TabsContent value="jobs">
          <ResourceView<JobRow>
            data={jobs}
            noun="jobs"
            caption="Background jobs"
            searchLabel="Search jobs"
            searchPlaceholder="Search by job name or key"
            searchText={(j) => `${j.name} ${j.jobKey}`}
            rowLabel={(j) => j.name}
            emptyIcon={ClockIcon}
            sortValues={{
              name: (j) => j.name,
              last: (j) => (j.lastRunAt ? Date.parse(j.lastRunAt) : 0),
              status: (j) => j.lastRunStatus,
            }}
            initialSort={{ columnId: 'name', direction: 'asc' }}
            filters={[
              {
                id: 'enabled',
                label: 'State',
                allLabel: 'Enabled and disabled',
                options: [
                  { value: 'ON', label: 'Enabled' },
                  { value: 'OFF', label: 'Disabled' },
                ],
                predicate: (j, v) => j.enabled === (v === 'ON'),
              },
            ]}
            columns={() => [
              {
                id: 'name',
                header: 'Job',
                sortable: true,
                className: 'whitespace-normal',
                cell: (j) => (
                  <div className="flex flex-col">
                    <span>{j.name}</span>
                    <span className="text-muted-foreground font-mono text-xs">
                      {j.cron} {j.timezone}
                    </span>
                  </div>
                ),
              },
              {
                id: 'enabled',
                header: 'State',
                cell: (j) => (
                  <Pill tone={j.enabled ? 'success' : 'neutral'}>{j.enabled ? 'Enabled' : 'Disabled'}</Pill>
                ),
              },
              {
                id: 'status',
                header: 'Last run',
                sortable: true,
                hideBelow: 'sm',
                cell: (j) => humanize(j.lastRunStatus),
              },
              {
                id: 'last',
                header: 'When',
                sortable: true,
                hideBelow: 'md',
                cell: (j) => (j.lastRunAt ? formatDateTime(j.lastRunAt) : 'Never'),
              },
            ]}
            actions={(j) => [
              { label: 'Run now (simulated)', icon: PlayIcon, onSelect: () => runJob(j) },
              j.enabled
                ? {
                    label: 'Disable',
                    icon: ActivityIcon,
                    separated: true,
                    destructive: true,
                    onSelect: () => {
                      jobs.patch(j.id, { enabled: false })
                      notify.success('Job disabled', 'Changed in this session only.')
                    },
                  }
                : {
                    label: 'Enable',
                    icon: ActivityIcon,
                    separated: true,
                    onSelect: () => {
                      jobs.patch(j.id, { enabled: true })
                      notify.success('Job enabled', 'Changed in this session only.')
                    },
                  },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
