import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

/** Defaults to the app's own BFF (/api); set NEXT_PUBLIC_API_URL to point RTK Query elsewhere. */
const baseUrl = process.env.NEXT_PUBLIC_API_URL || '/api'

/** Every cache tag used by feature APIs. Add one here when a new CRM module gets endpoints. */
export const tagTypes = ['Session', 'Lead', 'Task', 'User', 'Tenant'] as const
export type TagType = (typeof tagTypes)[number]

/** Shared RTK Query API. Feature modules add endpoints with `baseApi.injectEndpoints()`. */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl, credentials: 'same-origin' }),
  tagTypes,
  endpoints: () => ({}),
})
