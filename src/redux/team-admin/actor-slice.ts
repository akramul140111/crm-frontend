import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

/** The signed-in person the Team Admin screens act for: who they are, their role and their organization. */
export interface Actor {
  userId: string
  roleId: string
  tenantId: string
}

/**
 * Who is acting in the Team Admin area, as the signed-in session says. The screens put it here once the session has loaded,
 * so the store can refuse a change the person's role does not allow (see `permission-guard.ts`). It is null until then, and
 * a change is refused while it is null.
 */
export type ActorState = Actor | null

export const actorSlice = createSlice({
  name: 'teamAdminActor',
  initialState: null as ActorState,
  reducers: {
    actorSet: (state, action: PayloadAction<Actor>) => {
      const next = action.payload
      // The same person again changes nothing, so no screen draws again.
      if (
        state &&
        state.userId === next.userId &&
        state.roleId === next.roleId &&
        state.tenantId === next.tenantId
      )
        return state
      return next
    },
    actorCleared: () => null,
  },
})

export const { actorSet, actorCleared } = actorSlice.actions
export const actorReducer = actorSlice.reducer

type WithActor = { teamAdminActor: ActorState }
export const selectActor = (state: WithActor) => state.teamAdminActor
