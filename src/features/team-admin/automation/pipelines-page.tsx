'use client'

import {
  ActivityIcon,
  CopyIcon,
  EyeIcon,
  GitBranchIcon,
  HistoryIcon,
  LayoutTemplateIcon,
  ListChecksIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  Trash2Icon,
  UsersRoundIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  CRM_PIPELINE_TYPES,
  PIPELINE_TYPE_LABEL,
  PipelineStatusBadge,
  statusOptions,
} from '@/features/super-admin/pipeline-builder/shared/labels'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { pipelineHref } from '@/features/team-admin/automation/pipeline-href'
import { PipelineFormDialog } from '@/features/team-admin/automation/pipeline-form-dialog'
import {
  HistoryView,
  StageTasksView,
  TemplatesView,
} from '@/features/team-admin/automation/pipeline-extras-views'
import { leadsInPipeline } from '@/features/team-admin/automation/pipeline-model'
import { usePipelineActions } from '@/features/team-admin/automation/use-pipeline-actions'
import {
  useTenantAutomation,
  type TenantAutomation,
} from '@/features/team-admin/automation/use-tenant-automation'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'
import type { Pipeline, PipelineTemplate } from '@/mocks/pipeline-builder/types'

const PAGE_SIZE = 10
const VIEWS: readonly ViewOption[] = [
  { value: 'pipelines', label: 'Pipelines', icon: GitBranchIcon },
  { value: 'templates', label: 'Templates', icon: LayoutTemplateIcon },
  { value: 'tasks', label: 'Stage tasks', icon: ListChecksIcon },
  { value: 'history', label: 'History', icon: HistoryIcon },
]

/** The crumbs of a Pipelines & Automation page. */
export const automationCrumbs = (scope: TenantAutomation, page: string) => [
  ...peopleCrumbs(scope.tasks.people.crm, page).slice(0, 1),
  { label: 'Pipelines & Automation' },
  { label: page },
]

/**
 * The pipelines of the organization for its CRM: the stages each has, the leads in each stage, the tasks a stage gives, the
 * templates to start from and the history of every change. A pipeline a partner locked can be read but not changed.
 */
export function PipelinesPage() {
  const scope = useTenantAutomation()
  if (!scope) return <ComingSoonSkeleton />
  return <PipelinesView scope={scope} />
}

function PipelinesView({ scope }: { scope: TenantAutomation }) {
  const router = useRouter()
  const { people } = scope.tasks
  const crm = people.crm
  const view = useView(VIEWS)
  const actions = usePipelineActions(scope)
  const canCreate = people.can('pipeline:create')
  const canUpdate = people.can('pipeline:update')
  const canDelete = people.can('pipeline:delete')
  const [form, setForm] = useState<{ pipeline: Pipeline | null; templateId?: string } | null>(null)
  const [toggling, setToggling] = useState<Pipeline | null>(null)
  const [toDelete, setToDelete] = useState<Pipeline | null>(null)

  const leadCount = actions.leadCount
  const rows = scope.pipelines
  const table = useTableState({
    rows,
    searchText: (p) =>
      `${p.name} ${p.description} ${scope.allTemplates.find((t) => t.id === p.templateId)?.name ?? ''} ${p.stages.map((s) => s.name).join(' ')}`,
    filterPredicates: {
      status: (p: Pipeline, v: string) => p.status === v,
      type: (p: Pipeline, v: string) => p.pipelineType === v,
    },
    initialFilters: { status: ALL, type: ALL },
    sortValues: {
      name: (p: Pipeline) => p.name,
      stages: (p: Pipeline) => p.stages.length,
      updated: (p: Pipeline) => Date.parse(p.updatedAt),
    },
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table

  const stats = useMemo(
    () => ({
      total: rows.length,
      active: rows.filter((p) => p.status === 'ACTIVE').length,
      locked: rows.filter((p) => p.isLocked).length,
      leads: rows.reduce((n, p) => n + leadsInPipeline(scope.leads.allLeads, p.id), 0),
    }),
    [rows, scope.leads.allLeads],
  )

  const menuFor = (p: Pipeline): RowAction[] => {
    const items: RowAction[] = [
      { label: 'Open', icon: EyeIcon, onSelect: () => router.push(pipelineHref(crm, p.id)) },
    ]
    if (p.isLocked) return items
    if (canUpdate) items.push({ label: 'Edit', icon: PencilIcon, onSelect: () => setForm({ pipeline: p }) })
    if (canCreate) items.push({ label: 'Duplicate', icon: CopyIcon, onSelect: () => actions.duplicate(p) })
    if (canUpdate)
      items.push({
        label: p.status === 'ACTIVE' ? 'Switch off' : 'Switch on',
        icon: PowerIcon,
        onSelect: () => (p.status === 'ACTIVE' ? setToggling(p) : actions.switchStatus(p)),
      })
    if (canDelete)
      items.push({
        label: 'Delete',
        icon: Trash2Icon,
        destructive: true,
        separated: true,
        onSelect: () => {
          const problem = actions.deleteProblem(p)
          if (problem) notify.error('Cannot delete', problem)
          else setToDelete(p)
        },
      })
    return items
  }

  const columns: Column<Pipeline>[] = [
    {
      id: 'name',
      header: 'Pipeline',
      sortable: true,
      cell: (p) => (
        <Link href={pipelineHref(crm, p.id)} className="flex min-w-0 flex-col text-left">
          <span className="text-primary flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
            {p.name}
            {p.isLocked && <LockIcon className="text-muted-foreground size-3.5" aria-label="Locked" />}
          </span>
          <span className="text-muted-foreground max-w-xs truncate text-xs">{p.description}</span>
        </Link>
      ),
    },
    { id: 'type', header: 'Type', hideBelow: 'md', cell: (p) => PIPELINE_TYPE_LABEL[p.pipelineType] },
    {
      id: 'template',
      header: 'Made from',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (p) => scope.allTemplates.find((t) => t.id === p.templateId)?.name ?? p.templateId,
    },
    { id: 'status', header: 'Status', cell: (p) => <PipelineStatusBadge status={p.status} /> },
    {
      id: 'stages',
      header: 'Stages',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (p) => p.stages.length,
    },
    {
      id: 'leads',
      header: 'Open leads',
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (p) => leadCount(p),
    },
    {
      id: 'version',
      header: 'Version',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (p) => `v${p.version}`,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (p) => formatDate(p.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (p) => <RowActionsMenu label={p.name} actions={menuFor(p)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(crm, '/team-admin/pipelines')}
        label="Pipeline views"
      />
      <PageHeader
        title="Pipelines"
        description={`How work moves through ${people.tenantName}: the stages of each pipeline, the time limit of each stage, the tasks a stage gives and every change made.`}
        crumbs={automationCrumbs(scope, 'Pipelines')}
        badge={<Badge variant="secondary">{crmOption(crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setForm({ pipeline: null })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New pipeline
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Pipelines" value={stats.total} hint="Of your account" icon={GitBranchIcon} />
        <StatCard label="Active" value={stats.active} hint="Switched on" icon={ActivityIcon} />
        <StatCard label="Open leads" value={stats.leads} hint="In these pipelines" icon={UsersRoundIcon} />
        <StatCard label="Locked" value={stats.locked} hint="Locked by your partner" icon={LockIcon} />
      </StatGrid>

      {view === 'templates' && (
        <TemplatesView
          scope={scope}
          onUse={(t: PipelineTemplate) => setForm({ pipeline: null, templateId: t.id })}
        />
      )}
      {view === 'tasks' && <StageTasksView scope={scope} />}
      {view === 'history' && <HistoryView scope={scope} />}
      {view === 'pipelines' && (
        <>
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search pipelines"
            searchPlaceholder="Search by name, template or stage"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={statusOptions}
            />
            <FilterSelect
              label="Type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="All types"
              options={CRM_PIPELINE_TYPES[crm].map((t) => ({ value: t, label: PIPELINE_TYPE_LABEL[t] }))}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(p) => p.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Pipelines"
            empty={
              <EmptyResults
                icon={GitBranchIcon}
                title={rows.length === 0 ? 'No pipelines yet' : 'No pipelines match'}
                description={
                  rows.length === 0
                    ? 'Start from a template to make your first pipeline.'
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
            noun="pipelines"
            onPageChange={table.setPage}
          />
        </>
      )}

      <PipelineFormDialog
        scope={scope}
        pipeline={form?.pipeline ?? null}
        templateId={form?.templateId}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      <ConfirmDialog
        open={toggling !== null}
        onOpenChange={(o) => !o && setToggling(null)}
        title="Switch this pipeline off?"
        description={
          toggling
            ? `${leadCount(toggling)} open ${leadCount(toggling) === 1 ? 'lead is' : 'leads are'} in it. They stay where they are, and no new lead is placed in it.`
            : ''
        }
        confirmLabel="Switch off"
        destructive
        onConfirm={() => toggling && actions.switchStatus(toggling)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this pipeline?"
        description="The pipeline, its stages and its stage tasks are removed from this session. This cannot be undone."
        confirmLabel="Delete pipeline"
        destructive
        onConfirm={() => toDelete && actions.remove(toDelete)}
      />
    </div>
  )
}
