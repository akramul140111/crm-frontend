import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'

interface Row {
  id: number
  name: string
  kind: string
}

const ROWS: Row[] = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  name: `Item ${index + 1}`,
  kind: index % 3 === 0 ? 'red' : 'blue',
}))

const INITIAL_FILTERS = { kind: ALL }
const OPTIONS = {
  rows: ROWS,
  searchText: (row: Row) => row.name,
  filterPredicates: { kind: (row: Row, value: string) => row.kind === value },
  initialFilters: INITIAL_FILTERS,
  sortValues: { id: (row: Row) => row.id },
  pageSize: 5,
}

describe('useTableState', () => {
  it('starts on the first page with nothing filtered', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    expect(result.current.result).toMatchObject({ total: 12, page: 1, pageCount: 3 })
    expect(result.current.isFiltered).toBe(false)
  })

  it('goes to another page', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    act(() => result.current.setPage(3))
    expect(result.current.result.rows.map((r) => r.id)).toEqual([11, 12])
  })

  it('goes back to page 1 when the search changes', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    act(() => result.current.setPage(3))
    act(() => result.current.setSearch('item 1'))
    expect(result.current.result.page).toBe(1)
    expect(result.current.result.total).toBe(4) // Item 1, 10, 11, 12
    expect(result.current.isFiltered).toBe(true)
  })

  it('goes back to page 1 when a filter changes, and applies it', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    act(() => result.current.setPage(2))
    act(() => result.current.setFilter('kind', 'red'))
    expect(result.current.result.page).toBe(1)
    expect(result.current.result.rows.every((r) => r.kind === 'red')).toBe(true)
    expect(result.current.result.total).toBe(4)
    expect(result.current.isFiltered).toBe(true)
  })

  it('does not apply a filter set back to "all"', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    act(() => result.current.setFilter('kind', 'red'))
    act(() => result.current.setFilter('kind', ALL))
    expect(result.current.result.total).toBe(12)
    expect(result.current.isFiltered).toBe(false)
  })

  it('clears the search and filters, and returns to page 1', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    act(() => result.current.setSearch('item'))
    act(() => result.current.setFilter('kind', 'blue'))
    act(() => result.current.setPage(2))
    act(() => result.current.reset())
    expect(result.current.search).toBe('')
    expect(result.current.filters).toEqual(INITIAL_FILTERS)
    expect(result.current.result).toMatchObject({ page: 1, total: 12 })
    expect(result.current.isFiltered).toBe(false)
  })

  it('cycles the sort of a column: ascending, descending, off', () => {
    const { result } = renderHook(() => useTableState(OPTIONS))
    act(() => result.current.toggleSort('id'))
    expect(result.current.result.rows[0].id).toBe(1)
    act(() => result.current.toggleSort('id'))
    expect(result.current.result.rows[0].id).toBe(12)
    act(() => result.current.toggleSort('id'))
    expect(result.current.sort).toBeNull()
  })

  it('uses the starting sort it is given', () => {
    const { result } = renderHook(() =>
      useTableState({ ...OPTIONS, initialSort: { columnId: 'id', direction: 'desc' } }),
    )
    expect(result.current.result.rows[0].id).toBe(12)
  })

  it('follows new rows', () => {
    const { result, rerender } = renderHook(
      (props: { rows: Row[] }) => useTableState({ ...OPTIONS, ...props }),
      {
        initialProps: { rows: ROWS },
      },
    )
    rerender({ rows: ROWS.slice(0, 3) })
    expect(result.current.result.total).toBe(3)
  })
})
