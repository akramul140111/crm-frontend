import { describe, expect, it } from 'vitest'
import { buildGrants, buildRoles } from '@/features/team-admin/people/people-data'
import {
  allowedKeys,
  buildMatrix,
  cellState,
  dataScopeLabel,
  describeRolePermissions,
  effectiveGrants,
  isCustomized,
  grantEffect,
  isEditableRole,
  mainScope,
  nextCell,
  permissionLabel,
  restrictedKeys,
  rolesOfTenant,
} from '@/features/team-admin/people/roles-model'
import { permissionKeysFor } from '@/features/team-admin/navigation/access'
import type { RoleGrant } from '@/features/team-admin/people/types'

const grants = buildGrants()
const roles = buildRoles()
const grant = (
  roleId: string,
  permissionKey: string,
  effect: 'ALLOW' | 'DENY',
  dataScope: string | null = 'TEAM',
): RoleGrant => ({
  roleId,
  permissionKey,
  effect,
  dataScope,
})

describe('cells', () => {
  it('steps through not allowed, allowed, restricted and back', () => {
    expect(nextCell('NONE')).toBe('ALLOW')
    expect(nextCell('ALLOW')).toBe('DENY')
    expect(nextCell('DENY')).toBe('NONE')
  })

  it('turns a cell into the effect to store, or nothing', () => {
    expect(grantEffect('ALLOW')).toBe('ALLOW')
    expect(grantEffect('DENY')).toBe('DENY')
    expect(grantEffect('NONE')).toBeNull()
  })

  it('reads a permission as restricted when it is both allowed and restricted', () => {
    const both = [grant('r', 'lead:read', 'ALLOW'), grant('r', 'lead:read', 'DENY')]
    expect(cellState(both, 'r', 'lead:read')).toBe('DENY')
    expect(cellState([grant('r', 'lead:read', 'ALLOW')], 'r', 'lead:read')).toBe('ALLOW')
    expect(cellState([], 'r', 'lead:read')).toBe('NONE')
  })

  it('does not mix up two roles or two permissions', () => {
    const list = [grant('a', 'lead:read', 'ALLOW')]
    expect(cellState(list, 'b', 'lead:read')).toBe('NONE')
    expect(cellState(list, 'a', 'lead:update')).toBe('NONE')
  })
})

describe('allowed and restricted keys', () => {
  it('lets a restriction win over an allowance', () => {
    const list = [grant('r', 'a', 'ALLOW'), grant('r', 'b', 'ALLOW'), grant('r', 'b', 'DENY')]
    expect([...allowedKeys(list, 'r')]).toEqual(['a'])
    expect([...restrictedKeys(list, 'r')]).toEqual(['b'])
  })

  it('agrees with the permissions the sign-in uses for the Team Admin role', () => {
    const fromGrants = allowedKeys(grants, 'role_team_admin')
    const fromAccess = permissionKeysFor('role_team_admin', 'tenant_001')
    expect([...fromGrants].sort()).toEqual([...fromAccess].sort())
  })

  it('shows the example custom role: allow view lead, restrict credit report and full loan file', () => {
    const allowed = allowedKeys(grants, 'role_assistant_lo')
    expect(allowed.has('lead:read')).toBe(true)
    expect(allowed.has('mortgage_loan:read')).toBe(false)
    expect(allowed.has('credit_report:read')).toBe(false)
  })
})

describe('mainScope', () => {
  it('is the data scope most allowed permissions share', () => {
    const list = [
      grant('r', 'a', 'ALLOW', 'OWN'),
      grant('r', 'b', 'ALLOW', 'TEAM'),
      grant('r', 'c', 'ALLOW', 'TEAM'),
    ]
    expect(mainScope(list, 'r')).toBe('TEAM')
  })

  it('ignores restrictions and a role with no allowed permissions', () => {
    expect(mainScope([grant('r', 'a', 'DENY', null)], 'r')).toBeNull()
    expect(mainScope([], 'r')).toBeNull()
  })

  it('names a scope in words, and copes with a scope it does not know', () => {
    expect(dataScopeLabel('TENANT')).toBe('Whole organization')
    expect(dataScopeLabel('ACCESS_TIER')).toBe('Access tier')
    expect(dataScopeLabel(null)).toBe('Not set')
  })
})

describe('buildMatrix', () => {
  it('lists what the Team Admin can give, grouped by area, with no portal permission', () => {
    const grantable = permissionKeysFor('role_team_admin', 'tenant_001')
    const groups = buildMatrix({ grantable, held: new Set() })
    const keys = groups.flatMap((g) => g.rows.flatMap((r) => [...r.byAction.values()].map((p) => p.key)))
    expect(keys.length).toBeGreaterThan(20)
    for (const key of grantable) expect(keys).toContain(key)
    expect(keys.some((key) => key.startsWith('portal_'))).toBe(false)
  })

  it('starts with the areas a Team Admin reaches for first, then the rest alphabetically', () => {
    const grantable = permissionKeysFor('role_team_admin', 'tenant_001')
    const modules = buildMatrix({ grantable, held: new Set() }).map((g) => g.module)
    expect(modules.slice(0, 2)).toEqual(['IAM', 'LEADS'])
    const rest = buildMatrix({ grantable, held: new Set() })
      .filter(
        (g) =>
          ![
            'IAM',
            'LEADS',
            'MORTGAGE',
            'REALTOR',
            'TASKS',
            'COMMUNICATION',
            'PIPELINE',
            'UNDERWRITING',
            'LENDERS',
            'PARTNERS',
          ].includes(g.module),
      )
      .map((g) => g.label)
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)))
  })

  it('lists nothing for a resource the Team Admin cannot give anything on, such as tenants', () => {
    const grantable = permissionKeysFor('role_team_admin', 'tenant_001')
    const resources = buildMatrix({ grantable, held: new Set() }).flatMap((g) =>
      g.rows.map((r) => r.resource),
    )
    expect(resources).not.toContain('tenant')
    expect(resources).not.toContain('ai_model')
  })

  it('includes the rest of a listed resource, so what cannot be given can be shown as locked', () => {
    const grantable = permissionKeysFor('role_team_admin', 'tenant_001')
    const invoice = buildMatrix({ grantable, held: new Set() })
      .flatMap((g) => g.rows)
      .find((r) => r.resource === 'invoice')
    expect(grantable.has('invoice:read')).toBe(true)
    expect(grantable.has('invoice:create')).toBe(false)
    expect(invoice?.byAction.get('CREATE')?.key).toBe('invoice:create')
  })

  it('also lists what a role already has, even if the Team Admin could not give it', () => {
    const groups = buildMatrix({ grantable: new Set(), held: new Set(['lead:read']) })
    const rows = groups.flatMap((g) => g.rows)
    expect(rows.map((r) => r.resource)).toEqual(['lead'])
    expect(rows[0].byAction.get('READ')?.key).toBe('lead:read')
    // The rest of the lead row is there to be shown as locked.
    expect(rows[0].byAction.get('DELETE')?.key).toBe('lead:delete')
  })

  it('puts the actions beyond create, view, change and delete in "more"', () => {
    const groups = buildMatrix({
      grantable: new Set(['lead:read', 'lead:export', 'lead:assign']),
      held: new Set(),
    })
    const lead = groups.flatMap((g) => g.rows).find((r) => r.resource === 'lead')
    expect(lead?.more.map((p) => p.action)).toEqual(expect.arrayContaining(['ASSIGN', 'EXPORT']))
    expect(lead?.more.map((p) => p.action)).not.toContain('READ')
    expect(lead?.byAction.has('READ')).toBe(true)
  })

  it('is empty when there is nothing to give or hold', () => {
    expect(buildMatrix({ grantable: new Set(), held: new Set() })).toEqual([])
  })

  it('words a permission as an action and a thing', () => {
    expect(permissionLabel({ action: 'READ', resource: 'lead' })).toBe('View lead')
    expect(permissionLabel({ action: 'APPROVE', resource: 'ai_draft' })).toBe('Approve ai draft')
  })
})

describe('which roles an organization can change', () => {
  it('shows presets and its own roles, never another organization’s', () => {
    const own = rolesOfTenant(roles, 'tenant_001').map((r) => r.id)
    expect(own).toContain('role_assistant_lo')
    expect(own).toContain('role_loan_officer')
    expect(rolesOfTenant(roles, 'tenant_002').map((r) => r.id)).not.toContain('role_assistant_lo')
    expect(rolesOfTenant(roles, null).map((r) => r.id)).not.toContain('role_assistant_lo')
  })

  it('lets a role of its own and a preset be changed, and no role of another organization', () => {
    const find = (id: string) => {
      const role = roles.find((r) => r.id === id)
      if (!role) throw new Error(id)
      return role
    }
    expect(isEditableRole(find('role_assistant_lo'), 'tenant_001')).toBe(true)
    expect(isEditableRole(find('role_assistant_lo'), 'tenant_002')).toBe(false)
    expect(isEditableRole(find('role_assistant_lo'), null)).toBe(false)
    expect(isEditableRole(find('role_loan_officer'), 'tenant_001')).toBe(true)
    expect(isEditableRole(find('role_loan_officer'), 'tenant_002')).toBe(true)
  })
})

describe('effectiveGrants', () => {
  const base = [
    { roleId: 'r', permissionKey: 'lead:read', effect: 'ALLOW' as const, dataScope: 'TEAM' },
    { roleId: 'r', permissionKey: 'lead:update', effect: 'ALLOW' as const, dataScope: 'TEAM' },
    { roleId: 'r', permissionKey: 'lead:delete', effect: 'DENY' as const, dataScope: null },
  ]
  it('is the platform’s permissions when nobody changed anything', () => {
    expect(effectiveGrants(base, 'tenant_001')).toEqual(base)
    expect(effectiveGrants([], 'tenant_001')).toEqual([])
  })
  it('puts an organization’s change over the platform’s permission, for that organization only', () => {
    const stored = [
      ...base,
      {
        roleId: 'r',
        permissionKey: 'lead:read',
        effect: 'DENY' as const,
        dataScope: null,
        tenantId: 'tenant_001',
      },
    ]
    expect(cellState(effectiveGrants(stored, 'tenant_001'), 'r', 'lead:read')).toBe('DENY')
    expect(cellState(effectiveGrants(stored, 'tenant_002'), 'r', 'lead:read')).toBe('ALLOW')
    expect(effectiveGrants(stored, 'tenant_001')).toHaveLength(3)
  })
  it('takes a permission away when the change says none, and adds one the platform does not give', () => {
    const stored = [
      ...base,
      {
        roleId: 'r',
        permissionKey: 'lead:update',
        effect: 'NONE' as const,
        dataScope: null,
        tenantId: 'tenant_001',
      },
      {
        roleId: 'r',
        permissionKey: 'lead:create',
        effect: 'ALLOW' as const,
        dataScope: 'OWN',
        tenantId: 'tenant_001',
      },
    ]
    const mine = effectiveGrants(stored, 'tenant_001')
    expect(cellState(mine, 'r', 'lead:update')).toBe('NONE')
    expect(cellState(mine, 'r', 'lead:create')).toBe('ALLOW')
    expect(cellState(effectiveGrants(stored, 'tenant_002'), 'r', 'lead:update')).toBe('ALLOW')
    expect(cellState(effectiveGrants(stored, 'tenant_002'), 'r', 'lead:create')).toBe('NONE')
  })
  it('never shows the stored "none" as a grant', () => {
    const stored = [
      {
        roleId: 'r',
        permissionKey: 'lead:update',
        effect: 'NONE' as const,
        dataScope: null,
        tenantId: 'tenant_001',
      },
    ]
    expect(effectiveGrants(stored, 'tenant_001')).toEqual([])
  })
  it('leaves the other roles alone', () => {
    const stored = [
      ...base,
      { roleId: 'other', permissionKey: 'lead:read', effect: 'ALLOW' as const, dataScope: 'OWN' },
      {
        roleId: 'r',
        permissionKey: 'lead:read',
        effect: 'NONE' as const,
        dataScope: null,
        tenantId: 'tenant_001',
      },
    ]
    expect(cellState(effectiveGrants(stored, 'tenant_001'), 'other', 'lead:read')).toBe('ALLOW')
  })
})

describe('isCustomized', () => {
  it('says whether an organization changed a role', () => {
    const stored = [
      {
        roleId: 'r',
        permissionKey: 'lead:read',
        effect: 'NONE' as const,
        dataScope: null,
        tenantId: 'tenant_001',
      },
    ]
    expect(isCustomized(stored, 'r', 'tenant_001')).toBe(true)
    expect(isCustomized(stored, 'r', 'tenant_002')).toBe(false)
    expect(isCustomized(stored, 'other', 'tenant_001')).toBe(false)
    expect(isCustomized(stored, 'r', null)).toBe(false)
  })
})

describe('describeRolePermissions', () => {
  it('lists the example role in words: view lead allowed, loan file and credit report restricted', () => {
    const groups = describeRolePermissions(grants, 'role_assistant_lo')
    const rows = groups.flatMap((g) => g.rows)
    expect(rows.find((r) => r.resource === 'lead')).toMatchObject({
      allowed: ['View', 'Change'],
      restricted: [],
    })
    expect(rows.find((r) => r.resource === 'mortgage_loan')).toMatchObject({
      allowed: [],
      restricted: ['View'],
    })
    expect(rows.find((r) => r.resource === 'credit_report')?.restricted).toEqual(['View'])
  })

  it('shows a restricted permission only as restricted, even if it is also allowed', () => {
    const both = [
      grant('r', 'lead:read', 'ALLOW'),
      grant('r', 'lead:read', 'DENY'),
      grant('r', 'lead:update', 'ALLOW'),
    ]
    const lead = describeRolePermissions(both, 'r')
      .flatMap((g) => g.rows)
      .find((row) => row.resource === 'lead')
    expect(lead).toMatchObject({ allowed: ['Change'], restricted: ['View'] })
  })

  it('puts create, view, change and delete first, then the other actions', () => {
    const list = [
      grant('r', 'lead:export', 'ALLOW'),
      grant('r', 'lead:delete', 'ALLOW'),
      grant('r', 'lead:create', 'ALLOW'),
      grant('r', 'lead:read', 'ALLOW'),
    ]
    const lead = describeRolePermissions(list, 'r')[0].rows[0]
    expect(lead.allowed).toEqual(['Create', 'View', 'Delete', 'Export'])
  })

  it('groups by area with the areas people reach for first at the top', () => {
    const groups = describeRolePermissions(grants, 'role_team_admin')
    expect(groups.slice(0, 2).map((g) => g.module)).toEqual(['IAM', 'LEADS'])
  })

  it('is empty for a role with no permissions or an unknown role', () => {
    expect(describeRolePermissions([], 'r')).toEqual([])
    expect(describeRolePermissions(grants, 'role_does_not_exist')).toEqual([])
  })
})
