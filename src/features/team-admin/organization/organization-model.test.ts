import { describe, expect, it } from 'vitest'
import {
  AI_TOGGLES,
  COUNTRIES,
  HITL_ITEMS,
  TIME_ZONES,
  cleanDomain,
  countryLabel,
  moduleAllows,
  profileChanges,
  profileErrors,
  profileToForm,
  timeZoneLabel,
  toggleChanges,
} from '@/features/team-admin/organization/organization-model'
import { makeInitialOrganizationState, type OrgProfile } from '@/redux/team-admin/organization-slice'
import { tenantSettings, tenants } from '@/mocks/modules/tenant-management'

const base = makeInitialOrganizationState().profiles.tenant_001
const form = (over: Partial<ReturnType<typeof profileToForm>> = {}) => ({ ...profileToForm(base), ...over })
const none = new Set<string>()

describe('cleanDomain', () => {
  it('reduces a typed web address to the bare domain', () => {
    expect(cleanDomain('  BluePeak.Example.com ')).toBe('bluepeak.example.com')
    expect(cleanDomain('https://www.bluepeak.example.com/about?x=1#top')).toBe('bluepeak.example.com')
    expect(cleanDomain('http://bluepeak.example.com/')).toBe('bluepeak.example.com')
    expect(cleanDomain('')).toBe('')
  })
})

describe('profileErrors', () => {
  it('accepts the sample profile of every organization', () => {
    for (const t of tenants) {
      const p = makeInitialOrganizationState().profiles[t.id]
      expect(profileErrors(profileToForm(p), new Set()), t.id).toEqual({})
    }
  })
  it('asks for a name of 2 to 80 characters, ignoring spaces around it', () => {
    expect(profileErrors(form({ name: ' ' }), none).name).toMatch(/Enter the organization/)
    expect(profileErrors(form({ name: 'A' }), none).name).toBeDefined()
    expect(profileErrors(form({ name: 'AB' }), none).name).toBeUndefined()
    expect(profileErrors(form({ name: 'x'.repeat(80) }), none).name).toBeUndefined()
    expect(profileErrors(form({ name: 'x'.repeat(81) }), none).name).toMatch(/80/)
  })
  it('accepts a domain as a web address and refuses what is not one', () => {
    for (const ok of [
      'example.com',
      'Sub.Example.co.uk',
      'https://www.example.com/path',
      'a-b.example.org',
    ]) {
      expect(profileErrors(form({ primaryDomain: ok }), none).primaryDomain, ok).toBeUndefined()
    }
    for (const bad of [
      '',
      'localhost',
      'example',
      'exa mple.com',
      '-a.com',
      'a..com',
      'example.c',
      'ex@mple.com',
      'example.com:8080',
    ]) {
      expect(profileErrors(form({ primaryDomain: bad }), none).primaryDomain, bad).toMatch(/web address/)
    }
  })
  it('refuses a domain another organization uses, however it is written', () => {
    const taken = new Set(['keystonerealty.example.com'])
    expect(
      profileErrors(form({ primaryDomain: 'https://WWW.keystonerealty.example.com/' }), taken).primaryDomain,
    ).toMatch(/Another organization/)
    expect(
      profileErrors(form({ primaryDomain: 'bluepeak.example.com' }), taken).primaryDomain,
    ).toBeUndefined()
  })
  it('needs a time zone from the list, a city, a state and a country from the list', () => {
    expect(profileErrors(form({ timezone: 'Mars/Olympus' }), none).timezone).toBeDefined()
    expect(profileErrors(form({ city: ' ' }), none).city).toBeDefined()
    expect(profileErrors(form({ city: 'x'.repeat(61) }), none).city).toBeDefined()
    expect(profileErrors(form({ state: 'C' }), none).state).toBeDefined()
    expect(profileErrors(form({ country: 'ZZ' }), none).country).toBeDefined()
  })
  it('reports every problem at once, one message for each field', () => {
    const e = profileErrors(
      { name: '', primaryDomain: '', timezone: '', city: '', state: '', country: '' },
      none,
    )
    expect(Object.keys(e).sort()).toEqual(['city', 'country', 'name', 'primaryDomain', 'state', 'timezone'])
  })
  it('offers every time zone the sample organizations use', () => {
    for (const t of tenants)
      expect(
        TIME_ZONES.some((z) => z.value === t.timezone),
        t.timezone,
      ).toBe(true)
    for (const t of tenants) expect(COUNTRIES.some((c) => c.value === t.headquarters.country)).toBe(true)
  })
})

describe('words', () => {
  it('names a time zone and a country, and falls back to the code', () => {
    expect(timeZoneLabel('America/Denver')).toBe('Mountain Time (Denver)')
    expect(timeZoneLabel('Asia/Tokyo')).toBe('Asia/Tokyo')
    expect(countryLabel('US')).toBe('United States')
    expect(countryLabel('XX')).toBe('XX')
  })
})

describe('profileChanges', () => {
  const before: OrgProfile = { ...base }
  it('lists only the fields that changed, with the old and the new value', () => {
    const after = {
      name: 'New Name',
      primaryDomain: before.primaryDomain,
      timezone: 'America/Chicago',
      city: before.city,
      state: before.state,
      country: before.country,
    }
    expect(profileChanges(before, after)).toEqual([
      { field: 'name', oldValue: 'BluePeak Mortgage Group', newValue: 'New Name' },
      { field: 'timezone', oldValue: 'America/Denver', newValue: 'America/Chicago' },
    ])
  })
  it('lists nothing when nothing changed', () => {
    expect(profileChanges(before, before)).toEqual([])
  })
})

describe('AI preferences', () => {
  it('has a switch for every AI toggle and every review rule of the sample', () => {
    const s = tenantSettings[0]
    expect(AI_TOGGLES.map((t) => t.key).sort()).toEqual(Object.keys(s.aiToggles).sort())
    expect(HITL_ITEMS.map((t) => t.key).sort()).toEqual(Object.keys(s.hitlRequired).sort())
  })
  it('lets a feature be switched on only when its module is on or on trial', () => {
    expect(moduleAllows('ACTIVE')).toBe(true)
    expect(moduleAllows('TRIAL')).toBe(true)
    for (const s of ['READ_ONLY', 'SUSPENDED', 'OFF', null]) expect(moduleAllows(s)).toBe(false)
  })
  it('lists the switches that differ, by group', () => {
    expect(
      toggleChanges({ a: true, b: false, c: true }, { a: false, b: false, c: true }, 'aiToggles'),
    ).toEqual([{ field: 'aiToggles.a', oldValue: true, newValue: false }])
    expect(toggleChanges({ a: true }, { a: true }, 'x')).toEqual([])
  })
})
