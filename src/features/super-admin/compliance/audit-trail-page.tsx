'use client'

import {
  AlertTriangleIcon,
  EyeIcon,
  LockKeyholeIcon,
  ScrollTextIcon,
  ShieldAlertIcon,
  XCircleIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { DetailList } from '@/components/admin/detail-list'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { makeBadge, num, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { auditRows, type AuditResult, type AuditRow, type AuditSeverity } from '@/mocks/admin-ops/compliance'

const SEVERITY: Record<AuditSeverity, string> = { INFO: 'Information', NOTICE: 'Notice', WARNING: 'Warning' }
const SeverityBadge = makeBadge(SEVERITY, { INFO: 'neutral', NOTICE: 'info', WARNING: 'warning' })
const RESULT: Record<AuditResult, string> = { SUCCESS: 'Succeeded', FAILURE: 'Failed' }
const ResultBadge = makeBadge(RESULT, { SUCCESS: 'success', FAILURE: 'danger' })
const CATEGORIES = [...new Set(auditRows.map((r) => r.category))].map((value) => ({
  value,
  label: humanize(value),
}))
const show = (v: unknown) =>
  v === null || v === undefined ? 'empty' : typeof v === 'object' ? JSON.stringify(v) : String(v)

/**
 * The audit trail: who did what, to which record, when and from where. Records are historical and read only: this
 * page has no edit or delete. Before and after values are synthetic.
 */
export function AuditTrailPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<AuditRow>('audit-trail', auditRows)
  const rows = data.rows

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Audit Trail"
        description="Every recorded action on the platform with the person or system behind it, what it touched and what changed. Common to both CRMs. Read only: audit records cannot be edited or deleted."
        crumbs={sectionCrumbs(crm, 'Compliance and Audit Logs', 'Audit Trail')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid>
        <StatCard
          label="Audit events"
          value={num(rows.length)}
          hint="In the sample data"
          icon={ScrollTextIcon}
        />
        <StatCard
          label="Security events"
          value={rows.filter((r) => r.category === 'SECURITY').length}
          hint="Sign-in, MFA, access"
          icon={LockKeyholeIcon}
        />
        <StatCard
          label="Warnings"
          value={rows.filter((r) => r.severity === 'WARNING').length}
          hint="Suspensions, locks, exports"
          icon={AlertTriangleIcon}
          valueClassName={rows.some((r) => r.severity === 'WARNING') ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Failed actions"
          value={rows.filter((r) => r.result === 'FAILURE').length}
          hint="Denied or errored"
          icon={XCircleIcon}
        />
      </StatGrid>
      <ResourceView<AuditRow>
        data={data}
        noun="audit events"
        caption="Audit trail"
        searchLabel="Search the audit trail"
        searchPlaceholder="Search by actor, action or record"
        searchText={(r) =>
          `${r.actor} ${r.action} ${humanize(r.action)} ${r.entityType} ${r.entityId} ${r.id} ${tenantName(r.tenantId)}`
        }
        rowLabel={(r) => r.id}
        emptyIcon={ScrollTextIcon}
        dateFilter={{ label: 'Occurred', value: (r) => r.at }}
        sortValues={{
          at: (r) => Date.parse(r.at),
          actor: (r) => r.actor,
          action: (r) => r.action,
          severity: (r) => r.severity,
        }}
        initialSort={{ columnId: 'at', direction: 'desc' }}
        filters={[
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
            id: 'actor',
            label: 'Actor type',
            allLabel: 'Any actor',
            options: [
              { value: 'USER', label: 'Staff' },
              { value: 'PORTAL_ACCOUNT', label: 'Portal account' },
              { value: 'SYSTEM', label: 'System' },
            ],
            predicate: (r, v) => r.actorType === v,
          },
        ]}
        exportColumns={[
          { header: 'When', value: (r) => r.at },
          { header: 'Actor', value: (r) => r.actor },
          { header: 'Action', value: (r) => r.action },
          { header: 'Resource', value: (r) => `${r.entityType} ${r.entityId}` },
          { header: 'Category', value: (r) => r.category },
          { header: 'Result', value: (r) => r.result },
        ]}
        exportName="audit-trail.csv"
        columns={(view) => [
          { id: 'at', header: 'When', sortable: true, cell: (r) => formatDateTime(r.at) },
          {
            id: 'actor',
            header: 'Actor',
            sortable: true,
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex flex-col">
                <span>{r.actor}</span>
                {r.impersonatedBy && (
                  <span className="text-muted-foreground text-xs">via {r.impersonatedBy}</span>
                )}
              </div>
            ),
          },
          {
            id: 'action',
            header: 'Action',
            sortable: true,
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(r)}
                >
                  {humanize(r.action)}
                </button>
                <span className="text-muted-foreground font-mono text-xs">
                  {r.entityType} {r.entityId}
                </span>
              </div>
            ),
          },
          { id: 'category', header: 'Category', hideBelow: 'lg', cell: (r) => humanize(r.category) },
          {
            id: 'severity',
            header: 'Severity',
            sortable: true,
            hideBelow: 'md',
            cell: (r) => <SeverityBadge value={r.severity} />,
          },
          { id: 'result', header: 'Result', cell: (r) => <ResultBadge value={r.result} /> },
        ]}
        actions={(row, view) => [{ label: 'View event', icon: EyeIcon, onSelect: () => view.open(row) }]}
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
              <div className="flex flex-wrap gap-2">
                <SeverityBadge value={r.severity} />
                {r.category === 'SECURITY' && (
                  <ShieldAlertIcon aria-label="Security event" className="text-destructive size-5" />
                )}
              </div>
              <DetailList
                items={[
                  { label: 'Actor', value: r.actor },
                  { label: 'Actor type', value: humanize(r.actorType) },
                  { label: 'Impersonated by', value: r.impersonatedBy ?? 'Nobody' },
                  { label: 'Source', value: r.source },
                  { label: 'Category', value: humanize(r.category) },
                  { label: 'Tenant', value: tenantName(r.tenantId) },
                  {
                    label: 'Affected resource',
                    value: (
                      <span className="font-mono text-xs">
                        {r.entityType} {r.entityId}
                      </span>
                    ),
                  },
                  { label: 'Address', value: <span className="font-mono text-xs">{r.ipAddress}</span> },
                ]}
              />
              <DetailsSection title="Changes (before and after)">
                {r.changes.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No field changes recorded.</p>
                ) : (
                  <ul className="flex flex-col gap-2" aria-label="Changes">
                    {r.changes.map((c) => (
                      <li key={c.field} className="rounded-lg border p-3 text-sm">
                        <p className="font-medium">{c.field}</p>
                        <p className="text-muted-foreground">Before: {show(c.oldValue)}</p>
                        <p>After: {show(c.newValue)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </DetailsSection>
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
