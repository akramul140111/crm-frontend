import { describe, expect, it } from 'vitest'
import { permissionKeysFor } from '@/features/team-admin/navigation/access'
import { makeStore } from '@/redux/store'
import { actorCleared, actorSet } from '@/redux/team-admin/actor-slice'
import { leadDeleted, leadNoteAdded, leadsAssigned } from '@/redux/team-admin/leads-slice'
import { REQUIRED_PERMISSION, actorMay } from '@/redux/team-admin/permission-guard'
import { offerAccepted } from '@/redux/team-admin/records-slice'

const admin = { userId: 'user_010', roleId: 'role_team_admin', tenantId: 'tenant_001' }
const as = (roleId: string) => ({ ...admin, roleId })

describe('what a Team Admin holds', () => {
  const held = permissionKeysFor('role_team_admin', 'tenant_001')

  it('holds every lead permission', () => {
    for (const key of ['create', 'read', 'update', 'delete', 'assign', 'import', 'export'])
      expect(held.has('lead:' + key), key).toBe(true)
  })

  it('may create a loan file, a listing, an offer and a deal, and answer an offer', () => {
    for (const key of [
      'mortgage_loan:create',
      'listing:create',
      'offer:create',
      'offer:update',
      'transaction:create',
    ])
      expect(held.has(key), key).toBe(true)
  })

  it('still reads those records', () => {
    for (const key of ['mortgage_loan:read', 'listing:read', 'offer:read', 'transaction:read'])
      expect(held.has(key), key).toBe(true)
  })

  it('may change a loan file', () => {
    expect(held.has('mortgage_loan:update')).toBe(true)
  })

  it('was not given what it never had: updating a listing or deal, or anything of the platform', () => {
    for (const key of [
      'listing:update',
      'transaction:update',
      'property:create',
      'platform_settings:read',
      'platform_settings:update',
      'reseller:create',
      'reseller:read',
      'branding:update',
      'tenant:create',
      'tenant:suspend',
      'impersonation:execute',
      'subscription_plan:create',
      'financial_ledger:read',
      'compliance_global:update',
      'ai_model:deploy',
    ])
      expect(held.has(key), key).toBe(false)
  })

  it('is allowed every change the guard knows', () => {
    for (const type of Object.keys(REQUIRED_PERMISSION)) expect(actorMay(admin, type), type).toBe(true)
  })
})

describe('the other roles are as they were', () => {
  const keys = (roleId: string) =>
    [...permissionKeysFor(roleId, 'tenant_001')]
      .filter((k) => /^(lead|mortgage_loan|listing|offer|transaction):/.test(k))
      .sort()

  it('a loan officer makes and changes loan files, and no Realtor record', () => {
    expect(keys('role_loan_officer')).toEqual([
      'lead:create',
      'lead:read',
      'lead:update',
      'mortgage_loan:create',
      'mortgage_loan:read',
      'mortgage_loan:update',
    ])
  })

  it('a branch manager, an assistant, a processor and an underwriter create nothing', () => {
    expect(keys('role_branch_manager')).toEqual([
      'lead:assign',
      'lead:read',
      'lead:update',
      'mortgage_loan:read',
    ])
    expect(keys('role_assistant')).toEqual(['lead:read', 'lead:update'])
    expect(keys('role_loan_processor')).toEqual(['lead:read', 'mortgage_loan:read', 'mortgage_loan:update'])
    expect(keys('role_underwriter')).toEqual(['mortgage_loan:read', 'mortgage_loan:update'])
  })

  it('a White Label Admin holds none of them', () => {
    expect(keys('role_white_label_admin')).toEqual([])
  })
})

describe('actorMay', () => {
  it('allows a change that needs no permission, whoever acts', () => {
    expect(actorMay(null, 'teamAdminTasks/taskAdded')).toBe(true)
  })

  it('refuses a guarded change while nobody is signed in', () => {
    expect(actorMay(null, 'teamAdminRecords/loanCreated')).toBe(false)
  })

  it('needs the one permission, or any one of a list', () => {
    expect(actorMay(as('role_loan_officer'), 'teamAdminRecords/loanCreated')).toBe(true)
    expect(actorMay(as('role_loan_officer'), 'teamAdminRecords/listingCreated')).toBe(false)
    expect(actorMay(as('role_realtor'), 'teamAdminRecords/offerAccepted')).toBe(true)
    expect(actorMay(as('role_branch_manager'), 'teamAdminRecords/loanCreated')).toBe(false)
    expect(actorMay(as('role_branch_manager'), 'teamAdminLeads/leadsAssigned')).toBe(true)
    expect(actorMay(as('role_branch_manager'), 'teamAdminLeads/leadDeleted')).toBe(false)
    expect(actorMay(as('role_loan_processor'), 'teamAdminLeads/leadNoteAdded')).toBe(false)
    expect(actorMay(as('role_assistant'), 'teamAdminLeads/leadNoteAdded')).toBe(true)
    expect(actorMay(as('role_assistant'), 'teamAdminLeads/leadsAdded')).toBe(false)
    expect(actorMay(as('role_no_such_role'), 'teamAdminLeads/leadNoteAdded')).toBe(false)
  })
})

describe('the store', () => {
  const lead = (store: ReturnType<typeof makeStore>, id: string) =>
    store.getState().teamAdminLeads.leads.find((l) => l.id === id)
  const assign = leadsAssigned({
    leadIds: ['lead_008'],
    toUserId: 'user_012',
    toName: 'Someone',
    byUserId: 'user_010',
  })
  const note = leadNoteAdded({ leadId: 'lead_008', kind: 'NOTE', text: 'hello', byUserId: 'user_010' })

  it('drops a lead change while nobody is signed in', () => {
    const store = makeStore()
    const before = lead(store, 'lead_008')?.primaryAgentUserId
    store.dispatch(assign)
    expect(lead(store, 'lead_008')?.primaryAgentUserId).toBe(before)
  })

  it('lets a Team Admin assign, write a note and delete, and drops them for a role that may not', () => {
    const store = makeStore()
    store.dispatch(actorSet(as('role_loan_processor')))
    const events = store.getState().teamAdminLeads.events.length
    store.dispatch(assign)
    store.dispatch(note)
    store.dispatch(leadDeleted({ leadId: 'lead_008', byUserId: 'user_010' }))
    expect(store.getState().teamAdminLeads.events).toHaveLength(events)
    expect(lead(store, 'lead_008')).toBeDefined()

    store.dispatch(actorSet(admin))
    store.dispatch(note)
    expect(store.getState().teamAdminLeads.events).toHaveLength(events + 1)
    store.dispatch(assign)
    expect(lead(store, 'lead_008')?.primaryAgentUserId).toBe('user_012')
    store.dispatch(leadDeleted({ leadId: 'lead_008', byUserId: 'user_010' }))
    expect(lead(store, 'lead_008')).toBeUndefined()
    expect(store.getState().teamAdminLeads.events.some((e) => e.leadId === 'lead_008')).toBe(false)
    expect(store.getState().teamAdminLeads.collaborators.some((c) => c.leadId === 'lead_008')).toBe(false)
  })

  it('drops an accepted offer from a role that may not answer offers, and after sign-out', () => {
    const store = makeStore()
    const offer = { offerId: 'offer_013', at: '2026-07-01T00:00:00.000Z' }
    store.dispatch(actorSet({ userId: 'user_020', roleId: 'role_assistant', tenantId: 'tenant_002' }))
    store.dispatch(offerAccepted(offer))
    expect(store.getState().teamAdminRecords.answers).toEqual({})
    store.dispatch(actorSet({ userId: 'user_020', roleId: 'role_team_admin', tenantId: 'tenant_002' }))
    store.dispatch(actorCleared())
    store.dispatch(offerAccepted(offer))
    expect(store.getState().teamAdminRecords.answers).toEqual({})
  })

  it('keeps the same actor object when the same person is set again', () => {
    const store = makeStore()
    store.dispatch(actorSet(admin))
    const first = store.getState().teamAdminActor
    store.dispatch(actorSet({ ...admin }))
    expect(store.getState().teamAdminActor).toBe(first)
  })
})
