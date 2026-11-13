import { describe, expect, it } from 'vitest'
import { TEAM_ADMIN_HOME, crmPath, splitCrmPath } from '@/features/team-admin/navigation/paths'
import { TEAM_ADMIN_NAV } from '@/features/team-admin/navigation/nav-config'
import { CRM_MODULES } from '@/lib/crm-module'

describe('splitCrmPath', () => {
  it('splits the CRM from the page path', () => {
    expect(splitCrmPath('/team-admin/mortgage/invoices')).toEqual({
      crm: 'mortgage',
      path: '/team-admin/invoices',
    })
    expect(splitCrmPath('/team-admin/realtor/leads/lead_001')).toEqual({
      crm: 'realtor',
      path: '/team-admin/leads/lead_001',
    })
  })

  it('handles the CRM root on its own', () => {
    expect(splitCrmPath('/team-admin/realtor')).toEqual({ crm: 'realtor', path: '/team-admin' })
  })

  it('leaves a path without a CRM alone', () => {
    expect(splitCrmPath('/team-admin/invoices')).toEqual({ crm: null, path: '/team-admin/invoices' })
    expect(splitCrmPath('/login')).toEqual({ crm: null, path: '/login' })
    expect(splitCrmPath('/super-admin/mortgage/invoices').crm).toBeNull()
  })

  it('does not take a page whose name only starts like a CRM for one', () => {
    expect(splitCrmPath('/team-admin/mortgage-rates')).toEqual({
      crm: null,
      path: '/team-admin/mortgage-rates',
    })
  })
})

describe('crmPath', () => {
  it('puts the CRM into a team admin path and round-trips with splitCrmPath', () => {
    for (const crm of CRM_MODULES) {
      for (const item of TEAM_ADMIN_NAV.flatMap((g) => g.items)) {
        expect(splitCrmPath(crmPath(crm, item.href))).toEqual({ crm, path: item.href })
      }
    }
  })

  it('builds the dashboard URL', () => {
    expect(crmPath('mortgage', TEAM_ADMIN_HOME)).toBe('/team-admin/mortgage/dashboard')
  })

  it('leaves a path outside /team-admin alone', () => {
    expect(crmPath('realtor', '/login')).toBe('/login')
    expect(crmPath('realtor', '/team-adminx/leads')).toBe('/team-adminx/leads')
  })
})
