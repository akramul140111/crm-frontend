import { describe, expect, it } from 'vitest'
import { makeStore } from '@/redux/store'
import {
  callRoutingReducer,
  makeInitialCallRoutingState,
  ruleAdded,
  ruleStatusChanged,
  ruleUpdated,
  selectRoutingRules,
} from '@/redux/platform-control/call-routing-slice'
import {
  directoryReducer,
  makeInitialDirectoryState,
  selectPlatformTeams,
  selectPlatformUsers,
  teamAdded,
  teamStatusChanged,
  teamUpdated,
  userStatusChanged,
  userUpdated,
} from '@/redux/platform-control/directory-slice'
import {
  loginAsReducer,
  makeInitialLoginAsState,
  selectLoginAsSessions,
  sessionEnded,
} from '@/redux/platform-control/login-as-slice'
import {
  makeInitialRateLimitsState,
  policyAdded,
  policyStatusChanged,
  policyUpdated,
  rateLimitsReducer,
  selectRateLimitPolicies,
} from '@/redux/platform-control/rate-limits-slice'
import {
  makeInitialRulesPermissionsState,
  permissionsChanged,
  ruleAdded as globalRuleAdded,
  ruleStatusChanged as globalRuleStatusChanged,
  ruleUpdated as globalRuleUpdated,
  roleAdded,
  roleRemoved,
  rulesPermissionsReducer,
  selectGlobalRules,
  selectMatrix,
  selectRoles,
} from '@/redux/platform-control/rules-permissions-slice'
import { mortgageRateLimitPolicies, realtorRateLimitPolicies } from '@/mocks/platform-control/rate-limits'
import { mortgageRoutingRules, realtorRoutingRules } from '@/mocks/platform-control/call-routing'
import { scopeAt } from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { rbacRoles, type RbacRole } from '@/mocks/platform-control/rbac-matrix'

const STAMP = { updatedAt: '2026-11-01T10:00:00.000Z', updatedByUserId: 'user_001' }

describe('rate limits slice', () => {
  const state = () => makeInitialRateLimitsState()

  it('starts with each CRM’s own policies', () => {
    const s = state()
    expect(s.policies.mortgage).toHaveLength(mortgageRateLimitPolicies.length)
    expect(s.policies.realtor).toHaveLength(realtorRateLimitPolicies.length)
  })

  it('adds a policy to the CRM named in it and leaves the other alone', () => {
    const realtorBefore = state().policies.realtor
    const next = rateLimitsReducer(
      state(),
      policyAdded({ ...mortgageRateLimitPolicies[0], id: 'rl_mtg_099', crm: 'mortgage' }),
    )
    expect(next.policies.mortgage.map((p) => p.id)).toContain('rl_mtg_099')
    expect(next.policies.realtor).toEqual(realtorBefore)
  })

  it('changes a policy of one CRM only, and stamps who and when', () => {
    const s = state()
    const id = s.policies.mortgage[0].id
    const next = rateLimitsReducer(s, policyUpdated({ crm: 'mortgage', id, changes: { limit: 5 }, ...STAMP }))
    expect(next.policies.mortgage[0]).toMatchObject({ limit: 5, ...STAMP })
    expect(next.policies.realtor).toEqual(s.policies.realtor)
  })

  it('does nothing when the id belongs to the other CRM', () => {
    const s = state()
    const realtorId = s.policies.realtor[0].id
    const next = rateLimitsReducer(
      s,
      policyUpdated({ crm: 'mortgage', id: realtorId, changes: { limit: 1 }, ...STAMP }),
    )
    expect(next).toEqual(s)
  })

  it('does nothing for an unknown id', () => {
    const s = state()
    expect(
      rateLimitsReducer(
        s,
        policyStatusChanged({ crm: 'mortgage', id: 'nope', status: 'DISABLED', ...STAMP }),
      ),
    ).toEqual(s)
  })

  it('enables and disables a policy', () => {
    const s = state()
    const id = s.policies.realtor[0].id
    const off = rateLimitsReducer(
      s,
      policyStatusChanged({ crm: 'realtor', id, status: 'DISABLED', ...STAMP }),
    )
    expect(off.policies.realtor[0].status).toBe('DISABLED')
    const on = rateLimitsReducer(off, policyStatusChanged({ crm: 'realtor', id, status: 'ACTIVE', ...STAMP }))
    expect(on.policies.realtor[0].status).toBe('ACTIVE')
  })

  it('never changes the mock data itself', () => {
    const before = JSON.stringify(mortgageRateLimitPolicies)
    const s = state()
    rateLimitsReducer(
      s,
      policyUpdated({ crm: 'mortgage', id: s.policies.mortgage[0].id, changes: { limit: 1 }, ...STAMP }),
    )
    expect(JSON.stringify(mortgageRateLimitPolicies)).toBe(before)
  })

  it('is read per CRM through the store', () => {
    const store = makeStore()
    store.dispatch(policyAdded({ ...mortgageRateLimitPolicies[0], id: 'rl_mtg_099', crm: 'mortgage' }))
    expect(selectRateLimitPolicies(store.getState(), 'mortgage').map((p) => p.id)).toContain('rl_mtg_099')
    expect(selectRateLimitPolicies(store.getState(), 'realtor').map((p) => p.id)).not.toContain('rl_mtg_099')
  })
})

describe('call routing slice', () => {
  const state = () => makeInitialCallRoutingState()

  it('starts with each CRM’s own rules', () => {
    expect(state().rules.mortgage).toHaveLength(mortgageRoutingRules.length)
    expect(state().rules.realtor).toHaveLength(realtorRoutingRules.length)
  })

  it('adds, edits and switches a rule in one CRM without touching the other', () => {
    const s = state()
    const realtorBefore = JSON.stringify(s.rules.realtor)
    let next = callRoutingReducer(
      s,
      ruleAdded({ ...mortgageRoutingRules[0], id: 'rt_mtg_099', priority: 50 }),
    )
    next = callRoutingReducer(
      next,
      ruleUpdated({ crm: 'mortgage', id: 'rt_mtg_099', changes: { name: 'Renamed' }, ...STAMP }),
    )
    next = callRoutingReducer(
      next,
      ruleStatusChanged({ crm: 'mortgage', id: 'rt_mtg_099', status: 'INACTIVE', ...STAMP }),
    )
    const added = next.rules.mortgage.find((r) => r.id === 'rt_mtg_099')
    expect(added).toMatchObject({ name: 'Renamed', status: 'INACTIVE', ...STAMP })
    expect(JSON.stringify(next.rules.realtor)).toBe(realtorBefore)
  })

  it('does nothing when the rule is in the other CRM', () => {
    const s = state()
    const next = callRoutingReducer(
      s,
      ruleStatusChanged({ crm: 'realtor', id: 'rt_mtg_001', status: 'INACTIVE', ...STAMP }),
    )
    expect(next).toEqual(s)
  })

  it('does not share arrays with the mock data, so editing one cannot change it', () => {
    const s = state()
    s.rules.mortgage[0].businessHours.days.push('SUN')
    s.rules.mortgage[0].conditions.push({ field: 'LANGUAGE', operator: 'IS', value: 'x' })
    expect(mortgageRoutingRules[0].businessHours.days).not.toContain('SUN')
    expect(mortgageRoutingRules[0].conditions.some((c) => c.value === 'x')).toBe(false)
  })

  it('is read per CRM through the store', () => {
    const store = makeStore()
    expect(selectRoutingRules(store.getState(), 'mortgage')).toHaveLength(mortgageRoutingRules.length)
    expect(selectRoutingRules(store.getState(), 'realtor')).toHaveLength(realtorRoutingRules.length)
  })
})

describe('login as slice', () => {
  const state = () => makeInitialLoginAsState()
  const activeId = (crm: 'mortgage' | 'realtor') =>
    state().sessions[crm].find((s) => s.status === 'ACTIVE')!.id

  it('ends an active session of its CRM and records who ended it', () => {
    const id = activeId('realtor')
    const next = loginAsReducer(
      state(),
      sessionEnded({ crm: 'realtor', id, endedAt: STAMP.updatedAt, endedByUserId: 'user_002' }),
    )
    const ended = next.sessions.realtor.find((s) => s.id === id)
    expect(ended).toMatchObject({ status: 'TERMINATED', endedAt: STAMP.updatedAt, endedByUserId: 'user_002' })
  })

  it('leaves the other CRM’s sessions alone', () => {
    const s = state()
    const next = loginAsReducer(
      s,
      sessionEnded({
        crm: 'realtor',
        id: activeId('realtor'),
        endedAt: STAMP.updatedAt,
        endedByUserId: 'user_001',
      }),
    )
    expect(next.sessions.mortgage).toEqual(s.sessions.mortgage)
  })

  it('does not end a session that is not active', () => {
    const s = state()
    const ended = s.sessions.mortgage.find((x) => x.status === 'ENDED')!
    const next = loginAsReducer(
      s,
      sessionEnded({ crm: 'mortgage', id: ended.id, endedAt: STAMP.updatedAt, endedByUserId: 'user_001' }),
    )
    expect(next).toEqual(s)
  })

  it('cannot end a session through the wrong CRM', () => {
    const s = state()
    const next = loginAsReducer(
      s,
      sessionEnded({
        crm: 'mortgage',
        id: activeId('realtor'),
        endedAt: STAMP.updatedAt,
        endedByUserId: 'user_001',
      }),
    )
    expect(next).toEqual(s)
  })

  it('does nothing for an unknown id', () => {
    const s = state()
    expect(
      loginAsReducer(
        s,
        sessionEnded({ crm: 'mortgage', id: 'nope', endedAt: STAMP.updatedAt, endedByUserId: 'u' }),
      ),
    ).toEqual(s)
  })

  it('is read per CRM through the store', () => {
    const store = makeStore()
    expect(selectLoginAsSessions(store.getState(), 'mortgage').every((s) => s.crm === 'mortgage')).toBe(true)
  })
})

describe('directory slice', () => {
  const state = () => makeInitialDirectoryState()

  it('starts with every user and team', () => {
    expect(state().users).toHaveLength(35)
    expect(state().teams).toHaveLength(12)
  })

  it('updates a user’s details and changes a status', () => {
    const s = state()
    const id = s.users[0].id
    let next = directoryReducer(s, userUpdated({ id, changes: { title: 'Chief', crms: ['mortgage'] } }))
    next = directoryReducer(next, userStatusChanged({ id, status: 'DEACTIVATED' }))
    expect(next.users[0]).toMatchObject({ title: 'Chief', crms: ['mortgage'], status: 'DEACTIVATED' })
    expect(next.users[1]).toEqual(s.users[1])
  })

  it('ignores an unknown user', () => {
    const s = state()
    expect(directoryReducer(s, userStatusChanged({ id: 'nope', status: 'ACTIVE' }))).toEqual(s)
  })

  it('adds a team, and changes its status and details', () => {
    const s = state()
    const team = { ...s.teams[0], id: 'team_013', name: 'New team' }
    let next = directoryReducer(s, teamAdded(team))
    next = directoryReducer(next, teamStatusChanged({ id: 'team_013', status: 'INACTIVE' }))
    next = directoryReducer(next, teamUpdated({ id: 'team_013', changes: { name: 'Renamed' } }))
    expect(next.teams).toHaveLength(13)
    expect(next.teams[12]).toMatchObject({ name: 'Renamed', status: 'INACTIVE' })
  })

  it('keeps the manager a member when the manager changes', () => {
    const s = state()
    const team = s.teams[0]
    const next = directoryReducer(s, teamUpdated({ id: team.id, changes: { managerUserId: 'user_999' } }))
    expect(next.teams[0].memberIds).toContain('user_999')
    expect(next.teams[0].memberIds).toContain(team.managerUserId)
  })

  it('does not change what other stores start with', () => {
    const a = state()
    directoryReducer(a, userUpdated({ id: a.users[0].id, changes: { title: 'Changed' } }))
    expect(state().users[0].title).not.toBe('Changed')
  })

  it('is read through the store', () => {
    const store = makeStore()
    expect(selectPlatformUsers(store.getState())).toHaveLength(35)
    expect(selectPlatformTeams(store.getState())).toHaveLength(12)
  })
})

describe('rules and permissions slice', () => {
  const state = () => makeInitialRulesPermissionsState()

  it('starts with the global rules and the permission matrix', () => {
    const s = state()
    expect(s.rules.length).toBeGreaterThan(10)
    expect(Object.keys(s.matrix)).toHaveLength(234)
    expect(s.matrix['platform.tenant.provision']).toHaveLength(19)
  })

  it('adds, edits and switches a rule', () => {
    const s = state()
    const rule = { ...s.rules[0], id: 'rule_099', name: 'Mine' }
    let next = rulesPermissionsReducer(s, globalRuleAdded(rule))
    next = rulesPermissionsReducer(
      next,
      globalRuleUpdated({ id: 'rule_099', changes: { name: 'Renamed', crms: ['realtor'] }, ...STAMP }),
    )
    next = rulesPermissionsReducer(
      next,
      globalRuleStatusChanged({ id: 'rule_099', status: 'INACTIVE', ...STAMP }),
    )
    expect(next.rules.at(-1)).toMatchObject({
      name: 'Renamed',
      crms: ['realtor'],
      status: 'INACTIVE',
      ...STAMP,
    })
  })

  it('applies permission changes: gives a scope and removes one', () => {
    const next = rulesPermissionsReducer(
      state(),
      permissionsChanged([
        { permissionKey: 'lead.read', roleCode: 'LO', scope: 'T' },
        { permissionKey: 'lead.read', roleCode: 'LOA', scope: null },
      ]),
    )
    expect(scopeAt(next.matrix, 'lead.read', 'LO', rbacRoles)).toBe('T')
    expect(scopeAt(next.matrix, 'lead.read', 'LOA', rbacRoles)).toBeNull()
    expect(scopeAt(next.matrix, 'lead.read', 'BM', rbacRoles)).toBe('B')
  })

  it('ignores a permission key it does not know', () => {
    const s = state()
    const next = rulesPermissionsReducer(
      s,
      permissionsChanged([{ permissionKey: 'not.a.permission', roleCode: 'LO', scope: 'T' }]),
    )
    expect(next.matrix).toEqual(s.matrix)
  })

  it('does not change another permission or role when one is changed', () => {
    const s = state()
    const next = rulesPermissionsReducer(
      s,
      permissionsChanged([{ permissionKey: 'lead.read', roleCode: 'AGT', scope: 'T' }]),
    )
    expect(next.matrix['lead.update']).toEqual(s.matrix['lead.update'])
    expect(scopeAt(next.matrix, 'lead.read', 'LO', rbacRoles)).toBe(
      scopeAt(s.matrix, 'lead.read', 'LO', rbacRoles),
    )
  })

  it('starts each store from a fresh matrix', () => {
    const a = state()
    a.matrix['lead.read'] = 'leak'
    expect(state().matrix['lead.read']).not.toBe('leak')
  })

  it('is read through the store', () => {
    const store = makeStore()
    expect(selectGlobalRules(store.getState()).length).toBeGreaterThan(10)
    expect(Object.keys(selectMatrix(store.getState()))).toHaveLength(234)
  })
})

describe('adding and removing roles', () => {
  const state = () => makeInitialRulesPermissionsState()
  const role = (overrides: Partial<RbacRole> = {}): RbacRole => ({
    code: 'SU',
    name: 'Senior Underwriter',
    roleClass: 'Internal',
    custom: true,
    ...overrides,
  })

  it('starts with the 19 roles of the PDF, in column order', () => {
    const s = state()
    expect(s.roles.map((r) => r.code)).toEqual(rbacRoles.map((r) => r.code))
    expect(s.roles.some((r) => r.custom)).toBe(false)
  })

  it('adds a role as a new column with no access', () => {
    const next = rulesPermissionsReducer(state(), roleAdded({ role: role() }))
    expect(next.roles).toHaveLength(20)
    for (const cells of Object.values(next.matrix)) {
      expect(cells).toHaveLength(20)
      expect(cells[19]).toBe('.')
    }
  })

  it('copies another role’s scopes into the new column', () => {
    const next = rulesPermissionsReducer(state(), roleAdded({ role: role(), copyFromCode: 'UW' }))
    expect(scopeAt(next.matrix, 'loan.decision.issue', 'SU', next.roles)).toBe('T')
    expect(scopeAt(next.matrix, 'lead.read', 'SU', next.roles)).toBe(
      scopeAt(next.matrix, 'lead.read', 'UW', next.roles),
    )
  })

  it('keeps only the scopes the new role’s type may hold', () => {
    const external = role({ code: 'EXT', roleClass: 'Customer' })
    const fromInternal = rulesPermissionsReducer(state(), roleAdded({ role: external, copyFromCode: 'LO' }))
    for (const key of Object.keys(fromInternal.matrix)) {
      expect([null, 'L', 'S'], key).toContain(scopeAt(fromInternal.matrix, key, 'EXT', fromInternal.roles))
    }
    const internal = rulesPermissionsReducer(state(), roleAdded({ role: role(), copyFromCode: 'SA' }))
    // The Super Admin's scope A is never copied to another role.
    expect(Object.values(internal.matrix).every((cells) => cells[19] !== 'A')).toBe(true)
  })

  it('never gives a new role a permission that is denied to every role', () => {
    const next = rulesPermissionsReducer(state(), roleAdded({ role: role(), copyFromCode: 'TA' }))
    for (const key of ['consent.override', 'ofac.override', 'audit.modify', 'task.snooze_compliance']) {
      expect(scopeAt(next.matrix, key, 'SU', next.roles)).toBeNull()
    }
  })

  it('leaves the other roles’ cells as they were', () => {
    const before = state()
    const next = rulesPermissionsReducer(before, roleAdded({ role: role(), copyFromCode: 'UW' }))
    for (const key of Object.keys(before.matrix))
      expect(next.matrix[key].slice(0, 19)).toBe(before.matrix[key])
  })

  it('ignores a copy source it does not know, and a code that already exists', () => {
    const s = state()
    const unknown = rulesPermissionsReducer(s, roleAdded({ role: role(), copyFromCode: 'NOPE' }))
    expect(unknown.roles).toHaveLength(20)
    expect(Object.values(unknown.matrix).every((cells) => cells[19] === '.')).toBe(true)
    const duplicate = rulesPermissionsReducer(s, roleAdded({ role: role({ code: 'LO' }) }))
    expect(duplicate).toEqual(s)
  })

  it('lets the new role’s permissions be changed', () => {
    let next = rulesPermissionsReducer(state(), roleAdded({ role: role() }))
    next = rulesPermissionsReducer(
      next,
      permissionsChanged([{ permissionKey: 'lead.read', roleCode: 'SU', scope: 'B' }]),
    )
    expect(scopeAt(next.matrix, 'lead.read', 'SU', next.roles)).toBe('B')
    expect(scopeAt(next.matrix, 'lead.read', 'SELL', next.roles)).toBe(
      scopeAt(state().matrix, 'lead.read', 'SELL', rbacRoles),
    )
  })

  it('removes a custom role and its column, keeping the others aligned', () => {
    let next = rulesPermissionsReducer(state(), roleAdded({ role: role(), copyFromCode: 'UW' }))
    next = rulesPermissionsReducer(
      next,
      roleAdded({ role: role({ code: 'AUD', name: 'Auditor' }), copyFromCode: 'COMP' }),
    )
    const audit = scopeAt(next.matrix, 'audit.read', 'AUD', next.roles)
    next = rulesPermissionsReducer(next, roleRemoved('SU'))
    expect(next.roles.map((r) => r.code).slice(19)).toEqual(['AUD'])
    expect(Object.values(next.matrix).every((cells) => cells.length === 20)).toBe(true)
    expect(scopeAt(next.matrix, 'audit.read', 'AUD', next.roles)).toBe(audit)
    expect(scopeAt(next.matrix, 'loan.decision.issue', 'SU', next.roles)).toBeNull()
  })

  it('does not remove a preset role or an unknown one', () => {
    const s = state()
    expect(rulesPermissionsReducer(s, roleRemoved('LO'))).toEqual(s)
    expect(rulesPermissionsReducer(s, roleRemoved('NOPE'))).toEqual(s)
  })

  it('keeps one store’s added role out of the next store', () => {
    const a = rulesPermissionsReducer(state(), roleAdded({ role: role() }))
    expect(a.roles).toHaveLength(20)
    expect(state().roles).toHaveLength(19)
  })

  it('is read through the store', () => {
    const store = makeStore()
    expect(selectRoles(store.getState())).toHaveLength(19)
  })
})
