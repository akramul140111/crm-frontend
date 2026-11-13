'use client'

import {
  EyeIcon,
  FileTextIcon,
  LandmarkIcon,
  Layers3Icon,
  ListChecksIcon,
  TimerResetIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL, applyTable } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { formatMoney } from '@/features/team-admin/dashboard/dashboard-data'
import { leadsCrumbs } from '@/features/team-admin/leads-crm/leads/leads-page'
import { loanFileHref } from '@/features/team-admin/leads-crm/loan-files/loan-file-href'
import {
  ALL_STAGES,
  LOAN_STEPS,
  STEP_LABEL,
  loanFileRows,
  loanStatusTone,
  loanPipelines,
  stageList,
  stageOfRow,
  statusLabel,
  summarizeLoans,
  type LoanFileRow,
  type StageEntry,
} from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import { LeadLink } from '@/features/team-admin/leads-crm/records/records-ui'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 10

/** "Purchase Pipeline" is just "Purchase" in a filter that is already about pipelines. */
const shortName = (pipelineName: string) => pipelineName.replace(/ Pipeline$/, '')

/**
 * The loan files of the account. Pick a pipeline (Purchase, Refinance, HELOC, Commercial) and a stage of the Mortgage
 * workflow on the left, and the files in it are on the right. Read only: a Team Admin follows files, the loan team works them.
 */
export function LoanFilesPage() {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  return <LoanFilesView scope={scope} />
}

function StageButton({
  stage,
  selected,
  onSelect,
}: {
  stage: StageEntry
  selected: boolean
  onSelect: () => void
}) {
  return (
    <li className="shrink-0 lg:shrink">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          'focus-visible:ring-ring flex w-full min-w-44 items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left outline-none focus-visible:ring-2 lg:min-w-0',
          selected ? 'bg-primary/10 border-primary/30' : 'hover:bg-muted',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
            selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
          )}
        >
          {stage.number ?? (stage.id === ALL_STAGES ? <Layers3Icon className="size-3.5" /> : '–')}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn('text-sm leading-tight', selected ? 'font-semibold' : 'font-medium')}>
            {stage.label}
          </span>
          <span className="text-muted-foreground text-xs tabular-nums">{formatMoney(stage.amount)}</span>
        </span>
        <Badge variant={selected ? 'default' : 'secondary'} className="tabular-nums">
          {stage.files}
          <span className="sr-only"> files</span>
        </Badge>
      </button>
    </li>
  )
}

function LoanFilesView({ scope }: { scope: TenantLeads }) {
  const { people } = scope
  const records = useRecordsData()
  const rows = useMemo(() => loanFileRows(people.tenantId, records), [people.tenantId, records])
  const pipelines = useMemo(() => loanPipelines(people.tenantId), [people.tenantId])
  const router = useRouter()
  const [stage, setStage] = useState(ALL_STAGES)
  const href = (id: string) => loanFileHref(people.crm, id)
  const officer = (id: string | null) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : '—'
  }
  const searchText = (r: LoanFileRow) =>
    `${r.loanNumber} ${r.borrower} ${officer(r.loanOfficerId)} ${statusLabel(r.status)} ${r.pipelineName}`

  const table = useTableState({
    rows,
    searchText,
    filterPredicates: {
      pipeline: (r: LoanFileRow, v: string) => r.pipelineId === v,
      status: (r: LoanFileRow, v: string) => r.status === v,
      officer: (r: LoanFileRow, v: string) => r.loanOfficerId === v,
      stage: (r: LoanFileRow, v: string) => stageOfRow(r) === v,
    },
    initialFilters: { pipeline: ALL, status: ALL, officer: ALL, stage: ALL },
    sortValues: {
      number: (r: LoanFileRow) => r.loanNumber,
      borrower: (r: LoanFileRow) => r.borrower,
      amount: (r: LoanFileRow) => r.amount,
      closing: (r: LoanFileRow) =>
        r.expectedClosing ? Date.parse(r.expectedClosing) : Number.MAX_SAFE_INTEGER,
      step: (r: LoanFileRow) => LOAN_STEPS.indexOf(r.status as (typeof LOAN_STEPS)[number]),
    },
    initialSort: { columnId: 'step', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { filters } = table

  // The pipeline decides the numbers on top; the pipeline, search and filters decide which files each stage counts.
  const inPipeline = useMemo(
    () => (filters.pipeline === ALL ? rows : rows.filter((r) => r.pipelineId === filters.pipeline)),
    [rows, filters.pipeline],
  )
  const summary = useMemo(() => summarizeLoans(inPipeline), [inPipeline])
  const stages = useMemo(
    () =>
      stageList(
        applyTable(rows, {
          search: table.search,
          searchText,
          filters: [
            ...(filters.pipeline === ALL ? [] : [(r: LoanFileRow) => r.pipelineId === filters.pipeline]),
            ...(filters.status === ALL ? [] : [(r: LoanFileRow) => r.status === filters.status]),
            ...(filters.officer === ALL ? [] : [(r: LoanFileRow) => r.loanOfficerId === filters.officer]),
          ],
          sort: null,
          sortValues: {},
          page: 1,
          pageSize: Math.max(1, rows.length),
        }).rows,
      ),
    // searchText only reads the people, which do not change while the page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, table.search, filters.pipeline, filters.status, filters.officer],
  )
  const selected = stages.find((s) => s.id === stage) ?? stages[0]

  const choose = (id: string) => {
    setStage(id)
    table.setFilter('stage', id === ALL_STAGES ? ALL : id)
  }
  const resetAll = () => {
    table.reset()
    setStage(ALL_STAGES)
  }

  const columns: Column<LoanFileRow>[] = [
    {
      id: 'number',
      header: 'Loan file',
      sortable: true,
      cell: (r) => (
        <Link href={href(r.id)} className="flex flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{r.loanNumber}</span>
          <span className="text-muted-foreground text-xs">
            {humanize(r.purpose)} · {humanize(r.loanType)}
          </span>
        </Link>
      ),
    },
    { id: 'borrower', header: 'Borrower', sortable: true, cell: (r) => r.borrower },
    {
      id: 'lead',
      header: 'Lead',
      hideBelow: 'md',
      cell: (r) => <LeadLink leadId={r.leadId} scope={scope} />,
    },
    {
      id: 'pipeline',
      header: 'Pipeline',
      hideBelow: 'lg',
      cell: (r) => <Badge variant="outline">{shortName(r.pipelineName)}</Badge>,
    },
    {
      id: 'step',
      header: 'Status',
      sortable: true,
      cell: (r) => <StatusBadge tone={loanStatusTone(r.status)}>{statusLabel(r.status)}</StatusBadge>,
    },
    {
      id: 'amount',
      header: 'Loan amount',
      sortable: true,
      className: 'tabular-nums',
      cell: (r) => usd(r.amount),
    },
    { id: 'officer', header: 'Loan officer', hideBelow: 'md', cell: (r) => officer(r.loanOfficerId) },
    {
      id: 'closing',
      header: 'Expected closing',
      sortable: true,
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (r) =>
        r.closedAt
          ? `Closed ${formatDate(r.closedAt)}`
          : r.expectedClosing
            ? formatDate(r.expectedClosing)
            : 'Not set',
    },
    {
      id: 'conditions',
      header: 'Open conditions',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (r) => r.openConditions,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={r.loanNumber}
          actions={[{ label: 'View file', icon: EyeIcon, onSelect: () => router.push(href(r.id)) }]}
        />
      ),
    },
  ]
  const { result } = table
  const pipelineName = pipelines.find((p) => p.id === filters.pipeline)?.name

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Loan Files"
        description={`Every loan file of ${people.tenantName} by pipeline and stage. You can follow the files here; the loan team works them.`}
        crumbs={leadsCrumbs(scope, 'Loan Files')}
        badge={<Badge variant="secondary">Mortgage CRM</Badge>}
        actions={
          <ExportButton
            rows={table.filteredRows}
            filename="loan-files.csv"
            columns={[
              { header: 'Loan file', value: (r) => r.loanNumber },
              { header: 'Borrower', value: (r) => r.borrower },
              { header: 'Lead', value: (r) => (r.leadId ? scope.nameOfLead(r.leadId) : 'No Lead') },
              { header: 'Pipeline', value: (r) => r.pipelineName },
              { header: 'Status', value: (r) => statusLabel(r.status) },
              { header: 'Purpose', value: (r) => humanize(r.purpose) },
              { header: 'Loan amount', value: (r) => r.amount },
              { header: 'Loan officer', value: (r) => officer(r.loanOfficerId) },
              { header: 'Expected closing', value: (r) => r.expectedClosing },
            ]}
          />
        }
      />

      <StatGrid>
        <StatCard
          label="Active files"
          value={summary.active}
          hint="Still moving through the steps"
          icon={LandmarkIcon}
        />
        <StatCard
          label="In the pipeline"
          value={formatMoney(summary.pipelineAmount)}
          hint="Total loan amount of active files"
          icon={FileTextIcon}
        />
        <StatCard
          label="Closing in 30 days"
          value={summary.closingSoon}
          hint="Expected to close soon"
          icon={TimerResetIcon}
        />
        <StatCard
          label="Open conditions"
          value={summary.openConditions}
          hint="Waiting on a document or a review"
          icon={ListChecksIcon}
          valueClassName={summary.openConditions > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search loan files"
        searchPlaceholder="Search by file, borrower or officer"
        canReset={table.isFiltered}
        onReset={resetAll}
      >
        <FilterSelect
          label="Pipeline"
          value={filters.pipeline}
          onValueChange={(v) => table.setFilter('pipeline', v)}
          allLabel="All pipelines"
          options={pipelines.map((p) => ({ value: p.id, label: shortName(p.name) }))}
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={Object.keys(STEP_LABEL).map((s) => ({ value: s, label: STEP_LABEL[s] }))}
        />
        <FilterSelect
          label="Loan officer"
          value={filters.officer}
          onValueChange={(v) => table.setFilter('officer', v)}
          allLabel="Any officer"
          options={people.users
            .filter((u) => rows.some((r) => r.loanOfficerId === u.id))
            .map((u) => ({ value: u.id, label: fullName(u) }))}
        />
      </FilterBar>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Card>
          <CardHeader className="border-b">
            <CardTitle>
              <h2 className="font-heading text-base">Stages</h2>
            </CardTitle>
            <CardDescription>The phases of the Mortgage workflow.</CardDescription>
          </CardHeader>
          <CardContent className="p-2">
            <ul
              aria-label="Stages"
              className="relative flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
            >
              {stages.map((s) => (
                <StageButton
                  key={s.id}
                  stage={s}
                  selected={s.id === selected.id}
                  onSelect={() => choose(s.id)}
                />
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <CardTitle>
              <h2 className="font-heading text-base" aria-live="polite">
                {selected.label}
              </h2>
            </CardTitle>
            <CardDescription>
              {pipelineName ? `${shortName(pipelineName)} · ` : ''}
              {selected.files} {selected.files === 1 ? 'file' : 'files'} · {formatMoney(selected.amount)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <DataTable
              rows={result.rows}
              columns={columns}
              getRowId={(r) => r.id}
              sort={table.sort}
              onSort={table.toggleSort}
              caption="Loan files"
              empty={
                <EmptyResults
                  icon={LandmarkIcon}
                  title={rows.length === 0 ? 'No loan files yet' : 'No files here'}
                  description={
                    rows.length === 0
                      ? 'Files appear here when a lead becomes a loan.'
                      : 'No file in this stage matches the pipeline, search and filters.'
                  }
                  onReset={table.isFiltered ? resetAll : undefined}
                />
              }
            />
            <TablePagination
              page={result.page}
              pageCount={result.pageCount}
              total={result.total}
              from={result.from}
              to={result.to}
              noun="files"
              onPageChange={table.setPage}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
