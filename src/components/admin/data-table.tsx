'use client'

import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { TableSort } from '@/components/admin/table-state'
import { cn } from '@/lib/utils'

/** The screen width from which a column is shown; below it the column is hidden. */
const HIDE_BELOW = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
  '2xl': 'hidden 2xl:table-cell',
} as const

export interface Column<T> {
  id: string
  header: string
  cell: (row: T) => React.ReactNode
  /** Clicking the header sorts by this column. The table state needs a sort value for the id. */
  sortable?: boolean
  className?: string
  hideBelow?: keyof typeof HIDE_BELOW
  /** The row actions column (the three dots). Its header is shown as "Action", centred. */
  srOnlyHeader?: boolean
  /** What to show in the header instead of the text, such as a "select all" checkbox. `header` still names the column. */
  headerCell?: React.ReactNode
}

const ariaSort = (sort: TableSort | null, id: string) =>
  sort?.columnId === id ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined

/**
 * A responsive table: it scrolls sideways on small screens, and a column can be hidden below a width.
 * Sorting is controlled by the caller (see `useTableState`). With no rows it shows `empty` instead.
 */
export function DataTable<T>({
  rows,
  columns,
  getRowId,
  sort = null,
  onSort,
  caption,
  empty,
  onRowClick,
}: {
  rows: readonly T[]
  columns: readonly Column<T>[]
  getRowId: (row: T) => string
  sort?: TableSort | null
  onSort?: (columnId: string) => void
  /** Describes the table for screen readers. */
  caption: string
  empty: React.ReactNode
  onRowClick?: (row: T) => void
}) {
  if (rows.length === 0) return <>{empty}</>

  return (
    <Table data-slot="data-table">
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          {columns.map((column) => {
            const hidden = column.hideBelow ? HIDE_BELOW[column.hideBelow] : undefined
            return (
              <TableHead
                key={column.id}
                aria-sort={column.sortable ? ariaSort(sort, column.id) : undefined}
                className={cn(hidden, column.className)}
              >
                {column.headerCell ? (
                  column.headerCell
                ) : column.sortable && onSort ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-2.5 h-7 px-2.5 font-medium"
                    onClick={() => onSort(column.id)}
                  >
                    {column.header}
                    {sort?.columnId === column.id ? (
                      sort.direction === 'asc' ? (
                        <ArrowUpIcon data-icon="inline-end" aria-hidden />
                      ) : (
                        <ArrowDownIcon data-icon="inline-end" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDownIcon data-icon="inline-end" aria-hidden className="text-muted-foreground" />
                    )}
                  </Button>
                ) : column.srOnlyHeader ? (
                  <span className="block text-center">{column.header}</span>
                ) : (
                  column.header
                )}
              </TableHead>
            )
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={getRowId(row)}
            className={cn(onRowClick && 'cursor-pointer')}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
          >
            {columns.map((column) => (
              <TableCell
                key={column.id}
                className={cn(column.hideBelow && HIDE_BELOW[column.hideBelow], column.className)}
              >
                {column.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
