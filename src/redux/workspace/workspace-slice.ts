import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

import type { CrmModule } from '@/lib/crm-module'

export interface WorkspaceState {
  /** The CRM the Super Admin is currently working in. Module-specific pages and navigation follow it. */
  crm: CrmModule
}

export const initialWorkspaceState: WorkspaceState = { crm: 'mortgage' }

export const workspaceSlice = createSlice({
  name: 'workspace',
  initialState: initialWorkspaceState,
  reducers: {
    setCrm: (state, action: PayloadAction<CrmModule>) => {
      state.crm = action.payload
    },
  },
})

export const { setCrm } = workspaceSlice.actions
export const workspaceReducer = workspaceSlice.reducer
