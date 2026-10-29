'use client'

import {
  CheckCheckIcon,
  ClipboardListIcon,
  EyeIcon,
  FlagIcon,
  LockIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  TriangleAlertIcon,
  UserCheckIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  UNASSIGNED,
  canEscalate,
  canReview,
  reviewers,
  riskTrend,
  summarizeRisk,
} from '@/features/super-admin/commercial/credit-risk/credit-risk'
import { ColumnsCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge } from '@/features/super-admin/commercial/shared/status'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import { REVIEW_STATUSES, RISK_CATEGORIES, RISK_LEVELS, type RiskRecord } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  riskAssigned,
  riskEscalated,
  riskNoteAdded,
  riskReopened,
  riskReviewed,
  selectRiskRecords,
} from '@/redux/commercial/commercial-slice'

const PAGE_SIZE = 8

type Filters = { level: string; review: string; category: string; reviewer: string }
const INITIAL_FILTERS: Filters = { level: ALL, review: ALL, category: ALL, reviewer: ALL }

const searchText = (r: RiskRecord) =>
  `${r.id} ${tenantName(r.tenantId)} ${humanize(r.category)} ${r.subject} ${r.indicators.join(' ')}`

const LEVEL_RANK = { HIGH: 3, MEDIUM: 2, LOW: 1 } as const

const sortValues = {
  id: (r: RiskRecord) => r.id,
  tenant: (r: RiskRecord) => tenantName(r.tenantId),
  category: (r: RiskRecord) => r.category,
  level: (r: RiskRecord) => LEVEL_RANK[r.level] * 1000 + r.score,
  detected: (r: RiskRecord) => r.detectedAt,
  review: (r: RiskRecord) => r.reviewStatus,
  updated: (r: RiskRecord) => r.updatedAt,
}

const filterPredicates = {
  level: (r: RiskRecord, value: string) => r.level === value,
  review: (r: RiskRecord, value: string) => r.reviewStatus === value,
  category: (r: RiskRecord, value: string) => r.category === value,
  reviewer: (r: RiskRecord, value: string) =>
    value === UNASSIGNED ? r.reviewerUserId === null : r.reviewerUserId === value,
}

/**
 * Credit-risk monitoring of one CRM product, as the features PDF describes it (1.5 "Advance Credit & Risk
 * Management"): advance credit used against its limit, alerts at 80, 95 and 100 percent, and an automatic
 * lock of outgoing SMS and calls at 100 percent. Scores are simulated: no scoring model, credit bureau or risk
 * engine is connected, and nothing here locks a real account.
 */
export function CreditRiskPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const records = useAppSelector((state) => selectRiskRecords(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reviewerChoice, setReviewerChoice] = useState<string>(UNASSIGNED)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [toEscalate, setToEscalate] = useState<RiskRecord | null>(null)
  const [toReview, setToReview] = useState<RiskRecord | null>(null)

  const summary = useMemo(() => summarizeRisk(records), [records])
  const trend = useMemo(() => riskTrend(records), [records])
  const table = useTableState({
    rows: records,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'level', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = records.find((r) => r.id === selectedId) ?? null
  const crmLabel = crmOption(crm).label

  const open = (record: RiskRecord) => {
    setSelectedId(record.id)
    setReviewerChoice(record.reviewerUserId ?? UNASSIGNED)
    setNote('')
    setNoteError(null)
  }
  const stamp = () => ({ at: new Date().toISOString(), actorUserId: actingUserId })

  const assign = (record: RiskRecord) => {
    if (reviewerChoice === UNASSIGNED) {
      notify.error('Choose a reviewer', 'Pick who should review this record first.')
      return
    }
    dispatch(riskAssigned({ crm, id: record.id, reviewerUserId: reviewerChoice, ...stamp() }))
    notify.success('Reviewer assigned', `${userName(reviewerChoice)} was assigned in this session only.`)
  }
  const addNote = (record: RiskRecord) => {
    if (!note.trim()) {
      setNoteError('Write a note first')
      return
    }
    dispatch(riskNoteAdded({ crm, id: record.id, note: note.trim(), ...stamp() }))
    setNote('')
    setNoteError(null)
    notify.success('Note added', 'The note was added in this session only.')
  }

  const columns: Column<RiskRecord>[] = [
    {
      id: 'id',
      header: 'Record',
      sortable: true,
      cell: (r) => (
        <button
          type="button"
          className="text-primary font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => open(r)}
        >
          {r.id}
        </button>
      ),
    },
    { id: 'tenant', header: 'Tenant', sortable: true, cell: (r) => tenantName(r.tenantId) },
    {
      id: 'category',
      header: 'Category',
      sortable: true,
      hideBelow: 'md',
      cell: (r) => humanize(r.category),
    },
    {
      id: 'level',
      header: 'Risk (simulated)',
      sortable: true,
      cell: (r) => (
        <span className="flex items-center gap-2">
          <CommercialStatusBadge domain="risk" value={r.level} />
          <span className="text-muted-foreground text-xs tabular-nums">{r.score}</span>
        </span>
      ),
    },
    {
      id: 'subject',
      header: 'Subject',
      hideBelow: '2xl',
      className: 'whitespace-normal',
      cell: (r) => r.subject,
    },
    {
      id: 'detected',
      header: 'Detected',
      sortable: true,
      hideBelow: 'lg',
      cell: (r) => formatDateTime(r.detectedAt),
    },
    {
      id: 'review',
      header: 'Review',
      sortable: true,
      cell: (r) => <CommercialStatusBadge domain="review" value={r.reviewStatus} />,
    },
    {
      id: 'reviewer',
      header: 'Reviewer',
      hideBelow: 'xl',
      cell: (r) => (r.reviewerUserId ? userName(r.reviewerUserId) : 'Unassigned'),
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      hideBelow: '2xl',
      cell: (r) => formatDateTime(r.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => {
        const actions: RowAction[] = [{ label: 'View details', icon: EyeIcon, onSelect: () => open(r) }]
        if (canEscalate(r))
          actions.push({
            label: 'Escalate',
            icon: FlagIcon,
            separated: true,
            onSelect: () => setToEscalate(r),
          })
        if (canReview(r))
          actions.push({ label: 'Mark as reviewed', icon: CheckCheckIcon, onSelect: () => setToReview(r) })
        return <RowActionsMenu label={r.id} actions={actions} />
      },
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Advanced Credit Risk"
        description={`Credit-risk records of ${crmLabel} customers: advance credit used against its limit, overdue balances and failed payments. Scores are simulated and no risk engine is connected.`}
        crumbs={commercialCrumbs(crm, 'Advanced Credit Risk')}
        badge={<CrmBadge crm={crm} />}
      />

      <StatGrid>
        <StatCard label="Risk records" value={summary.total} hint="In all" icon={ClipboardListIcon} />
        <StatCard label="High risk" value={summary.high} hint="Simulated level" icon={ShieldAlertIcon} />
        <StatCard
          label="Medium risk"
          value={summary.medium}
          hint="Simulated level"
          icon={TriangleAlertIcon}
        />
        <StatCard label="Low risk" value={summary.low} hint="Simulated level" icon={UserCheckIcon} />
        <StatCard
          label="Pending reviews"
          value={summary.pendingReviews}
          hint="Open or in review"
          icon={ClipboardListIcon}
        />
        <StatCard
          label="Escalated"
          value={summary.escalated}
          hint={`${summary.autoLocked} auto-locked outgoing SMS and calls`}
          icon={FlagIcon}
        />
      </StatGrid>

      <Alert>
        <LockIcon aria-hidden />
        <AlertTitle>Simulated risk, no real lock</AlertTitle>
        <AlertDescription>
          Alerts follow the 80, 95 and 100 percent levels of a tenant’s advance credit limit. At 100 percent
          the platform locks outgoing SMS and calls on its own; this page only shows that, and it never locks
          or unlocks a real account. Risk scores are made up.
        </AlertDescription>
      </Alert>

      <ColumnsCard
        title="Risk trend"
        description="Records detected each month, by simulated risk level."
        data={trend}
        isMoney={false}
        series={[
          { key: 'high', label: 'High', color: 'var(--destructive)' },
          { key: 'medium', label: 'Medium', color: 'var(--warning)' },
          { key: 'low', label: 'Low', color: 'var(--success)' },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Risk records</CardTitle>
          <CardDescription>
            Open a record to assign a reviewer, add a note, escalate it or mark it as reviewed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search risk records"
            searchPlaceholder="Search by tenant, category or indicator"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Risk level"
              value={table.filters.level}
              onValueChange={(v) => table.setFilter('level', v)}
              allLabel="All levels"
              options={RISK_LEVELS.map((l) => ({ value: l, label: humanize(l) }))}
            />
            <FilterSelect
              label="Review status"
              value={table.filters.review}
              onValueChange={(v) => table.setFilter('review', v)}
              allLabel="All review statuses"
              options={REVIEW_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
            />
            <FilterSelect
              label="Risk category"
              value={table.filters.category}
              onValueChange={(v) => table.setFilter('category', v)}
              allLabel="All categories"
              options={RISK_CATEGORIES.map((c) => ({ value: c, label: humanize(c) }))}
            />
            <FilterSelect
              label="Reviewer"
              value={table.filters.reviewer}
              onValueChange={(v) => table.setFilter('reviewer', v)}
              allLabel="Any reviewer"
              options={[
                { value: UNASSIGNED, label: 'Unassigned' },
                ...reviewers.map((u) => ({ value: u.id, label: u.name })),
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(r) => r.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Credit-risk records of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={ShieldAlertIcon}
                title="No risk records match"
                description="Nothing matches the search and filters. Try fewer filters."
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
            noun="records"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(o) => !o && setSelectedId(null)}
        title={
          selected && (
            <>
              <span className="font-mono text-sm">{selected.id}</span>
              <CommercialStatusBadge domain="risk" value={selected.level} />
              <CommercialStatusBadge domain="review" value={selected.reviewStatus} />
            </>
          )
        }
        description={
          selected
            ? `${humanize(selected.category)} for ${tenantName(selected.tenantId)}. The score is simulated.`
            : ''
        }
        footer={
          selected && (
            <>
              {canEscalate(selected) && (
                <Button variant="outline" onClick={() => setToEscalate(selected)}>
                  <FlagIcon data-icon="inline-start" aria-hidden />
                  Escalate
                </Button>
              )}
              {canReview(selected) && (
                <Button onClick={() => setToReview(selected)}>
                  <CheckCheckIcon data-icon="inline-start" aria-hidden />
                  Mark as reviewed
                </Button>
              )}
              {selected.reviewStatus === 'REVIEWED' && (
                <Button
                  variant="outline"
                  onClick={() => {
                    dispatch(riskReopened({ crm, id: selected.id, ...stamp() }))
                    notify.success('Record reopened', 'The record was reopened in this session only.')
                  }}
                >
                  <RotateCcwIcon data-icon="inline-start" aria-hidden />
                  Reopen
                </Button>
              )}
            </>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Tenant', value: tenantName(selected.tenantId) },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Subject', value: selected.subject },
                { label: 'Simulated score', value: `${selected.score} of 100` },
                {
                  label: 'Advance credit used',
                  value:
                    selected.category === 'CREDIT_LIMIT' || selected.category === 'AUTO_LOCK'
                      ? `${selected.usedPercent}% of the limit`
                      : 'Not a credit-limit record',
                },
                { label: 'Automatic action', value: selected.autoAction },
                { label: 'Detected', value: formatDateTime(selected.detectedAt) },
                {
                  label: 'Reviewer',
                  value: selected.reviewerUserId ? userName(selected.reviewerUserId) : 'Unassigned',
                },
              ]}
            />
            <DetailsSection title="Indicators">
              <ul className="list-disc pl-5 text-sm">
                {selected.indicators.map((indicator) => (
                  <li key={indicator}>{indicator}</li>
                ))}
              </ul>
            </DetailsSection>
            <DetailsSection title="Assign a reviewer">
              <div className="flex flex-wrap items-center gap-2">
                <FilterSelect
                  label="Reviewer for this record"
                  value={reviewerChoice}
                  onValueChange={setReviewerChoice}
                  options={[
                    { value: UNASSIGNED, label: 'Choose a reviewer' },
                    ...reviewers.map((u) => ({ value: u.id, label: u.name })),
                  ]}
                />
                <Button variant="outline" onClick={() => assign(selected)}>
                  Assign
                </Button>
              </div>
            </DetailsSection>
            <DetailsSection title="Add a review note">
              <Textarea
                aria-label="Review note"
                value={note}
                rows={2}
                aria-invalid={noteError !== null}
                onChange={(event) => {
                  setNote(event.target.value)
                  setNoteError(null)
                }}
              />
              {noteError && (
                <p role="alert" className="text-destructive text-sm">
                  {noteError}
                </p>
              )}
              <Button variant="outline" className="w-fit" onClick={() => addNote(selected)}>
                Add note
              </Button>
            </DetailsSection>
            <DetailsSection title="History">
              <ul className="flex flex-col divide-y text-sm">
                {[...selected.history]
                  .sort((a, b) => b.at.localeCompare(a.at))
                  .map((event) => (
                    <li key={event.id} className="flex flex-col gap-0.5 py-2">
                      <span>
                        {humanize(event.type)} ·{' '}
                        <span className="text-muted-foreground">
                          {formatDateTime(event.at)}
                          {event.actorUserId ? `, ${userName(event.actorUserId)}` : ''}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">{event.note}</span>
                    </li>
                  ))}
              </ul>
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <ConfirmDialog
        open={toEscalate !== null}
        onOpenChange={(o) => !o && setToEscalate(null)}
        title="Escalate this record?"
        description={
          <>
            {toEscalate?.id} will be marked as escalated for follow-up. This only changes the record in this
            browser tab: nobody is notified and no account is locked.
          </>
        }
        confirmLabel="Escalate"
        onConfirm={() => {
          if (!toEscalate) return
          dispatch(
            riskEscalated({
              crm,
              id: toEscalate.id,
              note: 'Escalated by the Super Admin (simulation).',
              ...stamp(),
            }),
          )
          notify.success('Record escalated', `${toEscalate.id} was escalated in this session only.`)
        }}
      />

      <ConfirmDialog
        open={toReview !== null}
        onOpenChange={(o) => !o && setToReview(null)}
        title="Mark this record as reviewed?"
        description={
          <>
            {toReview?.id} will be marked as reviewed by{' '}
            {toReview?.reviewerUserId ? userName(toReview.reviewerUserId) : 'its reviewer'}. You can reopen it
            later. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Mark as reviewed"
        onConfirm={() => {
          if (!toReview) return
          dispatch(riskReviewed({ crm, id: toReview.id, note: 'Marked as reviewed.', ...stamp() }))
          notify.success('Record reviewed', `${toReview.id} was marked as reviewed in this session only.`)
        }}
      />
    </div>
  )
}
