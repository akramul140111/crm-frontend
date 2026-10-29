import { describe, expect, it } from 'vitest'
import {
  SUPER_ADMIN_ROLE_ID,
  accessOf,
  countAccess,
  permissionFeatures,
  permissionSections,
  roleIsLocked,
  sameAccess,
  accessText,
  levelOfCapabilities,
  withCapabilities,
  withCapability,
  withSectionCapability,
  type Capability,
  staffPermissions,
  suggestedAccess,
  withAccess,
  withSectionAccess,
} from '@/features/super-admin/internal-staff/permission-model'
import { SUPER_ADMIN_NAV } from '@/features/super-admin/navigation/nav-config'
import { staffRoles } from '@/mocks/internal-staff'

const USERS = '/super-admin/users'
const ROLES = '/super-admin/roles'
const OVERVIEW = '/super-admin/dashboard'
const role = (id: string) => staffRoles.find((r) => r.id === id)!
const accessFor = (id: string) => staffPermissions.find((p) => p.id === id)!.access

describe('permission features', () => {
  it('has one unique feature for every page of the sidebar, in sidebar order', () => {
    const pages = SUPER_ADMIN_NAV.flatMap((g) => g.items.map((i) => i.href))
    expect(permissionFeatures.map((f) => f.id)).toEqual(pages)
    expect(new Set(pages).size).toBe(pages.length)
    expect(permissionSections.map((s) => s.id)).toEqual(SUPER_ADMIN_NAV.map((g) => g.id))
  })

  it('names a page that exists in one CRM only', () => {
    expect(permissionFeatures.some((f) => f.label.endsWith('(Mortgage CRM)'))).toBe(true)
  })
})

describe('sample permissions', () => {
  it('has one record for every role, and none for another id', () => {
    expect(staffPermissions.map((p) => p.id)).toEqual(staffRoles.map((r) => r.id))
  })

  it('gives the Super Admin everything, and only the Super Admin the identity pages', () => {
    expect(roleIsLocked(SUPER_ADMIN_ROLE_ID)).toBe(true)
    expect(countAccess(accessFor(SUPER_ADMIN_ROLE_ID))).toEqual({
      manage: permissionFeatures.length,
      view: 0,
      partial: 0,
      none: 0,
    })
    for (const r of staffRoles.filter((x) => x.id !== SUPER_ADMIN_ROLE_ID)) {
      expect(accessOf(accessFor(r.id), USERS), r.name).toBe('NONE')
      expect(accessOf(accessFor(r.id), ROLES), r.name).toBe('NONE')
    }
  })

  it('lets every role open the Overview, and only the Overview of the platform pages', () => {
    for (const r of staffRoles) expect(accessOf(accessFor(r.id), OVERVIEW), r.name).not.toBe('NONE')
    expect(accessOf(accessFor('staff_role_sales_manager'), OVERVIEW)).toBe('VIEW')
  })

  it('only lists features that exist, and never NONE', () => {
    const ids = new Set(permissionFeatures.map((f) => f.id))
    for (const p of staffPermissions)
      for (const [id, level] of Object.entries(p.access)) {
        expect(ids.has(id), id).toBe(true)
        expect(level).not.toBe('NONE')
      }
  })

  it('follows the job: accountants manage Commercial, developers manage Infrastructure, no one else does', () => {
    const feature = (section: string) => permissionSections.find((s) => s.id === section)!.features[0].id
    expect(accessOf(accessFor('staff_role_accountant'), feature('commercial'))).toBe('MANAGE')
    expect(accessOf(accessFor('staff_role_developer'), feature('infrastructure'))).toBe('MANAGE')
    expect(accessOf(accessFor('staff_role_marketing_executive'), feature('commercial'))).toBe('NONE')
    expect(accessOf(accessFor('staff_role_sales_manager'), feature('infrastructure'))).toBe('NONE')
  })

  it('gives a manager more than a team member of the same department', () => {
    const feature = (section: string) => permissionSections.find((s) => s.id === section)!.features[0].id
    // Sales: a manager manages white-label partners, an executive only views them.
    expect(accessOf(accessFor('staff_role_sales_manager'), feature('white-label'))).toBe('MANAGE')
    expect(accessOf(accessFor('staff_role_sales_executive'), feature('white-label'))).toBe('VIEW')
    expect(accessOf(accessFor('staff_role_sales_executive'), feature('tenants'))).toBe('MANAGE')
    const manager = countAccess(accessFor('staff_role_sales_manager'))
    const executive = countAccess(accessFor('staff_role_sales_executive'))
    expect(manager.manage).toBeGreaterThan(executive.manage)
  })
})

describe('suggestedAccess', () => {
  it('has full access for an executive-level role of any department', () => {
    expect(countAccess(suggestedAccess({ department: 'SALES', level: 'EXECUTIVE' })).none).toBe(0)
  })

  it('is the same for a lead as for a manager, and is a starting point for a role that does not exist yet', () => {
    expect(
      sameAccess(
        suggestedAccess({ department: 'ACCOUNTING', level: 'LEAD' }),
        suggestedAccess({ department: 'ACCOUNTING', level: 'MANAGER' }),
      ),
    ).toBe(true)
    expect(countAccess(suggestedAccess(role('staff_role_sales_manager'))).manage).toBeGreaterThan(0)
  })
})

describe('capabilities', () => {
  const ALL: Capability[] = ['READ', 'WRITE', 'EDIT']

  it('sums the switches of a page into none, read only, partial and full', () => {
    expect(levelOfCapabilities([])).toBe('NONE')
    expect(levelOfCapabilities(['READ'])).toBe('VIEW')
    expect(levelOfCapabilities(['READ', 'WRITE'])).toBe('PARTIAL')
    expect(levelOfCapabilities(['READ', 'EDIT'])).toBe('PARTIAL')
    expect(levelOfCapabilities(ALL)).toBe('MANAGE')
    // Without Read nothing is open, whatever else is on.
    expect(levelOfCapabilities(['WRITE', 'EDIT'])).toBe('NONE')
  })

  it('names what a page allows in words', () => {
    expect(accessText([])).toBe('None')
    expect(accessText(['READ'])).toBe('Read')
    expect(accessText(['READ', 'EDIT'])).toBe('Read + Edit')
    expect(accessText(ALL)).toBe('Full')
  })

  it('turns Write or Edit on together with Read, and Read off together with both', () => {
    const edit = withCapability({}, USERS, 'EDIT', true)
    expect(edit[USERS]).toEqual(['READ', 'EDIT'])
    const both = withCapability(edit, USERS, 'WRITE', true)
    expect(both[USERS]).toEqual(ALL)
    expect(withCapability(both, USERS, 'EDIT', false)[USERS]).toEqual(['READ', 'WRITE'])
    expect(withCapability(both, USERS, 'READ', false)).toEqual({})
  })

  it('keeps the switches in the order Read, Write, Edit and drops a page with none', () => {
    expect(withCapabilities({}, USERS, ['EDIT', 'READ'])[USERS]).toEqual(['READ', 'EDIT'])
    expect(withCapabilities({}, USERS, ['EDIT'])).toEqual({})
    expect(withCapabilities({ [USERS]: ['READ'] }, USERS, [])).toEqual({})
  })

  it('does not change the original', () => {
    const start = { [USERS]: ['READ'] as Capability[] }
    withCapability(start, USERS, 'WRITE', true)
    expect(start[USERS]).toEqual(['READ'])
  })
})

describe('changing access', () => {
  it('sets one page to a level and drops it when set to no access', () => {
    const start = {}
    const viewed = withAccess(start, USERS, 'VIEW')
    expect(viewed).toEqual({ [USERS]: ['READ'] })
    expect(start).toEqual({})
    expect(withAccess(viewed, USERS, 'NONE')).toEqual({})
    expect(accessOf(withAccess(viewed, USERS, 'MANAGE'), USERS)).toBe('MANAGE')
  })

  it('sets a whole section to a level, and an unknown section changes nothing', () => {
    const support = permissionSections.find((s) => s.id === 'support')!
    const all = withSectionAccess({}, 'support', 'VIEW')
    expect(Object.keys(all)).toEqual(support.features.map((f) => f.id))
    expect(withSectionAccess(all, 'support', 'NONE')).toEqual({})
    expect(withSectionAccess({ [USERS]: ['READ'] }, 'nope', 'MANAGE')).toEqual({ [USERS]: ['READ'] })
  })

  it('turns one switch on or off for a whole section', () => {
    const support = permissionSections.find((s) => s.id === 'support')!
    const write = withSectionCapability({}, 'support', 'WRITE', true)
    for (const f of support.features) expect(write[f.id]).toEqual(['READ', 'WRITE'])
    const noEdit = withSectionCapability(write, 'support', 'WRITE', false)
    for (const f of support.features) expect(noEdit[f.id]).toEqual(['READ'])
  })

  it('counts every level, and treats a missing page or an unknown one as no access', () => {
    expect(countAccess(undefined).none).toBe(permissionFeatures.length)
    expect(countAccess({ '/super-admin/removed-page': ['READ'] })).toMatchObject({
      manage: 0,
      view: 0,
      partial: 0,
    })
    const mixed = {
      [USERS]: ['READ'],
      [ROLES]: ['READ', 'EDIT'],
      [OVERVIEW]: ['READ', 'WRITE', 'EDIT'],
    } as const
    expect(countAccess(mixed)).toMatchObject({ view: 1, partial: 1, manage: 1 })
    expect(accessOf(undefined, USERS)).toBe('NONE')
  })

  it('compares two maps by the switches that are on', () => {
    expect(sameAccess({}, {})).toBe(true)
    expect(sameAccess({ [USERS]: ['READ'] }, {})).toBe(false)
    expect(sameAccess({ [USERS]: ['READ', 'WRITE'] }, { [USERS]: ['READ', 'EDIT'] })).toBe(false)
  })
})
