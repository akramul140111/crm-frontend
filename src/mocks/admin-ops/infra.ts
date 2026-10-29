import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { integrationConfigurations, integrationSyncLogs, integrations } from '@/mocks/modules/integrations'
import { systemJobs, webhooks } from '@/mocks/modules/platform-administration'

// ---- system health (all values are mock/demo data) ---------------------------------------------------------------

export type ServiceStatus = 'OPERATIONAL' | 'DEGRADED' | 'OUTAGE'

export interface ServiceRow {
  id: string
  name: string
  category: string
  description: string
  status: ServiceStatus
  uptime30d: number
  latencyP95Ms: number
  errorRatePct: number
  cpuPct: number
  memoryPct: number
  lastCheckedAt: string
  /** The last 24 hourly p95 latencies, oldest first, in milliseconds. */
  latencySeries: number[]
  /** The last 24 hourly error rates, oldest first, in percent. */
  errorSeries: number[]
}

const series = (id: string, base: number, spread: number): number[] => {
  let seed = [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 11)
  return Array.from({ length: 24 }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return Math.round((base + ((seed % 1000) / 1000) * spread) * 100) / 100
  })
}

const CHECKED = '2026-10-20T15:58:00Z'
const svc = (
  id: string,
  name: string,
  category: string,
  description: string,
  status: ServiceStatus,
  uptime: number,
  p95: number,
  err: number,
  cpu: number,
  mem: number,
): ServiceRow => ({
  id,
  name,
  category,
  description,
  status,
  uptime30d: uptime,
  latencyP95Ms: p95,
  errorRatePct: err,
  cpuPct: cpu,
  memoryPct: mem,
  lastCheckedAt: CHECKED,
  latencySeries: series(`${id}-lat`, p95 * 0.75, p95 * 0.5),
  errorSeries: series(`${id}-err`, err * 0.5, err),
})

export const serviceRows: readonly ServiceRow[] = [
  svc(
    'svc_api',
    'API gateway',
    'API',
    'Receives every request from the web app and portals.',
    'OPERATIONAL',
    99.98,
    182,
    0.12,
    41,
    56,
  ),
  svc(
    'svc_web',
    'Web application',
    'Application',
    'The Super Admin, team and portal front ends.',
    'OPERATIONAL',
    99.99,
    96,
    0.05,
    28,
    49,
  ),
  svc(
    'svc_db',
    'Primary database',
    'Database',
    'Tenant-scoped relational data. Queries must carry a tenant scope.',
    'OPERATIONAL',
    99.995,
    24,
    0.01,
    52,
    71,
  ),
  svc(
    'svc_jobs',
    'Background jobs',
    'Jobs',
    'Scheduled work such as billing activation, sync and scrubs.',
    'OPERATIONAL',
    99.9,
    310,
    0.4,
    37,
    62,
  ),
  svc(
    'svc_storage',
    'File storage',
    'Storage',
    'Loan documents and uploads.',
    'OPERATIONAL',
    99.97,
    140,
    0.08,
    18,
    44,
  ),
  svc(
    'svc_auth',
    'Authentication',
    'Identity',
    'Sign-in, MFA, sessions and SSO.',
    'OPERATIONAL',
    99.99,
    88,
    0.03,
    22,
    38,
  ),
  svc(
    'svc_webhooks',
    'Webhook delivery',
    'Integrations',
    'Delivers outgoing webhooks and retries failures.',
    'DEGRADED',
    98.7,
    920,
    3.4,
    44,
    58,
  ),
  svc(
    'svc_comms',
    'Messaging providers',
    'Communication',
    'SMS, email and telephony providers (mock).',
    'OPERATIONAL',
    99.8,
    260,
    0.9,
    25,
    41,
  ),
  svc(
    'svc_ai',
    'AI inference',
    'AI',
    'Model scoring and drafting (mock).',
    'OPERATIONAL',
    99.6,
    640,
    0.7,
    63,
    74,
  ),
]

export type IncidentStatus = 'INVESTIGATING' | 'MONITORING' | 'RESOLVED'

export interface IncidentRow {
  id: string
  title: string
  serviceId: string
  severity: 'MINOR' | 'MAJOR'
  status: IncidentStatus
  startedAt: string
  resolvedAt: string | null
  summary: string
}

export const incidentRows: readonly IncidentRow[] = [
  {
    id: 'inc_006',
    title: 'Underwriting decision webhook failing',
    serviceId: 'svc_webhooks',
    severity: 'MINOR',
    status: 'MONITORING',
    startedAt: '2026-10-19T08:10:00Z',
    resolvedAt: null,
    summary:
      'The endpoint for the underwriting decision feed returns errors. Deliveries retry with a back-off; seven in a row have failed.',
  },
  {
    id: 'inc_005',
    title: 'Elevated AI inference latency',
    serviceId: 'svc_ai',
    severity: 'MINOR',
    status: 'RESOLVED',
    startedAt: '2026-10-14T13:00:00Z',
    resolvedAt: '2026-10-14T14:20:00Z',
    summary: 'Scoring requests were slow during a model warm-up. Latency returned to normal.',
  },
  {
    id: 'inc_004',
    title: 'Background job queue backed up',
    serviceId: 'svc_jobs',
    severity: 'MINOR',
    status: 'RESOLVED',
    startedAt: '2026-10-09T02:00:00Z',
    resolvedAt: '2026-10-09T03:15:00Z',
    summary: 'The nightly sync overlapped with a billing run. Jobs drained after the run finished.',
  },
  {
    id: 'inc_003',
    title: 'Document upload errors',
    serviceId: 'svc_storage',
    severity: 'MAJOR',
    status: 'RESOLVED',
    startedAt: '2026-09-28T16:30:00Z',
    resolvedAt: '2026-09-28T17:45:00Z',
    summary: 'Uploads over the size limit failed with a vague error. A clear message now shows.',
  },
  {
    id: 'inc_002',
    title: 'Sign-in slowdown',
    serviceId: 'svc_auth',
    severity: 'MINOR',
    status: 'RESOLVED',
    startedAt: '2026-09-21T09:00:00Z',
    resolvedAt: '2026-09-21T09:25:00Z',
    summary: 'Single sign-on redirects were slow for one provider.',
  },
  {
    id: 'inc_001',
    title: 'Messaging provider timeouts',
    serviceId: 'svc_comms',
    severity: 'MINOR',
    status: 'RESOLVED',
    startedAt: '2026-09-12T18:00:00Z',
    resolvedAt: '2026-09-12T18:40:00Z',
    summary: 'The mock provider timed out for a short while. Queued messages were sent afterwards.',
  },
]

export interface JobRow {
  id: string
  name: string
  jobKey: string
  cron: string
  timezone: string
  enabled: boolean
  lastRunStatus: string
  lastRunAt: string | null
  lastError: string | null
}

export const jobRows: readonly JobRow[] = systemJobs.map((j) => ({
  id: j.id,
  name: j.name,
  jobKey: j.jobKey,
  cron: j.cronExpression,
  timezone: j.timezone,
  enabled: j.isEnabled,
  lastRunStatus: j.lastRunStatus ?? 'NEVER',
  lastRunAt: j.lastRunAt ?? null,
  lastError: j.lastError ?? null,
}))

// ---- integrations ----------------------------------------------------------------------------------------------

export type IntegrationStatus = 'CONNECTED' | 'ERROR' | 'DISCONNECTED' | 'PENDING_AUTH' | 'NOT_CONFIGURED'

export interface IntegrationConfigView {
  id: string
  tenantId: string | null
  status: string
  lastSyncAt: string | null
  lastError: string | null
}

export interface IntegrationRow {
  id: string
  key: string
  name: string
  category: string
  mode: string
  available: boolean
  status: IntegrationStatus
  configs: IntegrationConfigView[]
  lastSyncAt: string | null
  lastError: string | null
  syncRuns: number
  failedRuns: number
}

export const integrationRows: readonly IntegrationRow[] = integrations.map((i) => {
  const configs = integrationConfigurations.filter((c) => c.integrationId === i.id)
  const configIds = new Set(configs.map((c) => c.id))
  const logs = integrationSyncLogs.filter((l) => configIds.has(l.configurationId))
  const statuses = configs.map((c) => c.status)
  const status: IntegrationStatus = statuses.includes('ERROR')
    ? 'ERROR'
    : statuses.includes('CONNECTED')
      ? 'CONNECTED'
      : statuses.includes('PENDING_AUTH')
        ? 'PENDING_AUTH'
        : statuses.includes('DISCONNECTED')
          ? 'DISCONNECTED'
          : 'NOT_CONFIGURED'
  const synced = configs
    .map((c) => c.lastSyncAt)
    .filter((d): d is string => !!d)
    .sort()
  return {
    id: i.id,
    key: i.key,
    name: i.name,
    category: i.category,
    mode: i.phase1Mode,
    available: i.isAvailable,
    status,
    configs: configs.map((c) => ({
      id: c.id,
      tenantId: c.tenantId ?? null,
      status: c.status,
      lastSyncAt: c.lastSyncAt ?? null,
      lastError: c.lastError ?? null,
    })),
    lastSyncAt: synced.at(-1) ?? null,
    lastError: configs.find((c) => c.lastError)?.lastError ?? null,
    syncRuns: logs.length,
    failedRuns: logs.filter((l) => l.status === 'FAILED').length,
  }
})

export const syncLogsOf = (integrationId: string) => {
  const ids = new Set(
    integrationConfigurations.filter((c) => c.integrationId === integrationId).map((c) => c.id),
  )
  return integrationSyncLogs
    .filter((l) => ids.has(l.configurationId))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
}

// ---- webhooks --------------------------------------------------------------------------------------------------

export type WebhookStatus = 'ACTIVE' | 'FAILING' | 'DISABLED'

export interface WebhookRow {
  id: string
  name: string
  direction: 'OUTGOING' | 'INCOMING'
  url: string
  events: string[]
  status: WebhookStatus
  consecutiveFailures: number
  lastDeliveryAt: string | null
  createdAt: string
  createdBy: string
  tenantId: string | null
}

export const webhookRows: readonly WebhookRow[] = webhooks.map((w) => ({
  id: w.id,
  name: w.name,
  direction: w.direction as WebhookRow['direction'],
  url: w.url,
  events: [...w.events],
  status: w.status as WebhookStatus,
  consecutiveFailures: w.consecutiveFailures,
  lastDeliveryAt: w.lastDeliveryAt ?? null,
  createdAt: w.createdAt,
  createdBy: userName(w.createdByUserId),
  tenantId: w.tenantId ?? null,
}))

export const WEBHOOK_EVENTS = [
  ...new Set([
    ...webhookRows.flatMap((w) => w.events),
    'lead.created',
    'consent.changed',
    'ticket.escalated',
  ]),
].sort()

export interface DeliveryRow {
  id: string
  webhookId: string
  event: string
  status: 'SUCCESS' | 'FAILED' | 'RETRYING'
  responseCode: number
  attempt: number
  at: string
  durationMs: number
  test: boolean
}

function buildDeliveries(): DeliveryRow[] {
  const out: DeliveryRow[] = []
  for (const w of webhookRows) {
    if (!w.lastDeliveryAt || w.events.length === 0) continue
    const last = Date.parse(w.lastDeliveryAt)
    for (let i = 0; i < 6; i += 1) {
      const failing = w.status === 'FAILING' && i < Math.min(w.consecutiveFailures, 4)
      out.push({
        id: `${w.id}_dlv_${i + 1}`,
        webhookId: w.id,
        event: w.events[i % w.events.length],
        status: failing ? (i === 0 ? 'RETRYING' : 'FAILED') : 'SUCCESS',
        responseCode: failing ? 503 : 200,
        attempt: failing ? 3 - Math.min(i, 2) : 1,
        at: new Date(last - i * 6 * 3_600_000).toISOString(),
        durationMs: failing ? 5000 : 120 + i * 17,
        test: false,
      })
    }
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export const deliveryRows: readonly DeliveryRow[] = buildDeliveries()

/** A safe, synthetic payload for an event. It holds no real customer data and is never sent. */
export function samplePayload(event: string): string {
  return JSON.stringify(
    {
      event,
      id: `evt_${event.replace(/\W/g, '_')}_001`,
      occurredAt: '2026-10-20T15:00:00Z',
      data: { tenantId: 'tenant_demo', recordId: 'record_demo_001', summary: 'Synthetic example only' },
    },
    null,
    2,
  )
}
