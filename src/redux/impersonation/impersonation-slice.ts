import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'

/**
 * The mock impersonation session of a Super Admin: who they are acting as, and where to return to. It lives in
 * memory for the tab only. A real implementation replaces this slice with a backend session; nothing here changes
 * who is signed in, and every permission check still sees the Super Admin.
 */
export interface ImpersonationSession {
  /** The id of the Login As record that was written when the session started. */
  loginAsSessionId: string
  kind: 'PARTNER'
  crm: CrmModule
  /** The partner being impersonated. */
  subjectId: string
  subjectName: string
  /** The person at the partner the session is opened as. */
  targetName: string
  adminUserId: string
  startedAt: string
  /** The page the Super Admin was on, restored when the session ends. */
  returnTo: string
}

export type ImpersonationState = { session: ImpersonationSession | null }

export const impersonationSlice = createSlice({
  name: 'impersonation',
  initialState: { session: null } as ImpersonationState,
  reducers: {
    /** Starts a session. One at a time: a second start while one is active is ignored. */
    impersonationStarted: (state, action: PayloadAction<ImpersonationSession>) => {
      if (state.session) return
      state.session = action.payload
    },
    /** Ends the session and restores the Super Admin's own context. */
    impersonationEnded: (state) => {
      state.session = null
    },
  },
})

export const { impersonationStarted, impersonationEnded } = impersonationSlice.actions
export const impersonationReducer = impersonationSlice.reducer

type WithImpersonation = { impersonation: ImpersonationState }
export const selectImpersonation = (state: WithImpersonation) => state.impersonation.session
