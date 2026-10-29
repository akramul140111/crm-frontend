import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  allowedScopes,
  seedMatrix,
  withScope,
  type PermissionChange,
} from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { globalRules } from '@/mocks/platform-control/global-rules'
import {
  rbacPermissions,
  rbacRoles,
  type RbacRole,
  type RbacScope,
} from '@/mocks/platform-control/rbac-matrix'
import type { GlobalRule, GlobalRuleStatus } from '@/mocks/platform-control/types'

export interface RulesPermissionsState {
  rules: GlobalRule[]
  /** The roles, in matrix column order: the 19 of the PDF, then the custom roles in the order added. */
  roles: RbacRole[]
  /** The permission matrix: for each permission key, one scope (or `.`) per role in `roles` order. */
  matrix: Record<string, string>
}

export const makeInitialRulesPermissionsState = (): RulesPermissionsState => ({
  rules: globalRules.map((rule) => ({ ...rule, crms: [...rule.crms] })),
  roles: rbacRoles.map((role) => ({ ...role })),
  matrix: seedMatrix(),
})

export type GlobalRuleChanges = Partial<
  Pick<GlobalRule, 'name' | 'description' | 'category' | 'crms' | 'status'>
>

interface Stamp {
  updatedAt: string
  updatedByUserId: string
}

export const rulesPermissionsSlice = createSlice({
  name: 'rulesPermissions',
  initialState: makeInitialRulesPermissionsState,
  reducers: {
    ruleAdded: (state, action: PayloadAction<GlobalRule>) => {
      state.rules.push(action.payload)
    },
    ruleUpdated: (state, action: PayloadAction<{ id: string; changes: GlobalRuleChanges } & Stamp>) => {
      const { id, changes, updatedAt, updatedByUserId } = action.payload
      const rule = state.rules.find((r) => r.id === id)
      if (rule) Object.assign(rule, changes, { updatedAt, updatedByUserId })
    },
    ruleStatusChanged: (state, action: PayloadAction<{ id: string; status: GlobalRuleStatus } & Stamp>) => {
      const { id, status, updatedAt, updatedByUserId } = action.payload
      const rule = state.rules.find((r) => r.id === id)
      if (rule) Object.assign(rule, { status, updatedAt, updatedByUserId })
    },
    permissionsChanged: (state, action: PayloadAction<PermissionChange[]>) => {
      for (const { permissionKey, roleCode, scope } of action.payload) {
        const cells = state.matrix[permissionKey]
        if (cells !== undefined) {
          state.matrix[permissionKey] = withScope(cells, roleCode, scope, state.roles)
        }
      }
    },
    /**
     * Adds a role as a new matrix column. With `copyFromCode` it starts with that role's permissions, keeping
     * only the scopes its own type may hold; otherwise it starts with none.
     */
    roleAdded: (state, action: PayloadAction<{ role: RbacRole; copyFromCode?: string }>) => {
      const { role, copyFromCode } = action.payload
      if (state.roles.some((r) => r.code === role.code)) return
      const source = copyFromCode ? state.roles.findIndex((r) => r.code === copyFromCode) : -1
      for (const permission of rbacPermissions) {
        const cells = state.matrix[permission.key]
        const copied = source >= 0 ? cells[source] : '.'
        const keep =
          copied !== '.' && allowedScopes(role, permission).includes(copied as RbacScope) ? copied : '.'
        state.matrix[permission.key] = cells + keep
      }
      state.roles.push({ ...role })
    },
    /** Removes a custom role and its matrix column. The 19 roles of the PDF cannot be removed. */
    roleRemoved: (state, action: PayloadAction<string>) => {
      const index = state.roles.findIndex((r) => r.code === action.payload)
      if (index < 0 || !state.roles[index].custom) return
      for (const key of Object.keys(state.matrix)) {
        const cells = state.matrix[key]
        state.matrix[key] = cells.slice(0, index) + cells.slice(index + 1)
      }
      state.roles.splice(index, 1)
    },
  },
})

export const { ruleAdded, ruleUpdated, ruleStatusChanged, permissionsChanged, roleAdded, roleRemoved } =
  rulesPermissionsSlice.actions
export const rulesPermissionsReducer = rulesPermissionsSlice.reducer

type WithRulesPermissions = { rulesPermissions: RulesPermissionsState }
export const selectGlobalRules = (state: WithRulesPermissions) => state.rulesPermissions.rules
export const selectRoles = (state: WithRulesPermissions) => state.rulesPermissions.roles
export const selectMatrix = (state: WithRulesPermissions) => state.rulesPermissions.matrix
