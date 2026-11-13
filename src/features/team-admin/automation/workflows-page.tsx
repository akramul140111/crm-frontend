'use client'

import {
  CopyIcon,
  EyeIcon,
  HistoryIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  ShieldCheckIcon,
  Trash2Icon,
  WorkflowIcon,
  ZapIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  formatAgo,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { AutomationFormDialog } from '@/features/team-admin/automation/automation-form-dialog'
import {
  ENTITY_LABEL,
  TRIGGER_LABEL,
  describeAction,
  describeTrigger,
  labelOf,
  runStats,
} from '@/features/team-admin/automation/automation-model'
import { TRIGGER_TYPES, type Automation } from '@/features/team-admin/automation/automation-types'
import { automationCrumbs } from '@/features/team-admin/automation/pipelines-page'
import {
  useTenantAutomation,
  type TenantAutomation,
} from '@/features/team-admin/automation/use-tenant-automation'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { WorkflowExecutionLog } from '@/mocks/modules/pipeline-workflow'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { automationCopied, automationDeleted, automationToggled } from '@/redux/team-admin/automation-slice'

const PAGE_SIZE = 10
const VIEWS: readonly ViewOption[] = [
  { value: 'automations', label: 'Automations', icon: WorkflowIcon },
  { value: 'runs', label: 'Run log', icon: HistoryIcon },
]

const RUN_TONE: Record<string, StatusTone> = {
  SUCCESS: 'success',
  PARTIAL: 'warning',
  FAILED: 'danger',
  SKIPPED: 'neutral',
}
const RUN_LABEL: Record<string, string> = {
  SUCCESS: 'Succeeded',
  PARTIAL: 'Partly done',
  FAILED: 'Failed',
  SKIPPED: 'Skipped',
}
const ERROR_LABEL: Record<string, string> = {
  CONSENT_MISSING: 'No consent on record',
  EMAIL_PROVIDER_TIMEOUT: 'The email provider timed out',
  OUTSIDE_CALL_WINDOW: 'Outside the calling window',
  AUTOMATION_INACTIVE: 'The automation was off',
}

/**
 * The automations of the organization: what starts each one, where it applies, the steps it takes and how its runs went; a
 * builder to make and change them, and the log of every run. The platform's own rule is shown and can be copied, not
 * changed.
 */
export function WorkflowsPage() {
  const scope = useTenantAutomation()
  if (!scope) return <ComingSoonSkeleton />
  return <WorkflowsView scope={scope} />
}

function WorkflowsView({ scope }: { scope: TenantAutomation }) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const view = useView(VIEWS)
  const canCreate = people.can('workflow_automation:create')
  const canUpdate = people.can('workflow_automation:update')
  const canDelete = people.can('workflow_automation:delete')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ automation: Automation | null } | null>(null)
  const [toDelete, setToDelete] = useState<Automation | null>(null)
  const opened = scope.automations.find((a) => a.id === openId) ?? null

  const total = scope.runs.length
  const succeeded = scope.runs.filter((r) => r.status === 'SUCCESS').length

  const table = useTableState({
    rows: scope.automations,
    searchText: (a) => `${a.name} ${describeTrigger(a)}`,
    filterPredicates: {
      state: (a: Automation, v: string) => (v === 'on' ? a.isActive : !a.isActive),
      trigger: (a: Automation, v: string) => a.triggerType === v,
      scope: (a: Automation, v: string) => (v === 'platform' ? a.tenantId === null : a.tenantId !== null),
    },
    initialFilters: { state: ALL, trigger: ALL, scope: ALL },
    sortValues: {
      name: (a: Automation) => a.name,
      success: (a: Automation) => runStats(scope.runs, a.id).successRate ?? -1,
    },
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table

  const describeCtx = { taskTypeName: scope.taskTypeName, roleName: scope.roleName }

  const menuFor = (a: Automation): RowAction[] => {
    const actions: RowAction[] = [{ label: 'Open', icon: EyeIcon, onSelect: () => setOpenId(a.id) }]
    if (canCreate)
      actions.push({
        label: a.tenantId === null ? 'Make a copy to change' : 'Duplicate',
        icon: CopyIcon,
        onSelect: () => {
          dispatch(
            automationCopied({
              id: a.id,
              tenantId: people.tenantId,
              byUserId: people.actorId,
              at: communicationNowIso(),
            }),
          )
          notify.success('Automation copied', 'The copy is switched off until you turn it on.')
        },
      })
    if (a.tenantId === null) return actions
    if (canUpdate) {
      actions.push({ label: 'Edit', icon: PencilIcon, onSelect: () => setForm({ automation: a }) })
      actions.push({
        label: a.isActive ? 'Switch off' : 'Switch on',
        icon: PowerIcon,
        onSelect: () => {
          dispatch(automationToggled({ id: a.id, tenantId: people.tenantId, at: communicationNowIso() }))
          notify.success(a.isActive ? 'Automation switched off' : 'Automation switched on', a.name)
        },
      })
    }
    if (canDelete)
      actions.push({
        label: 'Delete',
        icon: Trash2Icon,
        destructive: true,
        separated: true,
        onSelect: () => setToDelete(a),
      })
    return actions
  }

  const columns: Column<Automation>[] = [
    {
      id: 'name',
      header: 'Automation',
      sortable: true,
      cell: (a) => (
        <button type="button" className="flex min-w-0 flex-col text-left" onClick={() => setOpenId(a.id)}>
          <span className="text-primary flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
            {a.name}
            {a.tenantId === null && (
              <Badge variant="secondary" className="gap-1 font-normal">
                <ShieldCheckIcon className="size-3" aria-hidden />
                Platform rule
              </Badge>
            )}
          </span>
          <span className="text-muted-foreground text-xs">{describeTrigger(a)}</span>
        </button>
      ),
    },
    {
      id: 'applies',
      header: 'Applies to',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (a) =>
        a.pipelineId
          ? `${scope.pipelineName(a.pipelineId)} › ${scope.stageName(a.pipelineId, a.stageId)}`
          : 'Everything',
    },
    {
      id: 'steps',
      header: 'Steps',
      hideBelow: '2xl',
      cell: (a) => (
        <span
          className="text-muted-foreground block max-w-64 truncate text-xs"
          title={a.actions.map((x) => describeAction(x, describeCtx)).join(' → ')}
        >
          {a.actions.length} · {a.actions.map((x) => describeAction(x, describeCtx)).join(' → ')}
        </span>
      ),
    },
    {
      id: 'success',
      header: 'Runs',
      sortable: true,
      hideBelow: 'md',
      cell: (a) => {
        const s = runStats(scope.runs, a.id)
        return s.total === 0 ? (
          <span className="text-muted-foreground">Never run</span>
        ) : (
          <span className="tabular-nums">
            {s.successRate}% of {s.total}
          </span>
        )
      },
    },
    {
      id: 'status',
      header: 'Status',
      cell: (a) => (
        <StatusBadge tone={a.isActive ? 'success' : 'neutral'}>{a.isActive ? 'On' : 'Off'}</StatusBadge>
      ),
    },
    {
      id: 'version',
      header: 'Version',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (a) => `v${a.version}`,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (a) => <RowActionsMenu label={a.name} actions={menuFor(a)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/workflows')}
        label="Workflow views"
      />
      <PageHeader
        title={view === 'runs' ? 'Run log' : 'Workflows'}
        description={
          view === 'runs'
            ? `Every time an automation of ${people.tenantName} ran, and how it went. Nothing runs in this sample: these are the recorded runs.`
            : `Automations of ${people.tenantName}: when something happens, do these steps. Build your own, and see how each one has been running.`
        }
        crumbs={automationCrumbs(scope, 'Workflows')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canCreate &&
          view === 'automations' && (
            <Button onClick={() => setForm({ automation: null })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New automation
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Automations"
          value={scope.automations.length}
          hint="Yours and the platform's"
          icon={WorkflowIcon}
        />
        <StatCard
          label="Switched on"
          value={scope.automations.filter((a) => a.isActive).length}
          hint="Running when their trigger happens"
          icon={PowerIcon}
        />
        <StatCard label="Runs" value={total} hint="In the run log" icon={ZapIcon} />
        <StatCard
          label="Run success"
          value={total === 0 ? 'None' : `${Math.round((succeeded / total) * 100)}%`}
          hint="Runs that did every step"
          icon={ShieldCheckIcon}
        />
      </StatGrid>

      {view === 'automations' ? (
        <>
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search automations"
            searchPlaceholder="Search by name or trigger"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.state}
              onValueChange={(v) => table.setFilter('state', v)}
              allLabel="On and off"
              options={[
                { value: 'on', label: 'On' },
                { value: 'off', label: 'Off' },
              ]}
            />
            <FilterSelect
              label="Trigger"
              value={table.filters.trigger}
              onValueChange={(v) => table.setFilter('trigger', v)}
              allLabel="Any trigger"
              options={TRIGGER_TYPES.map((t) => ({ value: t, label: TRIGGER_LABEL[t] }))}
            />
            <FilterSelect
              label="Owner"
              value={table.filters.scope}
              onValueChange={(v) => table.setFilter('scope', v)}
              allLabel="Yours and the platform's"
              options={[
                { value: 'own', label: 'Yours' },
                { value: 'platform', label: 'Platform rule' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(a) => a.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Automations"
            empty={
              <EmptyResults
                icon={WorkflowIcon}
                title={scope.automations.length === 0 ? 'No automations yet' : 'No automations match'}
                description={
                  scope.automations.length === 0
                    ? 'Make your first automation to act when something happens.'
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
            noun="automations"
            onPageChange={table.setPage}
          />
        </>
      ) : (
        <RunLog scope={scope} />
      )}

      <AutomationSheet scope={scope} automation={opened} onClose={() => setOpenId(null)} />
      <AutomationFormDialog
        scope={scope}
        automation={form?.automation ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this automation?"
        description="It stops acting at once. Its past runs stay in the run log."
        confirmLabel="Delete automation"
        destructive
        onConfirm={() => {
          if (!toDelete) return
          dispatch(automationDeleted({ id: toDelete.id, tenantId: people.tenantId }))
          notify.success('Automation deleted', `${toDelete.name} is gone from this session.`)
        }}
      />
    </div>
  )
}

function AutomationSheet({
  scope,
  automation,
  onClose,
}: {
  scope: TenantAutomation
  automation: Automation | null
  onClose: () => void
}) {
  const ctx = { taskTypeName: scope.taskTypeName, roleName: scope.roleName }
  const stats = automation ? runStats(scope.runs, automation.id) : null
  const recent = automation
    ? scope.runs
        .filter((r) => r.automationId === automation.id)
        .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
        .slice(0, 5)
    : []
  const raised = automation ? scope.escalations.filter((e) => e.automationId === automation.id).length : 0
  return (
    <Sheet open={automation !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl">
        {automation && stats && (
          <>
            <SheetHeader>
              <SheetTitle>{automation.name}</SheetTitle>
              <SheetDescription>{describeTrigger(automation)}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={automation.isActive ? 'success' : 'neutral'}>
                  {automation.isActive ? 'On' : 'Off'}
                </StatusBadge>
                {automation.tenantId === null && <Badge variant="secondary">Platform rule: read only</Badge>}
                {automation.requiresHitlForAiContent && (
                  <Badge variant="outline">AI messages need approval</Badge>
                )}
              </div>
              <FieldGrid
                className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                items={[
                  { label: 'Starts when', value: TRIGGER_LABEL[automation.triggerType] },
                  {
                    label: 'Applies to',
                    value: automation.pipelineId
                      ? `${scope.pipelineName(automation.pipelineId)} › ${scope.stageName(automation.pipelineId, automation.stageId)}`
                      : 'Everything',
                  },
                  { label: 'Version', value: `v${automation.version}` },
                  {
                    label: 'Created',
                    value: `${formatDate(automation.createdAt)} by ${scope.nameOf(automation.createdByUserId)}`,
                  },
                  {
                    label: 'Last changed',
                    value: automation.updatedAt ? formatDateTime(automation.updatedAt) : null,
                  },
                  { label: 'Escalations raised', value: String(raised) },
                  {
                    label: 'Runs',
                    value:
                      stats.total === 0
                        ? 'Never run'
                        : `${stats.total}: ${stats.success} succeeded, ${stats.partial} partly, ${stats.failed} failed, ${stats.skipped} skipped`,
                  },
                  {
                    label: 'Last run',
                    value: stats.lastRunAt ? formatAgo(stats.lastRunAt, scope.now) : null,
                  },
                ]}
              />
              <section className="flex flex-col gap-3" aria-labelledby="automation-steps">
                <h3 id="automation-steps" className="text-sm font-semibold">
                  Steps, in order
                </h3>
                <ol className="flex flex-col gap-2" aria-label="Steps">
                  {automation.actions.map((a, i) => (
                    <li
                      key={`${a.type}-${i}`}
                      className="bg-muted/50 flex items-center gap-3 rounded-lg p-3 text-sm"
                    >
                      <span
                        aria-hidden
                        className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium"
                      >
                        {i + 1}
                      </span>
                      {describeAction(a, ctx)}
                    </li>
                  ))}
                </ol>
              </section>
              <section className="flex flex-col gap-3" aria-labelledby="automation-runs">
                <h3 id="automation-runs" className="text-sm font-semibold">
                  Recent runs
                </h3>
                <MiniTable
                  caption="Recent runs"
                  rows={recent}
                  getKey={(r) => r.id}
                  empty="This automation has not run yet."
                  columns={[
                    { header: 'When', cell: (r) => formatAgo(r.startedAt, scope.now) },
                    {
                      header: 'About',
                      cell: (r) => `${labelOf(ENTITY_LABEL, r.triggerEntityType)} ${r.triggerEntityId}`,
                    },
                    {
                      header: 'Result',
                      cell: (r) => (
                        <StatusBadge tone={RUN_TONE[r.status] ?? 'neutral'}>
                          {RUN_LABEL[r.status] ?? r.status}
                        </StatusBadge>
                      ),
                    },
                  ]}
                />
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function RunLog({ scope }: { scope: TenantAutomation }) {
  const { people } = scope.tasks
  const nameOfAutomation = (id: string) =>
    scope.automations.find((a) => a.id === id)?.name ?? 'A deleted automation'
  const table = useTableState({
    rows: scope.runs,
    searchText: (r: WorkflowExecutionLog) =>
      `${nameOfAutomation(r.automationId)} ${r.triggerEntityId} ${r.errorMessage ?? ''}`,
    filterPredicates: {
      status: (r: WorkflowExecutionLog, v: string) => r.status === v,
      automation: (r: WorkflowExecutionLog, v: string) => r.automationId === v,
    },
    initialFilters: { status: ALL, automation: ALL },
    sortValues: { when: (r: WorkflowExecutionLog) => Date.parse(r.startedAt) },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const usedAutomations = useMemo(
    () =>
      [...new Set(scope.runs.map((r) => r.automationId))].map((id) => ({
        value: id,
        label: nameOfAutomation(id),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the names follow the automations
    [scope.runs, scope.automations],
  )
  const columns: Column<WorkflowExecutionLog>[] = [
    {
      id: 'when',
      header: 'When',
      sortable: true,
      cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.startedAt)}</span>,
    },
    {
      id: 'automation',
      header: 'Automation',
      cell: (r) => <span className="font-medium">{nameOfAutomation(r.automationId)}</span>,
    },
    {
      id: 'about',
      header: 'About',
      hideBelow: 'md',
      cell: (r) =>
        r.triggerEntityType === 'LEAD' ? (
          <Link
            className="text-primary underline-offset-4 hover:underline"
            href={leadHref(people.crm, r.triggerEntityId)}
          >
            Lead {r.triggerEntityId}
          </Link>
        ) : (
          `${labelOf(ENTITY_LABEL, r.triggerEntityType)} ${r.triggerEntityId}`
        ),
    },
    {
      id: 'status',
      header: 'Result',
      cell: (r) => (
        <StatusBadge tone={RUN_TONE[r.status] ?? 'neutral'}>
          {RUN_LABEL[r.status] ?? humanize(r.status)}
        </StatusBadge>
      ),
    },
    {
      id: 'steps',
      header: 'Steps done',
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => `${r.actionsSucceeded} of ${r.actionsAttempted}`,
    },
    {
      id: 'problem',
      header: 'Problem',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (r) => (r.errorCode ? (ERROR_LABEL[r.errorCode] ?? humanize(r.errorCode)) : 'None'),
    },
  ]
  return (
    <>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search runs"
        searchPlaceholder="Search by automation or record"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Result"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All results"
          options={Object.entries(RUN_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          label="Automation"
          value={table.filters.automation}
          onValueChange={(v) => table.setFilter('automation', v)}
          allLabel="All automations"
          options={usedAutomations}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(r) => r.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Automation runs"
        empty={
          <EmptyResults
            icon={HistoryIcon}
            title={scope.runs.length === 0 ? 'No runs yet' : 'No runs match'}
            description={
              scope.runs.length === 0
                ? 'When an automation runs, it is recorded here.'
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
        noun="runs"
        onPageChange={table.setPage}
      />
    </>
  )
}
