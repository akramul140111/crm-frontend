import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { buildLoginAsSessions } from '@/features/super-admin/platform-control/login-as-sessions/sessions'
import type { CrmModule } from '@/lib/crm-module'
import type { LoginAsSession } from '@/mocks/platform-control/types'

/** Login As sessions per CRM. Ending one is a change to this list only: no real session exists to end. */
export type LoginAsState = { sessions: Record<CrmModule, LoginAsSession[]> }

export const makeInitialLoginAsState = (): LoginAsState => ({ sessions: buildLoginAsSessions() })

export const loginAsSlice = createSlice({
  name: 'loginAs',
  initialState: makeInitialLoginAsState,
  reducers: {
    /** A Super Admin logged in as a tenant user. Newest first, like the rest of the list. */
    sessionStarted: (state, action: PayloadAction<{ crm: CrmModule; session: LoginAsSession }>) => {
      state.sessions[action.payload.crm].unshift(action.payload.session)
    },
    sessionEnded: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; endedAt: string; endedByUserId: string }>,
    ) => {
      const { crm, id, endedAt, endedByUserId } = action.payload
      const session = state.sessions[crm].find((s) => s.id === id)
      // Only a session that is still active can be ended.
      if (!session || session.status !== 'ACTIVE') return
      session.status = 'TERMINATED'
      session.endedAt = endedAt
      session.endedByUserId = endedByUserId
    },
  },
})

export const { sessionStarted, sessionEnded } = loginAsSlice.actions
export const loginAsReducer = loginAsSlice.reducer

type WithLoginAs = { loginAs: LoginAsState }
export const selectLoginAsSessions = (state: WithLoginAs, crm: CrmModule) => state.loginAs.sessions[crm]
