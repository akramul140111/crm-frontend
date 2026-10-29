import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

/**
 * Local changes made on the Add-ons, AI governance, Compliance, Support and Infrastructure pages. The pages read their
 * rows from the sample data and lay these changes on top, per collection: a patch changes fields of one record, an
 * added record joins the list. Everything is in memory for the tab: nothing is sent to a server, a provider or a
 * billing system, and the sample data itself is never edited. The platform is common to both CRMs, so there is no CRM key;
 * the two data pages (Mortgage Data, Realtor Data) use collections of their own.
 */
export type OpsRecord = Record<string, unknown>

export interface AdminOpsState {
  /** Fields changed on a sample record: collection, then record id. */
  patches: Record<string, Record<string, OpsRecord>>
  /** Records added in this session, oldest first. */
  added: Record<string, OpsRecord[]>
}

export const makeInitialAdminOpsState = (): AdminOpsState => ({ patches: {}, added: {} })

export const adminOpsSlice = createSlice({
  name: 'adminOps',
  initialState: makeInitialAdminOpsState,
  reducers: {
    recordPatched: (state, action: PayloadAction<{ collection: string; id: string; changes: OpsRecord }>) => {
      const { collection, id, changes } = action.payload
      const patches = (state.patches[collection] ??= {})
      patches[id] = { ...(patches[id] ?? {}), ...changes }
    },
    recordAdded: (state, action: PayloadAction<{ collection: string; record: OpsRecord }>) => {
      const { collection, record } = action.payload
      const list = (state.added[collection] ??= [])
      if (typeof record.id !== 'string' || list.some((r) => r.id === record.id)) return
      list.push(record)
    },
  },
})

export const { recordPatched, recordAdded } = adminOpsSlice.actions
export const adminOpsReducer = adminOpsSlice.reducer

type WithAdminOps = { adminOps: AdminOpsState }
export const selectPatches = (state: WithAdminOps, collection: string) => state.adminOps.patches[collection]
export const selectAdded = (state: WithAdminOps, collection: string) => state.adminOps.added[collection]
