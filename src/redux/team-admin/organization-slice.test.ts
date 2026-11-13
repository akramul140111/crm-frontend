import { describe, expect, it } from 'vitest'
import {
  domainsTakenBy,
  makeInitialOrganizationState,
  organizationReducer,
  preferencesSaved,
  profileSaved,
  type ProfileFields,
} from '@/redux/team-admin/organization-slice'
import { tenantSettings, tenants } from '@/mocks/modules/tenant-management'

const AT = '2026-10-20T16:00:00Z'
const fresh = makeInitialOrganizationState()
const fields = (over: Partial<ProfileFields> = {}): ProfileFields => ({
  name: 'BluePeak Lending',
  primaryDomain: 'bluepeaklending.example.com',
  timezone: 'America/Chicago',
  city: 'Boulder',
  state: 'CO',
  country: 'US',
  ...over,
})
const save = (f: ProfileFields, tenantId = 'tenant_001', state = fresh) =>
  organizationReducer(state, profileSaved({ tenantId, fields: f, byUserId: 'user_010', at: AT }))

describe('the sample', () => {
  it('starts with a profile and preferences for every organization, as the sample has them', () => {
    expect(Object.keys(fresh.profiles)).toHaveLength(tenants.length)
    expect(fresh.profiles.tenant_001).toMatchObject({
      name: 'BluePeak Mortgage Group',
      primaryDomain: 'bluepeak.example.com',
      timezone: 'America/Denver',
      city: 'Denver',
      state: 'CO',
      country: 'US',
      updatedAt: null,
    })
    for (const s of tenantSettings) {
      expect(fresh.preferences[s.tenantId].aiToggles).toEqual(s.aiToggles)
      expect(fresh.preferences[s.tenantId].hitlRequired).toEqual(s.hitlRequired)
    }
  })
  it('lists the domains of the other organizations', () => {
    const taken = domainsTakenBy(fresh, 'tenant_001')
    expect(taken.has('keystonerealty.example.com')).toBe(true)
    expect(taken.has('bluepeak.example.com')).toBe(false)
    expect(taken.size).toBe(tenants.length - 1)
  })
})

describe('profileSaved', () => {
  it('saves a trimmed, cleaned profile and says who changed it and when', () => {
    const next = save(
      fields({
        name: '  BluePeak Lending ',
        primaryDomain: 'https://WWW.BluePeakLending.example.com/',
        city: ' Boulder ',
      }),
    )
    expect(next.profiles.tenant_001).toEqual({
      name: 'BluePeak Lending',
      primaryDomain: 'bluepeaklending.example.com',
      timezone: 'America/Chicago',
      city: 'Boulder',
      state: 'CO',
      country: 'US',
      updatedByUserId: 'user_010',
      updatedAt: AT,
    })
    expect(fresh.profiles.tenant_001.name).toBe('BluePeak Mortgage Group')
  })
  it('changes only the organization asked for', () => {
    const next = save(fields())
    expect(next.profiles.tenant_002).toBe(fresh.profiles.tenant_002)
  })
  it('refuses a profile that is not valid, and changes nothing', () => {
    for (const bad of [
      { name: '' },
      { name: 'A' },
      { primaryDomain: 'nope' },
      { timezone: 'Mars/Base' },
      { city: '' },
      { state: '' },
      { country: 'ZZ' },
    ]) {
      expect(save(fields(bad))).toBe(fresh)
    }
  })
  it('refuses a domain that another organization uses, but keeps the organization’s own', () => {
    expect(save(fields({ primaryDomain: 'keystonerealty.example.com' }))).toBe(fresh)
    expect(save(fields({ primaryDomain: 'BluePeak.Example.com' })).profiles.tenant_001.primaryDomain).toBe(
      'bluepeak.example.com',
    )
  })
  it('lets another organization take a domain once the first one gives it up', () => {
    const moved = save(fields())
    const next = save(
      fields({ name: 'Keystone', primaryDomain: 'bluepeak.example.com' }),
      'tenant_002',
      moved,
    )
    expect(next.profiles.tenant_002.primaryDomain).toBe('bluepeak.example.com')
  })
  it('does nothing for an organization that does not exist', () => {
    expect(save(fields(), 'tenant_999')).toBe(fresh)
  })
})

describe('preferencesSaved', () => {
  const aiToggles = {
    drafting: false,
    recommendations: true,
    nurtureBot: false,
    communicationSummarization: true,
    aiVoice: false,
  }
  const hitlRequired = { smsDrafts: true, emailDrafts: false, voicemailScripts: true }
  it('saves the AI switches and the review rules', () => {
    const next = organizationReducer(
      fresh,
      preferencesSaved({ tenantId: 'tenant_001', aiToggles, hitlRequired, byUserId: 'user_010', at: AT }),
    )
    expect(next.preferences.tenant_001).toEqual({
      aiToggles,
      hitlRequired,
      updatedByUserId: 'user_010',
      updatedAt: AT,
    })
    expect(next.preferences.tenant_002).toBe(fresh.preferences.tenant_002)
  })
  it('keeps its own copy, so a later change to the payload does not change the state', () => {
    const toggles = { ...aiToggles }
    const next = organizationReducer(
      fresh,
      preferencesSaved({
        tenantId: 'tenant_001',
        aiToggles: toggles,
        hitlRequired,
        byUserId: 'user_010',
        at: AT,
      }),
    )
    toggles.drafting = true
    expect(next.preferences.tenant_001.aiToggles.drafting).toBe(false)
  })
  it('does nothing for an organization that does not exist', () => {
    expect(
      organizationReducer(
        fresh,
        preferencesSaved({ tenantId: 'tenant_999', aiToggles, hitlRequired, byUserId: 'u', at: AT }),
      ),
    ).toBe(fresh)
  })
})
