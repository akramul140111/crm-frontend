'use client'

import { useCallback, useMemo, useState } from 'react'
import { ALL, applyTable, nextSort, type TableResult, type TableSort } from '@/components/admin/table-state'

export interface UseTableStateOptions<T, F extends Record<string, string>> {
  rows: readonly T[]
  searchText: (row: T) => string
  /** One predicate per filter. A filter whose value is `ALL` is not applied. */
  filterPredicates: { [K in keyof F]: (row: T, value: F[K]) => boolean }
  initialFilters: F
  sortValues: Readonly<Record<string, (row: T) => string | number>>
  initialSort?: TableSort | null
  pageSize: number
}

export interface TableState<T, F extends Record<string, string>> {
  search: string
  setSearch: (value: string) => void
  filters: F
  setFilter: <K extends keyof F>(key: K, value: F[K]) => void
  /** Clears the search and every filter, and goes back to the first page. */
  reset: () => void
  /** Whether a search or filter is set, so a "reset" button has something to do. */
  isFiltered: boolean
  sort: TableSort | null
  toggleSort: (columnId: string) => void
  setPage: (page: number) => void
  result: TableResult<T>
  /** Every row left after search, filters and sort, across all pages: what an export should write. */
  filteredRows: T[]
}

/** Search, filter, sort and page state for one table. Any change to the search or a filter returns to page 1. */
export function useTableState<T, F extends Record<string, string>>(
  options: UseTableStateOptions<T, F>,
): TableState<T, F> {
  const {
    rows,
    searchText,
    filterPredicates,
    initialFilters,
    sortValues,
    initialSort = null,
    pageSize,
  } = options
  const [search, setSearchValue] = useState('')
  const [filters, setFilters] = useState<F>(initialFilters)
  const [sort, setSort] = useState<TableSort | null>(initialSort)
  const [page, setPageValue] = useState(1)

  const setSearch = useCallback((value: string) => {
    setSearchValue(value)
    setPageValue(1)
  }, [])
  const setFilter = useCallback(<K extends keyof F>(key: K, value: F[K]) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPageValue(1)
  }, [])
  const reset = useCallback(() => {
    setSearchValue('')
    setFilters(initialFilters)
    setPageValue(1)
  }, [initialFilters])
  const toggleSort = useCallback((columnId: string) => setSort((current) => nextSort(current, columnId)), [])

  const result = useMemo(() => {
    const active = (Object.keys(filterPredicates) as Array<keyof F>).filter((key) => filters[key] !== ALL)
    return applyTable(rows, {
      search,
      searchText,
      filters: active.map((key) => (row: T) => filterPredicates[key](row, filters[key])),
      sort,
      sortValues,
      page,
      pageSize,
    })
  }, [rows, search, searchText, filters, filterPredicates, sort, sortValues, page, pageSize])

  const filteredRows = useMemo(() => {
    const active = (Object.keys(filterPredicates) as Array<keyof F>).filter((key) => filters[key] !== ALL)
    return applyTable(rows, {
      search,
      searchText,
      filters: active.map((key) => (row: T) => filterPredicates[key](row, filters[key])),
      sort,
      sortValues,
      page: 1,
      pageSize: Math.max(1, rows.length),
    }).rows
  }, [rows, search, searchText, filters, filterPredicates, sort, sortValues])

  const isFiltered =
    search.trim() !== '' ||
    (Object.keys(filters) as Array<keyof F>).some((key) => filters[key] !== initialFilters[key])

  return {
    search,
    setSearch,
    filters,
    setFilter,
    reset,
    isFiltered,
    sort,
    toggleSort,
    setPage: setPageValue,
    result,
    filteredRows,
  }
}
