export type SortDirection = 'asc' | 'desc'

export interface TableSort {
  columnId: string
  direction: SortDirection
}

export interface TableQuery<T> {
  /** Text typed in the search box. Empty means no search. */
  search: string
  /** The text of a row that the search looks in. */
  searchText: (row: T) => string
  /** Every filter that must pass for a row to stay. */
  filters: ReadonlyArray<(row: T) => boolean>
  sort: TableSort | null
  /** For each sortable column, the value rows are ordered by. */
  sortValues: Readonly<Record<string, (row: T) => string | number>>
  /** 1-based. A page past the end is moved back to the last page. */
  page: number
  pageSize: number
}

export interface TableResult<T> {
  /** The rows of the current page. */
  rows: T[]
  /** Rows left after search and filters, across all pages. */
  total: number
  page: number
  pageCount: number
  /** 1-based position of the first and last row shown, or 0 when there are none. */
  from: number
  to: number
}

const normalize = (value: string) => value.trim().toLocaleLowerCase()

/** Search, filter, sort and paginate rows. Pure: the same input always gives the same result. */
export function applyTable<T>(rows: readonly T[], query: TableQuery<T>): TableResult<T> {
  const needle = normalize(query.search)
  let result = rows.filter((row) => query.filters.every((passes) => passes(row)))
  if (needle) result = result.filter((row) => normalize(query.searchText(row)).includes(needle))

  const sortValue = query.sort ? query.sortValues[query.sort.columnId] : undefined
  if (query.sort && sortValue) {
    const direction = query.sort.direction === 'asc' ? 1 : -1
    result = [...result].sort((a, b) => {
      const left = sortValue(a)
      const right = sortValue(b)
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * direction
      return String(left).localeCompare(String(right), undefined, { numeric: true }) * direction
    })
  }

  const total = result.length
  const pageSize = Math.max(1, query.pageSize)
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, query.page), pageCount)
  const start = (page - 1) * pageSize
  const pageRows = result.slice(start, start + pageSize)
  return {
    rows: pageRows,
    total,
    page,
    pageCount,
    from: total === 0 ? 0 : start + 1,
    to: start + pageRows.length,
  }
}

/** The next sort when a column header is clicked: ascending, then descending, then none. */
export function nextSort(current: TableSort | null, columnId: string): TableSort | null {
  if (!current || current.columnId !== columnId) return { columnId, direction: 'asc' }
  if (current.direction === 'asc') return { columnId, direction: 'desc' }
  return null
}

/** The value a filter select uses for "no filter". */
export const ALL = 'ALL'
