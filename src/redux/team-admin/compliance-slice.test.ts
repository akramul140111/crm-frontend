import { describe, expect, it } from 'vitest'
import { permissionKeysFor } from '@/features/team-admin/navigation/access'
import { mergeDisclosures, type Disclosure } from '@/features/team-admin/outreach/disclosure-model'
import { makeStore } from '@/redux/store'
import { actorSet } from '@/redux/team-admin/actor-slice'
import { disclosureAdded, disclosureUpdated } from '@/redux/team-admin/compliance-slice'
import { actorMay } from '@/redux/team-admin/permission-guard'

const admin = { userId: 'user_010', roleId: 'role_team_admin', tenantId: 'tenant_001' }
const version = (patch: Partial<Disclosure> = {}): Disclosure => ({
  id: 'consent_version_004',
  tenantId: 'tenant_001',
  version: 'v2026.2',
  channels: ['SMS'],
  summary: 'I agree to be contacted by text about my loan.',
  effectiveFrom: '2026-12-01',
  effectiveTo: null,
  status: 'ACTIVE',
  validityMonths: 12,
  publishedByUserId: 'user_010',
  ...patch,
})
const signedIn = (actor = admin) => {
  const store = makeStore()
  store.dispatch(actorSet(actor))
  return store
}
const merged = (store: ReturnType<typeof makeStore>) => mergeDisclosures(store.getState().teamAdminCompliance)

describe('the permission', () => {
  it('is held by the Team Admin and the Super Admin, and by no other role', () => {
    for (const key of ['consent_disclosure:create', 'consent_disclosure:update']) {
      expect(permissionKeysFor('role_team_admin', 'tenant_001').has(key), key).toBe(true)
      expect(permissionKeysFor('role_super_admin', null).has(key), key).toBe(true)
      for (const role of [
        'role_branch_manager',
        'role_loan_officer',
        'role_loan_processor',
        'role_underwriter',
        'role_realtor',
        'role_assistant',
        'role_white_label_admin',
        'role_platform_support',
        'role_referral_partner',
      ])
        expect(permissionKeysFor(role, 'tenant_001').has(key), `${role} ${key}`).toBe(false)
    }
  })

  it('does not give the Team Admin consent_record:create, so it still cannot record consent', () => {
    expect(permissionKeysFor('role_team_admin', 'tenant_001').has('consent_record:create')).toBe(false)
  })

  it('is what the store asks of each change', () => {
    expect(actorMay(admin, 'teamAdminCompliance/disclosureAdded')).toBe(true)
    expect(actorMay(admin, 'teamAdminCompliance/disclosureUpdated')).toBe(true)
    expect(actorMay({ ...admin, roleId: 'role_branch_manager' }, 'teamAdminCompliance/disclosureAdded')).toBe(
      false,
    )
    expect(actorMay(null, 'teamAdminCompliance/disclosureUpdated')).toBe(false)
  })
})

describe('adding a version in the store', () => {
  it('keeps a version of the organization, for a Team Admin', () => {
    const store = signedIn()
    store.dispatch(disclosureAdded(version()))
    expect(merged(store).find((v) => v.id === 'consent_version_004')?.version).toBe('v2026.2')
  })

  it('drops it for a role without the permission, and when nobody is signed in', () => {
    const other = signedIn({ ...admin, roleId: 'role_branch_manager' })
    other.dispatch(disclosureAdded(version()))
    expect(other.getState().teamAdminCompliance.added).toEqual([])
    const nobody = makeStore()
    nobody.dispatch(disclosureAdded(version()))
    expect(nobody.getState().teamAdminCompliance.added).toEqual([])
  })

  it('refuses a platform version, a repeated id and a name that is taken', () => {
    const store = signedIn()
    store.dispatch(disclosureAdded(version({ tenantId: null })))
    store.dispatch(disclosureAdded(version({ id: 'consent_version_002', version: 'Another' })))
    store.dispatch(disclosureAdded(version({ version: 'v2026.1' })))
    store.dispatch(disclosureAdded(version({ version: ' V2026.1 ' })))
    expect(store.getState().teamAdminCompliance.added).toEqual([])
    store.dispatch(disclosureAdded(version()))
    store.dispatch(disclosureAdded(version()))
    expect(store.getState().teamAdminCompliance.added).toHaveLength(1)
  })
})

describe('changing a version in the store', () => {
  it('changes a version of the organization, and only what may change', () => {
    const store = signedIn()
    store.dispatch(disclosureAdded(version()))
    store.dispatch(
      disclosureUpdated({
        id: 'consent_version_004',
        changes: {
          summary: 'New text for the future, long enough.',
          status: 'RETIRED',
          tenantId: 'tenant_009',
          id: 'x',
        },
      }),
    )
    const v = merged(store).find((x) => x.id === 'consent_version_004')!
    expect(v).toMatchObject({
      summary: 'New text for the future, long enough.',
      status: 'RETIRED',
      tenantId: 'tenant_001',
    })
    expect(merged(store).find((x) => x.id === 'x')).toBeUndefined()
  })

  it('never changes a platform version, one that does not exist, or a name to one that is taken', () => {
    const store = signedIn()
    store.dispatch(disclosureUpdated({ id: 'consent_version_002', changes: { summary: 'Vandalised' } }))
    store.dispatch(disclosureUpdated({ id: 'consent_version_404', changes: { summary: 'Nothing here' } }))
    expect(store.getState().teamAdminCompliance.edits).toEqual({})
    store.dispatch(disclosureAdded(version()))
    store.dispatch(disclosureUpdated({ id: 'consent_version_004', changes: { version: 'v2026.1' } }))
    expect(merged(store).find((x) => x.id === 'consent_version_004')?.version).toBe('v2026.2')
  })

  it('keeps the name, text, channels and validity of a version that consent records agreed to', () => {
    const store = signedIn({ userId: 'user_030', roleId: 'role_team_admin', tenantId: 'tenant_003' })
    store.dispatch(
      disclosureUpdated({
        id: 'consent_version_003',
        changes: {
          version: 'Renamed',
          summary: 'Rewritten after the fact',
          channels: ['CALL'],
          validityMonths: 1,
          status: 'RETIRED',
        },
      }),
    )
    expect(store.getState().teamAdminCompliance.edits.consent_version_003).toEqual({ status: 'RETIRED' })
    const v = merged(store).find((x) => x.id === 'consent_version_003')!
    expect(v).toMatchObject({ version: 'RB-2026.1', status: 'RETIRED' })
  })

  it('is dropped for a role without the permission', () => {
    const store = signedIn({ userId: 'user_030', roleId: 'role_loan_officer', tenantId: 'tenant_003' })
    store.dispatch(disclosureUpdated({ id: 'consent_version_003', changes: { status: 'RETIRED' } }))
    expect(store.getState().teamAdminCompliance.edits).toEqual({})
  })
})
