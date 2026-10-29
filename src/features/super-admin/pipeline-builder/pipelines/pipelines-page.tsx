'use client'

import {
  BuildingIcon,
  CheckCircle2Icon,
  CopyIcon,
  EyeIcon,
  FilePenLineIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  Trash2Icon,
  WorkflowIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { type Column, DataTable } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { PipelineFormDialog } from '@/features/super-admin/pipeline-builder/pipelines/pipeline-form-dialog'
import {
  duplicatePipeline,
  summarizePipelines,
  templateNameOf,
} from '@/features/super-admin/pipeline-builder/pipelines/pipelines'
import { pipelineBuilderCrumbs } from '@/features/super-admin/pipeline-builder/shared/crumbs'
import {
  PIPELINE_TYPE_LABEL,
  PipelineStatusBadge,
  statusOptions,
  typeOptions,
} from '@/features/super-admin/pipeline-builder/shared/labels'
import { crmTenantOptions } from '@/features/super-admin/pipeline-builder/shared/records'
import { StageFlow } from '@/features/super-admin/pipeline-builder/shared/stage-flow'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import type { Pipeline, PipelineStatus } from '@/mocks/pipeline-builder/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  pipelineAdded,
  pipelineDeleted,
  pipelineStatusChanged,
  selectPipelines,
  selectTemplates,
} from '@/redux/pipeline-builder/pipeline-builder-slice'

const PAGE_SIZE = 6

type Filters = { status: string; type: string; template: string; customer: string }
const INITIAL_FILTERS: Filters = { status: ALL, type: ALL, template: ALL, customer: ALL }

const filterPredicates = {
  status: (p: Pipeline, value: string) => p.status === value,
  type: (p: Pipeline, value: string) => p.pipelineType === value,
  template: (p: Pipeline, value: string) => p.templateId === value,
  customer: (p: Pipeline, value: string) => p.tenantId === value,
}

/**
 * The pipelines of one CRM product: each customer's pipelines, the template each was made from and its stages.
 * Pipelines of the other CRM are kept apart. Changes only affect this browser tab: no tenant is changed.
 */
export function PipelinesPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const pipelines = useAppSelector((state) => selectPipelines(state, crm))
  const templates = useAppSelector((state) => selectTemplates(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Pipeline | null>(null)
  const [creating, setCreating] = useState(false)
  const [toDeactivate, setToDeactivate] = useState<Pipeline | null>(null)
  const [toDelete, setToDelete] = useState<Pipeline | null>(null)

  const summary = useMemo(() => summarizePipelines(pipelines), [pipelines])
  const searchText = useMemo(
    () => (p: Pipeline) =>
      `${p.name} ${p.id} ${p.description} ${tenantName(p.tenantId)} ${templateNameOf(templates, p.templateId)} ${
        PIPELINE_TYPE_LABEL[p.pipelineType]
      } ${p.stages.map((s) => s.name).join(' ')}`,
    [templates],
  )
  const sortValues = useMemo(
    () => ({
      name: (p: Pipeline) => p.name,
      customer: (p: Pipeline) => tenantName(p.tenantId),
      type: (p: Pipeline) => PIPELINE_TYPE_LABEL[p.pipelineType],
      template: (p: Pipeline) => templateNameOf(templates, p.templateId),
      status: (p: Pipeline) => p.status,
      stages: (p: Pipeline) => p.stages.length,
      version: (p: Pipeline) => p.version,
      updated: (p: Pipeline) => p.updatedAt,
    }),
    [templates],
  )
  const table = useTableState({
    rows: pipelines,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'updated', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = pipelines.find((p) => p.id === selectedId) ?? null
  const crmLabel = crmOption(crm).label
  const templateOptions = templates.map((t) => ({ value: t.id, label: t.name }))
  const customerOptions = crmTenantOptions(crm).filter((o) => pipelines.some((p) => p.tenantId === o.value))

  const setStatus = (pipeline: Pipeline, status: PipelineStatus) => {
    dispatch(pipelineStatusChanged({ crm, id: pipeline.id, status, at: new Date().toISOString() }))
    notify.success(
      status === 'ACTIVE' ? 'Pipeline activated' : 'Pipeline deactivated',
      `${pipeline.name} was ${status === 'ACTIVE' ? 'activated' : 'deactivated'} in this session only.`,
    )
  }
  const duplicate = (pipeline: Pipeline) => {
    const copy = duplicatePipeline(pipeline, pipelines, actorUserId, new Date().toISOString())
    dispatch(pipelineAdded(copy))
    notify.success('Pipeline duplicated', `${copy.name} was added as a draft in this session only.`)
  }
  const remove = (pipeline: Pipeline) => {
    dispatch(pipelineDeleted({ crm, id: pipeline.id }))
    notify.success('Pipeline deleted', `${pipeline.name} was deleted in this session only.`)
  }

  const menuFor = (pipeline: Pipeline): RowAction[] => [
    { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(pipeline.id) },
    { label: 'Edit pipeline', icon: PencilIcon, onSelect: () => setEditing(pipeline) },
    { label: 'Duplicate pipeline', icon: CopyIcon, onSelect: () => duplicate(pipeline) },
    pipeline.status === 'ACTIVE'
      ? {
          label: 'Deactivate pipeline',
          icon: PowerOffIcon,
          separated: true,
          onSelect: () => setToDeactivate(pipeline),
        }
      : {
          label: pipeline.status === 'DRAFT' ? 'Activate pipeline' : 'Reactivate pipeline',
          icon: PowerIcon,
          separated: true,
          onSelect: () => setStatus(pipeline, 'ACTIVE'),
        },
    {
      label: 'Delete pipeline',
      icon: Trash2Icon,
      destructive: true,
      onSelect: () => setToDelete(pipeline),
    },
  ]

  const columns: Column<Pipeline>[] = [
    {
      id: 'name',
      header: 'Pipeline',
      sortable: true,
      className: 'whitespace-normal',
      cell: (p) => (
        <div className="flex min-w-0 flex-col">
          <span className="inline-flex items-center gap-1.5">
            <button
              type="button"
              className="text-primary text-left underline-offset-4 hover:underline"
              onClick={() => setSelectedId(p.id)}
            >
              {p.name}
            </button>
            {p.isLocked && <LockIcon className="text-muted-foreground size-3.5" aria-label="Locked" />}
          </span>
          <span className="text-muted-foreground line-clamp-1 text-xs">{p.description}</span>
        </div>
      ),
    },
    {
      id: 'customer',
      header: 'Customer',
      sortable: true,
      hideBelow: 'sm',
      cell: (p) => tenantName(p.tenantId),
    },
    {
      id: 'type',
      header: 'Type',
      sortable: true,
      hideBelow: 'md',
      cell: (p) => <Badge variant="secondary">{PIPELINE_TYPE_LABEL[p.pipelineType]}</Badge>,
    },
    {
      id: 'template',
      header: 'Template',
      sortable: true,
      hideBelow: 'xl',
      className: 'whitespace-normal',
      cell: (p) => templateNameOf(templates, p.templateId),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (p) => <PipelineStatusBadge status={p.status} />,
    },
    {
      id: 'stages',
      header: 'Stages',
      sortable: true,
      className: 'tabular-nums',
      hideBelow: 'md',
      cell: (p) => p.stages.length,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: 'xl',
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
      <PageHeader
        title="Pipelines"
        description={`The pipelines of the ${crmLabel}: each customer's stages, required fields and the template it was made from. Pipelines of the other CRM are kept apart.`}
        crumbs={pipelineBuilderCrumbs(crm, 'Pipelines')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New pipeline
          </Button>
        }
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard
          label="Total pipelines"
          value={summary.total}
          hint="Active, inactive and draft"
          icon={WorkflowIcon}
        />
        <StatCard
          label="Active pipelines"
          value={summary.active}
          hint="Leads can move through them"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Inactive pipelines"
          value={summary.inactive}
          hint="Switched off"
          icon={PowerOffIcon}
        />
        <StatCard
          label="Draft pipelines"
          value={summary.draft}
          hint="Not published yet"
          icon={FilePenLineIcon}
        />
        <StatCard
          label="Customers with pipelines"
          value={summary.customers}
          hint={`Customers of the ${crmLabel}`}
          icon={BuildingIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Pipelines</CardTitle>
          <CardDescription>Choose a pipeline to see its stages as a flow.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search pipelines"
            searchPlaceholder="Search by name, customer, template, type or stage"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Pipeline status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={statusOptions}
            />
            <FilterSelect
              label="Pipeline type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="All types"
              options={typeOptions(crm)}
            />
            <FilterSelect
              label="Pipeline template"
              value={table.filters.template}
              onValueChange={(v) => table.setFilter('template', v)}
              allLabel="All templates"
              options={templateOptions}
            />
            <FilterSelect
              label="Pipeline customer"
              value={table.filters.customer}
              onValueChange={(v) => table.setFilter('customer', v)}
              allLabel="All customers"
              options={customerOptions}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(p) => p.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Pipelines of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={WorkflowIcon}
                title="No pipelines match"
                description="Nothing matches the search and filters. Try fewer filters, or add a pipeline."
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
        </CardContent>
      </Card>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.name}</span>
              <PipelineStatusBadge status={selected.status} />
            </>
          )
        }
        description={selected ? selected.description : ''}
        footer={
          selected && (
            <>
              <Button variant="outline" onClick={() => duplicate(selected)}>
                <CopyIcon data-icon="inline-start" aria-hidden />
                Duplicate
              </Button>
              <Button variant="outline" onClick={() => setEditing(selected)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit pipeline
              </Button>
            </>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                {
                  label: 'Pipeline identifier',
                  value: <span className="font-mono text-xs">{selected.id}</span>,
                },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Customer', value: tenantName(selected.tenantId) },
                { label: 'Type', value: PIPELINE_TYPE_LABEL[selected.pipelineType] },
                { label: 'Template', value: templateNameOf(templates, selected.templateId) },
                { label: 'Version', value: `v${selected.version}` },
                {
                  label: 'Locked',
                  value: selected.isLocked ? 'Yes, by the reseller template' : 'No',
                },
                { label: 'Created by', value: userName(selected.createdByUserId) },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            <DetailsSection title={`Stages (${selected.stages.length})`}>
              <StageFlow stages={selected.stages} label={`Stages of ${selected.name}`} />
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <PipelineFormDialog
        crm={crm}
        pipeline={editing}
        pipelines={pipelines}
        templates={templates}
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
      />

      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => !open && setToDeactivate(null)}
        title="Deactivate this pipeline?"
        description={
          <>
            {toDeactivate?.name} of {toDeactivate && tenantName(toDeactivate.tenantId)} will be switched off.
            You can activate it again at any time. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Deactivate pipeline"
        destructive
        onConfirm={() => toDeactivate && setStatus(toDeactivate, 'INACTIVE')}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this pipeline?"
        description={
          <>
            {toDelete?.name} of {toDelete && tenantName(toDelete.tenantId)} and its {toDelete?.stages.length}{' '}
            stages will be deleted. This cannot be undone, except by reloading the page, because the sample
            data stays in this browser tab.
          </>
        }
        confirmLabel="Delete pipeline"
        destructive
        onConfirm={() => toDelete && remove(toDelete)}
      />
    </div>
  )
}
