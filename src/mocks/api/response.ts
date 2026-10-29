/**
 * Response shapes for the mock data. They mirror what a REST backend returns, so a mock can be handed
 * back from an RTK Query `queryFn` unchanged and swapped for the real endpoint later.
 *
 * - `toListResponse`: `{ data, meta: { pagination, sort, filters } }`, page-number pagination.
 * - `toCursorPage`: `{ items, nextCursor }`, the cursor page the app's `Page<T>` type describes.
 * - `toItemResponse`: `{ data }` for a single record.
 * - `toProblem`: RFC 9457 problem+json, the error format `src/lib/api.ts` already parses.
 *
 * Everything is deterministic: no clocks, no randomness.
 */
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'

export type SortOrder = 'asc' | 'desc'
export type FilterValue = string | number | boolean | null

export interface ListQuery<T> {
  /** 1-based page number. Defaults to 1. */
  page?: number
  /** Defaults to 20, capped at 100. */
  pageSize?: number
  sortBy?: keyof T & string
  order?: SortOrder
  /** Case-insensitive substring match across `searchFields`. */
  search?: string
  searchFields?: readonly (keyof T & string)[]
  /** Exact match per field; an array matches any of its values. */
  filters?: Partial<Record<keyof T & string, FilterValue | readonly FilterValue[]>>
}

export interface PaginationMeta {
  page: number
  pageSize: number
  totalItems: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface ListMeta<T> {
  pagination: PaginationMeta
  sort: { by: (keyof T & string) | null; order: SortOrder }
  filters: NonNullable<ListQuery<T>['filters']>
  search: string | null
  generatedAt: string
}

export interface ListResponse<T> {
  data: T[]
  meta: ListMeta<T>
}

export interface ItemResponse<T> {
  data: T
}

/** Same shape as `Page<T>` in `src/types/common.ts`. */
export interface CursorPage<T> {
  items: T[]
  nextCursor: string | null
}

export interface ProblemResponse {
  type: string
  title: string
  status: number
  detail: string
  code: string
  errors?: unknown[]
  correlationId: string
}

const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

const read = (row: object, key: string): unknown => (row as Record<string, unknown>)[key]

function matchesFilters<T extends object>(row: T, filters: ListQuery<T>['filters']): boolean {
  return Object.entries(filters ?? {}).every(([key, expected]) => {
    if (expected === undefined) return true
    const actual = read(row, key)
    return Array.isArray(expected) ? expected.includes(actual as FilterValue) : actual === expected
  })
}

function matchesSearch<T extends object>(row: T, search: string, fields: readonly string[]): boolean {
  const needle = search.trim().toLowerCase()
  if (!needle) return true
  return fields.some((field) =>
    String(read(row, field) ?? '')
      .toLowerCase()
      .includes(needle),
  )
}

// Nulls sort last in both directions, like most databases' NULLS LAST.
function compare(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b))
}

function sortRows<T extends object>(rows: T[], sortBy: string, order: SortOrder): T[] {
  const direction = order === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = read(a, sortBy)
    const y = read(b, sortBy)
    if (x == null || y == null) return compare(x, y)
    return direction * compare(x, y)
  })
}

/** Filters, searches, sorts and paginates `rows` into a backend-style list response. */
export function toListResponse<T extends object>(
  rows: readonly T[],
  query: ListQuery<T> = {},
): ListResponse<T> {
  const { sortBy, order = 'asc', search, searchFields = [], filters = {} } = query
  const pageSize = Math.min(Math.max(Math.floor(query.pageSize ?? DEFAULT_PAGE_SIZE), 1), MAX_PAGE_SIZE)

  let matched = rows.filter((row) => matchesFilters(row, filters))
  if (search) matched = matched.filter((row) => matchesSearch(row, search, searchFields))
  if (sortBy) matched = sortRows(matched, sortBy, order)

  const totalItems = matched.length
  const totalPages = Math.max(Math.ceil(totalItems / pageSize), 1)
  const page = Math.min(Math.max(Math.floor(query.page ?? 1), 1), totalPages)

  return {
    data: matched.slice((page - 1) * pageSize, page * pageSize),
    meta: {
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      sort: { by: sortBy ?? null, order },
      filters,
      search: search ?? null,
      generatedAt: MOCK_SNAPSHOT_TIMESTAMP,
    },
  }
}

/** The cursor is an opaque string (here, the offset of the next row); pass `nextCursor` back as `cursor`. */
export function toCursorPage<T>(
  rows: readonly T[],
  { cursor, limit = DEFAULT_PAGE_SIZE }: { cursor?: string | null; limit?: number } = {},
): CursorPage<T> {
  const parsed = Number.parseInt(cursor ?? '0', 10)
  const start = Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  const size = Math.min(Math.max(Math.floor(limit), 1), MAX_PAGE_SIZE)
  const end = start + size
  return { items: rows.slice(start, end), nextCursor: end < rows.length ? String(end) : null }
}

export function toItemResponse<T>(row: T): ItemResponse<T> {
  return { data: row }
}

const PROBLEM_TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
}

export function toProblem(
  status: number,
  detail: string,
  { code, errors }: { code?: string; errors?: unknown[] } = {},
): ProblemResponse {
  const title = PROBLEM_TITLES[status] ?? 'Error'
  return {
    type: 'about:blank',
    title,
    status,
    detail,
    code: code ?? title.toUpperCase().replace(/\s+/g, '_'),
    ...(errors ? { errors } : {}),
    correlationId: `mock-corr-${status}`,
  }
}

export const notFoundProblem = (entity: string, id: string): ProblemResponse =>
  toProblem(404, `${entity} ${id} was not found.`, { code: 'NOT_FOUND' })
