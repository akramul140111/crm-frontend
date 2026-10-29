import { describe, expect, it } from 'vitest'
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'
import {
  notFoundProblem,
  toCursorPage,
  toItemResponse,
  toListResponse,
  toProblem,
} from '@/mocks/api/response'

interface Row {
  id: string
  name: string
  score: number | null
  status: 'OPEN' | 'WON' | 'LOST'
}

const rows: Row[] = [
  { id: 'r1', name: 'Alpha', score: 30, status: 'OPEN' },
  { id: 'r2', name: 'bravo', score: 10, status: 'WON' },
  { id: 'r3', name: 'Charlie', score: null, status: 'OPEN' },
  { id: 'r4', name: 'Delta', score: 20, status: 'LOST' },
  { id: 'r5', name: 'Echo', score: 40, status: 'OPEN' },
]

describe('toListResponse: pagination', () => {
  it('returns the first page with pagination meta', () => {
    const res = toListResponse(rows, { pageSize: 2 })
    expect(res.data.map((r) => r.id)).toEqual(['r1', 'r2'])
    expect(res.meta.pagination).toEqual({
      page: 1,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    })
  })

  it('returns later and partial pages', () => {
    const last = toListResponse(rows, { pageSize: 2, page: 3 })
    expect(last.data.map((r) => r.id)).toEqual(['r5'])
    expect(last.meta.pagination.hasNextPage).toBe(false)
    expect(last.meta.pagination.hasPreviousPage).toBe(true)
  })

  it('clamps an out-of-range page and a bad page size', () => {
    expect(toListResponse(rows, { pageSize: 2, page: 99 }).meta.pagination.page).toBe(3)
    expect(toListResponse(rows, { page: 0 }).meta.pagination.page).toBe(1)
    expect(toListResponse(rows, { page: -4 }).meta.pagination.page).toBe(1)
    expect(toListResponse(rows, { pageSize: 0 }).meta.pagination.pageSize).toBe(1)
    expect(toListResponse(rows, { pageSize: 5000 }).meta.pagination.pageSize).toBe(100)
  })

  it('handles an empty list as one empty page', () => {
    const res = toListResponse([] as Row[])
    expect(res.data).toEqual([])
    expect(res.meta.pagination).toMatchObject({ totalItems: 0, totalPages: 1, page: 1, hasNextPage: false })
  })

  it('does not modify the input rows', () => {
    const copy = structuredClone(rows)
    toListResponse(rows, { sortBy: 'score', order: 'desc', filters: { status: 'OPEN' } })
    expect(rows).toEqual(copy)
  })
})

describe('toListResponse: sorting, filtering and search', () => {
  it('sorts numbers ascending and descending, with nulls last in both', () => {
    const asc = toListResponse(rows, { sortBy: 'score', order: 'asc' }).data.map((r) => r.id)
    const desc = toListResponse(rows, { sortBy: 'score', order: 'desc' }).data.map((r) => r.id)
    expect(asc).toEqual(['r2', 'r4', 'r1', 'r5', 'r3'])
    expect(desc).toEqual(['r5', 'r1', 'r4', 'r2', 'r3'])
  })

  it('sorts text without regard to case', () => {
    const names = toListResponse(rows, { sortBy: 'name' }).data.map((r) => r.name)
    expect(names).toEqual(['Alpha', 'bravo', 'Charlie', 'Delta', 'Echo'])
  })

  it('filters by one value or any of several', () => {
    expect(toListResponse(rows, { filters: { status: 'OPEN' } }).data).toHaveLength(3)
    expect(toListResponse(rows, { filters: { status: ['WON', 'LOST'] } }).data.map((r) => r.id)).toEqual([
      'r2',
      'r4',
    ])
    expect(toListResponse(rows, { filters: { score: null } }).data.map((r) => r.id)).toEqual(['r3'])
  })

  it('combines filters, search and sort before paging', () => {
    const res = toListResponse(rows, {
      filters: { status: 'OPEN' },
      search: 'A',
      searchFields: ['name'],
      sortBy: 'name',
      pageSize: 1,
    })
    expect(res.meta.pagination.totalItems).toBe(2) // Alpha, Charlie contain "a"
    expect(res.data[0].name).toBe('Alpha')
  })

  it('searches case-insensitively and ignores blank search', () => {
    const found = toListResponse(rows, { search: 'BRAVO', searchFields: ['name'] })
    expect(found.data.map((r) => r.id)).toEqual(['r2'])
    expect(toListResponse(rows, { search: '   ', searchFields: ['name'] }).data).toHaveLength(5)
  })

  it('returns nothing, on one page, when nothing matches', () => {
    const res = toListResponse(rows, { search: 'zzz', searchFields: ['name'] })
    expect(res.data).toEqual([])
    expect(res.meta.pagination.totalPages).toBe(1)
  })

  it('echoes the query in meta and stamps the snapshot time', () => {
    const res = toListResponse(rows, {
      sortBy: 'name',
      order: 'desc',
      search: 'a',
      filters: { status: 'OPEN' },
    })
    expect(res.meta.sort).toEqual({ by: 'name', order: 'desc' })
    expect(res.meta.search).toBe('a')
    expect(res.meta.filters).toEqual({ status: 'OPEN' })
    expect(res.meta.generatedAt).toBe(MOCK_SNAPSHOT_TIMESTAMP)
    expect(toListResponse(rows).meta.sort.by).toBeNull()
  })
})

describe('toCursorPage', () => {
  it('walks every row exactly once', () => {
    const seen: string[] = []
    let cursor: string | null = null
    do {
      const page: { items: Row[]; nextCursor: string | null } = toCursorPage(rows, { cursor, limit: 2 })
      seen.push(...page.items.map((r) => r.id))
      cursor = page.nextCursor
    } while (cursor)
    expect(seen).toEqual(['r1', 'r2', 'r3', 'r4', 'r5'])
  })

  it('has no next cursor on the last page', () => {
    expect(toCursorPage(rows, { limit: 5 }).nextCursor).toBeNull()
    expect(toCursorPage(rows, { limit: 4 }).nextCursor).toBe('4')
  })

  it('treats a bad cursor as the start and clamps the limit', () => {
    expect(toCursorPage(rows, { cursor: 'abc', limit: 1 }).items[0].id).toBe('r1')
    expect(toCursorPage(rows, { cursor: '-3', limit: 1 }).items[0].id).toBe('r1')
    expect(toCursorPage(rows, { cursor: null, limit: 0 }).items).toHaveLength(1)
    expect(toCursorPage([] as Row[]).items).toEqual([])
  })
})

describe('item and problem responses', () => {
  it('wraps one record in data', () => {
    expect(toItemResponse(rows[0])).toEqual({ data: rows[0] })
  })

  it('builds a problem+json body the app client can read', () => {
    expect(toProblem(422, 'Invalid email', { errors: [{ field: 'email' }] })).toEqual({
      type: 'about:blank',
      title: 'Unprocessable Entity',
      status: 422,
      detail: 'Invalid email',
      code: 'UNPROCESSABLE_ENTITY',
      errors: [{ field: 'email' }],
      correlationId: 'mock-corr-422',
    })
  })

  it('omits errors when there are none, and names unknown statuses', () => {
    expect(toProblem(418, 'teapot')).not.toHaveProperty('errors')
    expect(toProblem(418, 'teapot').title).toBe('Error')
    expect(toProblem(500, 'boom', { code: 'CUSTOM' }).code).toBe('CUSTOM')
  })

  it('describes a missing record', () => {
    expect(notFoundProblem('Lead', 'lead_999')).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      detail: 'Lead lead_999 was not found.',
    })
  })
})
