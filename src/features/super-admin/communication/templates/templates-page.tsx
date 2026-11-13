'use client'

import {
  ArchiveIcon,
  CheckCircle2Icon,
  CopyIcon,
  EyeIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  ScissorsIcon,
  Trash2Icon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { formatDate } from '@/features/super-admin/communication/shared/format'
import {
  CATEGORY_LABEL,
  TemplateStatusBadge,
  channelOptions,
  templateStatusOptions,
} from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CATEGORIES } from '@/features/super-admin/communication/templates/template-form'
import { TemplateFormDialog } from '@/features/super-admin/communication/templates/template-form-dialog'
import { TemplatePreview } from '@/features/super-admin/communication/templates/template-preview'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { Template, TemplateStatus } from '@/mocks/communication/types'
import {
  isLive,
  templateDeleted,
  templateDuplicated,
  templateStatusChanged,
  templateUsers,
} from '@/redux/communication/communication-slice'

const PAGE_SIZE = 6

type Filters = { channel: string; category: string; status: string; kind: string }
const INITIAL_FILTERS: Filters = { channel: ALL, category: ALL, status: ALL, kind: ALL }

const filterPredicates = {
  channel: (t: Template, v: string) => t.channel === v,
  category: (t: Template, v: string) => t.category === v,
  status: (t: Template, v: string) => t.status === v,
  kind: (t: Template, v: string) => (v === 'SNIPPET' ? t.isSnippet : !t.isSnippet),
}

const sortValues = {
  name: (t: Template) => t.name,
  channel: (t: Template) => t.channel,
  category: (t: Template) => t.category,
  status: (t: Template) => t.status,
  updated: (t: Template) => Date.parse(t.updatedAt),
}

/**
 * Message templates and snippets of one CRM, for texts and emails. They use only the documented variables.
 * The two CRMs keep separate libraries. Nothing here sends a message.
 */
export function TemplatesPage({ crm }: { crm: CrmModule }) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const { can } = useCommunicationScope()
  const crumbs = useCommunicationCrumbs(crm, 'Templates & Snippets')
  const canCreate = can('communication_template:create')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Template | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<Template | null>(null)

  const table = useTableState({
    rows: data.templates,
    searchText: (t) => `${t.name} ${t.subject ?? ''} ${t.body} ${CATEGORY_LABEL[t.category] ?? t.category}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'updated', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const summary = useMemo(
    () => ({
      total: data.templates.length,
      active: data.templates.filter((t) => t.status === 'ACTIVE').length,
      drafts: data.templates.filter((t) => t.status === 'DRAFT').length,
      snippets: data.templates.filter((t) => t.isSnippet).length,
    }),
    [data.templates],
  )
  const preview = data.templates.find((t) => t.id === previewId) ?? null
  const categoryOptions = CATEGORIES[crm].map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))

  const changeStatus = (t: Template, status: TemplateStatus) => {
    if (status !== 'ACTIVE' && isLive(data, t.id)) {
      notify.error(
        'Still in use',
        'A live sequence or campaign sends this template, so it has to stay active.',
      )
      return
    }
    dispatch(templateStatusChanged({ crm, id: t.id, status, ...stamp() }))
    notify.success(
      status === 'ACTIVE'
        ? 'Template activated'
        : status === 'ARCHIVED'
          ? 'Template archived'
          : 'Moved to draft',
      `${t.name} was changed in this session only.`,
    )
  }
  const askDelete = (t: Template) => {
    const users = templateUsers(data, t.id)
    if (users.length > 0) {
      notify.error('Cannot delete a template in use', `${users.join('; ')}. Archive it instead.`)
      return
    }
    setToDelete(t)
  }
  const openEdit = (t: Template | null) => {
    setEditing(t)
    setFormOpen(true)
  }

  const menuFor = (t: Template): RowAction[] => {
    const actions: RowAction[] = [
      { label: 'Preview', icon: EyeIcon, onSelect: () => setPreviewId(t.id) },
      { label: 'Edit', icon: PencilIcon, onSelect: () => openEdit(t) },
      {
        label: 'Duplicate',
        icon: CopyIcon,
        onSelect: () => {
          dispatch(templateDuplicated({ crm, id: t.id, ...stamp() }))
          notify.success('Template duplicated', 'The copy is a draft.')
        },
      },
    ]
    if (t.status !== 'ACTIVE')
      actions.push({
        label: 'Activate',
        icon: CheckCircle2Icon,
        separated: true,
        onSelect: () => changeStatus(t, 'ACTIVE'),
      })
    if (t.status === 'ACTIVE')
      actions.push({
        label: 'Move to draft',
        icon: PencilIcon,
        separated: true,
        onSelect: () => changeStatus(t, 'DRAFT'),
      })
    if (t.status !== 'ARCHIVED')
      actions.push({ label: 'Archive', icon: ArchiveIcon, onSelect: () => changeStatus(t, 'ARCHIVED') })
    actions.push({
      label: 'Delete',
      icon: Trash2Icon,
      destructive: true,
      separated: true,
      onSelect: () => askDelete(t),
    })
    // Each change needs its own permission: a reader can only preview.
    const needs: Record<string, string> = {
      Edit: 'communication_template:update',
      Duplicate: 'communication_template:create',
      Activate: 'communication_template:update',
      'Move to draft': 'communication_template:update',
      Archive: 'communication_template:update',
      Delete: 'communication_template:delete',
    }
    return actions.filter((a) => !needs[a.label] || can(needs[a.label]))
  }

  const columns: Column<Template>[] = [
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
            onClick={() => setPreviewId(t.id)}
          >
            {t.name}
          </button>
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {t.channel === 'EMAIL' ? t.subject : t.body}
          </span>
        </div>
      ),
    },
    {
      id: 'channel',
      header: 'Channel',
      sortable: true,
      hideBelow: 'sm',
      cell: (t) => (t.channel === 'SMS' ? 'SMS' : 'Email'),
    },
    {
      id: 'category',
      header: 'Category',
      sortable: true,
      hideBelow: 'md',
      cell: (t) => CATEGORY_LABEL[t.category] ?? t.category,
    },
    {
      id: 'kind',
      header: 'Type',
      hideBelow: 'lg',
      cell: (t) => <Badge variant="secondary">{t.isSnippet ? 'Snippet' : 'Template'}</Badge>,
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (t) => <TemplateStatusBadge status={t.status} />,
    },
    {
      id: 'used',
      header: 'Used in',
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (t) => templateUsers(data, t.id).length,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: 'xl',
      cell: (t) => `${formatDate(t.updatedAt)} · ${staffName(t.updatedByUserId)}`,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (t) => <RowActionsMenu label={t.name} actions={menuFor(t)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Templates & Snippets"
        description="Reusable texts and emails for this CRM, with variables such as the contact's first name. SMS and email live together here; the other CRM keeps its own library."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
        actions={
          canCreate && (
            <Button onClick={() => openEdit(null)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New template
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Total templates" value={summary.total} hint="Texts and emails" icon={FileTextIcon} />
        <StatCard label="Active" value={summary.active} hint="Ready to use" icon={CheckCircle2Icon} />
        <StatCard label="Drafts" value={summary.drafts} hint="Not live yet" icon={PencilIcon} />
        <StatCard
          label="Snippets"
          value={summary.snippets}
          hint="Short reusable pieces"
          icon={ScissorsIcon}
        />
      </StatGrid>

      <div className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search templates"
          searchPlaceholder="Search by name, subject or text"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Channel"
            value={table.filters.channel}
            onValueChange={(v) => table.setFilter('channel', v)}
            allLabel="Texts and emails"
            options={channelOptions.filter((o) => o.value !== 'CALL')}
          />
          <FilterSelect
            label="Category"
            value={table.filters.category}
            onValueChange={(v) => table.setFilter('category', v)}
            allLabel="All categories"
            options={categoryOptions}
          />
          <FilterSelect
            label="Status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={templateStatusOptions}
          />
          <FilterSelect
            label="Type"
            value={table.filters.kind}
            onValueChange={(v) => table.setFilter('kind', v)}
            allLabel="Templates and snippets"
            options={[
              { value: 'TEMPLATE', label: 'Templates' },
              { value: 'SNIPPET', label: 'Snippets' },
            ]}
          />
        </FilterBar>
        <DataTable
          rows={table.result.rows}
          columns={columns}
          getRowId={(t) => t.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={`Templates of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
          empty={
            <EmptyResults
              icon={FileTextIcon}
              title="No templates match"
              description="Nothing matches the search and filters. Try fewer filters, or write a new template."
              onReset={table.isFiltered ? table.reset : undefined}
            />
          }
        />
        <TablePagination
          page={table.result.page}
          pageCount={table.result.pageCount}
          total={table.result.total}
          from={table.result.from}
          to={table.result.to}
          noun="templates"
          onPageChange={table.setPage}
        />
      </div>

      <TemplateFormDialog
        crm={crm}
        template={editing}
        defaultChannel="SMS"
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreviewId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
            <DialogDescription>
              {preview
                ? `${preview.channel === 'SMS' ? 'Text' : 'Email'} · ${CATEGORY_LABEL[preview.category] ?? preview.category} · ${preview.isSnippet ? 'Snippet' : 'Template'}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {preview && (
            <TemplatePreview channel={preview.channel} subject={preview.subject} body={preview.body} />
          )}
          {preview && (
            <p className="text-muted-foreground text-xs">
              Used in {templateUsers(data, preview.id).length || 'no'} sequence, campaign or schedule
              {templateUsers(data, preview.id).length === 1 ? '' : 's'}.
            </p>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this template?"
        description={
          toDelete
            ? `${toDelete.name} will be removed from this CRM's library in this session. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete template"
        destructive
        onConfirm={() => {
          if (!toDelete) return
          dispatch(templateDeleted({ crm, id: toDelete.id }))
          notify.success('Template deleted', `${toDelete.name} was removed in this session only.`)
        }}
      />
    </div>
  )
}
