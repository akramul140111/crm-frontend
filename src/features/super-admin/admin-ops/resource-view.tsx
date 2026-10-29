'use client'

import { InboxIcon, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect, type Option } from '@/components/admin/filter-bar'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { ALL, type TableSort } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import type { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import {
  DateRangeFilter,
  EMPTY_RANGE,
  inRange,
  isBackwards,
  type DateRange,
} from '@/features/super-admin/communication/shared/date-range'

export type CollectionApi<T extends { id: string }> = ReturnType<typeof useCollection<T>>

export interface FilterSpec<T> {
  id: string
  label: string
  allLabel: string
  options: readonly Option[]
  predicate: (row: T, value: string) => boolean
}

export interface ViewApi<T extends { id: string }> {
  data: CollectionApi<T>
  open: (row: T) => void
  close: () => void
}

export interface ResourceViewProps<T extends { id: string }> {
  data: CollectionApi<T>
  noun: string
  caption: string
  searchLabel: string
  searchPlaceholder: string
  searchText: (row: T) => string
  columns: (view: ViewApi<T>) => Column<T>[]
  filters?: readonly FilterSpec<T>[]
  sortValues: Readonly<Record<string, (row: T) => string | number>>
  initialSort?: TableSort
  pageSize?: number
  /** A day range over one date of the row. */
  dateFilter?: { label: string; value: (row: T) => string }
  /** The "…" menu of a row. Leave out for a read-only table. */
  actions?: (row: T, view: ViewApi<T>) => RowAction[]
  rowLabel: (row: T) => string
  /** A row's details panel. A row is opened by the column cells that call `view.open`. */
  details?: {
    title: (row: T) => React.ReactNode
    description: (row: T) => string
    body: (row: T, view: ViewApi<T>) => React.ReactNode
    footer?: (row: T, view: ViewApi<T>) => React.ReactNode
  }
  exportColumns?: ReadonlyArray<{
    header: string
    value: (row: T) => string | number | boolean | null | undefined
  }>
  exportName?: string
  emptyIcon?: LucideIcon
  emptyDescription?: string
  /** Extra buttons beside the export button, above the filters. */
  toolbar?: React.ReactNode
  /** Starts with this row's details open, for a link that names a record. */
  initialOpenId?: string | null
}

/**
 * The list every admin page shares: search, filters, an optional date range, a sortable paged table, a row menu, a
 * details panel and a CSV export of what the filters leave. The page owns the data (`useCollection`) and the cards.
 */
export function ResourceView<T extends { id: string }>({
  data,
  noun,
  caption,
  searchLabel,
  searchPlaceholder,
  searchText,
  columns,
  filters = [],
  sortValues,
  initialSort,
  pageSize = 8,
  dateFilter,
  actions,
  rowLabel,
  details,
  exportColumns,
  exportName,
  emptyIcon = InboxIcon,
  emptyDescription = 'Nothing matches the search and filters.',
  toolbar,
  initialOpenId = null,
}: ResourceViewProps<T>) {
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE)
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const dated = useMemo(
    () => (dateFilter ? data.rows.filter((r) => inRange(dateFilter.value(r), range)) : data.rows),
    [data.rows, dateFilter, range],
  )
  const initialFilters = useMemo(() => Object.fromEntries(filters.map((f) => [f.id, ALL])), [filters])
  const predicates = useMemo(
    () =>
      Object.fromEntries(filters.map((f) => [f.id, f.predicate])) as Record<
        string,
        (row: T, value: string) => boolean
      >,
    [filters],
  )
  const table = useTableState<T, Record<string, string>>({
    rows: dated,
    searchText,
    filterPredicates: predicates,
    initialFilters,
    sortValues,
    initialSort,
    pageSize,
  })
  const selectedId = picked === undefined ? initialOpenId : picked
  const selected = data.rows.find((r) => r.id === selectedId) ?? null
  const view: ViewApi<T> = { data, open: (row) => setPicked(row.id), close: () => setPicked(null) }
  const filtered = table.isFiltered || range.from !== '' || range.to !== ''
  const reset = () => {
    table.reset()
    setRange(EMPTY_RANGE)
  }

  const built = columns(view)
  const withActions: Column<T>[] = actions
    ? [
        ...built,
        {
          id: 'actions',
          header: 'Action',
          srOnlyHeader: true,
          className: 'w-20 text-center',
          cell: (row) => <RowActionsMenu label={rowLabel(row)} actions={actions(row, view)} />,
        },
      ]
    : built

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel={searchLabel}
        searchPlaceholder={searchPlaceholder}
        canReset={filtered}
        onReset={reset}
      >
        {filters.map((f) => (
          <FilterSelect
            key={f.id}
            label={f.label}
            value={table.filters[f.id] ?? ALL}
            onValueChange={(v) => table.setFilter(f.id, v)}
            allLabel={f.allLabel}
            options={f.options}
          />
        ))}
        {dateFilter && <DateRangeFilter value={range} onChange={setRange} label={dateFilter.label} />}
        {toolbar}
        {exportColumns && (
          <ExportButton
            rows={table.filteredRows}
            columns={exportColumns}
            filename={exportName ?? `${noun}.csv`}
          />
        )}
      </FilterBar>
      {isBackwards(range) && (
        <p role="alert" className="text-destructive text-sm">
          The start date is after the end date, so nothing can match.
        </p>
      )}
      <DataTable
        rows={table.result.rows}
        columns={withActions}
        getRowId={(r) => r.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption={caption}
        empty={
          <EmptyResults
            icon={emptyIcon}
            title={`No ${noun} match`}
            description={emptyDescription}
            onReset={filtered ? reset : undefined}
          />
        }
      />
      <TablePagination
        page={table.result.page}
        pageCount={table.result.pageCount}
        total={table.result.total}
        from={table.result.from}
        to={table.result.to}
        noun={noun}
        onPageChange={table.setPage}
      />
      {details && (
        <DetailsSheet
          open={selected !== null}
          onOpenChange={(open) => !open && setPicked(null)}
          title={selected ? details.title(selected) : ''}
          description={selected ? details.description(selected) : ''}
          footer={selected && details.footer ? details.footer(selected, view) : undefined}
        >
          {selected && details.body(selected, view)}
        </DetailsSheet>
      )}
    </div>
  )
}
