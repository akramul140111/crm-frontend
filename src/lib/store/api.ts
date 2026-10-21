import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { buildQuery, type QueryValue } from '@/lib/api'

const rawBaseQuery = fetchBaseQuery({
  baseUrl: '/api',
  credentials: 'same-origin',
  cache: 'no-store',
  // Same query format as the BFF client: repeated keys for arrays, empty values dropped.
  paramsSerializer: (params: Record<string, QueryValue>) => buildQuery(params).slice(1),
})

/**
 * fetchBaseQuery against the BFF. The BFF refreshes the session itself, so a 401 is retried once
 * (another request may have just rotated the refresh token), then the user is sent to /login.
 */
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions,
) => {
  let result = await rawBaseQuery(args, api, extraOptions)
  if (result.error?.status === 401) result = await rawBaseQuery(args, api, extraOptions)

  if (result.error?.status === 401 && typeof window !== 'undefined') {
    const next = window.location.pathname + window.location.search
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops cached data from the old session
    window.location.assign(`/login?next=${encodeURIComponent(next)}`)
  }
  return result
}

/** The app's single RTK Query API slice. Add endpoints from feature files with `apiSlice.injectEndpoints`. */
export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery,
  endpoints: () => ({}),
})
