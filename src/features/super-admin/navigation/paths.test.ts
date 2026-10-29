import { describe, expect, it } from 'vitest'
import { SUPER_ADMIN_HOME, crmPath, splitCrmPath } from '@/features/super-admin/navigation/paths'
import { SUPER_ADMIN_NAV } from '@/features/super-admin/navigation/nav-config'

const allItems = SUPER_ADMIN_NAV.flatMap((g) => g.items)

describe('splitCrmPath', () => {
  it('splits the CRM from the page path', () => {
    expect(splitCrmPath('/super-admin/mortgage/invoices')).toEqual({
      crm: 'mortgage',
      path: '/super-admin/invoices',
    })
    expect(splitCrmPath('/super-admin/realtor/tenants/tenant_001')).toEqual({
      crm: 'realtor',
      path: '/super-admin/tenants/tenant_001',
    })
  })

  it('handles the CRM root on its own', () => {
    expect(splitCrmPath('/super-admin/realtor')).toEqual({ crm: 'realtor', path: '/super-admin' })
  })

  it('leaves a path without a CRM alone', () => {
    expect(splitCrmPath('/super-admin/invoices')).toEqual({ crm: null, path: '/super-admin/invoices' })
    expect(splitCrmPath('/login')).toEqual({ crm: null, path: '/login' })
  })

  it('does not take a page whose name only starts like a CRM for one', () => {
    expect(splitCrmPath('/super-admin/mortgage-data')).toEqual({
      crm: null,
      path: '/super-admin/mortgage-data',
    })
    expect(splitCrmPath('/super-admin/realtors')).toEqual({ crm: null, path: '/super-admin/realtors' })
  })
})

describe('crmPath', () => {
  it('puts the CRM into a Super Admin page path', () => {
    expect(crmPath('mortgage', '/super-admin/invoices')).toBe('/super-admin/mortgage/invoices')
    expect(crmPath('realtor', SUPER_ADMIN_HOME)).toBe('/super-admin/realtor/dashboard')
    expect(crmPath('realtor', '/super-admin')).toBe('/super-admin/realtor')
  })

  it('leaves other paths alone', () => {
    expect(crmPath('realtor', '/login')).toBe('/login')
    expect(crmPath('realtor', '/super-admins')).toBe('/super-admins')
  })

  it('round-trips with splitCrmPath for every page', () => {
    for (const item of allItems) {
      expect(splitCrmPath(crmPath('realtor', item.href))).toEqual({ crm: 'realtor', path: item.href })
      expect(splitCrmPath(crmPath('mortgage', item.href))).toEqual({ crm: 'mortgage', path: item.href })
    }
  })
})
