'use client'

import { ArrowRightIcon, PencilIcon, TimerIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { STAGE_CATEGORY_LABEL } from '@/features/super-admin/pipeline-builder/shared/labels'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { describeTrigger, runStats } from '@/features/team-admin/automation/automation-model'
import {
  daysText,
  type PipelineLeadRow,
  type PipelineTotals,
  type StageStat,
} from '@/features/team-admin/automation/pipeline-detail-data'
import type { TenantAutomation } from '@/features/team-admin/automation/use-tenant-automation'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { LeadStatusBadge } from '@/features/team-admin/leads-crm/leads/leads-ui'
import type { SlaState } from '@/features/team-admin/leads-crm/leads-data'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { usd } from '@/features/team-admin/people/users/format'
import { cn } from '@/lib/utils'
import type { Pipeline, PipelineTemplate, StageCategory } from '@/mocks/pipeline-builder/types'

/** The colour of a stage's dot and bar: open stages are the brand colour, a won stage is green, a post-close stage is muted. */
const CATEGORY_FILL: Record<StageCategory, string> = {
  OPEN: 'bg-primary',
  WON: 'bg-success',
  POST_CLOSE: 'bg-muted-foreground',
}
const CATEGORY_DOT: Record<StageCategory, string> = {
  OPEN: 'bg-primary text-primary-foreground',
  WON: 'bg-success text-success-foreground',
  POST_CLOSE: 'bg-muted text-muted-foreground',
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// --- Overview -----------------------------------------------------------------------------------------------------

const HEALTH = [
  { key: 'onTrack', label: 'On track', fill: 'bg-success' },
  { key: 'approaching', label: 'Nearly late', fill: 'bg-warning' },
  { key: 'past', label: 'Past the limit', fill: 'bg-destructive/60' },
  { key: 'stuck', label: 'Stuck', fill: 'bg-destructive' },
] as const

/** How the open leads stand against the time limit of their stage, as a bar and a legend. */
function HealthCard({ totals }: { totals: PipelineTotals }) {
  const summary = HEALTH.map((h) => `${totals[h.key]} ${h.label.toLowerCase()}`).join(', ')
  return (
    <SectionCard
      id="pipeline-health"
      title="Health of open leads"
      description="Each open lead against the time limit of its stage."
    >
      {totals.open === 0 ? (
        <p className="text-muted-foreground text-sm">There is no open lead in this pipeline.</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Open leads: ${summary}`}
            className="bg-muted flex h-3 w-full overflow-hidden rounded-full"
          >
            {HEALTH.map(
              (h) =>
                totals[h.key] > 0 && (
                  <span
                    key={h.key}
                    className={cn('h-full', h.fill)}
                    style={{ width: `${(totals[h.key] / totals.open) * 100}%` }}
                  />
                ),
            )}
          </div>
          <ul className="flex flex-col gap-2" aria-label="Open leads by health">
            {HEALTH.map((h) => (
              <li key={h.key} className="flex items-center gap-2 text-sm">
                <span aria-hidden className={cn('size-2.5 rounded-full', h.fill)} />
                <span className="flex-1">{h.label}</span>
                <span className="font-medium tabular-nums">{totals[h.key]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  )
}

/** The pipeline at a glance: the flow of stages with the leads in each, how they are doing, and the facts. */
export function OverviewTab({
  scope,
  pipeline,
  stats,
  totals,
  template,
}: {
  scope: TenantAutomation
  pipeline: Pipeline
  stats: readonly StageStat[]
  totals: PipelineTotals
  template: PipelineTemplate | undefined
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <SectionCard
        id="pipeline-flow"
        title="Pipeline flow"
        description="Where the leads are, from the first stage to the last."
      >
        <ol className="flex flex-col gap-1" aria-label="Stages with their leads">
          {stats.map((s) => (
            <li
              key={s.stage.id}
              className="hover:bg-muted/50 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2.5 sm:grid-cols-[auto_minmax(0,12rem)_minmax(0,1fr)_auto]"
            >
              <span
                aria-hidden
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-xs font-semibold',
                  CATEGORY_DOT[s.stage.category],
                )}
              >
                {s.place}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">{s.stage.name}</span>
                <span className="text-muted-foreground text-xs">
                  {STAGE_CATEGORY_LABEL[s.stage.category]} · {s.stage.probabilityPercent}% to close
                </span>
              </span>
              <span
                aria-hidden
                className="bg-muted col-span-2 h-2 overflow-hidden rounded-full sm:col-span-1"
              >
                <span
                  className={cn('block h-full rounded-full', CATEGORY_FILL[s.stage.category])}
                  style={{ width: `${s.leads === 0 ? 0 : Math.max(s.share * 100, 4)}%` }}
                />
              </span>
              <span className="col-span-2 flex items-baseline justify-between gap-3 sm:col-span-1 sm:flex-col sm:items-end sm:justify-start sm:gap-0">
                <span className="text-sm font-semibold tabular-nums">{plural(s.leads, 'lead')}</span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {s.value > 0 ? usd(s.value) : 'No value'}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </SectionCard>

      <div className="flex min-w-0 flex-col gap-6">
        <HealthCard totals={totals} />
        <SectionCard id="pipeline-about" title="About this pipeline">
          <FieldGrid
            className="sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-1"
            items={[
              { label: 'Made from', value: template?.name ?? pipeline.templateId },
              { label: 'Version', value: `v${pipeline.version}` },
              {
                label: 'Created',
                value: `${formatDate(pipeline.createdAt)} by ${scope.nameOf(pipeline.createdByUserId)}`,
              },
              { label: 'Last changed', value: formatDate(pipeline.updatedAt) },
            ]}
          />
        </SectionCard>
      </div>
    </div>
  )
}

// --- Stages -------------------------------------------------------------------------------------------------------

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
      <dd className="text-sm font-medium tabular-nums">{children}</dd>
    </div>
  )
}

/** Every stage as a card: its rules (chance to close, time limit, stuck limit, required fields) and what is in it now. */
export function StagesTab({
  stats,
  onEdit,
}: {
  stats: readonly StageStat[]
  /** Opens the editor for the stages; undefined when the person may not change the pipeline. */
  onEdit?: () => void
}) {
  return (
    <SectionCard
      id="pipeline-stages"
      title="Stages"
      description="The rules of each stage and the leads in it now."
      action={
        onEdit && (
          <Button size="sm" variant="outline" onClick={onEdit}>
            <PencilIcon data-icon="inline-start" aria-hidden />
            Edit stages
          </Button>
        )
      }
    >
      <ol className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-label="Stage details">
        {stats.map((s) => {
          const late = s.past + s.stuck
          return (
            <li key={s.stage.id}>
              <Card className="h-full gap-0 py-0" data-slot="stage-card">
                <div className="flex items-start gap-3 border-b px-4 py-4">
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                      CATEGORY_DOT[s.stage.category],
                    )}
                  >
                    {s.place}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="font-heading truncate text-base">{s.stage.name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">{STAGE_CATEGORY_LABEL[s.stage.category]}</Badge>
                      {late > 0 && <StatusBadge tone="danger">{late} late</StatusBadge>}
                      {late === 0 && s.approaching > 0 && (
                        <StatusBadge tone="warning">{s.approaching} nearly late</StatusBadge>
                      )}
                    </div>
                  </div>
                </div>
                <CardContent className="flex flex-col gap-4 py-4">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Metric label="Leads">{s.leads}</Metric>
                    <Metric label="Open value">{s.value > 0 ? usd(s.value) : '—'}</Metric>
                    <Metric label="Chance to close">{s.stage.probabilityPercent}%</Metric>
                    <Metric label="Average time here">
                      {s.averageDays === null ? '—' : daysText(s.averageDays, '—')}
                    </Metric>
                    <Metric label="Time limit">{daysText(s.stage.slaDays, 'No limit')}</Metric>
                    <Metric label="Stuck after">{daysText(s.stage.stuckAfterDays, 'Never')}</Metric>
                    <Metric label="Tasks">
                      {s.tasks === 0 ? 'None' : `${s.tasks} (${s.requiredTasks} required)`}
                    </Metric>
                    <Metric label="Automations">{s.automations === 0 ? 'None' : s.automations}</Metric>
                  </dl>
                  {s.stage.requiredFields.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                        Needed to leave the stage
                      </p>
                      <ul className="flex flex-wrap gap-1" aria-label={`Required fields of ${s.stage.name}`}>
                        {s.stage.requiredFields.map((field) => (
                          <li key={field}>
                            <Badge variant="secondary" className="font-mono text-xs font-normal">
                              {field}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            </li>
          )
        })}
      </ol>
    </SectionCard>
  )
}

// --- Leads --------------------------------------------------------------------------------------------------------

const SLA_LABEL: Record<Exclude<SlaState, null>, string> = {
  STUCK: 'Stuck',
  PAST: 'Past the limit',
  APPROACHING: 'Nearly late',
}
const SLA_TONE: Record<Exclude<SlaState, null>, StatusTone> = {
  STUCK: 'danger',
  PAST: 'danger',
  APPROACHING: 'warning',
}
const ON_TRACK = 'ON_TRACK'
const HEALTH_FILTER = [
  { value: ON_TRACK, label: 'On track' },
  { value: 'APPROACHING', label: SLA_LABEL.APPROACHING },
  { value: 'PAST', label: SLA_LABEL.PAST },
  { value: 'STUCK', label: SLA_LABEL.STUCK },
]
const PAGE_SIZE = 10

/** The leads in the pipeline, searchable and filterable by stage and health, each opening its own page. */
export function LeadsTab({
  scope,
  pipeline,
  rows,
}: {
  scope: TenantAutomation
  pipeline: Pipeline
  rows: readonly PipelineLeadRow[]
}) {
  const crm = scope.tasks.people.crm
  const table = useTableState({
    rows,
    searchText: (r: PipelineLeadRow) => `${r.lead.contactName} ${r.stage?.name ?? ''} ${r.lead.intent}`,
    filterPredicates: {
      stage: (r: PipelineLeadRow, v: string) => r.lead.stageId === v,
      health: (r: PipelineLeadRow, v: string) => (v === ON_TRACK ? r.sla === null : r.sla === v),
    },
    initialFilters: { stage: ALL, health: ALL },
    sortValues: {
      lead: (r: PipelineLeadRow) => r.lead.contactName,
      stage: (r: PipelineLeadRow) => r.place,
      days: (r: PipelineLeadRow) => r.lead.daysInStage,
      value: (r: PipelineLeadRow) => r.lead.estimatedValue ?? 0,
    },
    initialSort: { columnId: 'stage', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const columns: Column<PipelineLeadRow>[] = useMemo(
    () => [
      {
        id: 'lead',
        header: 'Lead',
        sortable: true,
        cell: (r) => (
          <Link
            href={leadHref(crm, r.lead.id)}
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            {r.lead.contactName}
          </Link>
        ),
      },
      { id: 'stage', header: 'Stage', sortable: true, cell: (r) => r.stage?.name ?? 'A removed stage' },
      {
        id: 'status',
        header: 'Status',
        hideBelow: 'md',
        cell: (r) => <LeadStatusBadge status={r.lead.status} />,
      },
      {
        id: 'days',
        header: 'In stage',
        sortable: true,
        className: 'tabular-nums',
        cell: (r) => (
          <span className="flex flex-col">
            <span>{plural(r.lead.daysInStage, 'day')}</span>
            {r.stage?.slaDays != null && (
              <span className="text-muted-foreground text-xs">of {r.stage.slaDays}</span>
            )}
          </span>
        ),
      },
      {
        id: 'health',
        header: 'Health',
        cell: (r) =>
          r.sla ? (
            <StatusBadge tone={SLA_TONE[r.sla]}>{SLA_LABEL[r.sla]}</StatusBadge>
          ) : (
            <span className="text-muted-foreground text-sm">On track</span>
          ),
      },
      {
        id: 'owner',
        header: 'Owner',
        hideBelow: 'lg',
        cell: (r) => (r.lead.primaryAgentUserId ? scope.nameOf(r.lead.primaryAgentUserId) : 'Not assigned'),
      },
      {
        id: 'value',
        header: 'Value',
        sortable: true,
        hideBelow: 'lg',
        className: 'tabular-nums',
        cell: (r) => (r.lead.estimatedValue == null ? '—' : usd(r.lead.estimatedValue)),
      },
    ],
    [crm, scope],
  )
  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search leads"
        searchPlaceholder="Search by name or stage"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Stage"
          value={table.filters.stage}
          onValueChange={(v) => table.setFilter('stage', v)}
          allLabel="All stages"
          options={pipeline.stages.map((s) => ({ value: s.id, label: s.name }))}
        />
        <FilterSelect
          label="Health"
          value={table.filters.health}
          onValueChange={(v) => table.setFilter('health', v)}
          allLabel="Any health"
          options={HEALTH_FILTER}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(r) => r.lead.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Leads in the pipeline"
        empty={
          <EmptyResults
            icon={TimerIcon}
            title={rows.length === 0 ? 'No leads in this pipeline' : 'No leads match'}
            description={
              rows.length === 0
                ? 'Leads placed in this pipeline will appear here.'
                : 'Nothing matches the search and filters.'
            }
            onReset={table.isFiltered ? table.reset : undefined}
          />
        }
      />
      <TablePagination
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        from={result.from}
        to={result.to}
        noun="leads"
        onPageChange={table.setPage}
      />
    </div>
  )
}

// --- Automations --------------------------------------------------------------------------------------------------

/** The automations tied to the pipeline, with how often they ran and how it went. They are changed on the Workflows page. */
export function AutomationsTab({ scope, pipeline }: { scope: TenantAutomation; pipeline: Pipeline }) {
  const crm = scope.tasks.people.crm
  const rows = scope.automations.filter((a) => a.pipelineId === pipeline.id)
  return (
    <SectionCard
      id="pipeline-automations"
      title="Automations tied to this pipeline"
      description="What starts by itself when a lead reaches a stage."
      action={
        <Link
          href={crmPath(crm, '/team-admin/workflows')}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Open Workflows
          <ArrowRightIcon data-icon="inline-end" aria-hidden />
        </Link>
      }
    >
      <MiniTable
        caption="Automations of the pipeline"
        rows={rows}
        getKey={(a) => a.id}
        empty="No automation is tied to this pipeline."
        columns={[
          {
            header: 'Automation',
            cell: (a) => (
              <span className="flex flex-col">
                <span className="font-medium">{a.name}</span>
                <span className="text-muted-foreground text-xs">v{a.version}</span>
              </span>
            ),
          },
          { header: 'Stage', cell: (a) => scope.stageName(a.pipelineId, a.stageId) },
          { header: 'When', cell: (a) => describeTrigger(a) },
          { header: 'Steps', cell: (a) => a.actions.length, className: 'tabular-nums' },
          {
            header: 'Runs',
            className: 'tabular-nums',
            cell: (a) => {
              const stats = runStats(scope.runs, a.id)
              return stats.total === 0 ? 'Never ran' : `${stats.total} · ${stats.successRate}% succeeded`
            },
          },
          {
            header: 'On',
            cell: (a) => (
              <StatusBadge tone={a.isActive ? 'success' : 'neutral'}>{a.isActive ? 'On' : 'Off'}</StatusBadge>
            ),
          },
        ]}
      />
    </SectionCard>
  )
}

// --- History ------------------------------------------------------------------------------------------------------

/** Every change to the pipeline, newest first, as a timeline: its version, what changed, who changed it and when. */
export function HistoryTab({ scope, pipeline }: { scope: TenantAutomation; pipeline: Pipeline }) {
  const versions = scope.versions
    .filter((v) => v.pipelineId === pipeline.id)
    .sort((a, b) => Date.parse(b.changedAt) - Date.parse(a.changedAt))
  return (
    <SectionCard
      id="pipeline-history"
      title="Change history"
      description="Saving the pipeline starts a new version."
    >
      {versions.length === 0 ? (
        <p className="text-muted-foreground text-sm">No change has been recorded.</p>
      ) : (
        <ol className="flex flex-col" aria-label="Pipeline history">
          {versions.map((v, index) => (
            <li key={v.id} className="relative flex gap-4 pb-6 last:pb-0">
              {index < versions.length - 1 && (
                <span aria-hidden className="bg-border absolute top-6 bottom-0 left-3 w-px" />
              )}
              <span
                aria-hidden
                className="bg-primary/10 text-primary relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="tabular-nums">
                    v{v.version}
                  </Badge>
                  <span className="text-sm font-medium break-words">{v.changeSummary}</span>
                </div>
                <p className="text-muted-foreground text-xs">
                  {scope.nameOf(v.changedByUserId)} · {formatDate(v.changedAt)}
                </p>
                {Object.keys(v.previousValues).length > 0 && (
                  <p className="text-muted-foreground text-xs">
                    Before: <code className="break-words">{JSON.stringify(v.previousValues)}</code>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  )
}
