import { createSlice, current, type PayloadAction } from '@reduxjs/toolkit'
import {
  allowedChanges,
  emptyDisclosures,
  lockedFields,
  mergeDisclosures,
  usageOf,
  versionNameTaken,
  type Disclosure,
  type DisclosureState,
} from '@/features/team-admin/outreach/disclosure-model'

/**
 * The consent disclosure versions an organization added or changed in this browser tab, over the sample ones. Nothing is
 * sent anywhere. The store refuses what the rules refuse, even if a screen offered it: a version belongs to one organization,
 * a platform version is never changed, a name is not used twice, and a version that consent records agreed to keeps its text.
 */
export type ComplianceState = DisclosureState

export const makeInitialComplianceState = (): ComplianceState => emptyDisclosures()

export const complianceSlice = createSlice({
  name: 'teamAdminCompliance',
  initialState: makeInitialComplianceState,
  reducers: {
    /** A new version of an organization. Refused without an owner, with an id that exists, or with a name that is taken. */
    disclosureAdded: (state, action: PayloadAction<Disclosure>) => {
      const version = action.payload
      if (version.tenantId === null) return
      const all = mergeDisclosures(current(state))
      if (all.some((v) => v.id === version.id)) return
      if (versionNameTaken(version.version, version.tenantId, all)) return
      state.added.push(version)
    },
    /** Changes a version of an organization. Refused for a platform version, one that does not exist, or a name that is taken. */
    disclosureUpdated: (state, action: PayloadAction<{ id: string; changes: Partial<Disclosure> }>) => {
      const { id, changes } = action.payload
      const existing = mergeDisclosures(current(state)).find((v) => v.id === id)
      if (!existing || existing.tenantId === null) return
      const kept = allowedChanges(changes, lockedFields(usageOf(id).total))
      if (
        kept.version !== undefined &&
        versionNameTaken(kept.version, existing.tenantId, mergeDisclosures(current(state)), id)
      )
        return
      state.edits[id] = { ...state.edits[id], ...kept }
    },
  },
})

export const { disclosureAdded, disclosureUpdated } = complianceSlice.actions
export const complianceReducer = complianceSlice.reducer

type WithCompliance = { teamAdminCompliance: ComplianceState }
export const selectComplianceState = (state: WithCompliance) => state.teamAdminCompliance
