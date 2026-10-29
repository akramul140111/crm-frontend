'use client'

import {
  CheckCircle2Icon,
  CopyIcon,
  EyeIcon,
  FilePenLineIcon,
  LayoutTemplateIcon,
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
import { pipelineBuilderCrumbs } from '@/features/super-admin/pipeline-builder/shared/crumbs'
import {
  PIPELINE_TYPE_LABEL,
  PipelineStatusBadge,
  SCOPE_LABEL,
  statusOptions,
  typeOptions,
} from '@/features/super-admin/pipeline-builder/shared/labels'
import { resellerName } from '@/features/super-admin/pipeline-builder/shared/records'
import { StageFlow } from '@/features/super-admin/pipeline-builder/shared/stage-flow'
import { TemplateFormDialog } from '@/features/super-admin/pipeline-builder/templates/template-form-dialog'
import {
  duplicateTemplate,
  pipelinesFrom,
  summarizeTemplates,
} from '@/features/super-admin/pipeline-builder/templates/templates'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import type { PipelineStatus, PipelineTemplate } from '@/mocks/pipeline-builder/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  selectPipelines,
  selectTemplates,
  templateAdded,
  templateDeleted,
  templateStatusChanged,
} from '@/redux/pipeline-builder/pipeline-builder-slice'

const PAGE_SIZE = 5

type Filters = { status: string; category: string; scope: string }
const INITIAL_FILTERS: Filters = { status: ALL, category: ALL, scope: ALL }

const SCOPE_OPTIONS = [
  { value: 'SYSTEM', label: SCOPE_LABEL.SYSTEM },
  { value: 'RESELLER', label: SCOPE_LABEL.RESELLER },
]

const searchText = (t: PipelineTemplate) =>
  `${t.name} ${t.id} ${t.description} ${PIPELINE_TYPE_LABEL[t.pipelineType]} ${t.stages.map((s) => s.name).join(' ')}`

const filterPredicates = {
  status: (t: PipelineTemplate, value: string) => t.status === value,
  category: (t: PipelineTemplate, value: string) => t.pipelineType === value,
  scope: (t: PipelineTemplate, value: string) => t.scope === value,
}

/**
 * The pipeline templates of one CRM product: the stages that tenants' pipelines start from. Templates of the
 * other CRM are kept apart. Changes only affect this browser tab: no tenant is changed.
 */
export function TemplatesPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const templates = useAppSelector((state) => selectTemplates(state, crm))
  const pipelines = useAppSelector((state) => selectPipelines(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<PipelineTemplate | null>(null)
  const [creating, setCreating] = useState(false)
  const [toDeactivate, setToDeactivate] = useState<PipelineTemplate | null>(null)
  const [toDelete, setToDelete] = useState<PipelineTemplate | null>(null)

  const summary = useMemo(() => summarizeTemplates(templates, pipelines), [templates, pipelines])
  const sortValues = useMemo(
    () => ({
      name: (t: PipelineTemplate) => t.name,
      category: (t: PipelineTemplate) => PIPELINE_TYPE_LABEL[t.pipelineType],
      status: (t: PipelineTemplate) => t.status,
      stages: (t: PipelineTemplate) => t.stages.length,
      version: (t: PipelineTemplate) => t.version,
      pipelines: (t: PipelineTemplate) => pipelinesFrom(pipelines, t.id).length,
      updated: (t: PipelineTemplate) => t.updatedAt,
    }),
    [pipelines],
  )
  const table = useTableState({
    rows: templates,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'updated', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = templates.find((t) => t.id === selectedId) ?? null
  const crmLabel = crmOption(crm).label
  const categoryOptions = typeOptions(crm)

  const setStatus = (template: PipelineTemplate, status: PipelineStatus) => {
    dispatch(templateStatusChanged({ crm, id: template.id, status, at: new Date().toISOString() }))
    notify.success(
      status === 'ACTIVE' ? 'Template activated' : 'Template deactivated',
      `${template.name} was ${status === 'ACTIVE' ? 'activated' : 'deactivated'} in this session only.`,
    )
  }
  const duplicate = (template: PipelineTemplate) => {
    const copy = duplicateTemplate(template, templates, actorUserId, new Date().toISOString())
    dispatch(templateAdded(copy))
    notify.success('Template duplicated', `${copy.name} was added as a draft in this session only.`)
  }
  const remove = (template: PipelineTemplate) => {
    dispatch(templateDeleted({ crm, id: template.id }))
    notify.success('Template deleted', `${template.name} was deleted in this session only.`)
  }

  const menuFor = (template: PipelineTemplate): RowAction[] => {
    const inUse = pipelinesFrom(pipelines, template.id).length
    return [
      { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(template.id) },
      { label: 'Edit template', icon: PencilIcon, onSelect: () => setEditing(template) },
      { label: 'Duplicate template', icon: CopyIcon, onSelect: () => duplicate(template) },
      template.status === 'ACTIVE'
        ? {
            label: 'Deactivate template',
            icon: PowerOffIcon,
            separated: true,
            onSelect: () => setToDeactivate(template),
          }
        : {
            label: template.status === 'DRAFT' ? 'Activate template' : 'Reactivate template',
            icon: PowerIcon,
            separated: true,
            onSelect: () => setStatus(template, 'ACTIVE'),
          },
      {
        label: inUse > 0 ? 'Delete template (in use)' : 'Delete template',
        icon: Trash2Icon,
        destructive: true,
        disabled: inUse > 0,
        onSelect: () => setToDelete(template),
      },
    ]
  }

  const columns: Column<PipelineTemplate>[] = [
    {
      id: 'name',
      header: 'Template',
      sortable: true,
      className: 'whitespace-normal',
      cell: (t) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(t.id)}
          >
            {t.name}
          </button>
          <span className="text-muted-foreground line-clamp-1 text-xs">{t.description}</span>
        </div>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      sortable: true,
      hideBelow: 'sm',
      cell: (t) => <Badge variant="secondary">{PIPELINE_TYPE_LABEL[t.pipelineType]}</Badge>,
    },
    {
      id: 'scope',
      header: 'Scope',
      hideBelow: 'lg',
      cell: (t) => (
        <span className="inline-flex items-center gap-1.5">
          {SCOPE_LABEL[t.scope]}
          {t.isLocked && <LockIcon className="text-muted-foreground size-3.5" aria-label="Locked" />}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (t) => <PipelineStatusBadge status={t.status} />,
    },
    {
      id: 'stages',
      header: 'Stages',
      sortable: true,
      className: 'tabular-nums',
      hideBelow: 'md',
      cell: (t) => t.stages.length,
    },
    {
      id: 'version',
      header: 'Version',
      sortable: true,
      className: 'tabular-nums',
      hideBelow: 'xl',
      cell: (t) => `v${t.version}`,
    },
    {
      id: 'pipelines',
      header: 'Pipelines',
      sortable: true,
      className: 'tabular-nums',
      hideBelow: 'lg',
      cell: (t) => pipelinesFrom(pipelines, t.id).length,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: 'xl',
      cell: (t) => formatDate(t.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (t) => <RowActionsMenu label={t.name} actions={menuFor(t)} />,
    },
  ]

  const selectedPipelines = selected ? pipelinesFrom(pipelines, selected.id) : []
  const deactivateImpact = toDeactivate
    ? pipelinesFrom(pipelines, toDeactivate.id).filter((p) => p.status === 'ACTIVE').length
    : 0

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Templates"
        description={`The default pipeline templates of the ${crmLabel}: the stages that tenants' pipelines start from, system-wide or from a white-label partner. Templates of the other CRM are kept apart.`}
        crumbs={pipelineBuilderCrumbs(crm, 'Templates')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New template
          </Button>
        }
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard
          label="Total templates"
          value={summary.total}
          hint="Active, inactive and draft"
          icon={LayoutTemplateIcon}
        />
        <StatCard
          label="Active templates"
          value={summary.active}
          hint="Can be used for new pipelines"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Inactive templates"
          value={summary.inactive}
          hint="Retired or switched off"
          icon={PowerOffIcon}
        />
        <StatCard
          label="Draft templates"
          value={summary.draft}
          hint="Not published yet"
          icon={FilePenLineIcon}
        />
        <StatCard
          label="Templates in use"
          value={summary.inUse}
          hint="At least one pipeline was made from them"
          icon={WorkflowIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Templates</CardTitle>
          <CardDescription>
            Choose a template to see its stages and the pipelines made from it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search templates"
            searchPlaceholder="Search by name, description, category or stage"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Template status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={statusOptions}
            />
            <FilterSelect
              label="Template category"
              value={table.filters.category}
              onValueChange={(v) => table.setFilter('category', v)}
              allLabel="All categories"
              options={categoryOptions}
            />
            <FilterSelect
              label="Template scope"
              value={table.filters.scope}
              onValueChange={(v) => table.setFilter('scope', v)}
              allLabel="All scopes"
              options={SCOPE_OPTIONS}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(t) => t.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Pipeline templates of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={LayoutTemplateIcon}
                title="No templates match"
                description="Nothing matches the search and filters. Try fewer filters, or add a template."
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
            noun="templates"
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
                Edit template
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
                  label: 'Template identifier',
                  value: <span className="font-mono text-xs">{selected.id}</span>,
                },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Category', value: PIPELINE_TYPE_LABEL[selected.pipelineType] },
                { label: 'Scope', value: SCOPE_LABEL[selected.scope] },
                ...(selected.resellerId
                  ? [{ label: 'Reseller', value: resellerName(selected.resellerId) }]
                  : []),
                { label: 'Version', value: `v${selected.version}` },
                {
                  label: 'Locked',
                  value: selected.isLocked
                    ? `Yes, by ${userName(selected.lockedByUserId)}`
                    : 'No, tenants can change their copy',
                },
                {
                  label: 'Made from',
                  value: selected.sourceTemplateId
                    ? (templates.find((t) => t.id === selected.sourceTemplateId)?.name ??
                      selected.sourceTemplateId)
                    : 'Nothing, it is an original',
                },
                { label: 'Created by', value: userName(selected.createdByUserId) },
                { label: 'Created', value: formatDateTime(selected.createdAt) },
                { label: 'Last updated', value: formatDateTime(selected.updatedAt) },
              ]}
            />
            <DetailsSection title={`Stages (${selected.stages.length})`}>
              <StageFlow stages={selected.stages} label={`Stages of ${selected.name}`} />
            </DetailsSection>
            <DetailsSection title="Pushed to tenants">
              {selected.pushedToTenantIds.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {selected.scope === 'SYSTEM'
                    ? 'A system template is available to every tenant of the product. It is not pushed to a tenant on its own.'
                    : 'Not pushed to a tenant yet.'}
                </p>
              ) : (
                <ul className="flex flex-wrap gap-1">
                  {selected.pushedToTenantIds.map((id) => (
                    <li key={id}>
                      <Badge variant="outline">{tenantName(id)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
            <DetailsSection title="Pipelines made from this template">
              {selectedPipelines.length === 0 ? (
                <p className="text-muted-foreground text-sm">No pipeline was made from this template.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {selectedPipelines.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span>{p.name}</span>
                        <span className="text-muted-foreground text-xs">{tenantName(p.tenantId)}</span>
                      </span>
                      <PipelineStatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <TemplateFormDialog
        crm={crm}
        template={editing}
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
        title="Deactivate this template?"
        description={
          <>
            {toDeactivate?.name} will stop being offered for new pipelines.{' '}
            {deactivateImpact > 0
              ? `${deactivateImpact} active ${deactivateImpact === 1 ? 'pipeline made' : 'pipelines made'} from it ${deactivateImpact === 1 ? 'keeps' : 'keep'} working. `
              : 'No active pipeline was made from it. '}
            You can activate it again at any time. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Deactivate template"
        destructive
        onConfirm={() => toDeactivate && setStatus(toDeactivate, 'INACTIVE')}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this template?"
        description={
          <>
            {toDelete?.name} and its {toDelete?.stages.length} stages will be deleted. No pipeline was made
            from it. This cannot be undone, except by reloading the page, because the sample data stays in
            this browser tab.
          </>
        }
        confirmLabel="Delete template"
        destructive
        onConfirm={() => toDelete && remove(toDelete)}
      />
    </div>
  )
}
