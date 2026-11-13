import { describe, expect, it } from 'vitest'
import {
  permissionKeysFor,
  teamAdminAccessFor,
  type TeamAdminAccess,
} from '@/features/team-admin/navigation/access'
import {
  NAV_PAGE_PARAMS,
  TEAM_ADMIN_HOME_ITEM,
  TEAM_ADMIN_NAV,
  findNavMatch,
  isActivePath,
  isItemAccessible,
  teamAdminHomeFor,
  teamAdminNavFor,
} from '@/features/team-admin/navigation/nav-config'
import { TEAM_ADMIN_HOME } from '@/features/team-admin/navigation/paths'
import { isItemInCrm } from '@/features/super-admin/navigation/visibility'
import { CRM_MODULES } from '@/lib/crm-module'
import { permissions } from '@/mocks/modules/users-roles-permissions'
import { modules } from '@/mocks/modules/platform-administration'

const allItems = TEAM_ADMIN_NAV.flatMap((g) => g.items)
const labelsFor = (crm: 'mortgage' | 'realtor', access?: TeamAdminAccess) =>
  teamAdminNavFor(crm, access).flatMap((g) => g.items.map((i) => i.label))

const everything: TeamAdminAccess = {
  permissions: new Set(permissions.map((p) => p.key)),
  modules: new Set(modules.map((m) => m.id)),
  crms: ['mortgage', 'realtor'],
}
const nothing: TeamAdminAccess = { permissions: new Set(), modules: new Set(), crms: [] }

describe('TEAM_ADMIN_NAV structure', () => {
  it('has the agreed sections, in order', () => {
    expect(TEAM_ADMIN_NAV.map((g) => g.label)).toEqual([
      'Users & Teams',
      'Leads & CRM',
      'Communications',
      'Outreach & Compliance',
      'Tasks & Collaboration',
      'Pipelines & Automation',
      'HR & Attendance',
      'Partners & Lenders',
      'Reports & Audit',
      'Wallet & Billing',
      'Organization Settings',
      'Help & Support',
    ])
  })

  it('has unique group ids, item labels and hrefs, with the Dashboard included', () => {
    const items = [TEAM_ADMIN_HOME_ITEM, ...allItems]
    expect(new Set(TEAM_ADMIN_NAV.map((g) => g.id)).size).toBe(TEAM_ADMIN_NAV.length)
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length)
    expect(new Set(items.map((i) => i.label)).size).toBe(items.length)
  })

  it('puts every route under /team-admin without trailing or double slashes', () => {
    for (const item of [TEAM_ADMIN_HOME_ITEM, ...allItems]) {
      expect(item.href).toMatch(/^\/team-admin\/[a-z0-9-]+$/)
    }
  })

  it('documents every item with an icon, a description and a PDF source', () => {
    for (const item of [TEAM_ADMIN_HOME_ITEM, ...allItems]) {
      expect(item.icon).toBeTruthy()
      expect(item.description.length).toBeGreaterThan(10)
      expect(item.source.length).toBeGreaterThan(3)
    }
  })

  it('uses only permission keys and module ids that exist in the data', () => {
    const keys = new Set(permissions.map((p) => p.key))
    const moduleIds = new Set(modules.map((m) => m.id))
    for (const item of allItems) {
      if (item.permission !== null) expect(keys.has(item.permission), item.label).toBe(true)
      for (const id of item.modules ?? []) expect(moduleIds.has(id), item.label).toBe(true)
    }
  })

  it('has no platform-wide pages: tenants, white label, platform billing, AI models', () => {
    for (const item of allItems) {
      expect(item.href).not.toMatch(
        /tenants|white-label|payment-gateway|ai-governance|impersonat|rate-limits/,
      )
    }
  })

  it('has Organization Profile and Organization Preferences in Organization Settings', () => {
    const group = TEAM_ADMIN_NAV.find((g) => g.label === 'Organization Settings')
    expect(group?.items.map((i) => [i.label, i.visibility])).toEqual([
      ['Organization Profile', 'COMMON'],
      ['Organization Preferences', 'PRODUCT_SPECIFIC'],
    ])
  })

  it('keeps out the features that have no documented requirements or permissions yet', () => {
    const text = allItems.map((i) => `${i.label} ${i.href}`.toLowerCase()).join(' ')
    for (const word of ['marketplace', 'vendor', 'direct lender', 'e-signature', 'esignature', 'portal']) {
      expect(text, word).not.toContain(word)
    }
    // Security & Access and a general Integrations page have no Team Admin permission or module behind them.
    expect(allItems.map((i) => i.label)).not.toContain('Security & Access')
    expect(allItems.map((i) => i.label)).not.toContain('Integrations')
  })

  it('does not repeat the call windows, SLA or routing pages inside Organization Settings', () => {
    const group = TEAM_ADMIN_NAV.find((g) => g.label === 'Organization Settings')!
    expect(group.items.map((i) => i.label)).not.toEqual(
      expect.arrayContaining(['Communication Settings', 'SLA & Escalations', 'Lead Routing']),
    )
  })

  it('has Team Inbox once, with no separate Team Chat page', () => {
    const labels = allItems.map((i) => i.label)
    expect(labels.filter((l) => l === 'Team Inbox')).toHaveLength(1)
    expect(labels).not.toContain('Team Chat')
    expect(TEAM_ADMIN_NAV.find((g) => g.label === 'Communications')?.items.map((i) => i.label)).toContain(
      'Team Inbox',
    )
    expect(allItems.find((i) => i.label === 'Team Inbox')?.description).toMatch(/chat/i)
  })

  it('has no page that the PDF does not name, such as payroll', () => {
    expect(allItems.map((i) => i.label.toLowerCase()).join(' ')).not.toContain('payroll')
  })
})

describe('teamAdminNavFor by CRM', () => {
  it('shows Loan Files and Lenders in the Mortgage CRM only', () => {
    for (const label of ['Loan Files', 'Lenders']) {
      expect(labelsFor('mortgage')).toContain(label)
      expect(labelsFor('realtor')).not.toContain(label)
    }
  })

  it('shows Listings & Transactions in the Realtor CRM only', () => {
    expect(labelsFor('realtor')).toContain('Listings & Transactions')
    expect(labelsFor('mortgage')).not.toContain('Listings & Transactions')
  })

  it.each(CRM_MODULES)('lists exactly the visible items of the %s CRM, in order', (crm) => {
    expect(labelsFor(crm)).toEqual(allItems.filter((i) => isItemInCrm(i, crm)).map((i) => i.label))
  })

  it('keeps the common items in both CRMs', () => {
    for (const item of allItems.filter((i) => i.visibility === 'COMMON')) {
      for (const crm of CRM_MODULES) expect(labelsFor(crm)).toContain(item.label)
    }
  })
})

describe('teamAdminNavFor by access', () => {
  it('hides every item that needs a permission or a module when the user has nothing', () => {
    const shown = labelsFor('mortgage', nothing)
    expect(shown).toEqual(
      allItems
        .filter((i) => isItemInCrm(i, 'mortgage') && i.permission === null && !i.modules)
        .map((i) => i.label),
    )
  })

  it('leaves out a group with no visible item', () => {
    const groups = teamAdminNavFor('mortgage', nothing).map((g) => g.id)
    expect(groups).toEqual(['tasks-collaboration'])
  })

  it('shows every item of the CRM when the user has every permission and module', () => {
    expect(labelsFor('realtor', everything)).toEqual(labelsFor('realtor'))
  })

  it('needs the permission of an item', () => {
    const item = allItems.find((i) => i.label === 'Audit Logs')!
    expect(isItemAccessible(item, { ...everything, permissions: new Set() })).toBe(false)
    expect(isItemAccessible(item, { ...everything, permissions: new Set(['audit_log:read']) })).toBe(true)
  })

  it('needs at least one of the modules of an item', () => {
    const item = allItems.find((i) => i.label === 'AI Draft Approvals')!
    const base = { permissions: new Set(['ai_draft:approve']), crms: [] as const }
    expect(isItemAccessible(item, { ...base, modules: new Set() })).toBe(false)
    expect(isItemAccessible(item, { ...base, modules: new Set(['module_ai_nurture_bot']) })).toBe(true)
  })

  it('treats a missing access as the full list', () => {
    expect(allItems.every((i) => isItemAccessible(i))).toBe(true)
  })

  it('always shows the Dashboard', () => {
    expect(teamAdminHomeFor('mortgage', nothing)).toBe(TEAM_ADMIN_HOME_ITEM)
    expect(teamAdminHomeFor('realtor')).toBe(TEAM_ADMIN_HOME_ITEM)
  })
})

describe('Team Admin role', () => {
  const access = teamAdminAccessFor({ roleId: 'role_team_admin', tenantId: 'tenant_001' })

  it('is never offered a Super Admin only permission', () => {
    for (const key of ['tenant:create', 'tenant:suspend', 'impersonation:execute', 'ai_model:read']) {
      expect(access.permissions.has(key), key).toBe(false)
    }
  })

  it('sees the core day-to-day pages in the Mortgage CRM', () => {
    const shown = labelsFor('mortgage', access)
    for (const label of ['Leads', 'Loan Files', 'Users', 'Roles & Permissions', 'Invoices', 'Audit Logs']) {
      expect(shown, label).toContain(label)
    }
  })

  it('sees the core day-to-day pages in the Realtor CRM, without mortgage pages', () => {
    const shown = labelsFor('realtor', access)
    expect(shown).toContain('Listings & Transactions')
    expect(shown).not.toContain('Loan Files')
    expect(shown).not.toContain('Lenders')
  })

  it('has no access when the role is unknown', () => {
    expect(permissionKeysFor('role_does_not_exist', 'tenant_001').size).toBe(0)
  })
})

describe('findNavMatch and isActivePath', () => {
  it('matches a page with or without the CRM in the URL', () => {
    expect(findNavMatch('/team-admin/leads')?.item.label).toBe('Leads')
    expect(findNavMatch('/team-admin/mortgage/leads')?.item.label).toBe('Leads')
    expect(findNavMatch('/team-admin/realtor/leads/lead_001')?.group?.label).toBe('Leads & CRM')
  })

  it('matches the Dashboard without a group', () => {
    expect(findNavMatch(TEAM_ADMIN_HOME)?.group).toBeNull()
    expect(findNavMatch('/team-admin/mortgage/dashboard')?.item).toBe(TEAM_ADMIN_HOME_ITEM)
  })

  it('does not match an unknown page or one that only starts like another', () => {
    expect(findNavMatch('/team-admin/unknown')).toBeNull()
    expect(isActivePath('/team-admin/leads-archive', '/team-admin/leads')).toBe(false)
    expect(isActivePath('/team-admin/mortgage/tasks', '/team-admin/task-reports')).toBe(false)
  })
})

describe('NAV_PAGE_PARAMS', () => {
  it('has one entry per page per CRM it is visible in', () => {
    const expected = CRM_MODULES.flatMap((crm) =>
      [TEAM_ADMIN_HOME_ITEM, ...allItems].filter((i) => isItemInCrm(i, crm)),
    )
    expect(NAV_PAGE_PARAMS).toHaveLength(expected.length)
  })

  it('writes the slug without the /team-admin base', () => {
    expect(NAV_PAGE_PARAMS).toContainEqual({ crm: 'mortgage', slug: ['loan-files'] })
    expect(NAV_PAGE_PARAMS).not.toContainEqual({ crm: 'realtor', slug: ['loan-files'] })
    expect(NAV_PAGE_PARAMS).toContainEqual({ crm: 'realtor', slug: ['dashboard'] })
  })
})

describe('Help & Support', () => {
  const support = TEAM_ADMIN_NAV.find((g) => g.id === 'support')!

  it('has Support Tickets and Support Message, both for the support ticket permission and both CRMs', () => {
    expect(support.items.map((i) => [i.label, i.href, i.permission])).toEqual([
      ['Support Tickets', '/team-admin/support-tickets', 'support_ticket:read'],
      ['Support Message', '/team-admin/support-messages', 'support_ticket:read'],
    ])
    for (const crm of CRM_MODULES)
      expect(labelsFor(crm, everything)).toEqual(
        expect.arrayContaining(['Support Tickets', 'Support Message']),
      )
  })

  it('hides both pages from a role without the permission to read tickets', () => {
    const without: TeamAdminAccess = {
      ...everything,
      permissions: new Set([...everything.permissions].filter((p) => p !== 'support_ticket:read')),
    }
    const labels = labelsFor('mortgage', without)
    expect(labels).not.toContain('Support Tickets')
    expect(labels).not.toContain('Support Message')
  })

  it('opens Support Message on its own address', () => {
    expect(findNavMatch('/team-admin/mortgage/support-messages')?.item.label).toBe('Support Message')
    expect(findNavMatch('/team-admin/realtor/support-tickets')?.item.label).toBe('Support Tickets')
  })
})
