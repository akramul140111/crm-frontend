'use client'

import { BarChart3Icon, BookmarkCheckIcon, EyeIcon, PlayIcon, ScrollTextIcon, TargetIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { useTenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { useTenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { goalProgress, percent } from '@/features/team-admin/reports/report-model'
import {
  CATEGORY_LABEL,
  REPORT_SPECS,
  paramsText,
  savedParams,
  type ReportCategory,
  type ReportContext,
  type ReportOutput,
  type ReportParams,
  type ReportSpec,
} from '@/features/team-admin/reports/report-registry'
import { ReportViewer, SavedRowsTable } from '@/features/team-admin/reports/report-viewer'
import { reportCrumbs, useAuditedExport } from '@/features/team-admin/reports/reports-ui'
import { useTenantReports } from '@/features/team-admin/reports/use-tenant-reports'
import { useTenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { auditLogs } from '@/mocks/modules/compliance'
import { reportDefinitions, reportResults } from '@/mocks/modules/dashboard-reporting'
import { selectReportsState, snapshotSaved } from '@/redux/team-admin/reports-slice'

const SCHEDULE_LABEL: Record<string, string> = {
  ON_DEMAND: 'On demand',
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
}

/** A sample report definition for each spec; the spec says how it is worked out, the definition what it is called. */
const definitionOf = (id: string) => reportDefinitions.find((d) => d.id === id)

/** The data every report is worked out from, or null while any of it loads. */
function useReportContext(): ReportContext | null {
  const reports = useTenantReports()
  const tasks = useTenantTasks()
  const attendance = useTenantAttendance()
  const partners = useTenantPartners()
  return useMemo(
    () => (reports && tasks && attendance && partners ? { reports, tasks, attendance, partners } : null),
    [reports, tasks, attendance, partners],
  )
}

/** "Days present" from "daysPresent". */
const columnTitle = (key: string) =>
  (key === 'userId' ? 'person' : key)
    .replace(/Id$/, '')
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase())

interface SavedRow {
  id: string
  name: string
  forText: string
  rows: Array<Record<string, unknown>>
  /** The sample's reports have fields as ids; reports kept here have headings already. */
  kept: boolean
  byName: string
  at: string
}

/**
 * The reports of the documentation (7.3, 7.4, 8.2.4 and the partner, lender and task reports): a library to run any report
 * the organization's CRM has, with its parameters, and the reports kept from earlier runs. Each is worked out from the
 * organization's data as it is now, can be kept as it was on the day, and can be exported (an export is written in the audit
 * log).
 */
export function ReportsOverviewPage() {
  const ctx = useReportContext()
  if (!ctx) return <ComingSoonSkeleton />
  return <OverviewView ctx={ctx} />
}

function OverviewView({ ctx }: { ctx: ReportContext }) {
  const people = ctx.reports.leads.people
  const today = ctx.reports.today
  const dispatch = useAppDispatch()
  const state = useAppSelector(selectReportsState)
  const exportOutput = useAuditedExport(people)
  const canRun = people.can('report:read')
  const canExport = people.can('report:export')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(ALL)
  const [running, setRunning] = useState<ReportSpec | null>(null)
  const [opened, setOpened] = useState<string | null>(null)

  const available = REPORT_SPECS.filter((s) => s.crm === null || s.crm === people.crm)
  const shown = available.filter((s) => {
    const def = definitionOf(s.id)
    const text = `${def?.name ?? ''} ${s.summary}`.toLowerCase()
    return (
      (category === ALL || def?.category === category) &&
      (!query.trim() || text.includes(query.trim().toLowerCase()))
    )
  })
  const categories = [...new Set(available.map((s) => definitionOf(s.id)?.category ?? ''))].filter(Boolean)

  const goal = ctx.reports.goals.find(
    (g) => g.scopeType === 'COMPANY' && g.period === 'YEARLY' && g.periodStart.startsWith(today.slice(0, 4)),
  )
  const progress = goal
    ? goalProgress(goal, ctx.reports.perfLeads, ctx.reports.deals, ctx.reports.probability, today)
    : null

  const saved = useMemo<SavedRow[]>(() => {
    const sample: SavedRow[] = reportResults
      .filter((r) => r.tenantId === people.tenantId || r.tenantId === null)
      .map((r) => ({
        id: r.id,
        name: definitionOf(r.reportDefinitionId)?.name ?? r.reportDefinitionId,
        forText: Object.values(r.parameters).join(' to '),
        rows: (r.rows as ReadonlyArray<Record<string, unknown>>).filter(
          (row) => r.tenantId !== null || row.tenantId === people.tenantId,
        ) as Array<Record<string, unknown>>,
        kept: false,
        byName: ctx.reports.nameOf(r.generatedByUserId),
        at: r.generatedAt,
      }))
    const own: SavedRow[] = state.snapshots
      .filter((s) => s.tenantId === people.tenantId)
      .map((s) => {
        const spec = REPORT_SPECS.find((x) => x.id === s.reportDefinitionId)
        return {
          id: s.id,
          name: definitionOf(s.reportDefinitionId)?.name ?? s.reportDefinitionId,
          forText: spec ? paramsText(spec.params, s.parameters) : '',
          rows: s.rows,
          kept: true,
          byName: ctx.reports.nameOf(s.generatedByUserId),
          at: s.generatedAt,
        }
      })
    return [...own, ...sample].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  }, [state.snapshots, people.tenantId, ctx.reports])
  const open = saved.find((s) => s.id === opened) ?? null

  const auditThirty =
    auditLogs.filter((a) => a.tenantId === people.tenantId).length +
    state.audit.filter((a) => a.tenantId === people.tenantId).length

  const resolve = (key: string, value: unknown): string | number => {
    if (value === null || value === undefined) return '-'
    if (typeof value === 'object') return JSON.stringify(value)
    if (key === 'userId') return ctx.reports.nameOf(String(value))
    if (key === 'partnerId') return ctx.partners.partnerName(String(value))
    if (key === 'lenderId') return ctx.partners.lenderName(String(value))
    if (typeof value === 'string' && /^[A-Z_]+$/.test(value)) return humanize(value)
    return typeof value === 'number' || typeof value === 'string' ? value : String(value)
  }

  const run = (spec: ReportSpec) => setRunning(spec)
  const onSave = (spec: ReportSpec, params: ReportParams, output: ReportOutput) => {
    dispatch(
      snapshotSaved({
        tenantId: people.tenantId,
        reportDefinitionId: spec.id,
        parameters: savedParams(spec.params, params),
        rows: output.rows.map((r) => Object.fromEntries(output.columns.map((c) => [c.label, r[c.key]]))),
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Report saved', `${definitionOf(spec.id)?.name ?? 'The report'} was kept as it is today.`)
  }
  const onExport = (spec: ReportSpec, params: ReportParams, output: ReportOutput) => {
    const name = definitionOf(spec.id)?.name ?? spec.id
    exportOutput(name, output, `${spec.id.replace('report_', '').replace(/_/g, '-')}-${today}.csv`)
    void params
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Reports Overview"
        description={`Every report ${people.tenantName} can run, worked out from its own data: run one for a period, keep it as it was on the day, and export it.`}
        crumbs={reportCrumbs(people, 'Reports Overview')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      <StatGrid>
        <StatCard label="Reports" value={available.length} hint="You can run" icon={BarChart3Icon} />
        <StatCard
          label="Saved reports"
          value={saved.length}
          hint={`${state.snapshots.filter((s) => s.tenantId === people.tenantId).length} kept in this session`}
          icon={BookmarkCheckIcon}
        />
        <StatCard
          label="Company goal"
          value={progress ? percent(progress.achievement) : 'None set'}
          hint={progress ? `Year ${today.slice(0, 4)}, closed so far` : 'No goal for this year'}
          icon={TargetIcon}
          action={
            progress
              ? { label: 'View report', href: crmPath(people.crm, '/team-admin/revenue-forecast') }
              : undefined
          }
        />
        <StatCard
          label="Audit entries"
          value={auditThirty}
          hint="Recorded for the organization"
          icon={ScrollTextIcon}
        />
      </StatGrid>

      <Tabs defaultValue="library" className="gap-6">
        <TabsList aria-label="Report views">
          <TabsTrigger value="library">Report library</TabsTrigger>
          <TabsTrigger value="saved">
            Saved reports
            <span className="text-muted-foreground ml-1.5 text-xs tabular-nums">{saved.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="library" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              aria-label="Search reports"
              placeholder="Search reports"
              className="w-full sm:w-72"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <FilterSelect
              label="Category"
              value={category}
              onValueChange={setCategory}
              allLabel="All categories"
              options={categories.map((c) => ({
                value: c,
                label: CATEGORY_LABEL[c as ReportCategory] ?? humanize(c),
              }))}
            />
          </div>
          {shown.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">No report matches.</p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((spec) => {
                const def = definitionOf(spec.id)
                return (
                  <li key={spec.id}>
                    <Card className="h-full">
                      <CardHeader>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary">
                            {CATEGORY_LABEL[def?.category as ReportCategory] ?? humanize(def?.category ?? '')}
                          </Badge>
                          <Badge variant="outline">{SCHEDULE_LABEL[def?.schedule ?? 'ON_DEMAND']}</Badge>
                        </div>
                        <CardTitle>{def?.name}</CardTitle>
                        <CardDescription>{spec.summary}</CardDescription>
                      </CardHeader>
                      <CardContent className="mt-auto flex items-center justify-between gap-2">
                        <span className="text-muted-foreground text-xs">
                          Documentation {def?.pdfReference}
                        </span>
                        {canRun && (
                          <Button size="sm" aria-label={`Run ${def?.name}`} onClick={() => run(spec)}>
                            <PlayIcon data-icon="inline-start" aria-hidden />
                            Run
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="saved">
          <Card>
            <CardHeader>
              <CardTitle>Saved reports</CardTitle>
              <CardDescription>
                Reports kept from earlier runs, as they were on the day. Open one to see its rows.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Saved reports"
                rows={saved}
                getKey={(r) => r.id}
                empty="No report has been saved."
                columns={[
                  { header: 'Report', cell: (r) => <span className="font-medium">{r.name}</span> },
                  { header: 'For', cell: (r) => r.forText || '-' },
                  { header: 'Rows', cell: (r) => r.rows.length, className: 'tabular-nums' },
                  { header: 'Saved by', cell: (r) => r.byName },
                  { header: 'Saved', cell: (r) => formatDateTime(r.at) },
                  {
                    header: 'Action',
                    cell: (r) => (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Open saved report ${r.id}`}
                        onClick={() => setOpened(r.id)}
                      >
                        <EyeIcon data-icon="inline-start" aria-hidden />
                        Open
                      </Button>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ReportViewer
        spec={running}
        name={running ? (definitionOf(running.id)?.name ?? running.id) : ''}
        ctx={ctx}
        canSave={canRun}
        canExport={canExport}
        onClose={() => setRunning(null)}
        onSave={onSave}
        onExport={onExport}
      />

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpened(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.name}</DialogTitle>
                <DialogDescription>
                  {open.forText} · saved {formatDateTime(open.at)} by {open.byName}
                </DialogDescription>
              </DialogHeader>
              <SavedRowsTable
                rows={open.rows}
                caption="Saved report rows"
                headerOf={(k) => (open.kept ? k : columnTitle(k))}
                valueOf={(k, v) =>
                  open.kept ? (v === null || v === undefined ? '-' : (v as string | number)) : resolve(k, v)
                }
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
