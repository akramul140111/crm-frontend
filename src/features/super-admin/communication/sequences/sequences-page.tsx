'use client'

import {
  ArchiveIcon,
  CheckCircle2Icon,
  CopyIcon,
  EyeIcon,
  ListOrderedIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  UsersIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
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
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { SequenceFormDialog } from '@/features/super-admin/communication/sequences/sequence-form-dialog'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { formatDate, formatNumber } from '@/features/super-admin/communication/shared/format'
import {
  CHANNEL_ICON,
  SequenceStatusBadge,
  sequenceStatusOptions,
} from '@/features/super-admin/communication/shared/labels'
import { describeDelay } from '@/features/super-admin/communication/shared/steps'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { Sequence, SequenceStatus } from '@/mocks/communication/types'
import {
  activationProblem,
  sequenceDuplicated,
  sequenceStatusChanged,
} from '@/redux/communication/communication-slice'

const PAGE_SIZE = 6

type Filters = { status: string; channel: string }
const INITIAL_FILTERS: Filters = { status: ALL, channel: ALL }

const filterPredicates = {
  status: (s: Sequence, v: string) => s.status === v,
  channel: (s: Sequence, v: string) => s.steps.some((x) => x.channel === v),
}

const sortValues = {
  name: (s: Sequence) => s.name,
  status: (s: Sequence) => s.status,
  steps: (s: Sequence) => s.steps.length,
  active: (s: Sequence) => s.enrollments.active,
  updated: (s: Sequence) => Date.parse(s.updatedAt),
}

/**
 * Follow-up sequences of one CRM: ordered texts, emails and call tasks, timed in hours after a lead is enrolled.
 * A sequence here only describes its steps. Nothing runs, so no text, email or task is ever created.
 */
export function SequencesPage({ crm }: { crm: CrmModule }) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const { can } = useCommunicationScope()
  const crumbs = useCommunicationCrumbs(crm, 'Follow-Up Sequences')
  const canCreate = can('workflow_automation:create')
  const canUpdate = can('workflow_automation:update')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Sequence | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const table = useTableState({
    rows: data.sequences,
    searchText: (s) => `${s.name} ${s.description}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'updated', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const summary = useMemo(
    () => ({
      total: data.sequences.length,
      active: data.sequences.filter((s) => s.status === 'ACTIVE').length,
      enrolled: data.sequences.reduce((sum, s) => sum + s.enrollments.active, 0),
      completed: data.sequences.reduce((sum, s) => sum + s.enrollments.completed, 0),
    }),
    [data.sequences],
  )
  const selected = data.sequences.find((s) => s.id === selectedId) ?? null
  const templateName = (id: string | null) => data.templates.find((t) => t.id === id)?.name ?? 'No template'

  const openForm = (s: Sequence | null) => {
    setSelectedId(null)
    setEditing(s)
    setFormOpen(true)
  }
  const change = (s: Sequence, status: SequenceStatus) => {
    if (status === 'ACTIVE') {
      const problem = activationProblem(data, s.steps)
      if (problem) {
        notify.error('Cannot activate this sequence', problem)
        return
      }
    }
    dispatch(sequenceStatusChanged({ crm, id: s.id, status, at: stamp().at }))
    notify.success(
      status === 'ACTIVE'
        ? 'Sequence activated'
        : status === 'PAUSED'
          ? 'Sequence paused'
          : 'Sequence archived',
      `${s.name} was changed in this session only. Nothing is sent.`,
    )
  }

  const menuFor = (s: Sequence): RowAction[] => {
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(s.id) },
      { label: 'Edit', icon: PencilIcon, onSelect: () => openForm(s) },
      {
        label: 'Duplicate',
        icon: CopyIcon,
        onSelect: () => {
          dispatch(sequenceDuplicated({ crm, id: s.id, ...stamp() }))
          notify.success('Sequence duplicated', 'The copy is a draft with no enrolments.')
        },
      },
    ]
    if (s.status !== 'ACTIVE' && s.status !== 'ARCHIVED')
      actions.push({
        label: 'Activate',
        icon: PlayIcon,
        separated: true,
        onSelect: () => change(s, 'ACTIVE'),
      })
    if (s.status === 'ARCHIVED')
      actions.push({
        label: 'Restore as draft',
        icon: CheckCircle2Icon,
        separated: true,
        onSelect: () => change(s, 'DRAFT'),
      })
    if (s.status === 'ACTIVE')
      actions.push({ label: 'Pause', icon: PauseIcon, separated: true, onSelect: () => change(s, 'PAUSED') })
    if (s.status !== 'ARCHIVED')
      actions.push({ label: 'Archive', icon: ArchiveIcon, onSelect: () => change(s, 'ARCHIVED') })
    // A reader can only view a sequence; each change needs its own permission.
    return actions.filter(
      (a) =>
        a.label === 'View details' ||
        can(a.label === 'Duplicate' ? 'workflow_automation:create' : 'workflow_automation:update'),
    )
  }

  const columns: Column<Sequence>[] = [
    {
      id: 'name',
      header: 'Sequence',
      sortable: true,
      className: 'whitespace-normal',
      cell: (s) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(s.id)}
          >
            {s.name}
          </button>
          <span className="text-muted-foreground line-clamp-1 text-xs">{s.description}</span>
        </div>
      ),
    },
    {
      id: 'steps',
      header: 'Steps',
      sortable: true,
      hideBelow: 'sm',
      cell: (s) => (
        <span className="flex items-center gap-1.5">
          <span className="tabular-nums">{s.steps.length}</span>
          {s.steps.map((x) => {
            const Icon = CHANNEL_ICON[x.channel]
            return <Icon key={x.id} aria-label={x.channel} className="text-muted-foreground size-3.5" />
          })}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (s) => <SequenceStatusBadge status={s.status} />,
    },
    {
      id: 'active',
      header: 'Enrolled now',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (s) =>
        `${s.enrollments.active} active · ${s.enrollments.completed} done · ${s.enrollments.exited} left`,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: 'lg',
      cell: (s) => formatDate(s.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (s) => <RowActionsMenu label={s.name} actions={menuFor(s)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Follow-Up Sequences"
        description="Text, email and call-task sequences for leads of this CRM. They cover SMS and email in one place, because a single sequence mixes channels."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
        actions={
          canCreate && (
            <Button onClick={() => openForm(null)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New sequence
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Sequences" value={summary.total} hint="Every status" icon={ListOrderedIcon} />
        <StatCard label="Active" value={summary.active} hint="Switched on" icon={PlayIcon} />
        <StatCard
          label="Enrolled now"
          value={formatNumber(summary.enrolled)}
          hint="Leads in a sequence"
          icon={UsersIcon}
        />
        <StatCard
          label="Completed"
          value={formatNumber(summary.completed)}
          hint="Finished all steps"
          icon={CheckCircle2Icon}
        />
      </StatGrid>

      <div className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search sequences"
          searchPlaceholder="Search by name or description"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={sequenceStatusOptions}
          />
          <FilterSelect
            label="Uses channel"
            value={table.filters.channel}
            onValueChange={(v) => table.setFilter('channel', v)}
            allLabel="Any channel"
            options={[
              { value: 'SMS', label: 'Text' },
              { value: 'EMAIL', label: 'Email' },
              { value: 'CALL', label: 'Call task' },
            ]}
          />
        </FilterBar>
        <DataTable
          rows={table.result.rows}
          columns={columns}
          getRowId={(s) => s.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={`Follow-up sequences of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
          empty={
            <EmptyResults
              icon={ListOrderedIcon}
              title="No sequences match"
              description="Nothing matches the search and filters. Try fewer filters, or create a sequence."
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
          noun="sequences"
          onPageChange={table.setPage}
        />
      </div>

      <SequenceFormDialog crm={crm} sequence={editing} open={formOpen} onOpenChange={setFormOpen} />

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.name}</span>
              <SequenceStatusBadge status={selected.status} />
            </>
          )
        }
        description={selected?.description ?? ''}
        footer={
          selected &&
          canUpdate && (
            <Button variant="outline" onClick={() => openForm(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit sequence
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Sequence ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                {
                  label: 'Created by',
                  value: `${staffName(selected.createdByUserId)} · ${formatDate(selected.createdAt)}`,
                },
                { label: 'Stops on reply', value: selected.exitOnReply ? 'Yes' : 'No' },
                { label: 'Keeps to calling hours', value: selected.respectsCallWindow ? 'Yes' : 'No' },
                { label: 'Enrolled now', value: selected.enrollments.active },
                { label: 'Completed', value: selected.enrollments.completed },
                { label: 'Left early', value: selected.enrollments.exited },
                { label: 'Last updated', value: formatDate(selected.updatedAt) },
              ]}
            />
            <DetailsSection title={`Steps (${selected.steps.length})`}>
              <ol className="flex flex-col gap-2" aria-label="Sequence steps">
                {selected.steps.map((step) => {
                  const Icon = CHANNEL_ICON[step.channel]
                  return (
                    <li key={step.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                      <Icon aria-hidden className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                      <div className="flex min-w-0 flex-col">
                        <span className="font-medium">
                          {step.order}.{' '}
                          {step.channel === 'CALL' ? 'Call task' : step.channel === 'SMS' ? 'Text' : 'Email'}{' '}
                          · {describeDelay(step.delayHours)}
                        </span>
                        <span className="text-muted-foreground">
                          {step.channel === 'CALL'
                            ? 'Creates a task for the assignee'
                            : templateName(step.templateId)}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </DetailsSection>
            <Alert>
              <AlertDescription>
                This page only describes the sequence. It does not run, so no text, email or task is created.
              </AlertDescription>
            </Alert>
          </>
        )}
      </DetailsSheet>
    </div>
  )
}
