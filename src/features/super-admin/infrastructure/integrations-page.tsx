'use client'

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  EyeIcon,
  PlugIcon,
  PlugZapIcon,
  UnplugIcon,
  ZapIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import {
  integrationRows,
  syncLogsOf,
  type IntegrationRow,
  type IntegrationStatus,
} from '@/mocks/admin-ops/infra'

const STATUS: Record<IntegrationStatus, string> = {
  CONNECTED: 'Connected',
  ERROR: 'Error',
  DISCONNECTED: 'Disconnected',
  PENDING_AUTH: 'Waiting for authorization',
  NOT_CONFIGURED: 'Not configured',
}
const StatusBadge = makeBadge(STATUS, {
  CONNECTED: 'success',
  ERROR: 'danger',
  DISCONNECTED: 'warning',
  PENDING_AUTH: 'info',
  NOT_CONFIGURED: 'neutral',
})
const CATEGORIES = [...new Set(integrationRows.map((i) => i.category))]
  .sort()
  .map((value) => ({ value, label: humanize(value) }))
const MODES = [...new Set(integrationRows.map((i) => i.mode))]
  .sort()
  .map((value) => ({ value, label: humanize(value) }))

/**
 * Integrations catalogue and connection state, common to both CRMs. Connect, disconnect and test are simulations: no
 * provider is contacted and no credential is entered or shown (credentials live in a vault reference outside this page).
 */
export function IntegrationsPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<IntegrationRow>('integrations', integrationRows)
  const [toDisconnect, setToDisconnect] = useState<IntegrationRow | null>(null)
  const rows = data.rows
  const count = (s: IntegrationStatus) => rows.filter((r) => r.status === s).length

  const test = (row: IntegrationRow) => {
    if (row.status === 'ERROR')
      notify.error(
        `${row.name}: test failed (simulated)`,
        row.lastError ?? 'The sample connection has an error.',
      )
    else if (row.status === 'CONNECTED')
      notify.success(`${row.name}: test passed (simulated)`, 'No provider was contacted.')
    else notify.info(`${row.name} is not connected`, 'Connect it first. No provider was contacted.')
  }
  const connect = (row: IntegrationRow) => {
    if (!row.available) {
      notify.error('Not available yet', `${row.name} cannot be connected in this phase.`)
      return
    }
    data.patch(row.id, { status: 'CONNECTED', lastError: null, lastSyncAt: data.now() })
    notify.success(
      `${row.name} connected (simulated)`,
      'No provider was contacted and no credential was stored.',
    )
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Integrations"
        description="The integration catalogue (lenders and loan systems, lead sources, payments, calendars, telephony and more), with connection status and last sync. Common to both CRMs."
        crumbs={sectionCrumbs(crm, 'Infrastructure & Settings', 'Integrations')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Integrations" value={rows.length} hint="In the catalogue" icon={PlugIcon} />
        <StatCard label="Connected" value={count('CONNECTED')} hint="Working" icon={CheckCircle2Icon} />
        <StatCard
          label="Errors"
          value={count('ERROR')}
          hint="Need attention"
          icon={AlertTriangleIcon}
          valueClassName={count('ERROR') ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Disconnected or waiting"
          value={count('DISCONNECTED') + count('PENDING_AUTH')}
          hint="Not syncing"
          icon={UnplugIcon}
        />
        <StatCard
          label="Not configured"
          value={count('NOT_CONFIGURED')}
          hint="Available, nobody uses it"
          icon={PlugZapIcon}
        />
      </StatGrid>
      <ResourceView<IntegrationRow>
        data={data}
        noun="integrations"
        caption="Integrations"
        searchLabel="Search integrations"
        searchPlaceholder="Search by name, key or category"
        searchText={(i) => `${i.name} ${i.key} ${humanize(i.category)} ${i.lastError ?? ''}`}
        rowLabel={(i) => i.name}
        emptyIcon={PlugIcon}
        pageSize={10}
        sortValues={{
          name: (i) => i.name,
          category: (i) => i.category,
          status: (i) => i.status,
          sync: (i) => (i.lastSyncAt ? Date.parse(i.lastSyncAt) : 0),
        }}
        initialSort={{ columnId: 'name', direction: 'asc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: optionsOf(STATUS),
            predicate: (i, v) => i.status === v,
          },
          {
            id: 'category',
            label: 'Category',
            allLabel: 'All categories',
            options: CATEGORIES,
            predicate: (i, v) => i.category === v,
          },
          {
            id: 'mode',
            label: 'Mode',
            allLabel: 'Any mode',
            options: MODES,
            predicate: (i, v) => i.mode === v,
          },
        ]}
        exportColumns={[
          { header: 'Integration', value: (i) => i.name },
          { header: 'Category', value: (i) => i.category },
          { header: 'Status', value: (i) => i.status },
          { header: 'Last sync', value: (i) => i.lastSyncAt },
        ]}
        exportName="integrations.csv"
        columns={(view) => [
          {
            id: 'name',
            header: 'Integration',
            sortable: true,
            className: 'whitespace-normal',
            cell: (i) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(i)}
                >
                  {i.name}
                </button>
                <span className="text-muted-foreground font-mono text-xs">{i.key}</span>
              </div>
            ),
          },
          {
            id: 'category',
            header: 'Category',
            sortable: true,
            hideBelow: 'md',
            cell: (i) => humanize(i.category),
          },
          { id: 'mode', header: 'Mode', hideBelow: 'xl', cell: (i) => humanize(i.mode) },
          { id: 'status', header: 'Status', sortable: true, cell: (i) => <StatusBadge value={i.status} /> },
          {
            id: 'sync',
            header: 'Last sync',
            sortable: true,
            hideBelow: 'lg',
            cell: (i) => (i.lastSyncAt ? formatDateTime(i.lastSyncAt) : 'Never'),
          },
        ]}
        actions={(i, view) => [
          { label: 'View and configure', icon: EyeIcon, onSelect: () => view.open(i) },
          { label: 'Test connection', icon: ZapIcon, onSelect: () => test(i) },
          i.status === 'CONNECTED' || i.status === 'ERROR'
            ? {
                label: 'Disconnect',
                icon: UnplugIcon,
                separated: true,
                destructive: true,
                onSelect: () => setToDisconnect(i),
              }
            : { label: 'Connect', icon: PlugZapIcon, separated: true, onSelect: () => connect(i) },
        ]}
        details={{
          title: (i) => (
            <>
              <span>{i.name}</span>
              <StatusBadge value={i.status} />
            </>
          ),
          description: (i) => `${humanize(i.category)} · ${humanize(i.mode)}`,
          body: (i) => {
            const logs = syncLogsOf(i.id)
            return (
              <>
                {i.lastError && (
                  <Alert variant="destructive">
                    <AlertTriangleIcon aria-hidden />
                    <AlertDescription>{i.lastError}</AlertDescription>
                  </Alert>
                )}
                <DetailList
                  items={[
                    { label: 'Key', value: <span className="font-mono text-xs">{i.key}</span> },
                    { label: 'Available', value: i.available ? 'Yes' : 'Not in this phase' },
                    { label: 'Mode', value: humanize(i.mode) },
                    { label: 'Last sync', value: i.lastSyncAt ? formatDateTime(i.lastSyncAt) : 'Never' },
                    { label: 'Sync runs', value: `${i.syncRuns} (${i.failedRuns} failed)` },
                    { label: 'Credentials', value: 'Held in a vault reference. None are shown.' },
                  ]}
                />
                <DetailsSection title={`Connections (${i.configs.length})`}>
                  {i.configs.length === 0 ? (
                    <p className="text-muted-foreground text-sm">Nobody has configured it.</p>
                  ) : (
                    <ul className="flex flex-col gap-2 text-sm" aria-label="Connections">
                      {i.configs.map((c) => (
                        <li
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                        >
                          <span>{c.tenantId ? tenantName(c.tenantId) : 'Platform'}</span>
                          <Badge variant="secondary">{humanize(c.status)}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </DetailsSection>
                <DetailsSection title="Recent syncs">
                  {logs.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No sync has run.</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm">
                      {logs.slice(0, 5).map((l) => (
                        <li key={l.id} className="flex flex-wrap justify-between gap-2">
                          <span>
                            {formatDateTime(l.startedAt)} · {humanize(l.direction)}
                          </span>
                          <span className={l.status === 'FAILED' ? 'text-destructive' : ''}>
                            {humanize(l.status)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </DetailsSection>
                <Alert>
                  <AlertDescription>
                    Simulation only. Nothing is connected to a real provider.
                  </AlertDescription>
                </Alert>
              </>
            )
          },
        }}
      />
      <ConfirmDialog
        open={toDisconnect !== null}
        onOpenChange={(o) => !o && setToDisconnect(null)}
        title={`Disconnect ${toDisconnect?.name ?? 'this integration'}?`}
        description={`${toDisconnect?.configs.length ?? 0} connection(s) would stop syncing. Simulated: only this tab changes.`}
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => {
          if (!toDisconnect) return
          data.patch(toDisconnect.id, { status: 'DISCONNECTED', lastError: null })
          notify.success(`${toDisconnect.name} disconnected`, 'Changed in this session only.')
        }}
      />
    </div>
  )
}
