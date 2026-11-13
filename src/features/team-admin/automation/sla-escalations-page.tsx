'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlarmClockIcon,
  ArrowUpRightIcon,
  BellRingIcon,
  CheckCheckIcon,
  CheckCircle2Icon,
  ClockAlertIcon,
  EyeOffIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  RotateCcwIcon,
  TimerIcon,
  UserRoundCogIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { TextField } from '@/components/admin/form-fields'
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { AutomationFormDialog } from '@/features/team-admin/automation/automation-form-dialog'
import {
  ENTITY_LABEL,
  REASON_LABEL,
  defaultEscalationTarget,
  escalationRules,
  hasLiveEscalation,
  labelOf,
  overdueTaskRows,
  stageTimerRows,
  summarizeEscalations,
  untouchedRows,
  type AtRiskRow,
} from '@/features/team-admin/automation/automation-model'
import {
  ESCALATION_REASONS,
  type Automation,
  type EscalationRecord,
} from '@/features/team-admin/automation/automation-types'
import { automationCrumbs } from '@/features/team-admin/automation/pipelines-page'
import {
  useTenantAutomation,
  type TenantAutomation,
} from '@/features/team-admin/automation/use-tenant-automation'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { leadsByStage } from '@/features/team-admin/automation/pipeline-model'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { fullName } from '@/features/team-admin/people/people-data'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import {
  automationToggled,
  escalationAcknowledged,
  escalationRaised,
  escalationReassigned,
  escalationReopened,
  escalationResolved,
  slaSaved,
} from '@/redux/team-admin/automation-slice'

const PAGE_SIZE = 8
const VIEWS: readonly ViewOption[] = [
  { value: 'sla', label: 'SLA timers', icon: TimerIcon },
  { value: 'escalations', label: 'Escalations', icon: BellRingIcon },
  { value: 'rules', label: 'Escalation rules', icon: ClockAlertIcon },
]

const STATUS_TONE: Record<EscalationRecord['status'], StatusTone> = {
  OPEN: 'danger',
  ACKNOWLEDGED: 'warning',
  RESOLVED: 'success',
}
const STATUS_LABEL: Record<EscalationRecord['status'], string> = {
  OPEN: 'Open',
  ACKNOWLEDGED: 'Acknowledged',
  RESOLVED: 'Resolved',
}
const LEVEL_TONE: Record<AtRiskRow['level'], StatusTone> = {
  STUCK: 'danger',
  PAST: 'danger',
  OVERDUE: 'danger',
  UNTOUCHED: 'warning',
  APPROACHING: 'warning',
}
const LEVEL_LABEL: Record<AtRiskRow['level'], string> = {
  STUCK: 'Stuck',
  PAST: 'Past its limit',
  OVERDUE: 'Overdue',
  UNTOUCHED: 'Untouched',
  APPROACHING: 'Close to its limit',
}

/**
 * The time limits of the organization and who a late item goes to: the stage timers and the files and tasks that are late
 * now, the escalations raised (by a rule or by hand) with their follow-up, and the rules that escalate.
 */
export function SlaEscalationsPage() {
  const scope = useTenantAutomation()
  if (!scope) return <ComingSoonSkeleton />
  return <SlaView scope={scope} />
}

function SlaView({ scope }: { scope: TenantAutomation }) {
  const { people } = scope.tasks
  const view = useView(VIEWS)
  const [raising, setRaising] = useState<AtRiskRow | null>(null)
  const [form, setForm] = useState<{ automation: Automation | null } | null>(null)
  const rules = useMemo(() => escalationRules(scope.automations), [scope.automations])

  const timers = useMemo(
    () => stageTimerRows(scope.leads.leads, scope.stageOf),
    [scope.leads.leads, scope.stageOf],
  )
  const untouched = useMemo(
    () => untouchedRows(scope.leads.leads, scope.sla, scope.now),
    [scope.leads.leads, scope.sla, scope.now],
  )
  const overdue = useMemo(
    () => overdueTaskRows(scope.tasks.tasks, scope.sla, scope.now),
    [scope.tasks.tasks, scope.sla, scope.now],
  )
  const summary = summarizeEscalations(scope.escalations)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/sla-escalations')}
        label="SLA views"
      />
      <PageHeader
        title="SLA & Escalations"
        description={`The time limits of ${people.tenantName}, what is late now, and who a late item is escalated to. Nothing is sent: an escalation is recorded here for follow-up.`}
        crumbs={automationCrumbs(scope, 'SLA & Escalations')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />
      <StatGrid>
        <StatCard
          label="Past their limit"
          value={timers.filter((r) => r.level !== 'APPROACHING').length}
          hint="Leads past or stuck in their stage"
          icon={TimerIcon}
          valueClassName={timers.some((r) => r.level !== 'APPROACHING') ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Untouched files"
          value={untouched.length}
          hint="Not contacted for too long"
          icon={EyeOffIcon}
        />
        <StatCard
          label="Overdue tasks"
          value={overdue.length}
          hint="Late beyond the allowed hours"
          icon={AlarmClockIcon}
        />
        <StatCard
          label="Open escalations"
          value={summary.open}
          hint="Waiting to be acknowledged"
          icon={BellRingIcon}
          valueClassName={summary.open > 0 ? 'text-destructive' : undefined}
        />
      </StatGrid>

      {view === 'sla' && (
        <>
          <SlaSettingsCard scope={scope} />
          <StageLimits scope={scope} />
          <LateNow
            scope={scope}
            timers={timers}
            untouched={untouched}
            overdue={overdue}
            onEscalate={(row) => setRaising(row)}
          />
        </>
      )}
      {view === 'escalations' && <EscalationsView scope={scope} />}
      {view === 'rules' && (
        <RulesView
          scope={scope}
          rules={rules}
          onNew={() => setForm({ automation: null })}
          onEdit={(automation) => setForm({ automation })}
        />
      )}

      {raising && (
        <RaiseDialog
          scope={scope}
          row={raising}
          rules={rules}
          open
          onOpenChange={(o) => !o && setRaising(null)}
        />
      )}
      <AutomationFormDialog
        scope={scope}
        automation={form?.automation ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
    </div>
  )
}

// --- Time limits --------------------------------------------------------------------------------------------------

const limitsSchema = z.object({
  untouchedFileEscalationDays: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Use whole days')
    .refine((v) => Number(v) >= 1 && Number(v) <= 90, 'Use 1 to 90 days'),
  overdueTaskEscalationHours: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Use whole hours')
    .refine((v) => Number(v) >= 1 && Number(v) <= 720, 'Use 1 to 720 hours'),
})
type LimitsInput = z.input<typeof limitsSchema>
type LimitsValues = z.output<typeof limitsSchema>

function SlaSettingsCard({ scope }: { scope: TenantAutomation }) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const canUpdate = people.can('workflow_automation:update')
  const defaults: LimitsInput = {
    untouchedFileEscalationDays: String(scope.sla.untouchedFileEscalationDays),
    overdueTaskEscalationHours: String(scope.sla.overdueTaskEscalationHours),
  }
  const form = useForm<LimitsInput, unknown, LimitsValues>({
    resolver: zodResolver(limitsSchema),
    values: defaults,
  })
  const submit = (v: LimitsValues) => {
    dispatch(
      slaSaved({
        tenantId: people.tenantId,
        settings: {
          untouchedFileEscalationDays: Number(v.untouchedFileEscalationDays),
          overdueTaskEscalationHours: Number(v.overdueTaskEscalationHours),
        },
      }),
    )
    notify.success('Time limits saved', 'They apply to the lists below in this session only.')
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>How late is too late</CardTitle>
        <CardDescription>
          A file nobody has touched for this long, or a task overdue for this many hours, is listed below and
          can be escalated. The time limit of each stage is set on its pipeline.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
          aria-label="Time limits"
        >
          <TextField
            control={form.control}
            name="untouchedFileEscalationDays"
            label="Untouched file (days)"
            inputMode="numeric"
            disabled={!canUpdate}
          />
          <TextField
            control={form.control}
            name="overdueTaskEscalationHours"
            label="Overdue task (hours)"
            inputMode="numeric"
            disabled={!canUpdate}
          />
          {canUpdate && (
            <Button type="submit" className="sm:mt-6" disabled={!form.formState.isDirty}>
              Save limits
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

/** The time limit of each stage of a pipeline, and how many leads are past it. Changed on the pipeline itself. */
function StageLimits({ scope }: { scope: TenantAutomation }) {
  const { people } = scope.tasks
  const [pipelineId, setPipelineId] = useState(scope.pipelines[0]?.id ?? '')
  const pipeline = scope.pipelines.find((p) => p.id === pipelineId) ?? scope.pipelines[0]
  if (!pipeline) return null
  const counts = leadsByStage(scope.leads.allLeads, pipeline.id)
  const late = new Map<string, number>()
  for (const lead of scope.leads.leads) {
    if (lead.pipelineId !== pipeline.id) continue
    const row = stageTimerRows([lead], scope.stageOf)[0]
    if (row && row.level !== 'APPROACHING') late.set(lead.stageId, (late.get(lead.stageId) ?? 0) + 1)
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Time limit of each stage</CardTitle>
        <CardDescription>
          How long a lead may stay in a stage (SLA), and after how long it counts as stuck. Change them on the{' '}
          <Link
            className="text-primary underline-offset-4 hover:underline"
            href={crmPath(people.crm, '/team-admin/pipelines')}
          >
            pipeline
          </Link>
          .
        </CardDescription>
        <div className="pt-2">
          <FilterSelect
            label="Pipeline"
            value={pipeline.id}
            onValueChange={setPipelineId}
            options={scope.pipelines.map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
      </CardHeader>
      <CardContent>
        <MiniTable
          caption="Stage time limits"
          rows={pipeline.stages}
          getKey={(s) => s.id}
          empty="This pipeline has no stages."
          columns={[
            { header: 'Stage', cell: (s) => <span className="font-medium">{s.name}</span> },
            {
              header: 'SLA',
              cell: (s) =>
                s.slaDays === null ? 'No limit' : `${s.slaDays} ${s.slaDays === 1 ? 'day' : 'days'}`,
              className: 'tabular-nums',
            },
            {
              header: 'Stuck after',
              cell: (s) =>
                s.stuckAfterDays === null
                  ? 'Never'
                  : `${s.stuckAfterDays} ${s.stuckAfterDays === 1 ? 'day' : 'days'}`,
              className: 'tabular-nums',
            },
            { header: 'Leads', cell: (s) => counts.get(s.id) ?? 0, className: 'tabular-nums' },
            {
              header: 'Past the limit',
              cell: (s) => {
                const n = late.get(s.id) ?? 0
                return <span className={n > 0 ? 'text-destructive font-medium' : undefined}>{n}</span>
              },
              className: 'tabular-nums',
            },
          ]}
        />
      </CardContent>
    </Card>
  )
}

// --- What is late now ---------------------------------------------------------------------------------------------

type LateTab = 'stage' | 'untouched' | 'tasks'

function LateNow({
  scope,
  timers,
  untouched,
  overdue,
  onEscalate,
}: {
  scope: TenantAutomation
  timers: AtRiskRow[]
  untouched: AtRiskRow[]
  overdue: AtRiskRow[]
  onEscalate: (row: AtRiskRow) => void
}) {
  const { people } = scope.tasks
  const canUpdate = people.can('workflow_automation:update')
  const [tab, setTab] = useState<LateTab>('stage')
  const rows = tab === 'stage' ? timers : tab === 'untouched' ? untouched : overdue
  const columns: Column<AtRiskRow>[] = [
    {
      id: 'item',
      header: tab === 'tasks' ? 'Task' : 'Lead',
      cell: (r) =>
        r.entityType === 'LEAD' ? (
          <Link
            className="text-primary font-medium underline-offset-4 hover:underline"
            href={leadHref(people.crm, r.entityId)}
          >
            {r.title}
          </Link>
        ) : (
          <span className="font-medium">{r.title}</span>
        ),
    },
    {
      id: 'where',
      header: 'Where',
      hideBelow: 'md',
      className: 'text-muted-foreground',
      cell: (r) => r.where,
    },
    {
      id: 'owner',
      header: 'Held by',
      hideBelow: 'lg',
      cell: (r) =>
        r.ownerUserId ? scope.nameOf(r.ownerUserId) : <span className="text-warning">Nobody</span>,
    },
    {
      id: 'days',
      header: 'Days',
      className: 'tabular-nums',
      cell: (r) => r.days,
    },
    {
      id: 'limit',
      header: 'Limit',
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (r) => r.limit,
    },
    {
      id: 'level',
      header: 'State',
      cell: (r) => <StatusBadge tone={LEVEL_TONE[r.level]}>{LEVEL_LABEL[r.level]}</StatusBadge>,
    },
    {
      id: 'actions',
      header: 'Action',
      className: 'w-32 text-right',
      cell: (r) => {
        if (r.level === 'APPROACHING')
          return <span className="text-muted-foreground text-xs">Not yet late</span>
        if (hasLiveEscalation(scope.escalations, r)) return <Badge variant="outline">Escalated</Badge>
        return canUpdate ? (
          <Button
            size="sm"
            variant="outline"
            aria-label={`Escalate ${r.title}`}
            onClick={() => onEscalate(r)}
          >
            <ArrowUpRightIcon data-icon="inline-start" aria-hidden />
            Escalate
          </Button>
        ) : null
      },
    },
  ]
  const table = useTableState({
    rows,
    searchText: (r: AtRiskRow) => `${r.title} ${r.where} ${scope.nameOf(r.ownerUserId)}`,
    filterPredicates: {},
    initialFilters: {},
    sortValues: { days: (r: AtRiskRow) => r.days },
    initialSort: { columnId: 'days', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const tabs: { value: LateTab; label: string; count: number }[] = [
    { value: 'stage', label: 'Stage timers', count: timers.length },
    { value: 'untouched', label: 'Untouched files', count: untouched.length },
    { value: 'tasks', label: 'Overdue tasks', count: overdue.length },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Late now</CardTitle>
        <CardDescription>
          What has gone past its time limit. Escalate an item to put it in front of someone who can act on it.
        </CardDescription>
        <div role="group" aria-label="What is late" className="flex flex-wrap gap-1 pt-2">
          {tabs.map((t) => (
            <Button
              key={t.value}
              size="sm"
              variant={tab === t.value ? 'default' : 'outline'}
              aria-pressed={tab === t.value}
              onClick={() => {
                setTab(t.value)
                table.setPage(1)
              }}
            >
              {t.label}
              <span className="ml-1.5 text-xs tabular-nums">{t.count}</span>
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search late items"
          searchPlaceholder="Search by name, place or person"
          canReset={table.isFiltered}
          onReset={table.reset}
        />
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(r) => r.key}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Late items"
          empty={
            <EmptyResults
              icon={CheckCircle2Icon}
              title={rows.length === 0 ? 'Nothing is late here' : 'Nothing matches'}
              description={
                rows.length === 0
                  ? 'Everything in this list is within its time limit.'
                  : 'Nothing matches the search.'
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
          noun="items"
          onPageChange={table.setPage}
        />
      </CardContent>
    </Card>
  )
}

/** Raises an escalation for a late item: who it goes to (a person the rules suggest) and a note. */
function RaiseDialog({
  scope,
  row,
  rules,
  open,
  onOpenChange,
}: {
  scope: TenantAutomation
  row: AtRiskRow
  rules: ReturnType<typeof escalationRules>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const suggested = defaultEscalationTarget(row, rules, people.users, people.actorId)
  const [who, setWho] = useState(suggested)
  const [note, setNote] = useState('')
  const rule = rules.find((r) => r.automation.isActive && r.reason === row.reason)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Escalate this item</DialogTitle>
          <DialogDescription>
            {row.title}: {REASON_LABEL[row.reason].toLowerCase()}, {row.days}{' '}
            {row.days === 1 ? 'day' : 'days'}.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Escalate to"
          value={who}
          onValueChange={setWho}
          options={people.users
            .filter((u) => u.status === 'ACTIVE')
            .map((u) => ({ value: u.id, label: fullName(u) }))}
        />
        <p className="text-muted-foreground text-xs">
          {rule
            ? `Suggested by the rule “${rule.automation.name}”.`
            : 'No rule covers this, so the manager of whoever has it is suggested.'}
        </p>
        <Field>
          <FieldLabel htmlFor="escalation-note">Note (optional)</FieldLabel>
          <Textarea
            id="escalation-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              dispatch(
                escalationRaised({
                  tenantId: people.tenantId,
                  entityType: row.entityType,
                  entityId: row.entityId,
                  reason: row.reason,
                  idleDays: row.days,
                  toUserId: who,
                  automationId: rule?.automation.id ?? null,
                  note,
                  at: communicationNowIso(),
                }),
              )
              notify.success('Escalated', `${row.title} was put in front of ${scope.nameOf(who)}.`)
              onOpenChange(false)
            }}
          >
            Escalate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- Escalations --------------------------------------------------------------------------------------------------

function EscalationsView({ scope }: { scope: TenantAutomation }) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const canUpdate = people.can('workflow_automation:update')
  const [reassigning, setReassigning] = useState<EscalationRecord | null>(null)
  const summary = summarizeEscalations(scope.escalations)
  const itemName = (e: EscalationRecord) =>
    e.entityType === 'LEAD'
      ? scope.leads.nameOfLead(e.entityId)
      : e.entityType === 'TASK'
        ? (scope.tasks.tasks.find((t) => t.id === e.entityId)?.title ?? e.entityId)
        : e.entityId
  const table = useTableState({
    rows: scope.escalations,
    searchText: (e) => `${itemName(e)} ${e.entityId} ${scope.nameOf(e.escalatedToUserId)} ${e.note ?? ''}`,
    filterPredicates: {
      status: (e: EscalationRecord, v: string) => e.status === v,
      reason: (e: EscalationRecord, v: string) => e.reason === v,
    },
    initialFilters: { status: ALL, reason: ALL },
    sortValues: {
      when: (e: EscalationRecord) => Date.parse(e.triggeredAt),
      days: (e: EscalationRecord) => e.idleDays,
    },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table

  const menuFor = (e: EscalationRecord): RowAction[] => {
    if (!canUpdate) return []
    const at = () => communicationNowIso()
    const actions: RowAction[] = []
    if (e.status === 'OPEN')
      actions.push({
        label: 'Acknowledge',
        icon: CheckCheckIcon,
        onSelect: () => {
          dispatch(escalationAcknowledged({ id: e.id, at: at() }))
          notify.success('Escalation acknowledged', itemName(e))
        },
      })
    if (e.status !== 'RESOLVED') {
      actions.push({
        label: 'Resolve',
        icon: CheckCircle2Icon,
        onSelect: () => {
          dispatch(escalationResolved({ id: e.id, at: at() }))
          notify.success('Escalation resolved', itemName(e))
        },
      })
      actions.push({ label: 'Reassign', icon: UserRoundCogIcon, onSelect: () => setReassigning(e) })
    } else {
      actions.push({
        label: 'Reopen',
        icon: RotateCcwIcon,
        onSelect: () => {
          dispatch(escalationReopened({ id: e.id }))
          notify.success('Escalation reopened', itemName(e))
        },
      })
    }
    return actions
  }

  const columns: Column<EscalationRecord>[] = [
    {
      id: 'item',
      header: 'Item',
      cell: (e) => (
        <span className="flex min-w-0 flex-col">
          {e.entityType === 'LEAD' ? (
            <Link
              className="text-primary font-medium underline-offset-4 hover:underline"
              href={leadHref(people.crm, e.entityId)}
            >
              {itemName(e)}
            </Link>
          ) : (
            <span className="font-medium">{itemName(e)}</span>
          )}
          <span className="text-muted-foreground text-xs">
            {labelOf(ENTITY_LABEL, e.entityType)} {e.entityId}
          </span>
        </span>
      ),
    },
    { id: 'reason', header: 'Reason', cell: (e) => REASON_LABEL[e.reason] },
    {
      id: 'days',
      header: 'Days',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (e) => (e.idleDays < 0 ? 'Past its limit' : e.idleDays),
    },
    { id: 'to', header: 'Escalated to', hideBelow: 'md', cell: (e) => scope.nameOf(e.escalatedToUserId) },
    {
      id: 'by',
      header: 'Raised by',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (e) =>
        e.automationId
          ? (scope.automations.find((a) => a.id === e.automationId)?.name ?? 'A deleted rule')
          : 'By hand',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (e) => <StatusBadge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</StatusBadge>,
    },
    {
      id: 'when',
      header: 'Raised',
      sortable: true,
      hideBelow: 'xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (e) => formatDateTime(e.triggeredAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (e) =>
        menuFor(e).length > 0 ? <RowActionsMenu label={itemName(e)} actions={menuFor(e)} /> : null,
    },
  ]
  return (
    <>
      <p className="text-muted-foreground text-sm" aria-label="Escalation summary">
        {summary.total} raised: {summary.open} open, {summary.acknowledged} acknowledged, {summary.resolved}{' '}
        resolved.
      </p>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search escalations"
        searchPlaceholder="Search by item, person or note"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          label="Reason"
          value={table.filters.reason}
          onValueChange={(v) => table.setFilter('reason', v)}
          allLabel="Any reason"
          options={ESCALATION_REASONS.map((r) => ({ value: r, label: REASON_LABEL[r] }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(e) => e.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Escalations"
        empty={
          <EmptyResults
            icon={BellRingIcon}
            title={scope.escalations.length === 0 ? 'Nothing has been escalated' : 'No escalations match'}
            description={
              scope.escalations.length === 0
                ? 'When a late item is escalated, it appears here.'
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
        noun="escalations"
        onPageChange={table.setPage}
      />
      {reassigning && (
        <ReassignEscalation
          scope={scope}
          escalation={reassigning}
          open
          onOpenChange={(o) => !o && setReassigning(null)}
        />
      )}
    </>
  )
}

function ReassignEscalation({
  scope,
  escalation,
  open,
  onOpenChange,
}: {
  scope: TenantAutomation
  escalation: EscalationRecord
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const [who, setWho] = useState(escalation.escalatedToUserId)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reassign this escalation</DialogTitle>
          <DialogDescription>
            {escalation.entityType} {escalation.entityId}: {REASON_LABEL[escalation.reason].toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Escalate to"
          value={who}
          onValueChange={setWho}
          options={scope.tasks.people.users
            .filter((u) => u.status === 'ACTIVE' || u.id === escalation.escalatedToUserId)
            .map((u) => ({ value: u.id, label: fullName(u) }))}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={who === escalation.escalatedToUserId}
            onClick={() => {
              dispatch(escalationReassigned({ id: escalation.id, toUserId: who }))
              notify.success('Escalation reassigned', `It now goes to ${scope.nameOf(who)}.`)
              onOpenChange(false)
            }}
          >
            Reassign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- Rules --------------------------------------------------------------------------------------------------------

function RulesView({
  scope,
  rules,
  onNew,
  onEdit,
}: {
  scope: TenantAutomation
  rules: ReturnType<typeof escalationRules>
  onNew: () => void
  onEdit: (automation: Automation) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const canCreate = people.can('workflow_automation:create')
  const canUpdate = people.can('workflow_automation:update')
  const escalatesTo = (a: Automation) => {
    const step = a.actions.find((x) => x.type === 'ESCALATE')
    return step?.toRoleId ? scope.roleName(step.toRoleId) : 'The manager'
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Who a late item is escalated to</CardTitle>
        <CardDescription>
          The automations that escalate: when each one starts, what it raises and who receives it. They are
          made and changed like any automation; the platform&apos;s rule applies to every organization and
          cannot be changed.
        </CardDescription>
        {canCreate && (
          <div className="pt-2">
            <Button onClick={onNew}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New escalation rule
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent>
        <MiniTable
          caption="Escalation rules"
          rows={rules}
          getKey={(r) => r.automation.id}
          empty="No automation escalates yet."
          columns={[
            {
              header: 'Rule',
              cell: (r) => (
                <span className="flex flex-col">
                  <span className="flex items-center gap-1.5 font-medium">
                    {r.automation.name}
                    {r.automation.tenantId === null && <Badge variant="secondary">Platform rule</Badge>}
                  </span>
                  <span className="text-muted-foreground text-xs">{r.threshold}</span>
                </span>
              ),
            },
            { header: 'Raises', cell: (r) => REASON_LABEL[r.reason] },
            { header: 'Goes to', cell: (r) => escalatesTo(r.automation) },
            {
              header: 'Status',
              cell: (r) => (
                <StatusBadge tone={r.automation.isActive ? 'success' : 'neutral'}>
                  {r.automation.isActive ? 'On' : 'Off'}
                </StatusBadge>
              ),
            },
            {
              header: 'Action',
              cell: (r) =>
                r.automation.tenantId !== null && canUpdate ? (
                  <RowActionsMenu
                    label={r.automation.name}
                    actions={[
                      { label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(r.automation) },
                      {
                        label: r.automation.isActive ? 'Switch off' : 'Switch on',
                        icon: PowerIcon,
                        onSelect: () => {
                          dispatch(
                            automationToggled({
                              id: r.automation.id,
                              tenantId: people.tenantId,
                              at: communicationNowIso(),
                            }),
                          )
                          notify.success(
                            r.automation.isActive ? 'Rule switched off' : 'Rule switched on',
                            r.automation.name,
                          )
                        },
                      },
                    ]}
                  />
                ) : null,
            },
          ]}
        />
      </CardContent>
    </Card>
  )
}
