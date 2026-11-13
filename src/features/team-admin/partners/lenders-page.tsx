'use client'

import {
  CheckCheckIcon,
  EyeIcon,
  GaugeIcon,
  LandmarkIcon,
  ListChecksIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  PlusIcon,
  PowerOffIcon,
  SendIcon,
  TrophyIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { lenderHref } from '@/features/team-admin/partners/lender-href'
import {
  LenderFormDialog,
  OutcomeDialog,
  SubmissionDialog,
} from '@/features/team-admin/partners/lender-dialogs'
import {
  LENDER_STATUS_LABEL,
  LENDER_STATUS_TONE,
  LENDER_TYPE_LABEL,
  SUBMISSION_LABEL,
  SUBMISSION_TONE,
  isApproval,
  lenderMetrics,
} from '@/features/team-admin/partners/partner-model'
import {
  LENDER_STATUSES,
  LENDER_TYPES,
  SUBMISSION_OUTCOMES,
  type Lender,
  type LenderStatus,
  type LenderSubmission,
} from '@/features/team-admin/partners/partner-types'
import { partnerCrumbs } from '@/features/team-admin/partners/referral-partners-page'
import {
  LenderStatusConfirmDialog,
  useLenderActions,
  type LenderStatusAsk,
} from '@/features/team-admin/partners/use-lender-actions'
import { useTenantPartners, type TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { lenderPerformanceScores } from '@/mocks/modules/lender-management'

const PAGE_SIZE = 10
const VIEWS: readonly ViewOption[] = [
  { value: 'lenders', label: 'Lenders', icon: LandmarkIcon },
  { value: 'submissions', label: 'Submissions', icon: SendIcon },
  { value: 'performance', label: 'Performance', icon: TrophyIcon },
]

/**
 * The lenders of a Mortgage organization: each lender's profile, underwriting guidelines, account executives and products;
 * the loans sent to them and their answers; and how each lender performs (submission and success report, relationship score).
 */
export function LendersPage() {
  const scope = useTenantPartners()
  if (!scope) return <ComingSoonSkeleton />
  return <LendersView scope={scope} />
}

function LendersView({ scope }: { scope: TenantPartners }) {
  const router = useRouter()
  const actions = useLenderActions(scope)
  const { people } = scope.leads
  const view = useView(VIEWS)
  const canCreate = people.can('lender:create')
  const canUpdate = people.can('lender:update')
  const [form, setForm] = useState<{ lender: Lender | null } | null>(null)
  const [submitting, setSubmitting] = useState<{ lenderId?: string } | null>(null)
  const [answering, setAnswering] = useState<LenderSubmission | null>(null)
  const [toggling, setToggling] = useState<LenderStatusAsk | null>(null)
  const open = (id: string) => router.push(lenderHref(people.crm, id))

  const all = scope.submissions
  const answered = all.filter((s) => s.outcome !== 'PENDING')
  const approvals = all.filter((s) => isApproval(s.outcome)).length
  const rate = answered.length === 0 ? null : Math.round((approvals / answered.length) * 100)
  const scores = scope.lenders.map((l) => l.relationScore)
  const average = scores.length === 0 ? null : Math.round(scores.reduce((n, s) => n + s, 0) / scores.length)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/lenders')}
        label="Lender views"
      />
      <PageHeader
        title="Lenders"
        description={`The lenders ${people.tenantName} submits loans to: their profile, guidelines and account executives, the loans sent to them, and how they perform.`}
        crumbs={partnerCrumbs(scope, 'Lenders')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            {canUpdate && (
              <Button variant="outline" onClick={() => setSubmitting({})}>
                <SendIcon data-icon="inline-start" aria-hidden />
                Record submission
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => setForm({ lender: null })}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                New lender
              </Button>
            )}
          </div>
        }
      />
      <StatGrid>
        <StatCard
          label="Lenders"
          value={scope.lenders.length}
          hint={`${scope.lenders.filter((l) => l.status === 'ACTIVE').length} active`}
          icon={LandmarkIcon}
        />
        <StatCard
          label="Relationship"
          value={average === null ? 'None' : `${average}`}
          hint="Average score, 0 to 100"
          icon={GaugeIcon}
        />
        <StatCard
          label="Submissions"
          value={all.length}
          hint={`${all.filter((s) => s.outcome === 'PENDING').length} waiting for an answer`}
          icon={SendIcon}
        />
        <StatCard
          label="Approved"
          value={rate === null ? 'None' : `${rate}%`}
          hint="Of the answered submissions"
          icon={CheckCheckIcon}
        />
      </StatGrid>

      {view === 'lenders' && (
        <LendersTable
          scope={scope}
          canUpdate={canUpdate}
          onOpen={open}
          onEdit={(lender) => setForm({ lender })}
          onSubmit={(lenderId) => setSubmitting({ lenderId })}
          onStatus={(lender, status) => actions.requestStatus(lender, status, setToggling)}
        />
      )}
      {view === 'submissions' && (
        <SubmissionsTable scope={scope} canUpdate={canUpdate} onAnswer={setAnswering} />
      )}
      {view === 'performance' && <PerformanceView scope={scope} />}

      <LenderFormDialog
        scope={scope}
        lender={form?.lender ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      {submitting && (
        <SubmissionDialog
          scope={scope}
          lenderId={submitting.lenderId}
          open
          onOpenChange={(o) => !o && setSubmitting(null)}
        />
      )}
      {answering && (
        <OutcomeDialog
          scope={scope}
          submission={answering}
          open
          onOpenChange={(o) => !o && setAnswering(null)}
        />
      )}
      <LenderStatusConfirmDialog
        ask={toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        actions={actions}
      />
    </div>
  )
}

// --- Lenders ------------------------------------------------------------------------------------------------------

function LendersTable({
  scope,
  canUpdate,
  onOpen,
  onEdit,
  onSubmit,
  onStatus,
}: {
  scope: TenantPartners
  canUpdate: boolean
  onOpen: (id: string) => void
  onEdit: (lender: Lender) => void
  onSubmit: (lenderId: string) => void
  onStatus: (lender: Lender, status: LenderStatus) => void
}) {
  const states = useMemo(
    () => [...new Set(scope.lenders.flatMap((l) => l.licensedStates))].sort(),
    [scope.lenders],
  )
  const primary = (l: Lender) => scope.contacts.find((c) => c.lenderId === l.id && c.isPrimary)
  const table = useTableState({
    rows: scope.lenders,
    searchText: (l: Lender) =>
      `${l.name} ${l.nmlsId ?? ''} ${l.licensedStates.join(' ')} ${primary(l)?.fullName ?? ''}`,
    filterPredicates: {
      status: (l: Lender, v: string) => l.status === v,
      type: (l: Lender, v: string) => l.lenderType === v,
      state: (l: Lender, v: string) => l.licensedStates.includes(v),
    },
    initialFilters: { status: ALL, type: ALL, state: ALL },
    sortValues: {
      name: (l: Lender) => l.name,
      score: (l: Lender) => l.relationScore,
      submissions: (l: Lender) => lenderMetrics(l.id, scope.submissions).submissions,
    },
    initialSort: { columnId: 'score', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const menuFor = (l: Lender): RowAction[] => {
    const actions: RowAction[] = [{ label: 'Open', icon: EyeIcon, onSelect: () => onOpen(l.id) }]
    if (!canUpdate) return actions
    actions.push({ label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(l) })
    if (l.status === 'ACTIVE')
      actions.push({ label: 'Record submission', icon: SendIcon, onSelect: () => onSubmit(l.id) })
    if (l.status !== 'ACTIVE')
      actions.push({
        label: 'Activate',
        icon: PlayCircleIcon,
        separated: true,
        onSelect: () => onStatus(l, 'ACTIVE'),
      })
    if (l.status === 'ACTIVE')
      actions.push({
        label: 'Put on hold',
        icon: PauseCircleIcon,
        separated: true,
        onSelect: () => onStatus(l, 'ON_HOLD'),
      })
    if (l.status !== 'INACTIVE')
      actions.push({
        label: 'Deactivate',
        icon: PowerOffIcon,
        destructive: true,
        onSelect: () => onStatus(l, 'INACTIVE'),
      })
    return actions
  }
  const columns: Column<Lender>[] = [
    {
      id: 'name',
      header: 'Lender',
      sortable: true,
      cell: (l) => (
        <Link href={lenderHref(scope.leads.people.crm, l.id)} className="flex min-w-0 flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{l.name}</span>
          <span className="text-muted-foreground text-xs">{l.licensedStates.join(', ')}</span>
        </Link>
      ),
    },
    { id: 'type', header: 'Type', hideBelow: 'md', cell: (l) => LENDER_TYPE_LABEL[l.lenderType] },
    {
      id: 'status',
      header: 'Status',
      cell: (l) => (
        <StatusBadge tone={LENDER_STATUS_TONE[l.status]}>{LENDER_STATUS_LABEL[l.status]}</StatusBadge>
      ),
    },
    {
      id: 'score',
      header: 'Relationship',
      sortable: true,
      cell: (l) => (
        <span className="flex min-w-24 items-center gap-2">
          <Progress
            value={l.relationScore}
            aria-label={`Relationship score of ${l.name}: ${l.relationScore}`}
            className="w-14"
          />
          <span className="tabular-nums">{l.relationScore}</span>
        </span>
      ),
    },
    {
      id: 'submissions',
      header: 'Submissions',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (l) => lenderMetrics(l.id, scope.submissions).submissions,
    },
    {
      id: 'rate',
      header: 'Approved',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (l) => {
        const r = lenderMetrics(l.id, scope.submissions).approvalRate
        return r === null ? '-' : `${r}%`
      },
    },
    {
      id: 'ae',
      header: 'Account executive',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (l) => primary(l)?.fullName ?? '-',
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (l) => <RowActionsMenu label={l.name} actions={menuFor(l)} />,
    },
  ]
  return (
    <>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search lenders"
        searchPlaceholder="Search by name, state or contact"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={LENDER_STATUSES.map((s) => ({ value: s, label: LENDER_STATUS_LABEL[s] }))}
        />
        <FilterSelect
          label="Type"
          value={table.filters.type}
          onValueChange={(v) => table.setFilter('type', v)}
          allLabel="All types"
          options={LENDER_TYPES.map((t) => ({ value: t, label: LENDER_TYPE_LABEL[t] }))}
        />
        <FilterSelect
          label="Licensed in"
          value={table.filters.state}
          onValueChange={(v) => table.setFilter('state', v)}
          allLabel="Any state"
          options={states.map((s) => ({ value: s, label: s }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(l) => l.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Lenders"
        empty={
          <EmptyResults
            icon={LandmarkIcon}
            title={scope.lenders.length === 0 ? 'No lenders yet' : 'No lenders match'}
            description={
              scope.lenders.length === 0
                ? 'Add the lenders your team submits loans to.'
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
        noun="lenders"
        onPageChange={table.setPage}
      />
    </>
  )
}

// --- Submissions --------------------------------------------------------------------------------------------------

function SubmissionsTable({
  scope,
  canUpdate,
  onAnswer,
}: {
  scope: TenantPartners
  canUpdate: boolean
  onAnswer: (s: LenderSubmission) => void
}) {
  const table = useTableState({
    rows: scope.submissions,
    searchText: (s: LenderSubmission) =>
      `${scope.loanName(s.loanId)} ${scope.lenderName(s.lenderId)} ${s.notes ?? ''}`,
    filterPredicates: {
      outcome: (s: LenderSubmission, v: string) => s.outcome === v,
      lender: (s: LenderSubmission, v: string) => s.lenderId === v,
    },
    initialFilters: { outcome: ALL, lender: ALL },
    sortValues: {
      when: (s: LenderSubmission) => Date.parse(s.submittedAt),
      days: (s: LenderSubmission) => s.turnaroundDays ?? -1,
    },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const columns: Column<LenderSubmission>[] = [
    {
      id: 'loan',
      header: 'Loan file',
      cell: (s) => <span className="font-medium">{scope.loanName(s.loanId)}</span>,
    },
    { id: 'lender', header: 'Lender', cell: (s) => scope.lenderName(s.lenderId) },
    {
      id: 'when',
      header: 'Sent',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (s) => `${formatDate(s.submittedAt)} · ${scope.nameOf(s.submittedByUserId)}`,
    },
    {
      id: 'outcome',
      header: 'Answer',
      cell: (s) => <StatusBadge tone={SUBMISSION_TONE[s.outcome]}>{SUBMISSION_LABEL[s.outcome]}</StatusBadge>,
    },
    {
      id: 'days',
      header: 'Days',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (s) => s.turnaroundDays ?? '-',
    },
    {
      id: 'notes',
      header: 'Notes',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (s) => s.notes ?? '-',
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (s) =>
        canUpdate ? (
          <RowActionsMenu
            label={`submission of ${scope.loanName(s.loanId)}`}
            actions={[
              {
                label: s.outcome === 'PENDING' ? 'Record the answer' : 'Change the answer',
                icon: ListChecksIcon,
                onSelect: () => onAnswer(s),
              },
            ]}
          />
        ) : null,
    },
  ]
  return (
    <>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search submissions"
        searchPlaceholder="Search by loan, lender or note"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Answer"
          value={table.filters.outcome}
          onValueChange={(v) => table.setFilter('outcome', v)}
          allLabel="Any answer"
          options={SUBMISSION_OUTCOMES.map((o) => ({ value: o, label: SUBMISSION_LABEL[o] }))}
        />
        <FilterSelect
          label="Lender"
          value={table.filters.lender}
          onValueChange={(v) => table.setFilter('lender', v)}
          allLabel="All lenders"
          options={scope.lenders.map((l) => ({ value: l.id, label: l.name }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(s) => s.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Lender submissions"
        empty={
          <EmptyResults
            icon={SendIcon}
            title={scope.submissions.length === 0 ? 'No submissions yet' : 'No submissions match'}
            description={
              scope.submissions.length === 0
                ? 'Loans your team sends to a lender appear here.'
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
        noun="submissions"
        onPageChange={table.setPage}
      />
    </>
  )
}

// --- Performance --------------------------------------------------------------------------------------------------

/** The submission and success report: each lender's submissions, approvals and answer time, with its relationship score and the rank the sample gives it by deal type. */
function PerformanceView({ scope }: { scope: TenantPartners }) {
  const rows = useMemo(
    () =>
      scope.lenders
        .map((l) => ({
          lender: l,
          metrics: lenderMetrics(l.id, scope.submissions),
          ranks: lenderPerformanceScores.find((s) => s.lenderId === l.id)?.aiRankByDealType as
            Record<string, number> | undefined,
        }))
        .sort((a, b) => b.lender.relationScore - a.lender.relationScore),
    [scope.lenders, scope.submissions],
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lender performance</CardTitle>
        <CardDescription>
          Worked out from the loans your team sent: how many were approved of those answered, and how long an
          answer takes. The relationship score is how your team rates the lender; the ranks come from the
          sample’s performance data.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <MiniTable
          caption="Lender performance"
          rows={rows}
          getKey={(r) => r.lender.id}
          empty="No lender yet."
          columns={[
            {
              header: 'Lender',
              cell: (r) => (
                <Link
                  href={lenderHref(scope.leads.people.crm, r.lender.id)}
                  className="text-primary font-medium underline-offset-4 hover:underline"
                >
                  {r.lender.name}
                </Link>
              ),
            },
            { header: 'Submissions', cell: (r) => r.metrics.submissions, className: 'tabular-nums' },
            { header: 'Approved', cell: (r) => r.metrics.approvals, className: 'tabular-nums' },
            {
              header: 'Approval rate',
              cell: (r) =>
                r.metrics.approvalRate === null ? (
                  <span className="text-muted-foreground">None answered</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Progress
                      value={r.metrics.approvalRate}
                      aria-label={`${r.lender.name} approval rate ${r.metrics.approvalRate}%`}
                      className="w-14"
                    />
                    <span className="tabular-nums">{r.metrics.approvalRate}%</span>
                  </span>
                ),
            },
            {
              header: 'Answer takes',
              cell: (r) => (r.metrics.avgTurnaround === null ? '-' : `${r.metrics.avgTurnaround} days`),
              className: 'tabular-nums',
            },
            { header: 'Relationship', cell: (r) => r.lender.relationScore, className: 'tabular-nums' },
            {
              header: 'Purchase rank',
              cell: (r) => (r.ranks?.PURCHASE ? `#${r.ranks.PURCHASE}` : '-'),
              className: 'tabular-nums',
            },
            {
              header: 'Refinance rank',
              cell: (r) => (r.ranks?.REFINANCE ? `#${r.ranks.REFINANCE}` : '-'),
              className: 'tabular-nums',
            },
          ]}
        />
      </CardContent>
    </Card>
  )
}
