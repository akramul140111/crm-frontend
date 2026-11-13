import type { StatusTone } from '@/components/admin/status-badge'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { sourceCategoryLabel, sourceStats } from '@/features/team-admin/leads-crm/leads-data'
import type { Connection, LeadRecord, LeadSource } from '@/features/team-admin/leads-crm/types'
import { integrationSyncLogs, integrations } from '@/mocks/modules/integrations'

export type ConnectionState = 'BUILT_IN' | 'CONNECTED' | 'ATTENTION' | 'NOT_CONNECTED'

/** How a source gets its leads in: built in, over a connection that works, over one that needs attention, or not yet. */
export function connectionState(
  source: Pick<LeadSource, 'integrationId'>,
  connections: readonly Pick<Connection, 'integrationId' | 'status'>[],
): ConnectionState {
  if (!source.integrationId) return 'BUILT_IN'
  const found = connections.find((c) => c.integrationId === source.integrationId)
  if (!found) return 'NOT_CONNECTED'
  return found.status === 'CONNECTED' ? 'CONNECTED' : 'ATTENTION'
}

export const STATE_LABEL: Record<ConnectionState, string> = {
  BUILT_IN: 'Built in',
  CONNECTED: 'Connected',
  ATTENTION: 'Needs attention',
  NOT_CONNECTED: 'Not connected',
}
export const STATE_TONE: Record<ConnectionState, StatusTone> = {
  BUILT_IN: 'neutral',
  CONNECTED: 'success',
  ATTENTION: 'danger',
  NOT_CONNECTED: 'warning',
}

export const MODE_LABEL: Record<string, string> = {
  API: 'API connection',
  EXPORT_IMPORT: 'Export and import',
  MANUAL_IMPORT: 'Manual import',
}

/** The outside service behind a source, from the platform's list of integrations. Null for a built-in source. */
export function integrationOf(source: Pick<LeadSource, 'integrationId'>) {
  if (!source.integrationId) return null
  return integrations.find((i) => i.id === source.integrationId) ?? null
}

/** How the leads of a source arrive, in words, for the kinds of source that need no connection. */
const BUILT_IN_HELP: Record<string, string> = {
  REFERRAL:
    'Leads arrive when a partner, an agent or a past client refers someone. Each is tagged with this source, and a lead from a referral partner goes to the person set for that partner.',
  EVENT:
    'Leads are added at an event, for example from the open house sign-in on a tablet, and tagged with this source.',
  ORGANIC: 'Leads arrive from the forms on your website and are tagged with this source.',
  WIDGET:
    'Leads arrive when a visitor uses a widget on your website, such as a property inquiry or a request to see a home.',
  RETENTION:
    'Leads come from your past clients through a retention playbook and are tagged with this source.',
  IMPORT: 'Leads are added in bulk from a file and tagged with this source.',
  SMS: 'Leads arrive when someone texts a keyword to your number, for example "Text HOME".',
}

/** Where the leads come from, for the Overview: the connection for a connected source, the way they arrive for the others. */
export function howLeadsArrive(
  source: Pick<LeadSource, 'category' | 'integrationId'>,
  provider: string | null,
): string {
  if (provider) {
    return `Leads arrive from ${provider} through the connection to it. While the connection works and the source is on, each new lead is tagged with this source and routed by your rules.`
  }
  return (
    BUILT_IN_HELP[source.category] ??
    `Leads are tagged with this source (${sourceCategoryLabel(source.category)}) when they come in.`
  )
}

export interface ConnectStep {
  id: string
  title: string
  detail: string
  done: boolean
}

/**
 * The steps to bring a connected source's leads in, by how the service connects: an API connection, an export and import,
 * or a manual import. A step is done when the connection already shows it. A built-in source has no steps.
 */
export function connectSteps(args: {
  mode: string | null
  provider: string | null
  state: ConnectionState
  hasSynced: boolean
  on: boolean
}): ConnectStep[] {
  const { mode, provider, state, hasSynced, on } = args
  if (!provider || state === 'BUILT_IN') return []
  const connected = state === 'CONNECTED'
  const keepOn: ConnectStep = {
    id: 'on',
    title: 'Keep the source on',
    detail:
      'While it is on, leads from this source come in. Turn it off to stop taking them; the leads it has stay.',
    done: connected && on,
  }
  if (mode === 'EXPORT_IMPORT' || mode === 'MANUAL_IMPORT') {
    return [
      {
        id: 'export',
        title: `Export your leads from ${provider}`,
        detail:
          mode === 'EXPORT_IMPORT'
            ? `In ${provider}, set up the export of new leads to this CRM.`
            : `In ${provider}, export the leads you want as a file.`,
        done: state === 'CONNECTED' || state === 'ATTENTION',
      },
      {
        id: 'connect',
        title: 'Connect it here',
        detail:
          'Choose Connect and enter the account it belongs to. The connection records who set it up and when.',
        done: connected,
      },
      {
        id: 'check',
        title: 'Check the first import',
        detail: 'The sync history shows each import, how many records came in and how many failed.',
        done: connected && hasSynced,
      },
      keepOn,
    ]
  }
  return [
    {
      id: 'key',
      title: `Get your access in ${provider}`,
      detail: `In ${provider}, create an API key, or sign in with the account that owns the leads.`,
      done: state === 'CONNECTED' || state === 'ATTENTION',
    },
    {
      id: 'connect',
      title: 'Enter it here',
      detail:
        'Choose Connect and enter the account name and the key. Only the last four characters of the key are kept; the key itself is not.',
      done: connected,
    },
    {
      id: 'check',
      title: 'Check the connection',
      detail: 'The status shows Connected, and the sync history shows a recent run without errors.',
      done: connected && hasSynced,
    },
    keepOn,
  ]
}

/** The secret's place, with the middle hidden: "vault://…/zillow". */
export function maskCredential(ref: string | null): string {
  if (!ref) return 'None on record'
  const last = ref.split('/').filter(Boolean).pop() ?? ''
  const scheme = ref.includes('://') ? ref.slice(0, ref.indexOf('://') + 3) : ''
  return `${scheme}…/${last}`
}

/** The key as a person may see it: dots, and the last four characters when they were kept. */
export const maskKey = (hint: string | null) => (hint ? `•••• •••• ${hint}` : 'No key on record')

/** The synchronizations of one connection of an organization, newest first. */
export function syncLogsOf(connectionId: string | null, tenantId: string) {
  if (!connectionId) return []
  return integrationSyncLogs
    .filter((l) => l.configurationId === connectionId && l.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
}

export interface SourceActivity {
  leads: number
  converted: number
  conversionPct: number | null
  value: number
  avgFirstResponseMinutes: number | null
  lastLeadAt: string | null
  byStatus: Array<{ status: string; label: string; count: number }>
}

/** How the leads of a source are doing: how many, how many converted, how fast they were answered, and where they stand. */
export function sourceActivity(sourceId: string, tenantLeads: readonly LeadRecord[]): SourceActivity {
  const stats = sourceStats(sourceId, tenantLeads)
  const mine = tenantLeads.filter((l) => l.sourceId === sourceId && l.status !== 'MERGED')
  const responses = mine.flatMap((l) => (l.firstResponseMinutes == null ? [] : [l.firstResponseMinutes]))
  const counts = new Map<string, number>()
  for (const l of mine) counts.set(l.status, (counts.get(l.status) ?? 0) + 1)
  return {
    ...stats,
    avgFirstResponseMinutes:
      responses.length === 0 ? null : responses.reduce((a, b) => a + b, 0) / responses.length,
    lastLeadAt: mine.reduce<string | null>(
      (latest, l) => (latest === null || Date.parse(l.createdAt) > Date.parse(latest) ? l.createdAt : latest),
      null,
    ),
    byStatus: [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([status, count]) => ({ status, label: humanize(status), count })),
  }
}

/** The leads of a source, newest first. */
export function leadsOfSource(sourceId: string, tenantLeads: readonly LeadRecord[]): LeadRecord[] {
  return tenantLeads
    .filter((l) => l.sourceId === sourceId && l.status !== 'MERGED')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}
