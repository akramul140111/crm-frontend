import { describe, expect, it, vi } from 'vitest'
import { SUPER_ADMIN_NAV } from '@/features/super-admin/navigation/nav-config'
import { resolveCrmPage } from '@/features/super-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'

describe('resolveCrmPage', () => {
  it('opens a product-specific page in either CRM, in the CRM it was asked for', () => {
    for (const crm of CRM_MODULES) {
      const page = resolveCrmPage(crm, ['invoices'])
      expect(page?.crm).toBe(crm)
      expect(page?.item.label).toBe('Invoices')
      expect(page?.group.label).toBe('Commercial Management')
    }
  })

  it('opens every common page in both CRMs', () => {
    const common = SUPER_ADMIN_NAV.flatMap((g) => g.items).filter((i) => i.visibility === 'COMMON')
    expect(common.length).toBeGreaterThan(0)
    for (const item of common) {
      for (const crm of CRM_MODULES) {
        expect(resolveCrmPage(crm, item.href.split('/').slice(2))?.item.label, item.label).toBe(item.label)
      }
    }
  })

  it('opens the dashboard in both CRMs', () => {
    expect(resolveCrmPage('mortgage', ['dashboard'])?.item.label).toBe('Overview')
    expect(resolveCrmPage('realtor', ['dashboard'])?.item.label).toBe('Overview')
  })

  it('opens a page nested under a menu, such as one tenant', () => {
    expect(resolveCrmPage('realtor', ['tenants', 'tenant_001'])?.item.label).toBe('All Tenants')
  })

  it('does not open a Mortgage-only page in the Realtor CRM, even by typing its URL', () => {
    expect(resolveCrmPage('mortgage', ['mortgage-data'])?.item.label).toBe('Mortgage Data')
    expect(resolveCrmPage('realtor', ['mortgage-data'])).toBeNull()
  })

  it.each(['', 'Mortgage', 'invoices', 'dashboard', 'realtors', '../x'])(
    'does not know the CRM "%s"',
    (crm) => {
      expect(resolveCrmPage(crm, ['invoices'])).toBeNull()
    },
  )

  it.each([[[]], [['nope']], [['invoices-archive']], [['..', 'login']]])('does not open %j', (slug) => {
    expect(resolveCrmPage('mortgage', slug)).toBeNull()
  })
})

describe('resolveCrmPage with a suspended CRM', () => {
  it('opens nothing in a CRM that is suspended in the module catalog', async () => {
    vi.resetModules()
    vi.doMock('@/mocks/01-platform-administration/modules.json', () => ({
      default: [
        { id: 'module_mortgage_crm', globalStatus: 'ACTIVE' },
        { id: 'module_realtor_crm', globalStatus: 'SUSPENDED' },
      ],
    }))
    const { resolveCrmPage: resolve } = await import('@/features/super-admin/navigation/route-access')
    expect(resolve('realtor', ['invoices'])).toBeNull()
    expect(resolve('realtor', ['dashboard'])).toBeNull()
    expect(resolve('mortgage', ['invoices'])?.item.label).toBe('Invoices')
    vi.doUnmock('@/mocks/01-platform-administration/modules.json')
    vi.resetModules()
  })
})
