'use client'

import { TargetIcon } from 'lucide-react'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatAgo, humanize } from '@/features/super-admin/platform-control/shared/format'
import { usd } from '@/features/team-admin/people/users/format'
import type { LeadsScope, PipelineLeadRow } from '@/features/team-admin/people/users/user-profile-data'

const PAGE_SIZE = 8

const STATUS_TONE: Record<string, StatusTone> = {
  NEW: 'info',
  CONTACTED: 'info',
  QUALIFIED: 'success',
  APPOINTMENT_SET: 'success',
  NURTURE: 'warning',
  CONVERTED: 'success',
  DEAD: 'neutral',
}

type Filters = { status: string }
const INITIAL_FILTERS: Filters = { status: ALL }
const filterPredicates = { status: (lead: PipelineLeadRow, value: string) => lead.status === value }

const sortValues = {
  contact: (l: PipelineLeadRow) => l.contact,
  stage: (l: PipelineLeadRow) => l.stage,
  value: (l: PipelineLeadRow) => l.value ?? 0,
  days: (l: PipelineLeadRow) => l.daysInStage,
}

/** The columns of the table; two more say who owns a lead and why it is listed, when it is not the person's own. */
const columnsFor = (
  scope: LeadsScope,
  nameOf: (userId: string | null) => string,
): Column<PipelineLeadRow>[] => {
  const extra: Column<PipelineLeadRow>[] =
    scope === 'OWNED'
      ? []
      : [
          { id: 'owner', header: 'Owner', hideBelow: 'md', cell: (l) => nameOf(l.ownerUserId) },
          {
            id: 'relation',
            header: 'Why listed',
            hideBelow: 'lg',
            className: 'text-muted-foreground',
            cell: (l) => l.relation,
          },
        ]
  return [
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      cell: (l) => <span className="font-medium">{l.contact}</span>,
    },
    ...extra,
    { id: 'stage', header: 'Stage', sortable: true, hideBelow: 'sm', cell: (l) => l.stage },
    {
      id: 'status',
      header: 'Status',
      cell: (l) => <StatusBadge tone={STATUS_TONE[l.status] ?? 'neutral'}>{humanize(l.status)}</StatusBadge>,
    },
    {
      id: 'temperature',
      header: 'Interest',
      hideBelow: '2xl',
      cell: (l) => <Badge variant="outline">{humanize(l.temperature)}</Badge>,
    },
    {
      id: 'value',
      header: 'Value',
      sortable: true,
      className: 'tabular-nums',
      cell: (l) => (l.value == null ? '—' : usd(l.value)),
    },
    { id: 'source', header: 'Source', hideBelow: '2xl', cell: (l) => l.source },
    {
      id: 'days',
      header: 'In stage',
      sortable: true,
      hideBelow: 'lg',
      className: 'whitespace-nowrap tabular-nums',
      cell: (l) => (
        <span className="flex items-center gap-2">
          {l.daysInStage} {l.daysInStage === 1 ? 'day' : 'days'}
          {l.isStuck && <StatusBadge tone="warning">Stuck</StatusBadge>}
        </span>
      ),
    },
    {
      id: 'contacted',
      header: 'Last contact',
      hideBelow: '2xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (l) => (l.lastContactedAt ? formatAgo(l.lastContactedAt) : 'Never'),
    },
  ]
}

const SCOPE_TEXT: Record<LeadsScope, string> = {
  OWNED: 'owned',
  INVOLVED: 'this person works on, as a collaborator or through a task. They own none',
  TEAM: 'of the teams this person belongs to. They own none',
  ORGANIZATION: 'of the organization. This person owns none and is on no team with leads',
}

/** Every lead the person owns in this CRM, with where it is in the pipeline and how long it has been there. */
export function UserProfileLeads({
  leads,
  crmLabel,
  scope,
  nameOf,
}: {
  leads: readonly PipelineLeadRow[]
  crmLabel: string
  scope: LeadsScope
  nameOf: (userId: string | null) => string
}) {
  const columns = useMemo(() => columnsFor(scope, nameOf), [scope, nameOf])
  const table = useTableState({
    rows: leads,
    searchText: (l) => `${l.contact} ${l.stage} ${l.source}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'value', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const statuses = useMemo(
    () => [...new Set(leads.map((l) => l.status))].map((value) => ({ value, label: humanize(value) })),
    [leads],
  )
  const counts = useMemo(() => {
    const byStatus = new Map<string, number>()
    for (const lead of leads) byStatus.set(lead.status, (byStatus.get(lead.status) ?? 0) + 1)
    return [...byStatus.entries()].sort((a, b) => b[1] - a[1])
  }, [leads])
  const { result } = table

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline leads</CardTitle>
        <CardDescription>
          {leads.length} {leads.length === 1 ? 'lead' : 'leads'} {SCOPE_TEXT[scope]} in the {crmLabel}, the
          largest first.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {counts.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Leads by status">
            {counts.map(([status, count]) => (
              <li key={status}>
                <Badge variant="secondary" className="tabular-nums">
                  {humanize(status)}: {count}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search leads"
          searchPlaceholder="Search by contact, stage or source"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Lead status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={statuses}
          />
        </FilterBar>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(l) => l.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Pipeline leads"
          empty={
            <EmptyResults
              icon={TargetIcon}
              title={leads.length === 0 ? 'No leads yet' : 'No leads match'}
              description={
                leads.length === 0
                  ? 'The CRM has no lead yet. Leads assigned to this person will be listed here.'
                  : 'Nothing matches the search and filters. Try fewer filters.'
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
      </CardContent>
    </Card>
  )
}
