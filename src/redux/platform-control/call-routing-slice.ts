import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import { mortgageRoutingRules, realtorRoutingRules } from '@/mocks/platform-control/call-routing'
import type { RoutingRule, RoutingRuleStatus } from '@/mocks/platform-control/types'

/** Routing rules per CRM. Every action names the CRM, so a change can only reach that CRM's rules. */
export type CallRoutingState = { rules: Record<CrmModule, RoutingRule[]> }

/** A copy that shares no array with the mock data, so changes never reach it. */
const copyRule = (rule: RoutingRule): RoutingRule => ({
  ...rule,
  conditions: rule.conditions.map((condition) => ({ ...condition })),
  businessHours: { ...rule.businessHours, days: [...rule.businessHours.days] },
})

export const makeInitialCallRoutingState = (): CallRoutingState => ({
  rules: {
    mortgage: mortgageRoutingRules.map(copyRule),
    realtor: realtorRoutingRules.map(copyRule),
  },
})

export type RuleChanges = Partial<
  Omit<RoutingRule, 'id' | 'crm' | 'sourceRuleId' | 'updatedAt' | 'updatedByUserId'>
>

interface Stamp {
  updatedAt: string
  updatedByUserId: string
}

export const callRoutingSlice = createSlice({
  name: 'callRouting',
  initialState: makeInitialCallRoutingState,
  reducers: {
    ruleAdded: (state, action: PayloadAction<RoutingRule>) => {
      state.rules[action.payload.crm].push(action.payload)
    },
    ruleUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: RuleChanges } & Stamp>,
    ) => {
      const { crm, id, changes, updatedAt, updatedByUserId } = action.payload
      const rule = state.rules[crm].find((r) => r.id === id)
      if (rule) Object.assign(rule, changes, { updatedAt, updatedByUserId })
    },
    ruleStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: RoutingRuleStatus } & Stamp>,
    ) => {
      const { crm, id, status, updatedAt, updatedByUserId } = action.payload
      const rule = state.rules[crm].find((r) => r.id === id)
      if (rule) Object.assign(rule, { status, updatedAt, updatedByUserId })
    },
  },
})

export const { ruleAdded, ruleUpdated, ruleStatusChanged } = callRoutingSlice.actions
export const callRoutingReducer = callRoutingSlice.reducer

type WithCallRouting = { callRouting: CallRoutingState }
export const selectRoutingRules = (state: WithCallRouting, crm: CrmModule) => state.callRouting.rules[crm]
