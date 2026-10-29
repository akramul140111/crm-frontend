'use client'

import {
  CheckCircle2Icon,
  ClipboardCheckIcon,
  EyeIcon,
  FlagIcon,
  PlayIcon,
  RotateCcwIcon,
  ScaleIcon,
  ShieldAlertIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { StatusBadge as Pill } from '@/components/admin/status-badge'
import { FormDialog } from '@/features/super-admin/admin-ops/form-dialog'
import { makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import {
  findingRows,
  type CheckResult,
  type FindingRow,
  type ReviewStatus,
} from '@/mocks/admin-ops/compliance'
import { settingRows, type SettingRow } from '@/mocks/admin-ops/settings'

const STATE: Record<CheckResult, string> = {
  PASS: 'Compliant: check passed',
  WARNING: 'Needs review',
  BLOCKED: 'Non-compliant action blocked',
}
const StateBadge = makeBadge(STATE, { PASS: 'success', WARNING: 'warning', BLOCKED: 'danger' })
const REVIEW: Record<ReviewStatus, string> = {
  OPEN: 'Open',
  IN_REVIEW: 'In review',
  RESOLVED: 'Resolved',
  NO_ACTION: 'No action needed',
}
const ReviewBadge = makeBadge(REVIEW, {
  OPEN: 'warning',
  IN_REVIEW: 'info',
  RESOLVED: 'success',
  NO_ACTION: 'neutral',
})
const SEVERITY: Record<CheckResult, string> = { PASS: 'Low', WARNING: 'Medium', BLOCKED: 'High' }
const TEAMS = [
  'Compliance officers',
  'AI governance board',
  'Underwriting compliance',
  'Data governance',
].map((value) => ({ value, label: value }))
const CHECK_TYPES = [...new Set(findingRows.map((f) => f.checkType))].map((value) => ({
  value,
  label: humanize(value),
}))
const CONTROL_CATEGORIES = new Set(['COMPLIANCE', 'AI_GOVERNANCE', 'AUDIT', 'DATA_ISOLATION'])

type ControlStatus = 'ENFORCED' | 'NEEDS_REVIEW' | 'OFF'
const controlStatus = (s: SettingRow): ControlStatus =>
  s.value !== true ? 'OFF' : s.basis === 'ASSUMPTION' ? 'NEEDS_REVIEW' : 'ENFORCED'

/**
 * The compliance dashboard: which platform controls are on, what the checks found, and who is reviewing. A control
 * shown as enforced means the platform setting is on; it is not a claim of legal compliance or a certification.
 */
export function ComplianceCenterPage({ crm }: { crm: CrmModule }) {
  const findings = useCollection<FindingRow>('compliance-findings', findingRows)
  const settings = useCollection<SettingRow>('platform-settings', settingRows)
  const [form, setForm] = useState<{ row: FindingRow; mode: 'resolve' | 'assign' } | null>(null)
  const rows = findings.rows
  const controls = settings.rows.filter(
    (s) => CONTROL_CATEGORIES.has(s.category) && typeof s.value === 'boolean',
  )
  const enforced = controls.filter((c) => controlStatus(c) === 'ENFORCED').length
  const outstanding = rows.filter((f) => f.review === 'OPEN' || f.review === 'IN_REVIEW')
  const recent = rows.slice(0, 6)

  const setReview = (f: FindingRow, review: ReviewStatus, title: string, note?: string) => {
    findings.patch(f.id, { review, ...(note !== undefined ? { note } : {}) })
    notify.success(title, `${humanize(f.checkType)} finding changed in this session only.`)
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Compliance Center"
        description="Platform controls, the findings of the compliance checks and who is reviewing them. Common to both CRMs. A status here is not a certification or a legal opinion."
        crumbs={sectionCrumbs(crm, 'Compliance and Audit Logs', 'Compliance Center')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid>
        <StatCard
          label="Controls enforced"
          value={`${enforced} of ${controls.length}`}
          hint="Platform settings that are on"
          icon={ScaleIcon}
        />
        <StatCard
          label="Outstanding reviews"
          value={outstanding.length}
          hint="Open or in review"
          icon={ClipboardCheckIcon}
          valueClassName={outstanding.length ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Actions blocked"
          value={rows.filter((f) => f.result === 'BLOCKED').length}
          hint="Stopped by a check"
          icon={ShieldAlertIcon}
        />
        <StatCard
          label="Checks passed"
          value={rows.filter((f) => f.result === 'PASS').length}
          hint="Of all checks run"
          icon={CheckCircle2Icon}
        />
      </StatGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Policy and control status</CardTitle>
            <CardDescription>
              Switch controls in{' '}
              <Link
                className="text-primary underline-offset-4 hover:underline"
                href={crmPath(crm, '/super-admin/settings')}
              >
                Settings
              </Link>
              . &quot;Needs review&quot; marks a value the sample data chose rather than the documentation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y" aria-label="Controls">
              {controls.map((c) => {
                const s = controlStatus(c)
                return (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>{c.description}</span>
                    <Pill tone={s === 'ENFORCED' ? 'success' : s === 'NEEDS_REVIEW' ? 'warning' : 'danger'}>
                      {s === 'ENFORCED' ? 'Enforced' : s === 'NEEDS_REVIEW' ? 'Needs review' : 'Not enforced'}
                    </Pill>
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Compliance activity</CardTitle>
            <CardDescription>The latest checks, newest first.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-3" aria-label="Compliance activity timeline">
              {recent.map((f) => (
                <li key={f.id} className="flex flex-col gap-1 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{humanize(f.checkType)}</span>
                    <StateBadge value={f.result} />
                  </span>
                  <span className="text-muted-foreground">{f.details}</span>
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(f.at)} · {tenantName(f.tenantId)}
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <ResourceView<FindingRow>
        data={findings}
        noun="findings"
        caption="Compliance findings and reviews"
        searchLabel="Search findings"
        searchPlaceholder="Search by check, detail, tenant or record"
        searchText={(f) => `${f.checkType} ${f.details} ${tenantName(f.tenantId)} ${f.entityId} ${f.team}`}
        rowLabel={(f) => f.id}
        emptyIcon={ClipboardCheckIcon}
        dateFilter={{ label: 'Checked', value: (f) => f.at }}
        sortValues={{
          at: (f) => Date.parse(f.at),
          check: (f) => f.checkType,
          result: (f) => f.result,
          review: (f) => f.review,
        }}
        initialSort={{ columnId: 'at', direction: 'desc' }}
        filters={[
          {
            id: 'result',
            label: 'Status',
            allLabel: 'Any status',
            options: optionsOf(STATE),
            predicate: (f, v) => f.result === v,
          },
          {
            id: 'review',
            label: 'Review',
            allLabel: 'Any review state',
            options: optionsOf(REVIEW),
            predicate: (f, v) => f.review === v,
          },
          {
            id: 'check',
            label: 'Check',
            allLabel: 'All checks',
            options: CHECK_TYPES,
            predicate: (f, v) => f.checkType === v,
          },
          {
            id: 'team',
            label: 'Assigned team',
            allLabel: 'Any team',
            options: TEAMS,
            predicate: (f, v) => f.team === v,
          },
        ]}
        exportColumns={[
          { header: 'Checked', value: (f) => f.at },
          { header: 'Check', value: (f) => f.checkType },
          { header: 'Result', value: (f) => f.result },
          { header: 'Review', value: (f) => f.review },
          { header: 'Team', value: (f) => f.team },
          { header: 'Detail', value: (f) => f.details },
        ]}
        exportName="compliance-findings.csv"
        columns={(view) => [
          { id: 'at', header: 'Checked', sortable: true, cell: (f) => formatDateTime(f.at) },
          {
            id: 'check',
            header: 'Check',
            sortable: true,
            className: 'whitespace-normal',
            cell: (f) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(f)}
                >
                  {humanize(f.checkType)}
                </button>
                <span className="text-muted-foreground line-clamp-1 text-xs">{f.details}</span>
              </div>
            ),
          },
          { id: 'result', header: 'Status', sortable: true, cell: (f) => <StateBadge value={f.result} /> },
          { id: 'severity', header: 'Severity', hideBelow: 'md', cell: (f) => SEVERITY[f.result] },
          { id: 'team', header: 'Assigned team', hideBelow: 'lg', cell: (f) => f.team },
          { id: 'review', header: 'Review', sortable: true, cell: (f) => <ReviewBadge value={f.review} /> },
        ]}
        actions={(f, view) => {
          const list = [{ label: 'View finding', icon: EyeIcon, onSelect: () => view.open(f) }]
          if (f.review === 'OPEN')
            list.push({
              label: 'Start review',
              icon: PlayIcon,
              onSelect: () => setReview(f, 'IN_REVIEW', 'Review started'),
            })
          if (f.review === 'OPEN' || f.review === 'IN_REVIEW')
            list.push({
              label: 'Resolve with a note',
              icon: CheckCircle2Icon,
              onSelect: () => setForm({ row: f, mode: 'resolve' }),
            })
          if (f.review === 'RESOLVED')
            list.push({
              label: 'Reopen',
              icon: RotateCcwIcon,
              onSelect: () => setReview(f, 'OPEN', 'Finding reopened'),
            })
          if (f.review !== 'NO_ACTION')
            list.push({
              label: 'Assign a team',
              icon: UsersIcon,
              onSelect: () => setForm({ row: f, mode: 'assign' }),
            })
          return list
        }}
        details={{
          title: (f) => (
            <>
              <span>{humanize(f.checkType)}</span>
              <StateBadge value={f.result} />
            </>
          ),
          description: (f) => `${f.id} · ${formatDateTime(f.at)}`,
          body: (f) => (
            <>
              <DetailList
                items={[
                  { label: 'What was checked', value: f.details },
                  {
                    label: 'Record',
                    value: (
                      <span className="font-mono text-xs">
                        {f.entityType} {f.entityId}
                      </span>
                    ),
                  },
                  { label: 'Tenant', value: tenantName(f.tenantId) },
                  { label: 'Severity', value: SEVERITY[f.result] },
                  { label: 'Overridden', value: f.overridden ? 'Yes, by a user' : 'No' },
                  { label: 'Review', value: <ReviewBadge value={f.review} /> },
                  { label: 'Assigned team', value: f.team },
                  { label: 'Review note', value: f.note || 'None' },
                ]}
              />
              <Alert>
                <FlagIcon aria-hidden />
                <AlertDescription>
                  A blocked result means the platform stopped the action. Reviews recorded here change this
                  tab only.
                </AlertDescription>
              </Alert>
            </>
          ),
        }}
      />
      <FormDialog
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
        title={form?.mode === 'resolve' ? 'Resolve this finding' : 'Assign a team'}
        description={form ? `${humanize(form.row.checkType)} · ${form.row.id}` : ''}
        fields={
          form?.mode === 'resolve'
            ? [
                {
                  name: 'note',
                  label: 'Review note',
                  type: 'textarea',
                  required: true,
                  help: 'What was decided, and why.',
                },
              ]
            : [{ name: 'team', label: 'Team', type: 'select', required: true, options: TEAMS }]
        }
        initial={form?.mode === 'resolve' ? { note: '' } : { team: form?.row.team ?? '' }}
        submitLabel={form?.mode === 'resolve' ? 'Resolve' : 'Assign'}
        onSubmit={(values) => {
          if (!form) return
          if (form.mode === 'resolve')
            setReview(form.row, 'RESOLVED', 'Finding resolved', String(values.note).trim())
          else {
            findings.patch(form.row.id, { team: String(values.team) })
            notify.success('Team assigned', `${String(values.team)} now owns this finding.`)
          }
        }}
      />
    </div>
  )
}
