import { describe, expect, it } from 'vitest'
import {
  allowedChanges,
  buildDisclosure,
  disclosureChanges,
  disclosureSchema,
  editDisclosureDefaults,
  emptyDisclosures,
  lockedFields,
  mergeDisclosures,
  newDisclosureDefaults,
  nextDisclosureId,
  ownsVersion,
  usageOf,
  vaultChannelLabel,
  versionNameTaken,
  versionsOfTenant,
  type Disclosure,
  type DisclosureInput,
} from '@/features/team-admin/outreach/disclosure-model'
import { consentDisclosureVersions } from '@/mocks/modules/compliance'

const platform = consentDisclosureVersions.find((v) => v.id === 'consent_version_002') as Disclosure
const own = consentDisclosureVersions.find((v) => v.id === 'consent_version_003') as Disclosure
const valid: DisclosureInput = {
  version: 'v2026.2',
  status: 'ACTIVE',
  summary: 'I agree to be contacted by text and email about my loan.',
  channels: ['SMS', 'EMAIL'],
  validityMonths: '12',
  effectiveFrom: '2026-12-01',
  effectiveTo: '',
}
const messages = (patch: Partial<DisclosureInput>) => {
  const result = disclosureSchema.safeParse({ ...valid, ...patch })
  return result.success ? [] : result.error.issues.map((i) => i.message)
}

describe('the form', () => {
  it('takes a complete version', () => {
    expect(messages({})).toEqual([])
  })

  it.each([
    [{ version: '' }, 'Enter a version name, such as v2026.2'],
    [{ version: 'v' }, 'Enter a version name, such as v2026.2'],
    [{ version: 'v'.repeat(25) }, 'Use 24 characters or fewer'],
    [{ version: 'v 2026' }, 'Use letters, numbers, dots, dashes or underscores'],
    [{ version: '.v2026' }, 'Use letters, numbers, dots, dashes or underscores'],
    [{ summary: 'Too short' }, 'Write at least 20 characters: this is what the contact agrees to'],
    [{ summary: 'x'.repeat(501) }, 'Use 500 characters or fewer'],
    [{ channels: [] }, 'Choose at least one channel'],
    [{ validityMonths: '' }, 'Enter a whole number of months'],
    [{ validityMonths: '1.5' }, 'Enter a whole number of months'],
    [{ validityMonths: '0' }, 'Use 1 to 60 months'],
    [{ validityMonths: '61' }, 'Use 1 to 60 months'],
    [{ effectiveFrom: '' }, 'Enter the date it starts, such as 2026-12-01'],
    [{ effectiveFrom: '2026-02-30' }, 'Enter the date it starts, such as 2026-12-01'],
    [{ effectiveFrom: '12/01/2026' }, 'Enter the date it starts, such as 2026-12-01'],
    [{ effectiveTo: '2026-13-01' }, 'Use a date such as 2026-12-31'],
    [{ effectiveTo: '2026-11-30' }, 'The end date is before the start date'],
  ] as [Partial<DisclosureInput>, string][])('refuses %o', (patch, message) => {
    expect(messages(patch)).toContain(message)
  })

  it('takes the boundary values', () => {
    expect(messages({ validityMonths: '1', version: 'v1', summary: 'x'.repeat(20) })).toEqual([])
    expect(messages({ validityMonths: '60', version: 'v'.repeat(24), summary: 'x'.repeat(500) })).toEqual([])
    expect(messages({ effectiveTo: '2026-12-01' })).toEqual([])
  })

  it('opens empty for a new version, today and 12 months, and with what a version holds for an edit', () => {
    expect(newDisclosureDefaults('2026-11-12')).toEqual({
      version: '',
      status: 'ACTIVE',
      summary: '',
      channels: [],
      validityMonths: '12',
      effectiveFrom: '2026-11-12',
      effectiveTo: '',
    })
    const defaults = editDisclosureDefaults(platform)
    expect(defaults).toMatchObject({
      version: 'v2026.1',
      status: 'ACTIVE',
      validityMonths: '12',
      effectiveTo: '',
    })
    expect(JSON.stringify(defaults)).not.toMatch(/null|undefined/)
    expect(disclosureSchema.safeParse(defaults).success).toBe(true)
    for (const v of consentDisclosureVersions)
      expect(disclosureSchema.safeParse(editDisclosureDefaults(v)).success, v.id).toBe(true)
  })
})

describe('the versions an organization sees', () => {
  it('are the platform’s and its own, newest first, and never another organization’s', () => {
    const mine = versionsOfTenant(consentDisclosureVersions, 'tenant_001')
    expect(mine.map((v) => v.id)).toEqual(['consent_version_002', 'consent_version_001'])
    const theirs = versionsOfTenant(consentDisclosureVersions, 'tenant_003')
    expect(theirs.map((v) => v.id)).toContain('consent_version_003')
    expect(mine.map((v) => v.id)).not.toContain('consent_version_003')
  })

  it('belong to one organization, and a platform version to none', () => {
    expect(ownsVersion(own, 'tenant_003')).toBe(true)
    expect(ownsVersion(own, 'tenant_001')).toBe(false)
    expect(ownsVersion(platform, 'tenant_001')).toBe(false)
    expect(ownsVersion({ tenantId: null }, '')).toBe(false)
  })

  it('refuse a name already taken, whatever its case, but not the version’s own name', () => {
    expect(versionNameTaken('v2026.1', 'tenant_001', consentDisclosureVersions)).toBe(true)
    expect(versionNameTaken('  V2026.1 ', 'tenant_001', consentDisclosureVersions)).toBe(true)
    expect(versionNameTaken('v2026.9', 'tenant_001', consentDisclosureVersions)).toBe(false)
    expect(versionNameTaken('RB-2026.1', 'tenant_001', consentDisclosureVersions)).toBe(false)
    expect(versionNameTaken('RB-2026.1', 'tenant_003', consentDisclosureVersions)).toBe(true)
    expect(versionNameTaken('RB-2026.1', 'tenant_003', consentDisclosureVersions, own.id)).toBe(false)
  })

  it('get the next id after the highest', () => {
    expect(nextDisclosureId(consentDisclosureVersions)).toBe('consent_version_004')
    expect(nextDisclosureId([])).toBe('consent_version_001')
    expect(
      nextDisclosureId([
        { ...platform, id: 'consent_version_009' },
        { ...platform, id: 'odd' },
      ]),
    ).toBe('consent_version_010')
  })
})

describe('where a version is used', () => {
  it('counts the consent records that agreed to it, by status', () => {
    const all = usageOf('consent_version_002')
    expect(all.total).toBe(all.granted + all.revoked + all.expired)
    expect(all.total).toBeGreaterThan(100)
    const mine = usageOf('consent_version_002', 'tenant_001')
    expect(mine.total).toBeGreaterThan(0)
    expect(mine.total).toBeLessThan(all.total)
    expect(usageOf('consent_version_999').total).toBe(0)
  })

  it('locks the name, text, channels and validity of a used version, and nothing of an unused one', () => {
    expect(lockedFields(0)).toEqual([])
    expect(lockedFields(1)).toEqual(['version', 'summary', 'channels', 'validityMonths'])
    expect(usageOf(own.id).total).toBeGreaterThan(0)
  })
})

describe('adding, changing and merging', () => {
  const built = buildDisclosure({
    values: disclosureSchema.parse({ ...valid, effectiveTo: '2027-12-01' }),
    id: 'consent_version_004',
    tenantId: 'tenant_001',
    userId: 'user_010',
  })

  it('builds a version of the organization, with the channels in their usual order and a number of months', () => {
    expect(built).toEqual({
      id: 'consent_version_004',
      tenantId: 'tenant_001',
      version: 'v2026.2',
      channels: ['SMS', 'EMAIL'],
      summary: valid.summary,
      effectiveFrom: '2026-12-01',
      effectiveTo: '2027-12-01',
      status: 'ACTIVE',
      validityMonths: 12,
      publishedByUserId: 'user_010',
    })
    const open = buildDisclosure({
      values: disclosureSchema.parse({ ...valid, channels: ['EMAIL', 'SMS', 'CALL'] }),
      id: 'x',
      tenantId: 't',
      userId: 'u',
    })
    expect(open.channels).toEqual(['SMS', 'CALL', 'EMAIL'])
    expect(open.effectiveTo).toBeNull()
  })

  it('puts the added versions and the changes over the sample, and leaves the sample alone', () => {
    const merged = mergeDisclosures({
      added: [built],
      edits: { [own.id]: { status: 'RETIRED' }, [built.id]: { validityMonths: 24 } },
    })
    expect(merged).toHaveLength(consentDisclosureVersions.length + 1)
    expect(merged.find((v) => v.id === own.id)?.status).toBe('RETIRED')
    expect(merged.find((v) => v.id === built.id)?.validityMonths).toBe(24)
    expect(own.status).toBe('ACTIVE')
    expect(mergeDisclosures(emptyDisclosures())).toEqual([...consentDisclosureVersions])
  })

  it('changes only the fields that differ, so saving the form untouched changes nothing', () => {
    for (const v of consentDisclosureVersions) {
      const untouched = disclosureSchema.parse(editDisclosureDefaults(v))
      expect(disclosureChanges(v, untouched, []).list, v.id).toEqual([])
    }
    const edited = disclosureSchema.parse({
      ...editDisclosureDefaults(own),
      status: 'RETIRED',
      effectiveTo: '2026-12-31',
    })
    const { changes, list } = disclosureChanges(own, edited, [])
    expect(changes).toEqual({ status: 'RETIRED', effectiveTo: '2026-12-31' })
    expect(list).toEqual([
      { field: 'effectiveTo', oldValue: own.effectiveTo ?? null, newValue: '2026-12-31' },
      { field: 'status', oldValue: 'ACTIVE', newValue: 'RETIRED' },
    ])
  })

  it('never changes a locked field, however the form was filled', () => {
    const edited = disclosureSchema.parse({
      ...editDisclosureDefaults(own),
      version: 'Renamed',
      summary: 'A completely different text that nobody agreed to.',
      channels: ['CALL'],
      validityMonths: '6',
      status: 'RETIRED',
    })
    const { changes } = disclosureChanges(own, edited, lockedFields(1))
    expect(changes).toEqual({ status: 'RETIRED' })
  })

  it('keeps only what may change from an edit sent straight to the store', () => {
    const wanted = {
      id: 'other',
      tenantId: 'tenant_009',
      publishedByUserId: 'user_999',
      status: 'RETIRED',
      summary: 'New text',
    } as Partial<Disclosure>
    expect(allowedChanges(wanted, [])).toEqual({ status: 'RETIRED', summary: 'New text' })
    expect(allowedChanges(wanted, lockedFields(3))).toEqual({ status: 'RETIRED' })
  })
})

describe('the words for a channel', () => {
  it('tell a phone call from an AI call, and a text from an email', () => {
    expect(vaultChannelLabel('CALL')).toBe('Phone call')
    expect(vaultChannelLabel('AI_VOICE')).toBe('AI call')
    expect(vaultChannelLabel('SMS')).toBe('Text message')
    expect(vaultChannelLabel('EMAIL')).toBe('Email')
    expect(vaultChannelLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW')
  })
})
