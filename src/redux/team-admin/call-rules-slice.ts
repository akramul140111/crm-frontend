import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { tenantSettings } from '@/mocks/modules/tenant-management'

/** When calls and texts may go out, in the contact's own time zone. */
export interface CallWindow {
  /** "08:00", 24 hours. */
  start: string
  end: string
  /** Whose clock the window is read on. The documentation has one basis: the lead's own time zone. */
  basis: 'LEAD_LOCAL_TIME_ZONE'
  weekendsAllowed: boolean
}

/** How often one contact may be reached, counted over `period`. */
export interface FrequencyCaps {
  smsPerContactPerWeek: number
  emailPerContactPerWeek: number
  aiVoiceCallsPerContactPerMonth: number
  period: 'ROLLING_7_DAYS'
}

export interface CallRules {
  tenantId: string
  callWindow: CallWindow
  frequencyCaps: FrequencyCaps
  updatedByUserId: string
  updatedAt: string
}

export interface CallRulesState {
  rules: CallRules[]
}

export const makeInitialCallRulesState = (): CallRulesState => ({
  rules: tenantSettings.map((t) => ({
    tenantId: t.tenantId,
    callWindow: { ...t.callWindow } as CallWindow,
    frequencyCaps: { ...t.frequencyCaps } as FrequencyCaps,
    updatedByUserId: t.updatedByUserId,
    updatedAt: t.updatedAt,
  })),
})

interface Stamp {
  tenantId: string
  byUserId: string
  at: string
}

/**
 * The call windows and frequency caps of each organization (`tenant-settings`): the guardrails that stop a call or text
 * going out at the wrong hour or too often. A change replaces the organization's own rules and nobody else's.
 */
export const callRulesSlice = createSlice({
  name: 'teamAdminCallRules',
  initialState: makeInitialCallRulesState,
  reducers: {
    callRulesSaved: (
      state,
      action: PayloadAction<Stamp & { callWindow: CallWindow; frequencyCaps: FrequencyCaps }>,
    ) => {
      const rules = state.rules.find((r) => r.tenantId === action.payload.tenantId)
      if (!rules) return
      rules.callWindow = action.payload.callWindow
      rules.frequencyCaps = action.payload.frequencyCaps
      rules.updatedByUserId = action.payload.byUserId
      rules.updatedAt = action.payload.at
    },
  },
})

export const { callRulesSaved } = callRulesSlice.actions
export const callRulesReducer = callRulesSlice.reducer

type WithRules = { teamAdminCallRules: CallRulesState }
export const selectCallRules = (state: WithRules, tenantId: string): CallRules | undefined =>
  state.teamAdminCallRules.rules.find((r) => r.tenantId === tenantId)
