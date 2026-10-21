import type { FetchBaseQueryError } from '@reduxjs/toolkit/query/react'
import { baseApi } from '@/redux/api/base-api'

export interface SetupCheck {
  checkedAt: string
  checks: { name: string; ok: boolean }[]
}

/** Mock endpoint: resolves locally with fake data, so no backend is needed. */
export const setupTestApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSetupCheck: build.query<SetupCheck, { simulateError: boolean }>({
      queryFn: async ({ simulateError }) => {
        await new Promise((resolve) => setTimeout(resolve, 700))
        if (simulateError) {
          const error: FetchBaseQueryError = { status: 500, data: { message: 'Simulated server error' } }
          return { error }
        }
        return {
          data: {
            checkedAt: new Date().toISOString(),
            checks: [
              { name: 'Redux store', ok: true },
              { name: 'RTK Query middleware', ok: true },
              { name: 'Mock endpoint', ok: true },
            ],
          },
        }
      },
    }),
  }),
})

export const { useGetSetupCheckQuery } = setupTestApi
