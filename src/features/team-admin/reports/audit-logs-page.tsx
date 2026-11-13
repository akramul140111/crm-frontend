'use client'

import { EyeIcon, ScrollTextIcon, ShieldAlertIcon, UserCogIcon, DownloadIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import {
  EMPTY_AUDIT_FILTER,
  auditSummary,
  categoryLabel,
  matchesAudit,
  newestFirst,
  valueText,
  type AuditFilter,
} from '@/features/team-admin/reports/audit-model'
import { reportCrumbs, useAuditedExport } from '@/features/team-admin/reports/reports-ui'
import { useTenantReports, type TenantReports } from '@/features/team-admin/reports/use-tenant-reports'
import { bucketCounts, percentChange } from '@/lib/trend'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { auditLogs } from '@/mocks/modules/compliance'
import { selectReportsState, type AuditEntry } from '@/redux/team-admin/reports-slice'

const PAGE = 15
const TONE: Record<string, StatusTone> = {
  SECURITY: 'danger',
  PERMISSION: 'warning',
  FINANCIAL: 'info',
  DATA_EXPORT: 'warning',
  CONFIGURATION: 'neutral',
  USER_ACTION: 'neutral',
  AI_GOVERNANCE: 'info',
}

/**
 * The action audit log (documentation 1.6): who did what, to what, when and from where, with the old and new value of what
 * changed. It is append-only: nothing here edits or deletes an entry, and what is done on the Team Admin pages, such as
 * changing a goal or exporting a report, is added to the end.
 */
export function AuditLogsPage() {
  const data = useTenantReports()
  if (!data) return <ComingSoonSkeleton />
  return <AuditView data={data} />
}

function AuditView({ data }: { data: TenantReports }) {
  const { people } = data.leads
  const state = useAppSelector(selectReportsState)
  const exportAudit = useAuditedExport(people)
  const canRead = people.can('audit_log:read')
  const canExport = people.can('report:export')
  const [filter, setFilter] = useState<AuditFilter>(EMPTY_AUDIT_FILTER)
  const [shown, setShown] = useState(PAGE)
  const [viewing, setViewing] = useState<string | null>(null)

  const entries = useMemo<AuditEntry[]>(
    () =>
      newestFirst([
        ...(auditLogs.filter((a) => a.tenantId === people.tenantId) as AuditEntry[]),
        ...state.audit.filter((a) => a.tenantId === people.tenantId),
      ]),
    [people.tenantId, state.audit],
  )
  const today = new Date(communicationNow()).toISOString().slice(0, 10)
  const summary = auditSummary(entries, today)
  const moments = entries.map((e) => e.occurredAt)
  const nowMs = communicationNow()
  // Entries a week over the last eight weeks, and the last 30 days against the 30 before.
  const weekly = bucketCounts(moments, nowMs, 8, 7)
  const [before, recent] = bucketCounts(moments, nowMs, 2, 30)
  const recentTrend = percentChange(recent, before)
  const filtered = entries.filter((e) => matchesAudit(e, filter))
  const set = (patch: Partial<AuditFilter>) => {
    setFilter({ ...filter, ...patch })
    setShown(PAGE)
  }
  const actorName = (e: AuditEntry) =>
    e.actorType === 'SYSTEM'
      ? 'System'
      : e.actorType === 'PORTAL_ACCOUNT'
        ? 'Portal user'
        : data.nameOf(e.actorUserId)
  const actors = [...new Set(entries.map((e) => e.actorUserId ?? e.actorType))].map((id) => ({
    value: id,
    label: id.startsWith('user_') ? data.nameOf(id) : humanize(id),
  }))
  const viewed = entries.find((e) => e.id === viewing) ?? null
  const invalidRange = filter.from !== '' && filter.to !== '' && filter.to < filter.from

  if (!canRead) {
    return (
      <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
        <PageHeader
          title="Audit Logs"
          description="A record of what was done in the organization."
          crumbs={reportCrumbs(people, 'Audit Logs')}
        />
        <Alert>
          <ShieldAlertIcon aria-hidden />
          <AlertTitle>You cannot read the audit log</AlertTitle>
          <AlertDescription>
            Ask an administrator to give your role the audit log permission.
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Audit Logs"
        description={`A record of what was done at ${people.tenantName}: who did it, to what, when and from where. Entries are only ever added.`}
        crumbs={reportCrumbs(people, 'Audit Logs')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canExport && (
            <Button
              variant="outline"
              disabled={filtered.length === 0}
              onClick={() =>
                exportAudit(
                  'Audit log',
                  {
                    columns: [
                      { key: 'when', label: 'When' },
                      { key: 'actor', label: 'Who' },
                      { key: 'action', label: 'Action' },
                      { key: 'category', label: 'Category' },
                      { key: 'entity', label: 'On' },
                      { key: 'changes', label: 'Changes' },
                      { key: 'ip', label: 'IP address' },
                    ],
                    rows: filtered.map((e) => ({
                      when: e.occurredAt,
                      actor: actorName(e),
                      action: e.action,
                      category: categoryLabel(e.category),
                      entity: `${e.entityType} ${e.entityId}`,
                      changes: e.changes
                        .map((c) => `${c.field}: ${valueText(c.oldValue)} -> ${valueText(c.newValue)}`)
                        .join('; '),
                      ip: e.ipAddress,
                    })),
                  },
                  `audit-log-${today}.csv`,
                )
              }
            >
              <DownloadIcon data-icon="inline-start" aria-hidden />
              Export CSV
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Entries" value={summary.total} hint="All time" icon={ScrollTextIcon} />
        <StatCard
          label="Last 30 days"
          value={summary.recent}
          hint="Recent activity"
          icon={ScrollTextIcon}
          spark={weekly.some((n) => n > 0) ? weekly : undefined}
          trend={recentTrend === null ? undefined : { value: recentTrend, label: 'vs the 30 days before' }}
        />
        <StatCard
          label="Security events"
          value={summary.security}
          hint="Sign-ins, resets and access"
          icon={ShieldAlertIcon}
          valueClassName={summary.security > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="While impersonated"
          value={summary.impersonated}
          hint="Done by support on someone’s behalf"
          icon={UserCogIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Audit trail</CardTitle>
          <CardDescription>
            Newest first. Open an entry to see the old and the new value of what changed.
          </CardDescription>
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <Field className="w-full sm:w-64">
              <FieldLabel htmlFor="audit-search">Search</FieldLabel>
              <Input
                id="audit-search"
                placeholder="Action, record or id"
                value={filter.query}
                onChange={(e) => set({ query: e.target.value })}
              />
            </Field>
            <FilterSelect
              label="Category"
              value={filter.category || ALL}
              onValueChange={(v) => set({ category: v === ALL ? '' : v })}
              allLabel="All categories"
              options={[...new Set(entries.map((e) => e.category))].map((c) => ({
                value: c,
                label: categoryLabel(c),
              }))}
            />
            <FilterSelect
              label="Action"
              value={filter.action || ALL}
              onValueChange={(v) => set({ action: v === ALL ? '' : v })}
              allLabel="All actions"
              options={[...new Set(entries.map((e) => e.action))]
                .sort()
                .map((a) => ({ value: a, label: humanize(a) }))}
            />
            <FilterSelect
              label="Who"
              value={filter.actor || ALL}
              onValueChange={(v) => set({ actor: v === ALL ? '' : v })}
              allLabel="Everyone"
              options={actors}
            />
            <Field className="w-40">
              <FieldLabel htmlFor="audit-from">From</FieldLabel>
              <Input
                id="audit-from"
                type="date"
                value={filter.from}
                onChange={(e) => set({ from: e.target.value })}
              />
            </Field>
            <Field className="w-40">
              <FieldLabel htmlFor="audit-to">To</FieldLabel>
              <Input
                id="audit-to"
                type="date"
                value={filter.to}
                onChange={(e) => set({ to: e.target.value })}
              />
            </Field>
            {JSON.stringify(filter) !== JSON.stringify(EMPTY_AUDIT_FILTER) && (
              <Button variant="ghost" onClick={() => set(EMPTY_AUDIT_FILTER)}>
                Clear filters
              </Button>
            )}
          </div>
          {invalidRange && (
            <p role="alert" className="text-destructive text-sm">
              The last day is before the first. Choose a range that runs forward.
            </p>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <MiniTable<AuditEntry>
            caption="Audit entries"
            rows={filtered.slice(0, shown)}
            getKey={(e) => e.id}
            empty="No entry matches."
            columns={[
              { header: 'When', cell: (e) => formatDateTime(e.occurredAt), className: 'whitespace-nowrap' },
              { header: 'Who', cell: (e) => <span className="font-medium">{actorName(e)}</span> },
              { header: 'Action', cell: (e) => humanize(e.action) },
              {
                header: 'On',
                cell: (e) => `${humanize(e.entityType)} ${e.entityId}`,
                className: 'text-muted-foreground',
              },
              {
                header: 'Category',
                cell: (e) => (
                  <StatusBadge tone={TONE[e.category] ?? 'neutral'}>{categoryLabel(e.category)}</StatusBadge>
                ),
              },
              {
                header: 'Action',
                cell: (e) => (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Open entry ${e.id}`}
                    onClick={() => setViewing(e.id)}
                  >
                    <EyeIcon data-icon="inline-start" aria-hidden />
                    Open
                  </Button>
                ),
              },
            ]}
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-sm">
              Showing {Math.min(shown, filtered.length)} of {filtered.length}
            </p>
            {shown < filtered.length && (
              <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                Show more
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={viewed !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {viewed && (
            <>
              <DialogHeader>
                <DialogTitle>{humanize(viewed.action)}</DialogTitle>
                <DialogDescription>
                  {viewed.id} · {formatDateTime(viewed.occurredAt)}
                </DialogDescription>
              </DialogHeader>
              <FieldGrid
                items={[
                  { label: 'Who', value: actorName(viewed) },
                  { label: 'Category', value: categoryLabel(viewed.category) },
                  { label: 'On', value: `${humanize(viewed.entityType)} ${viewed.entityId}` },
                  { label: 'IP address', value: viewed.ipAddress },
                  {
                    label: 'Impersonated by',
                    value: viewed.impersonatedByUserId
                      ? `Platform support (${viewed.impersonationSessionId ?? 'session'})`
                      : 'No',
                  },
                ]}
              />
              <MiniTable
                caption="What changed"
                rows={viewed.changes}
                getKey={(c) => c.field}
                empty="This action changed no recorded value."
                columns={[
                  {
                    header: 'Field',
                    cell: (c) => (
                      <span className="font-medium">{humanize(c.field.replace(/([A-Z])/g, '_$1'))}</span>
                    ),
                  },
                  {
                    header: 'Before',
                    cell: (c) => valueText(c.oldValue),
                    className: 'text-muted-foreground',
                  },
                  { header: 'After', cell: (c) => valueText(c.newValue) },
                ]}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
