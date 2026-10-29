'use client'

import {
  AlertTriangleIcon,
  BotIcon,
  ClipboardListIcon,
  EyeIcon,
  ScaleIcon,
  ScrollTextIcon,
  type LucideIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { ColumnsCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { monthOf, monthShort } from '@/features/super-admin/commercial/shared/format'
import { makeBadge, num, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatAgo, formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'
import {
  LOG_SOURCES,
  LOG_SOURCE_LABEL,
  logRows,
  type LogRow,
  type LogSource,
} from '@/mocks/admin-ops/audit-logs'
import type { AuditResult, AuditSeverity } from '@/mocks/admin-ops/compliance'

const SEVERITY: Record<AuditSeverity, string> = { INFO: 'Information', NOTICE: 'Notice', WARNING: 'Warning' }
const SeverityBadge = makeBadge(SEVERITY, { INFO: 'neutral', NOTICE: 'info', WARNING: 'warning' })
const RESULT: Record<AuditResult, string> = { SUCCESS: 'Succeeded', FAILURE: 'Failed' }
const ResultBadge = makeBadge(RESULT, { SUCCESS: 'success', FAILURE: 'danger' })

/** Each source has its own icon and colour, from the theme, so a long list can be scanned by eye. */
const SOURCE_STYLE: Record<LogSource, { icon: LucideIcon; tone: string }> = {
  ACTION: { icon: ScrollTextIcon, tone: 'bg-chart-3/15 text-chart-3' },
  AI: { icon: BotIcon, tone: 'bg-chart-4/15 text-chart-4' },
  COMPLIANCE: { icon: ScaleIcon, tone: 'bg-sidebar-primary/20 text-sidebar-primary' },
}

const CATEGORIES = [...new Set(logRows.map((r) => r.category))].sort().map((value) => ({
  value,
  label: humanize(value),
}))
const TENANTS = [...new Set(logRows.map((r) => r.tenantId).filter((id): id is string => id !== null))]
  .map((value) => ({ value, label: tenantName(value) }))
  .sort((a, b) => a.label.localeCompare(b.label))

const show = (v: unknown) =>
  v === null || v === undefined ? 'empty' : typeof v === 'object' ? JSON.stringify(v) : String(v)

function SourceIcon({ source, className }: { source: LogSource; className?: string }) {
  const { icon: Icon, tone } = SOURCE_STYLE[source]
  return (
    <span
      aria-hidden
      className={cn('grid size-9 shrink-0 place-items-center rounded-xl', tone, className)}
      data-source={source}
    >
      <Icon className="size-4" />
    </span>
  )
}

/** The logs of a month, by source, for the chart. Months with no log are left out. */
function monthlyVolume(rows: readonly LogRow[]) {
  const months = [...new Set(rows.map((r) => monthOf(r.at)))].sort()
  return months.map((month) => ({
    label: monthShort(month),
    ...Object.fromEntries(
      LOG_SOURCES.map((s) => [s, rows.filter((r) => monthOf(r.at) === month && r.source === s).length]),
    ),
  })) as Array<{ label: string } & Record<LogSource, number>>
}

/**
 * Audit Logs: every audit-type record of the platform in one list. It brings together the action audit (who changed
 * what), the AI activity and the compliance reviews, so a question like "what happened to this tenant last week" has one
 * place to start. Each record is historical and read only: there is no edit or delete. Values are synthetic.
 */
export function AuditLogsPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<LogRow>('audit-logs', logRows)
  const rows = data.rows
  const volume = useMemo(() => monthlyVolume(rows), [rows])
  const count = (source: LogSource) => rows.filter((r) => r.source === source).length

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Audit Logs"
        description="Every audit record of the platform in one place: who changed what, what the AI did, and the compliance reviews. Common to both CRMs. Read only: a log cannot be edited or deleted."
        crumbs={sectionCrumbs(crm, 'Compliance and Audit Logs', 'Audit Logs')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid>
        <StatCard
          label="All logs"
          value={num(rows.length)}
          hint="Across every source"
          icon={ClipboardListIcon}
        />
        <StatCard
          label="Action audit"
          value={num(count('ACTION'))}
          hint="Who changed what"
          icon={ScrollTextIcon}
        />
        <StatCard
          label="AI activity"
          value={num(count('AI'))}
          hint="Decisions and guardrails"
          icon={BotIcon}
        />
        <StatCard
          label="Warnings and failures"
          value={num(rows.filter((r) => r.severity === 'WARNING' || r.result === 'FAILURE').length)}
          hint="Need a second look"
          icon={AlertTriangleIcon}
        />
      </StatGrid>

      <ColumnsCard
        title="Logs by month"
        description="How many records each source wrote."
        data={volume}
        series={[
          { key: 'ACTION', label: LOG_SOURCE_LABEL.ACTION, color: 'var(--chart-3)' },
          { key: 'AI', label: LOG_SOURCE_LABEL.AI, color: 'var(--chart-4)' },
          { key: 'COMPLIANCE', label: LOG_SOURCE_LABEL.COMPLIANCE, color: 'var(--sidebar-primary)' },
        ]}
        isMoney={false}
      />

      <ResourceView<LogRow>
        data={data}
        noun="logs"
        caption="Audit logs"
        searchLabel="Search the audit logs"
        searchPlaceholder="Search by event, actor, record or tenant"
        searchText={(r) =>
          `${r.actor} ${r.action} ${humanize(r.action)} ${r.target} ${r.summary} ${r.id} ${tenantName(r.tenantId)}`
        }
        rowLabel={(r) => r.id}
        emptyIcon={ClipboardListIcon}
        pageSize={10}
        dateFilter={{ label: 'Occurred', value: (r) => r.at }}
        sortValues={{
          at: (r) => Date.parse(r.at),
          event: (r) => humanize(r.action),
          actor: (r) => r.actor,
          source: (r) => r.source,
          severity: (r) => r.severity,
        }}
        initialSort={{ columnId: 'at', direction: 'desc' }}
        filters={[
          {
            id: 'source',
            label: 'Source',
            allLabel: 'All sources',
            options: LOG_SOURCES.map((value) => ({ value, label: LOG_SOURCE_LABEL[value] })),
            predicate: (r, v) => r.source === v,
          },
          {
            id: 'category',
            label: 'Category',
            allLabel: 'All categories',
            options: CATEGORIES,
            predicate: (r, v) => r.category === v,
          },
          {
            id: 'severity',
            label: 'Severity',
            allLabel: 'Any severity',
            options: optionsOf(SEVERITY),
            predicate: (r, v) => r.severity === v,
          },
          {
            id: 'result',
            label: 'Result',
            allLabel: 'Any result',
            options: optionsOf(RESULT),
            predicate: (r, v) => r.result === v,
          },
          {
            id: 'tenant',
            label: 'Tenant',
            allLabel: 'All tenants',
            options: TENANTS,
            predicate: (r, v) => r.tenantId === v,
          },
        ]}
        exportColumns={[
          { header: 'When', value: (r) => r.at },
          { header: 'Source', value: (r) => LOG_SOURCE_LABEL[r.source] },
          { header: 'Event', value: (r) => r.action },
          { header: 'Actor', value: (r) => r.actor },
          { header: 'Target', value: (r) => r.target },
          { header: 'Tenant', value: (r) => tenantName(r.tenantId) },
          { header: 'Severity', value: (r) => r.severity },
          { header: 'Result', value: (r) => r.result },
          { header: 'Summary', value: (r) => r.summary },
        ]}
        exportName="audit-logs.csv"
        columns={(view) => [
          {
            id: 'at',
            header: 'When',
            sortable: true,
            cell: (r) => (
              <div className="flex flex-col">
                <span>{formatDateTime(r.at)}</span>
                <span className="text-muted-foreground text-xs">{formatAgo(r.at)}</span>
              </div>
            ),
          },
          {
            id: 'event',
            header: 'Event',
            sortable: true,
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex min-w-60 items-start gap-3">
                <SourceIcon source={r.source} />
                <div className="flex min-w-0 flex-col">
                  <button
                    type="button"
                    className="text-primary text-left font-medium underline-offset-4 hover:underline"
                    onClick={() => view.open(r)}
                  >
                    {humanize(r.action)}
                  </button>
                  <span className="text-muted-foreground line-clamp-1 text-xs">{r.summary}</span>
                </div>
              </div>
            ),
          },
          {
            id: 'actor',
            header: 'Actor',
            sortable: true,
            hideBelow: 'md',
            className: 'whitespace-normal',
            cell: (r) => r.actor,
          },
          {
            id: 'target',
            header: 'Target',
            hideBelow: 'xl',
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex flex-col">
                <span>{r.target}</span>
                <span className="text-muted-foreground text-xs">{tenantName(r.tenantId)}</span>
              </div>
            ),
          },
          {
            id: 'source',
            header: 'Source',
            sortable: true,
            hideBelow: 'lg',
            cell: (r) => LOG_SOURCE_LABEL[r.source],
          },
          {
            id: 'severity',
            header: 'Severity',
            sortable: true,
            hideBelow: 'md',
            cell: (r) => <SeverityBadge value={r.severity} />,
          },
          { id: 'result', header: 'Result', cell: (r) => <ResultBadge value={r.result} /> },
        ]}
        actions={(row, view) => [{ label: 'View log', icon: EyeIcon, onSelect: () => view.open(row) }]}
        details={{
          title: (r) => (
            <>
              <span>{humanize(r.action)}</span>
              <ResultBadge value={r.result} />
            </>
          ),
          description: (r) => `${r.id} · ${formatDateTime(r.at)}`,
          body: (r) => (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <SourceIcon source={r.source} className="size-8" />
                <span className="text-sm font-medium">{LOG_SOURCE_LABEL[r.source]}</span>
                <SeverityBadge value={r.severity} />
              </div>
              <p className="text-sm">{r.summary}</p>
              <DetailList
                items={[
                  { label: 'Actor', value: r.actor },
                  { label: 'Target', value: r.target },
                  { label: 'Tenant', value: tenantName(r.tenantId) },
                  { label: 'Category', value: humanize(r.category) },
                  ...(r.ipAddress
                    ? [{ label: 'Address', value: <span className="font-mono text-xs">{r.ipAddress}</span> }]
                    : []),
                  { label: 'Log ID', value: <span className="font-mono text-xs">{r.id}</span> },
                ]}
              />
              <DetailsSection title="Record">
                <ul className="flex flex-col divide-y rounded-lg border text-sm" aria-label="Record">
                  {r.details.map((d) => (
                    <li key={d.label} className="flex flex-col gap-0.5 px-3 py-2">
                      <span className="text-muted-foreground text-xs">{d.label}</span>
                      <span>{d.value}</span>
                    </li>
                  ))}
                </ul>
              </DetailsSection>
              {r.changes.length > 0 && (
                <DetailsSection title="Changes (before and after)">
                  <ul className="flex flex-col gap-2" aria-label="Changes">
                    {r.changes.map((c) => (
                      <li key={c.field} className="rounded-lg border p-3 text-sm">
                        <p className="font-medium">{c.field}</p>
                        <p className="text-muted-foreground">Before: {show(c.oldValue)}</p>
                        <p>After: {show(c.newValue)}</p>
                      </li>
                    ))}
                  </ul>
                </DetailsSection>
              )}
              <Alert>
                <AlertDescription>
                  Read only historical record with synthetic values. It cannot be edited or deleted here.
                </AlertDescription>
              </Alert>
            </>
          ),
        }}
      />
    </div>
  )
}
