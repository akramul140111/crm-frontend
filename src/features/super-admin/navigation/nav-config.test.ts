import { describe, expect, it } from 'vitest'
import {
  NAV_PAGE_PARAMS,
  SUPER_ADMIN_NAV,
  findNavMatch,
  isActivePath,
  navForCrm,
} from '@/features/super-admin/navigation/nav-config'
import { SUPER_ADMIN_HOME } from '@/features/super-admin/navigation/paths'
import type { NavVisibility } from '@/features/super-admin/navigation/types'
import { isItemInCrm } from '@/features/super-admin/navigation/visibility'
import { CRM_MODULES } from '@/lib/crm-module'

const allItems = SUPER_ADMIN_NAV.flatMap((g) => g.items)

const C = 'COMMON'
const P = 'PRODUCT_SPECIFIC'
const M = 'MORTGAGE_ONLY'
const R = 'REALTOR_ONLY'

/**
 * The eleven sections and the menus agreed for the Super Admin sidebar, with each menu's visibility: common to
 * both CRMs, or specific to the selected CRM. All must be present, in this order. Other items taken
 * from the features PDF may follow them in a section.
 */
const AGREED: Record<string, [label: string, visibility: NavVisibility][]> = {
  'Platform & Ecosystem Control': [
    ['Overview', C],
    ['Users and Team Management', C],
    ['Global Role and Permissions', C],
    ['Rate Limits', P],
    ['Login As Sessions', P],
    ['Call Routing', P],
  ],
  'Commercial Management': [
    ['Revenue Overview', P],
    ['Cost Overview', P],
    ['Payment Gateway', C],
    ['Billing Automation', P],
    ['Invoices', P],
    ['Plans', P],
    ['Licenses', P],
    ['Advanced Credit Risk', P],
    ['Transaction Ledger', P],
  ],
  'Pipeline Builder': [
    ['Templates', P],
    ['Pipelines', P],
  ],
  'Communication & Conversations': [
    ['Team Inbox', P],
    ['Communication Settings', P],
  ],
  Tenants: [
    ['All Tenants', P],
    ['Tenant Applications', P],
  ],
  'White Label Partners': [
    ['White Label Partners', P],
    ['White Label Partner Applications', P],
    ['All Sub Tenants', P],
    ['All Plans', P],
    ['Revenue Share and Commission', P],
  ],
  'Add-ons and Optional Modules': [
    ['All Add-ons', C],
    ['All Optional Modules', C],
  ],
  'AI Models & Predictive Governance': [
    ['AI Governance Overview', C],
    ['Behavioral Data', C],
    ['Mortgage Data', M],
    ['Realtor Data', R],
    ['AI Management', C],
    ['AI Call Flows', C],
  ],
  'Compliance and Audit Logs': [
    ['Consent Vault', C],
    ['Compliance Center', C],
    ['AI Activity Logs', C],
    ['Audit Trail', C],
    ['DNC & Outreach Overrides', C],
    ['Audit Logs', C],
  ],
  Support: [
    ['Support Tickets', C],
    ['Support Messages', C],
    ['Escalations', C],
  ],
  'Infrastructure & Settings': [
    ['System Health', C],
    ['Integrations', C],
    ['Webhooks', C],
    ['Settings', C],
  ],
}

/** Sections that are common to both CRMs as a whole. */
const COMMON_SECTIONS = [
  'Add-ons and Optional Modules',
  'AI Models & Predictive Governance',
  'Compliance and Audit Logs',
  'Support',
  'Infrastructure & Settings',
]

describe('SUPER_ADMIN_NAV structure', () => {
  it('has the eleven agreed sections, in order', () => {
    expect(SUPER_ADMIN_NAV.map((g) => g.label)).toEqual(Object.keys(AGREED))
  })

  it.each(Object.entries(AGREED))('keeps every agreed menu in "%s", in order', (section, menus) => {
    const group = SUPER_ADMIN_NAV.find((g) => g.label === section)
    const labels = menus.map(([label]) => label)
    const present = group?.items.map((i) => i.label) ?? []
    expect(present.filter((label) => labels.includes(label))).toEqual(labels)
  })

  it.each(Object.entries(AGREED))('gives every menu in "%s" its agreed visibility', (section, menus) => {
    const group = SUPER_ADMIN_NAV.find((g) => g.label === section)
    for (const [label, visibility] of menus) {
      expect(group?.items.find((i) => i.label === label)?.visibility, label).toBe(visibility)
    }
  })

  it.each(COMMON_SECTIONS)('keeps "%s" common to both CRMs', (section) => {
    const items = SUPER_ADMIN_NAV.find((g) => g.label === section)?.items ?? []
    for (const item of items) {
      // The one exception inside a common section is a page that exists only in the Mortgage CRM.
      const own: Record<string, string> = { 'Mortgage Data': 'MORTGAGE_ONLY', 'Realtor Data': 'REALTOR_ONLY' }
      expect(item.visibility, item.label).toBe(own[item.label] ?? 'COMMON')
    }
  })

  it('gives every item a visibility, and only the known ones', () => {
    const known: NavVisibility[] = ['COMMON', 'PRODUCT_SPECIFIC', 'MORTGAGE_ONLY', 'REALTOR_ONLY']
    for (const item of allItems) expect(known, item.label).toContain(item.visibility)
  })

  it('has unique group ids, labels, item labels and hrefs', () => {
    expect(new Set(SUPER_ADMIN_NAV.map((g) => g.id)).size).toBe(SUPER_ADMIN_NAV.length)
    expect(new Set(allItems.map((i) => i.href)).size).toBe(allItems.length)
    // "White Label Partners" is both a section and an item, so compare items only.
    expect(new Set(allItems.map((i) => i.label)).size).toBe(allItems.length)
  })

  it('puts every route under /super-admin without trailing or double slashes', () => {
    for (const item of allItems) {
      expect(item.href).toMatch(/^\/super-admin\/[a-z0-9-]+$/)
    }
  })

  it('documents every item with an icon, a description and a PDF source', () => {
    for (const item of allItems) {
      expect(item.icon).toBeTruthy()
      expect(item.description.length).toBeGreaterThan(10)
      expect(item.source.length).toBeGreaterThan(3)
    }
  })

  it('makes the first item the dashboard', () => {
    expect(SUPER_ADMIN_NAV[0].items[0].href).toBe(SUPER_ADMIN_HOME)
  })
})

describe('navForCrm', () => {
  const labels = (crm: 'mortgage' | 'realtor') => navForCrm(crm).flatMap((g) => g.items.map((i) => i.label))
  const byVisibility = (visibility: NavVisibility) =>
    allItems.filter((i) => i.visibility === visibility).map((i) => i.label)

  it('shows Mortgage Data for the Mortgage CRM only', () => {
    expect(labels('mortgage')).toContain('Mortgage Data')
    expect(labels('realtor')).not.toContain('Mortgage Data')
  })

  it('shows Realtor Data for the Realtor CRM only', () => {
    expect(labels('realtor')).toContain('Realtor Data')
    expect(labels('mortgage')).not.toContain('Realtor Data')
  })

  it.each(CRM_MODULES)('shows every common and product-specific menu in the %s CRM', (crm) => {
    expect(labels(crm)).toEqual(
      expect.arrayContaining([...byVisibility('COMMON'), ...byVisibility('PRODUCT_SPECIFIC')]),
    )
  })

  it('shows Mortgage-only menus in the Mortgage CRM and Realtor-only ones in the Realtor CRM, never mixed', () => {
    for (const label of byVisibility('MORTGAGE_ONLY')) {
      expect(labels('mortgage')).toContain(label)
      expect(labels('realtor')).not.toContain(label)
    }
    for (const label of byVisibility('REALTOR_ONLY')) {
      expect(labels('realtor')).toContain(label)
      expect(labels('mortgage')).not.toContain(label)
    }
  })

  it('lists exactly the items that are visible in that CRM, in the same order', () => {
    for (const crm of CRM_MODULES) {
      expect(labels(crm)).toEqual(allItems.filter((i) => isItemInCrm(i, crm)).map((i) => i.label))
    }
  })

  it('never returns an empty group', () => {
    for (const crm of CRM_MODULES) {
      for (const group of navForCrm(crm)) expect(group.items.length).toBeGreaterThan(0)
    }
  })

  it('does not change the source config', () => {
    const before = allItems.length
    navForCrm('realtor')
    expect(SUPER_ADMIN_NAV.flatMap((g) => g.items)).toHaveLength(before)
  })
})

describe('isActivePath', () => {
  it('matches the exact path and nested paths', () => {
    expect(isActivePath('/super-admin/invoices', '/super-admin/invoices')).toBe(true)
    expect(isActivePath('/super-admin/invoices/inv_001', '/super-admin/invoices')).toBe(true)
  })

  it('does not match siblings that only share a prefix', () => {
    expect(isActivePath('/super-admin/plans-archive', '/super-admin/plans')).toBe(false)
    expect(isActivePath('/super-admin/tenants', '/super-admin/tenant-applications')).toBe(false)
  })

  it('ignores the CRM in the path', () => {
    expect(isActivePath('/super-admin/realtor/invoices', '/super-admin/invoices')).toBe(true)
    expect(isActivePath('/super-admin/mortgage/invoices/inv_001', '/super-admin/invoices')).toBe(true)
  })
})

describe('findNavMatch', () => {
  it('finds the group and item for a path', () => {
    const match = findNavMatch('/super-admin/invoices')
    expect(match?.group.label).toBe('Commercial Management')
    expect(match?.item.label).toBe('Invoices')
  })

  it('finds the item for a nested path, and for a path with a CRM in it', () => {
    expect(findNavMatch('/super-admin/tenants/tenant_001')?.item.label).toBe('All Tenants')
    expect(findNavMatch('/super-admin/realtor/invoices')?.item.label).toBe('Invoices')
  })

  it('returns null outside the navigation', () => {
    expect(findNavMatch('/super-admin/nope')).toBeNull()
    expect(findNavMatch('/leads')).toBeNull()
    expect(findNavMatch('/')).toBeNull()
  })
})

describe('NAV_PAGE_PARAMS', () => {
  const params = (crm: string) => NAV_PAGE_PARAMS.filter((p) => p.crm === crm)

  it('has every page of each CRM, matching its href', () => {
    expect(params('mortgage')).toHaveLength(navForCrm('mortgage').flatMap((g) => g.items).length)
    expect(params('realtor')).toHaveLength(navForCrm('realtor').flatMap((g) => g.items).length)
    expect(NAV_PAGE_PARAMS).toContainEqual({ crm: 'realtor', slug: ['dashboard'] })
    expect(NAV_PAGE_PARAMS).toContainEqual({ crm: 'mortgage', slug: ['white-label-partners'] })
    for (const { slug } of NAV_PAGE_PARAMS) expect(slug.every(Boolean)).toBe(true)
  })

  it('leaves out a page that belongs to the other CRM', () => {
    const slugs = (crm: string) => params(crm).map((p) => p.slug.join('/'))
    expect(slugs('mortgage')).toContain('mortgage-data')
    expect(slugs('realtor')).not.toContain('mortgage-data')
  })
})
