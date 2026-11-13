'use client'

import {
  CheckIcon,
  CopyCheckIcon,
  EyeIcon,
  GitMergeIcon,
  ShieldAlertIcon,
  TimerIcon,
  UserCheckIcon,
  XIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatAgo, formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { flagLabel } from '@/features/team-admin/leads-crm/leads/leads-ui'

import type { DuplicateMatch, LeadRecord, QualityFlag } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { useAppDispatch } from '@/redux/hooks'
import { duplicateResolved, flagResolved } from '@/redux/team-admin/leads-slice'

const PAGE_SIZE = 8

function useOwnerName(scope: TenantLeads) {
  return (id: string | null) => {
    const user = scope.people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Unassigned'
  }
}

/** Leads that have waited too long in a stage, longest first: the worklist for what is stuck and for how long. */
export function StuckWorklist({
  scope,
  onOpen,
  onAssign,
}: {
  scope: TenantLeads
  onOpen: (lead: LeadRecord) => void
  onAssign: (lead: LeadRecord) => void
}) {
  const ownerName = useOwnerName(scope)
  const stuck = useMemo(
    () => scope.leads.filter((l) => l.isStuck && l.status !== 'CONVERTED' && l.status !== 'DEAD'),
    [scope.leads],
  )
  const table = useTableState({
    rows: stuck,
    searchText: (l) =>
      `${l.contactName} ${scope.stages.stageName(l.stageId)} ${ownerName(l.primaryAgentUserId)}`,
    filterPredicates: {},
    initialFilters: {},
    sortValues: {
      name: (l: LeadRecord) => l.contactName,
      days: (l: LeadRecord) => l.daysInStage,
    },
    initialSort: { columnId: 'days', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const columns: Column<LeadRecord>[] = [
    {
      id: 'name',
      header: 'Lead',
      sortable: true,
      cell: (l) => (
        <Link
          href={leadHref(scope.people.crm, l.id)}
          className="text-primary text-left font-medium underline-offset-4 hover:underline"
        >
          {l.contactName}
        </Link>
      ),
    },
    { id: 'stage', header: 'Stuck in', cell: (l) => scope.stages.stageName(l.stageId) },
    {
      id: 'days',
      header: 'For',
      sortable: true,
      className: 'whitespace-nowrap tabular-nums',
      cell: (l) => <StatusBadge tone="warning">{l.daysInStage} days</StatusBadge>,
    },
    { id: 'owner', header: 'Primary agent', hideBelow: 'md', cell: (l) => ownerName(l.primaryAgentUserId) },
    {
      id: 'follow',
      header: 'Next follow-up',
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (l) => (l.nextFollowUpAt ? formatDate(l.nextFollowUpAt) : 'None planned'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (l) => {
        const actions: RowAction[] = [{ label: 'Open lead', icon: EyeIcon, onSelect: () => onOpen(l) }]
        if (scope.people.can('lead:assign'))
          actions.push({ label: 'Reassign', icon: UserCheckIcon, onSelect: () => onAssign(l) })
        return <RowActionsMenu label={l.contactName} actions={actions} />
      },
    },
  ]
  const { result } = table
  return (
    <Card>
      <CardHeader>
        <CardTitle>Stuck leads</CardTitle>
        <CardDescription>
          Leads that have been in one stage longer than it allows. {stuck.length}{' '}
          {stuck.length === 1 ? 'lead' : 'leads'}, longest first.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search stuck leads"
          searchPlaceholder="Search by lead, stage or agent"
          canReset={table.isFiltered}
          onReset={table.reset}
        />
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(l) => l.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Stuck leads"
          empty={
            <EmptyResults
              icon={TimerIcon}
              title={stuck.length === 0 ? 'Nothing is stuck' : 'No stuck leads match'}
              description={
                stuck.length === 0
                  ? 'Every lead is moving through its pipeline.'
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
          noun="leads"
          onPageChange={table.setPage}
        />
      </CardContent>
    </Card>
  )
}

const DUP_TONE = { PENDING_REVIEW: 'warning', MERGED: 'success', DISMISSED: 'neutral' } as const
const DUP_LABEL = { PENDING_REVIEW: 'To review', MERGED: 'Merged', DISMISSED: 'Not a duplicate' } as const

/** Suspected duplicates found by matching phone and email: merge into the lead to keep, or say they are different people. */
export function DuplicatesList({ scope }: { scope: TenantLeads }) {
  const dispatch = useAppDispatch()
  const canResolve = scope.people.can('lead:update')
  const [pending, setPending] = useState<{ match: DuplicateMatch; keep: string } | null>(null)
  const nameOf = scope.nameOfLead
  const rows = useMemo(
    () =>
      [...scope.duplicates].sort(
        (a, b) =>
          Number(a.status !== 'PENDING_REVIEW') - Number(b.status !== 'PENDING_REVIEW') ||
          Date.parse(b.detectedAt) - Date.parse(a.detectedAt),
      ),
    [scope.duplicates],
  )
  const table = useTableState({
    rows,
    searchText: (d) => `${nameOf(d.leadId)} ${nameOf(d.matchedLeadId)} ${d.matchType}`,
    filterPredicates: { status: (d: DuplicateMatch, v: string) => d.status === v },
    initialFilters: { status: ALL },
    sortValues: {
      confidence: (d: DuplicateMatch) => d.confidence,
      detected: (d: DuplicateMatch) => Date.parse(d.detectedAt),
    },
    initialSort: null,
    pageSize: PAGE_SIZE,
  })
  const columns: Column<DuplicateMatch>[] = [
    {
      id: 'pair',
      header: 'Leads',
      cell: (d) => (
        <span className="font-medium">
          {nameOf(d.leadId)} <span className="text-muted-foreground font-normal">and</span>{' '}
          {nameOf(d.matchedLeadId)}
        </span>
      ),
    },
    {
      id: 'type',
      header: 'Matched on',
      hideBelow: 'sm',
      cell: (d) => humanize(d.matchType).replace('And', 'and'),
    },
    {
      id: 'confidence',
      header: 'Confidence',
      sortable: true,
      className: 'tabular-nums',
      cell: (d) => `${Math.round(d.confidence * 100)}%`,
    },
    {
      id: 'detected',
      header: 'Found',
      sortable: true,
      hideBelow: 'md',
      className: 'text-muted-foreground',
      cell: (d) => formatAgo(d.detectedAt),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (d) => <StatusBadge tone={DUP_TONE[d.status]}>{DUP_LABEL[d.status]}</StatusBadge>,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (d) => {
        if (!canResolve || d.status !== 'PENDING_REVIEW')
          return <span className="text-muted-foreground text-xs">None</span>
        const actions: RowAction[] = [
          {
            label: `Keep ${nameOf(d.matchedLeadId)}, merge ${nameOf(d.leadId)}`,
            icon: GitMergeIcon,
            onSelect: () => setPending({ match: d, keep: d.matchedLeadId }),
          },
          {
            label: `Keep ${nameOf(d.leadId)}, merge ${nameOf(d.matchedLeadId)}`,
            icon: GitMergeIcon,
            onSelect: () => setPending({ match: d, keep: d.leadId }),
          },
          {
            label: 'Not a duplicate',
            icon: XIcon,
            separated: true,
            onSelect: () => {
              dispatch(duplicateResolved({ id: d.id, resolution: 'DISMISS', byUserId: scope.people.actorId }))
              notify.success(
                'Marked as different people',
                `${nameOf(d.leadId)} and ${nameOf(d.matchedLeadId)} stay separate.`,
              )
            },
          },
        ]
        return (
          <RowActionsMenu label={`${nameOf(d.leadId)} and ${nameOf(d.matchedLeadId)}`} actions={actions} />
        )
      },
    },
  ]
  const { result } = table
  const toReview = scope.duplicates.filter((d) => d.status === 'PENDING_REVIEW').length
  return (
    <Card>
      <CardHeader>
        <CardTitle>Duplicate leads</CardTitle>
        <CardDescription>
          Leads that share a phone number or email. {toReview} to review. Merging keeps one lead and folds the
          other into it.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search duplicates"
          searchPlaceholder="Search by lead"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Duplicate status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={Object.entries(DUP_LABEL).map(([value, label]) => ({ value, label }))}
          />
        </FilterBar>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(d) => d.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Duplicate leads"
          empty={
            <EmptyResults
              icon={CopyCheckIcon}
              title={rows.length === 0 ? 'No duplicates found' : 'No duplicates match'}
              description={
                rows.length === 0
                  ? 'Leads with the same phone or email will be listed here.'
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
          noun="matches"
          onPageChange={table.setPage}
        />
      </CardContent>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Merge these leads?"
        description={
          pending && (
            <>
              {nameOf(
                pending.keep === pending.match.leadId ? pending.match.matchedLeadId : pending.match.leadId,
              )}{' '}
              is folded into {nameOf(pending.keep)}, which keeps its tags and gains the other’s. The merged
              lead leaves your lists. Sample data: nothing is saved beyond this tab.
            </>
          )
        }
        confirmLabel="Merge"
        onConfirm={() => {
          if (!pending) return
          dispatch(
            duplicateResolved({
              id: pending.match.id,
              resolution: 'MERGE',
              survivingLeadId: pending.keep,
              byUserId: scope.people.actorId,
            }),
          )
          notify.success('Leads merged', `Kept ${nameOf(pending.keep)} in this session only.`)
        }}
      />
    </Card>
  )
}

/** Leads with something wrong in their contact details: missing or invalid phone or email, bounced mail, do-not-call. */
export function DataQualityList({ scope }: { scope: TenantLeads }) {
  const dispatch = useAppDispatch()
  const canResolve = scope.people.can('lead:update')
  const lead = (id: string) => scope.leads.find((l) => l.id === id)
  const rows = useMemo(
    () =>
      [...scope.flags].sort(
        (a, b) =>
          Number(a.status !== 'OPEN') - Number(b.status !== 'OPEN') ||
          Date.parse(b.detectedAt) - Date.parse(a.detectedAt),
      ),
    [scope.flags],
  )
  const table = useTableState({
    rows,
    searchText: (f) => `${lead(f.leadId)?.contactName ?? ''} ${flagLabel(f.flagType)}`,
    filterPredicates: { status: (f: QualityFlag, v: string) => f.status === v },
    initialFilters: { status: ALL },
    sortValues: { detected: (f: QualityFlag) => Date.parse(f.detectedAt) },
    initialSort: null,
    pageSize: PAGE_SIZE,
  })
  const columns: Column<QualityFlag>[] = [
    {
      id: 'lead',
      header: 'Lead',
      cell: (f) => {
        const l = lead(f.leadId)
        return l ? (
          <Link
            href={leadHref(scope.people.crm, l.id)}
            className="text-primary text-left font-medium underline-offset-4 hover:underline"
          >
            {l.contactName}
          </Link>
        ) : (
          f.leadId
        )
      },
    },
    { id: 'issue', header: 'Problem', cell: (f) => flagLabel(f.flagType) },
    {
      id: 'detected',
      header: 'Found',
      sortable: true,
      hideBelow: 'sm',
      className: 'text-muted-foreground',
      cell: (f) => formatAgo(f.detectedAt),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (f) => (
        <StatusBadge tone={f.status === 'OPEN' ? 'warning' : 'success'}>
          {f.status === 'OPEN' ? 'Open' : 'Resolved'}
        </StatusBadge>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-24 text-center',
      cell: (f) =>
        canResolve && f.status === 'OPEN' ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              dispatch(flagResolved(f.id))
              notify.success(
                'Marked as fixed',
                `${flagLabel(f.flagType)} on ${lead(f.leadId)?.contactName ?? 'the lead'}.`,
              )
            }}
          >
            <CheckIcon data-icon="inline-start" aria-hidden />
            Resolve
          </Button>
        ) : (
          <span className="text-muted-foreground text-xs">None</span>
        ),
    },
  ]
  const { result } = table
  const open = scope.flags.filter((f) => f.status === 'OPEN').length
  return (
    <Card>
      <CardHeader>
        <CardTitle>Data quality</CardTitle>
        <CardDescription>
          Problems with contact details that stop a lead being reached. {open} open.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search data problems"
          searchPlaceholder="Search by lead or problem"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Problem status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={[
              { value: 'OPEN', label: 'Open' },
              { value: 'RESOLVED', label: 'Resolved' },
            ]}
          />
        </FilterBar>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(f) => f.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Data quality problems"
          empty={
            <EmptyResults
              icon={ShieldAlertIcon}
              title={rows.length === 0 ? 'No data problems' : 'No problems match'}
              description={
                rows.length === 0
                  ? 'Every lead has contact details that work.'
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
          noun="problems"
          onPageChange={table.setPage}
        />
      </CardContent>
    </Card>
  )
}
