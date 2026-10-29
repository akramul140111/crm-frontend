import type { SessionUser } from '@/lib/auth/mock-users'
import { baseApi } from '@/redux/api/base-api'

export interface LoginRequest {
  email: string
  password: string
  /** The page the user was sent from; used only if it is inside their own area. */
  next?: string | null
  /** "Remember me": keep the session for 30 days instead of 8 hours. */
  remember?: boolean
}

export interface LoginResponse {
  user: SessionUser
  /** Where to go next: the user's own dashboard, or `next` when allowed. */
  redirectTo: string
}

/** Mock session endpoints (src/app/api/mock-auth/session). Swap the URLs for the real BFF later. */
export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSession: build.query<{ user: SessionUser }, void>({
      query: () => '/mock-auth/session',
      providesTags: ['Session'],
    }),
    login: build.mutation<LoginResponse, LoginRequest>({
      query: (body) => ({ url: '/mock-auth/session', method: 'POST', body }),
      invalidatesTags: ['Session'],
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/mock-auth/session', method: 'DELETE' }),
      invalidatesTags: ['Session'],
    }),
  }),
})

export const { useGetSessionQuery, useLoginMutation, useLogoutMutation } = authApi
