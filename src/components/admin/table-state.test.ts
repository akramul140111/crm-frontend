import { describe, expect, it } from 'vitest'
import { ALL, applyTable, nextSort, type TableQuery } from '@/components/admin/table-state'

interface Row {
  id: number
  name: string
  kind: string
  size: number
}

const ROWS: Row[] = [
  { id: 1, name: 'Alpha', kind: 'a', size: 30 },
  { id: 2, name: 'bravo', kind: 'b', size: 5 },
  { id: 3, name: 'Charlie', kind: 'a', size: 100 },
  { id: 4, name: 'Delta', kind: 'b', size: 12 },
  { id: 5, name: 'Echo', kind: 'a', size: 7 },
]

const query = (over: Partial<TableQuery<Row>> = {}): TableQuery<Row> => ({
  search: '',
  searchText: (row) => `${row.name} ${row.kind}`,
  filters: [],
  sort: null,
  sortValues: { name: (row) => row.name, size: (row) => row.size },
  page: 1,
  pageSize: 2,
  ...over,
})

describe('applyTable', () => {
  it('pages the rows and reports where the page sits', () => {
    const result = applyTable(ROWS, query())
    expect(result.rows.map((r) => r.id)).toEqual([1, 2])
    expect(result).toMatchObject({ total: 5, page: 1, pageCount: 3, from: 1, to: 2 })
  })

  it('shows the short last page', () => {
    const result = applyTable(ROWS, query({ page: 3 }))
    expect(result.rows.map((r) => r.id)).toEqual([5])
    expect(result).toMatchObject({ from: 5, to: 5 })
  })

  it('moves a page past the end back to the last page, and one before the start to the first', () => {
    expect(applyTable(ROWS, query({ page: 99 })).page).toBe(3)
    expect(applyTable(ROWS, query({ page: 0 })).page).toBe(1)
    expect(applyTable(ROWS, query({ page: -4 })).page).toBe(1)
  })

  it('searches without caring about case or surrounding spaces', () => {
    expect(applyTable(ROWS, query({ search: '  BRAVO ', pageSize: 10 })).rows.map((r) => r.id)).toEqual([2])
    expect(applyTable(ROWS, query({ search: 'ha', pageSize: 10 })).rows.map((r) => r.id)).toEqual([1, 3])
  })

  it('searches in all the text a row offers', () => {
    // "b" appears in the kind of rows 2 and 4, and in "bravo".
    expect(applyTable(ROWS, query({ search: ' b', pageSize: 10 })).total).toBe(2)
  })

  it('treats a blank search as no search', () => {
    expect(applyTable(ROWS, query({ search: '   ' })).total).toBe(5)
  })

  it('keeps only rows that pass every filter', () => {
    const result = applyTable(
      ROWS,
      query({ pageSize: 10, filters: [(r) => r.kind === 'a', (r) => r.size > 10] }),
    )
    expect(result.rows.map((r) => r.id)).toEqual([1, 3])
  })

  it('combines search with filters', () => {
    const result = applyTable(ROWS, query({ pageSize: 10, search: 'a', filters: [(r) => r.kind === 'b'] }))
    expect(result.rows.map((r) => r.id)).toEqual([2, 4])
  })

  it('sorts text ascending and descending, ignoring case', () => {
    const asc = applyTable(ROWS, query({ pageSize: 10, sort: { columnId: 'name', direction: 'asc' } }))
    expect(asc.rows.map((r) => r.name)).toEqual(['Alpha', 'bravo', 'Charlie', 'Delta', 'Echo'])
    const desc = applyTable(ROWS, query({ pageSize: 10, sort: { columnId: 'name', direction: 'desc' } }))
    expect(desc.rows.map((r) => r.name)).toEqual(['Echo', 'Delta', 'Charlie', 'bravo', 'Alpha'])
  })

  it('sorts numbers as numbers, so 100 comes after 12', () => {
    const result = applyTable(ROWS, query({ pageSize: 10, sort: { columnId: 'size', direction: 'asc' } }))
    expect(result.rows.map((r) => r.size)).toEqual([5, 7, 12, 30, 100])
  })

  it('sorts numbers inside text in natural order', () => {
    const rows = [{ name: 'item 10' }, { name: 'item 9' }, { name: 'item 100' }]
    const result = applyTable(rows, {
      search: '',
      searchText: (r) => r.name,
      filters: [],
      sort: { columnId: 'name', direction: 'asc' },
      sortValues: { name: (r) => r.name },
      page: 1,
      pageSize: 10,
    })
    expect(result.rows.map((r) => r.name)).toEqual(['item 9', 'item 10', 'item 100'])
  })

  it('leaves the order alone when the sort column is unknown', () => {
    const result = applyTable(ROWS, query({ pageSize: 10, sort: { columnId: 'nope', direction: 'asc' } }))
    expect(result.rows.map((r) => r.id)).toEqual([1, 2, 3, 4, 5])
  })

  it('does not change the rows it was given', () => {
    const copy = ROWS.map((r) => ({ ...r }))
    applyTable(ROWS, query({ sort: { columnId: 'size', direction: 'desc' } }))
    expect(ROWS).toEqual(copy)
  })

  it('handles no rows: one empty page, from and to are 0', () => {
    const result = applyTable([], query())
    expect(result).toMatchObject({ rows: [], total: 0, page: 1, pageCount: 1, from: 0, to: 0 })
  })

  it('handles a search that matches nothing', () => {
    expect(applyTable(ROWS, query({ search: 'zzz' })).total).toBe(0)
  })

  it('treats a page size below 1 as 1', () => {
    expect(applyTable(ROWS, query({ pageSize: 0 })).rows).toHaveLength(1)
  })
})

describe('nextSort', () => {
  it('goes ascending, descending, then off, on the same column', () => {
    const first = nextSort(null, 'name')
    expect(first).toEqual({ columnId: 'name', direction: 'asc' })
    const second = nextSort(first, 'name')
    expect(second).toEqual({ columnId: 'name', direction: 'desc' })
    expect(nextSort(second, 'name')).toBeNull()
  })

  it('starts ascending again on another column', () => {
    expect(nextSort({ columnId: 'name', direction: 'desc' }, 'size')).toEqual({
      columnId: 'size',
      direction: 'asc',
    })
  })
})

describe('ALL', () => {
  it('is the value a filter select uses for no filter', () => {
    expect(ALL).toBe('ALL')
  })
})
