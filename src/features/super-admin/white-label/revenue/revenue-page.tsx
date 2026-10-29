'use client'

import {
  BadgeDollarSignIcon,
  CheckCheckIcon,
  CircleDollarSignIcon,
  ClockIcon,
  EyeIcon,
  HandCoinsIcon,
  PercentIcon,
  WalletIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { type Column, DataTable } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { BreakdownCard, ColumnsCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { DATE_RANGE_OPTIONS, inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney, monthLabel } from '@/features/super-admin/commercial/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  monthlyRevenue,
  recordsOf,
  revenueByPartner,
  summarizeRevenue,
} from '@/features/super-admin/white-label/revenue/revenue'
import { whiteLabelCrumbs } from '@/features/super-admin/white-label/shared/crumbs'
import {
  PayoutStatusBadge,
  SOURCE_LABEL,
  payoutOptions,
  sourceOptions,
} from '@/features/super-admin/white-label/shared/labels'
import { partnerName, planName } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import type { RevenueRecord } from '@/mocks/white-label/types'
import { REVENUE_MONTHS } from '@/mocks/white-label/revenue'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  revenueSettled,
  selectPartnerPlans,
  selectPartners,
  selectRevenue,
  selectSubTenants,
} from '@/redux/white-label/white-label-slice'

const PAGE_SIZE = 8

type Filters = { partner: string; payout: string; source: string; period: string }
const INITIAL_FILTERS: Filters = { partner: ALL, payout: ALL, source: ALL, period: ALL }

const filterPredicates = {
  partner: (r: RevenueRecord, value: string) => r.partnerId === value,
  payout: (r: RevenueRecord, value: string) => r.payoutStatus === value,
  source: (r: RevenueRecord, value: string) => r.source === value,
  period: (r: RevenueRecord, value: string) => r.billingPeriod === value,
}

const PERIOD_OPTIONS = REVENUE_MONTHS.map((month) => ({ value: month, label: monthLabel(month) }))

/**
 * The revenue share and commission of one CRM's white-label ecosystem. Each payment a sub-tenant made is split
 * between the platform (its application fee, deducted at transaction time) and the partner. The cards, charts and
 * partner summary follow the filters. Records of the other CRM are kept apart. Nothing here moves money: marking
 * a record settled only changes this browser tab.
 */
export function RevenueSharePage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const revenue = useAppSelector((state) => selectRevenue(state, crm))
  const partners = useAppSelector((state) => selectPartners(state, crm))
  const subTenants = useAppSelector((state) => selectSubTenants(state, crm))
  const plans = useAppSelector((state) => selectPartnerPlans(state, crm))
  const [dateRange, setDateRange] = useState<string>(ALL)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toSettle, setToSettle] = useState<RevenueRecord | null>(null)

  const crmLabel = crmOption(crm).label
  const subName = (id: string) => subTenants.find((s) => s.id === id)?.name ?? id
  const inRange = useMemo(
    () => revenue.filter((r) => inDateRange(r.occurredAt, dateRange)),
    [revenue, dateRange],
  )
  const searchText = (r: RevenueRecord) =>
    `${r.id} ${partnerName(partners, r.partnerId)} ${subName(r.subTenantId)} ${SOURCE_LABEL[r.source]} ${r.description}`
  const sortValues = useMemo(
    () => ({
      id: (r: RevenueRecord) => r.id,
      partner: (r: RevenueRecord) => partnerName(partners, r.partnerId),
      subTenant: (r: RevenueRecord) => subTenants.find((s) => s.id === r.subTenantId)?.name ?? '',
      source: (r: RevenueRecord) => r.source,
      gross: (r: RevenueRecord) => r.grossAmount,
      share: (r: RevenueRecord) => r.platformSharePercent,
      partnerAmount: (r: RevenueRecord) => r.partnerAmount,
      platformAmount: (r: RevenueRecord) => r.platformAmount,
      payout: (r: RevenueRecord) => r.payoutStatus,
      date: (r: RevenueRecord) => r.occurredAt,
    }),
    [partners, subTenants],
  )
  const table = useTableState({
    rows: inRange,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'date', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const rows = table.filteredRows
  const summary = useMemo(() => summarizeRevenue(rows), [rows])
  const months = useMemo(() => monthlyRevenue(rows), [rows])
  const byPartner = useMemo(() => revenueByPartner(rows, partners), [rows, partners])
  const filtered = table.isFiltered || dateRange !== ALL
  const resetAll = () => {
    table.reset()
    setDateRange(ALL)
  }
  const partnerOptions = partners.map((p) => ({ value: p.id, label: p.name }))
  const selected = revenue.find((r) => r.id === selectedId) ?? null
  const partnerRows = partners
    .map((p) => ({ partner: p, summary: summarizeRevenue(recordsOf(rows, p.id)) }))
    .filter((x) => x.summary.records > 0)

  const settle = (record: RevenueRecord) => {
    dispatch(revenueSettled({ crm, id: record.id, at: new Date().toISOString() }))
    notify.success(
      'Marked as settled',
      `${record.id} was marked as settled in this session only. No money moved.`,
    )
  }

  const menuFor = (record: RevenueRecord): RowAction[] => {
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(record.id) },
    ]
    if (record.payoutStatus !== 'SETTLED') {
      actions.push({
        label: 'Mark as settled',
        icon: CheckCheckIcon,
        separated: true,
        onSelect: () => setToSettle(record),
      })
    }
    return actions
  }

  const columns: Column<RevenueRecord>[] = [
    {
      id: 'id',
      header: 'Record',
      sortable: true,
      cell: (r) => (
        <button
          type="button"
          className="text-primary text-left font-mono text-xs underline-offset-4 hover:underline"
          onClick={() => setSelectedId(r.id)}
        >
          {r.id}
        </button>
      ),
    },
    {
      id: 'partner',
      header: 'Partner',
      sortable: true,
      className: 'whitespace-normal',
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          <span>{partnerName(partners, r.partnerId)}</span>
          <span className="text-muted-foreground text-xs">{subName(r.subTenantId)}</span>
        </div>
      ),
    },
    {
      id: 'source',
      header: 'Source',
      sortable: true,
      hideBelow: 'md',
      cell: (r) => SOURCE_LABEL[r.source],
    },
    {
      id: 'gross',
      header: 'Gross',
      sortable: true,
      className: 'tabular-nums',
      cell: (r) => formatMoney(r.grossAmount),
    },
    {
      id: 'share',
      header: 'Platform share',
      sortable: true,
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (r) => `${r.platformSharePercent}%`,
    },
    {
      id: 'partnerAmount',
      header: 'Partner share',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => formatMoney(r.partnerAmount),
    },
    {
      id: 'platformAmount',
      header: 'Platform commission',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => formatMoney(r.platformAmount),
    },
    {
      id: 'payout',
      header: 'Payout',
      sortable: true,
      cell: (r) => <PayoutStatusBadge status={r.payoutStatus} />,
    },
    {
      id: 'date',
      header: 'Date',
      sortable: true,
      hideBelow: 'sm',
      cell: (r) => formatDateTime(r.occurredAt).split(',').slice(0, 2).join(','),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => <RowActionsMenu label={r.id} actions={menuFor(r)} />,
    },
  ]

  const exportColumns = [
    { header: 'Record', value: (r: RevenueRecord) => r.id },
    { header: 'Partner', value: (r: RevenueRecord) => partnerName(partners, r.partnerId) },
    { header: 'Sub-tenant', value: (r: RevenueRecord) => subName(r.subTenantId) },
    { header: 'Source', value: (r: RevenueRecord) => SOURCE_LABEL[r.source] },
    { header: 'Billing period', value: (r: RevenueRecord) => r.billingPeriod },
    { header: 'Gross', value: (r: RevenueRecord) => r.grossAmount },
    { header: 'Platform share %', value: (r: RevenueRecord) => r.platformSharePercent },
    { header: 'Partner share', value: (r: RevenueRecord) => r.partnerAmount },
    { header: 'Platform commission', value: (r: RevenueRecord) => r.platformAmount },
    { header: 'Payout', value: (r: RevenueRecord) => r.payoutStatus },
    { header: 'Date', value: (r: RevenueRecord) => r.occurredAt },
  ]

  const selectedSub = selected ? subTenants.find((s) => s.id === selected.subTenantId) : undefined

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Revenue Share and Commission"
        description={`What the sub-tenants of the ${crmLabel}'s white-label partners paid, and how each payment is split between the platform and the partner. Records of the other CRM are kept apart. Nothing here moves real money.`}
        crumbs={whiteLabelCrumbs(crm, 'Revenue Share and Commission')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <>
            <FilterSelect
              label="Date range"
              value={dateRange}
              onValueChange={setDateRange}
              allLabel="All time"
              options={DATE_RANGE_OPTIONS}
            />
            <ExportButton rows={rows} columns={exportColumns} filename={`revenue-share-${crm}.csv`} />
          </>
        }
      />

      <StatGrid>
        <StatCard
          label="Total revenue"
          value={formatMoney(summary.total)}
          hint={`Gross, ${summary.records} payments`}
          icon={CircleDollarSignIcon}
        />
        <StatCard
          label="Partner revenue share"
          value={formatMoney(summary.partnerShare)}
          hint="The partners’ part of the gross"
          icon={HandCoinsIcon}
        />
        <StatCard
          label="Platform revenue"
          value={formatMoney(summary.platformRevenue)}
          hint="Platform fees collected (settled)"
          icon={BadgeDollarSignIcon}
        />
        <StatCard
          label="Total commission"
          value={formatMoney(summary.commission)}
          hint="Platform fee on every payment"
          icon={PercentIcon}
        />
        <StatCard
          label="Pending payouts"
          value={formatMoney(summary.pending)}
          hint={`Partner share held, ${summary.pendingCount} ${summary.pendingCount === 1 ? 'payment' : 'payments'}`}
          icon={ClockIcon}
        />
        <StatCard
          label="Paid payouts"
          value={formatMoney(summary.paid)}
          hint={`Partner share settled; ${formatMoney(summary.failed)} failed (${summary.failedCount})`}
          icon={WalletIcon}
        />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <ColumnsCard
          title="Revenue by month"
          description="Each month's gross split into the partners' share and the platform's share."
          data={months}
          series={[
            { key: 'partner', label: 'Partner share', color: 'var(--chart-3)' },
            { key: 'platform', label: 'Platform share', color: 'var(--chart-4)' },
          ]}
        />
        <BreakdownCard
          title="Revenue by partner"
          description="Gross revenue of each partner's sub-tenants."
          items={byPartner}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Partner summaries</CardTitle>
          <CardDescription>The same figures for each partner. They follow the filters below.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableCaption className="sr-only">Revenue by partner of the {crmLabel}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Partner</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Partner share</TableHead>
                <TableHead className="text-right">Platform commission</TableHead>
                <TableHead className="text-right">Held</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {partnerRows.map(({ partner, summary: s }) => (
                <TableRow key={partner.id}>
                  <TableCell>
                    {partner.name}{' '}
                    <span className="text-muted-foreground text-xs">at {partner.platformSharePercent}%</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(s.total)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(s.partnerShare)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(s.commission)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(s.pending)}</TableCell>
                </TableRow>
              ))}
              {partnerRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground text-center">
                    No partner has a record that matches.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(summary.total)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(summary.partnerShare)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(summary.commission)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(summary.pending)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Revenue and commission records</CardTitle>
          <CardDescription>One record for each payment of a sub-tenant of the {crmLabel}.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search records"
            searchPlaceholder="Search by record, partner, sub-tenant or source"
            canReset={filtered}
            onReset={resetAll}
          >
            <FilterSelect
              label="Partner"
              value={table.filters.partner}
              onValueChange={(v) => table.setFilter('partner', v)}
              allLabel="All partners"
              options={partnerOptions}
            />
            <FilterSelect
              label="Payout status"
              value={table.filters.payout}
              onValueChange={(v) => table.setFilter('payout', v)}
              allLabel="All payouts"
              options={payoutOptions}
            />
            <FilterSelect
              label="Revenue source"
              value={table.filters.source}
              onValueChange={(v) => table.setFilter('source', v)}
              allLabel="All sources"
              options={sourceOptions}
            />
            <FilterSelect
              label="Billing period"
              value={table.filters.period}
              onValueChange={(v) => table.setFilter('period', v)}
              allLabel="All periods"
              options={PERIOD_OPTIONS}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(r) => r.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Revenue and commission records of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={CircleDollarSignIcon}
                title="No records match"
                description="Nothing matches the date range, search and filters. Try fewer filters."
                onReset={filtered ? resetAll : undefined}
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
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span className="font-mono text-base">{selected.id}</span>
              <PayoutStatusBadge status={selected.payoutStatus} />
            </>
          )
        }
        description={selected ? selected.description : ''}
        footer={
          selected &&
          selected.payoutStatus !== 'SETTLED' && (
            <Button variant="outline" onClick={() => setToSettle(selected)}>
              <CheckCheckIcon data-icon="inline-start" aria-hidden />
              Mark as settled
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Record', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Partner', value: partnerName(partners, selected.partnerId) },
                { label: 'Sub-tenant', value: selectedSub?.name ?? selected.subTenantId },
                { label: 'Sub-tenant plan', value: selectedSub ? planName(plans, selectedSub.planId) : '–' },
                { label: 'Source', value: SOURCE_LABEL[selected.source] },
                { label: 'Billing period', value: monthLabel(selected.billingPeriod) },
                { label: 'Paid', value: formatDateTime(selected.occurredAt) },
                {
                  label: 'Settled',
                  value: selected.settledAt ? formatDateTime(selected.settledAt) : 'Not settled yet',
                },
              ]}
            />
            <DetailsSection title="How the payment is split">
              <DetailList
                items={[
                  { label: 'Gross revenue', value: formatMoney(selected.grossAmount) },
                  { label: 'Platform share', value: `${selected.platformSharePercent}%` },
                  { label: 'Platform commission', value: formatMoney(selected.platformAmount) },
                  { label: 'Partner share', value: formatMoney(selected.partnerAmount) },
                ]}
              />
              <p className="text-muted-foreground text-sm">
                {formatMoney(selected.grossAmount)} = {formatMoney(selected.platformAmount)} for the platform
                + {formatMoney(selected.partnerAmount)} for the partner. The platform’s fee is deducted when
                the payment is made.
              </p>
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <ConfirmDialog
        open={toSettle !== null}
        onOpenChange={(open) => !open && setToSettle(null)}
        title="Mark this record as settled?"
        description={
          <>
            {toSettle?.id}: the partner share of {toSettle ? formatMoney(toSettle.partnerAmount) : ''} is
            recorded as settled. This only changes this browser tab: no payment is made and no payout is sent.
          </>
        }
        confirmLabel="Mark as settled"
        onConfirm={() => toSettle && settle(toSettle)}
      />
    </div>
  )
}
