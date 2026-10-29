import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import { mortgageRateLimitPolicies, realtorRateLimitPolicies } from '@/mocks/platform-control/rate-limits'
import type { RateLimitPolicy, RateLimitStatus } from '@/mocks/platform-control/types'

/** Policies are kept per CRM. Every action names the CRM, so a change can only reach that CRM's list. */
export type RateLimitsState = { policies: Record<CrmModule, RateLimitPolicy[]> }

export const makeInitialRateLimitsState = (): RateLimitsState => ({
  policies: {
    mortgage: mortgageRateLimitPolicies.map((policy) => ({ ...policy })),
    realtor: realtorRateLimitPolicies.map((policy) => ({ ...policy })),
  },
})

export type PolicyChanges = Partial<
  Pick<RateLimitPolicy, 'name' | 'description' | 'resource' | 'scope' | 'limit' | 'window' | 'status'>
>

interface Stamp {
  updatedAt: string
  updatedByUserId: string
}

export const rateLimitsSlice = createSlice({
  name: 'rateLimits',
  initialState: makeInitialRateLimitsState,
  reducers: {
    policyAdded: (state, action: PayloadAction<RateLimitPolicy>) => {
      state.policies[action.payload.crm].push(action.payload)
    },
    policyUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: PolicyChanges } & Stamp>,
    ) => {
      const { crm, id, changes, updatedAt, updatedByUserId } = action.payload
      const policy = state.policies[crm].find((p) => p.id === id)
      if (policy) Object.assign(policy, changes, { updatedAt, updatedByUserId })
    },
    policyStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: RateLimitStatus } & Stamp>,
    ) => {
      const { crm, id, status, updatedAt, updatedByUserId } = action.payload
      const policy = state.policies[crm].find((p) => p.id === id)
      if (policy) Object.assign(policy, { status, updatedAt, updatedByUserId })
    },
  },
})

export const { policyAdded, policyUpdated, policyStatusChanged } = rateLimitsSlice.actions
export const rateLimitsReducer = rateLimitsSlice.reducer

type WithRateLimits = { rateLimits: RateLimitsState }
export const selectRateLimitPolicies = (state: WithRateLimits, crm: CrmModule) =>
  state.rateLimits.policies[crm]
