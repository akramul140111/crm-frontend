import { describe, expect, it } from 'vitest'
import {
  allowedScopes,
  groupInCrm,
  groupScope,
  pendingChanges,
  pendingKey,
  permissionGroups,
  roleNote,
  scopeAt,
  seedMatrix,
  summarizeRole,
  withScope,
} from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import {
  PERMANENTLY_DENIED_KEYS,
  isExternalRole,
  rbacPermissions,
  rbacRoles,
} from '@/mocks/platform-control/rbac-matrix'

const role = (code: string) => rbacRoles.find((r) => r.code === code)!
const permission = (key: string) => rbacPermissions.find((p) => p.key === key)!

describe('the RBAC matrix data, as the PDF gives it', () => {
  it('has 19 roles and 234 permission keys, each with one cell per role', () => {
    expect(rbacRoles).toHaveLength(19)
    expect(rbacPermissions).toHaveLength(234)
    for (const p of rbacPermissions) expect(p.cells, p.key).toHaveLength(19)
  })

  it('has no repeated role code or permission key', () => {
    expect(new Set(rbacRoles.map((r) => r.code)).size).toBe(19)
    expect(new Set(rbacPermissions.map((p) => p.key)).size).toBe(234)
  })

  it('has the 25 permission groups of the PDF', () => {
    expect(permissionGroups.map((g) => g.group)).toEqual([
      'Platform',
      'Reseller',
      'IAM',
      'Security',
      'Audit',
      'Leads',
      'Contacts',
      'Loans',
      'Conditions',
      'Documents',
      'Compliance',
      'Consent',
      'Pipelines',
      'Tasks',
      'Comms',
      'AI',
      'Partners',
      'Lenders',
      'Vendors',
      'Realtor',
      'Portals',
      'Reports',
      'Billing',
      'HR',
      'Marketing',
    ])
  })

  it('denies four permissions to every role, permanently', () => {
    expect(PERMANENTLY_DENIED_KEYS).toEqual([
      'consent.override',
      'ofac.override',
      'audit.modify',
      'task.snooze_compliance',
    ])
    for (const key of PERMANENTLY_DENIED_KEYS) {
      expect(permission(key).permanentlyDenied).toBe(true)
      expect(permission(key).cells).toBe('.'.repeat(19))
    }
    expect(rbacPermissions.filter((p) => p.permanentlyDenied)).toHaveLength(4)
  })

  it('gives scope A only to the Super Admin, and always A', () => {
    for (const p of rbacPermissions) {
      expect(p.cells.slice(1), p.key).not.toContain('A')
      expect(['.', 'A'], p.key).toContain(p.cells[0])
    }
  })

  it('keeps external roles to the Linked and Self scopes', () => {
    for (const p of rbacPermissions) {
      rbacRoles.forEach((r, index) => {
        if (!isExternalRole(r)) return
        expect(['.', 'L', 'S'], `${p.key} ${r.code}`).toContain(p.cells[index])
      })
    }
  })

  it('has exactly four external roles', () => {
    expect(rbacRoles.filter(isExternalRole).map((r) => r.code)).toEqual(['PART', 'BORR', 'BUY', 'SELL'])
  })

  it('spot checks cells against the PDF', () => {
    const m = seedMatrix()
    expect(scopeAt(m, 'platform.tenant.provision', 'SA', rbacRoles)).toBe('A')
    expect(scopeAt(m, 'platform.tenant.provision', 'WLA', rbacRoles)).toBe('T')
    expect(scopeAt(m, 'platform.tenant.provision', 'TA', rbacRoles)).toBeNull()
    expect(scopeAt(m, 'reseller.subtenant_lead.read', 'WLA', rbacRoles)).toBe('L')
    expect(scopeAt(m, 'lead.read', 'LO', rbacRoles)).toBe('O')
    expect(scopeAt(m, 'lead.read', 'PROC', rbacRoles)).toBe('T')
    expect(scopeAt(m, 'lead.read', 'PART', rbacRoles)).toBe('L')
    expect(scopeAt(m, 'loan.decision.issue', 'UW', rbacRoles)).toBe('T')
    expect(scopeAt(m, 'loan.exception.approve', 'CO', rbacRoles)).toBe('T')
    expect(scopeAt(m, 'hr.attendance.clock', 'SA', rbacRoles)).toBeNull()
    expect(scopeAt(m, 'hr.attendance.clock', 'HR', rbacRoles)).toBe('S')
    expect(scopeAt(m, 'offer.decide', 'SELL', rbacRoles)).toBe('L')
    expect(scopeAt(m, 'video.edit', 'ASST', rbacRoles)).toBe('O')
    expect(scopeAt(m, 'portal.borrower.access', 'BORR', rbacRoles)).toBe('S')
  })
})

describe('permission groups and CRMs', () => {
  it('marks Loans, Conditions and Lenders as Mortgage and Realtor as Realtor', () => {
    expect(groupScope('Loans')).toBe('mortgage')
    expect(groupScope('Conditions')).toBe('mortgage')
    expect(groupScope('Lenders')).toBe('mortgage')
    expect(groupScope('Realtor')).toBe('realtor')
    expect(groupScope('Leads')).toBe('SHARED')
  })

  it('shows a group in a CRM when it is shared or belongs to it', () => {
    expect(groupInCrm('Leads', 'mortgage')).toBe(true)
    expect(groupInCrm('Leads', 'realtor')).toBe(true)
    expect(groupInCrm('Loans', 'mortgage')).toBe(true)
    expect(groupInCrm('Loans', 'realtor')).toBe(false)
    expect(groupInCrm('Realtor', 'mortgage')).toBe(false)
    expect(groupInCrm('Realtor', 'realtor')).toBe(true)
  })

  it('counts a group’s denied permissions', () => {
    const denied = Object.fromEntries(permissionGroups.map((g) => [g.group, g.deniedCount]))
    expect(denied).toMatchObject({ Audit: 1, Compliance: 1, Consent: 1, Tasks: 1, Leads: 0 })
  })
})

describe('allowedScopes', () => {
  const p = permission('lead.read')

  it('is nothing for a permission denied to every role', () => {
    expect(allowedScopes(role('SA'), permission('audit.modify'))).toEqual([])
    expect(allowedScopes(role('TA'), permission('consent.override'))).toEqual([])
  })

  it('is only A for the Super Admin', () => {
    expect(allowedScopes(role('SA'), p)).toEqual(['A'])
  })

  it('is only L and S for an external role', () => {
    for (const code of ['PART', 'BORR', 'BUY', 'SELL'])
      expect(allowedScopes(role(code), p)).toEqual(['L', 'S'])
  })

  it('is every scope but A for any other role', () => {
    expect(allowedScopes(role('TA'), p)).toEqual(['T', 'B', 'O', 'L', 'S'])
  })
})

describe('changing cells', () => {
  it('replaces one role’s scope and leaves the rest alone', () => {
    const cells = permission('lead.read').cells
    const next = withScope(cells, 'LO', 'T', rbacRoles)
    expect(next).toHaveLength(19)
    expect(scopeAt({ k: next }, 'k', 'LO', rbacRoles)).toBe('T')
    expect(next.slice(0, 4)).toBe(cells.slice(0, 4))
    expect(next.slice(5)).toBe(cells.slice(5))
  })

  it('removes access with null', () => {
    expect(
      scopeAt({ k: withScope('A'.padEnd(19, 'T'), 'TA', null, rbacRoles) }, 'k', 'TA', rbacRoles),
    ).toBeNull()
  })

  it('leaves the cells alone for an unknown role', () => {
    expect(withScope('A'.padEnd(19, '.'), 'NOPE', 'T', rbacRoles)).toBe('A'.padEnd(19, '.'))
  })

  it('reads no scope for an unknown key or role', () => {
    const m = seedMatrix()
    expect(scopeAt(m, 'not.a.key', 'SA', rbacRoles)).toBeNull()
    expect(scopeAt(m, 'lead.read', 'NOPE', rbacRoles)).toBeNull()
  })

  it('lists only changes that differ from now', () => {
    const m = seedMatrix()
    const pending = {
      [pendingKey('lead.read', 'LO')]: 'O' as const, // already O
      [pendingKey('lead.read', 'TA')]: 'B' as const, // was T
      [pendingKey('lead.delete', 'LO')]: 'T' as const, // was none
      [pendingKey('lead.read', 'LOA')]: null, // was O
    }
    expect(pendingChanges(pending, m, rbacRoles)).toEqual([
      { permissionKey: 'lead.read', roleCode: 'TA', scope: 'B' },
      { permissionKey: 'lead.delete', roleCode: 'LO', scope: 'T' },
      { permissionKey: 'lead.read', roleCode: 'LOA', scope: null },
    ])
  })

  it('has no changes when nothing is staged', () => {
    expect(pendingChanges({}, seedMatrix(), rbacRoles)).toEqual([])
  })
})

describe('summarizeRole', () => {
  it('counts what a role holds, by scope and by group', () => {
    const s = summarizeRole('PART', seedMatrix(), rbacRoles)
    expect(s.total).toBe(s.byGroup.reduce((sum, g) => sum + g.count, 0))
    expect(s.total).toBe(Object.values(s.byScope).reduce((a, b) => a + b, 0))
    expect(s.byScope.A + s.byScope.T + s.byScope.B + s.byScope.O).toBe(0)
  })

  it('gives the Super Admin scope A on nearly every permission', () => {
    const s = summarizeRole('SA', seedMatrix(), rbacRoles)
    expect(s.byScope.A).toBe(s.total)
    expect(s.total).toBe(234 - 4 - 2 - 4) // not the four denied, the two clock-in rows, or the four portal rows
  })

  it('follows a change', () => {
    const m = { ...seedMatrix() }
    const before = summarizeRole('WLA', m, rbacRoles).total
    m['platform.tenant.provision'] = withScope(m['platform.tenant.provision'], 'WLA', null, rbacRoles)
    expect(summarizeRole('WLA', m, rbacRoles).total).toBe(before - 1)
  })
})

describe('roleNote', () => {
  it('says the Compliance Officer is proposed', () => {
    expect(roleNote(role('COMP'))).toMatch(/proposed role/)
  })

  it('says external roles are limited to L or S', () => {
    expect(roleNote(role('BORR'))).toMatch(/L or S/)
  })

  it('has no note for an ordinary role', () => {
    expect(roleNote(role('LO'))).toBeNull()
  })
})
