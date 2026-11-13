import { describe, expect, it } from 'vitest'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'

describe('resolveTeamAdminPage', () => {
  it('finds a common page in both CRMs', () => {
    expect(resolveTeamAdminPage('mortgage', ['users'])?.item.label).toBe('Users')
    expect(resolveTeamAdminPage('realtor', ['users'])?.item.label).toBe('Users')
  })

  it('finds the Dashboard, which has no section', () => {
    const page = resolveTeamAdminPage('realtor', ['dashboard'])
    expect(page?.item.label).toBe('Dashboard')
    expect(page?.group).toBeNull()
    expect(page?.crm).toBe('realtor')
  })

  it('opens a Mortgage-only page in the Mortgage CRM only', () => {
    expect(resolveTeamAdminPage('mortgage', ['loan-files'])?.item.label).toBe('Loan Files')
    expect(resolveTeamAdminPage('realtor', ['loan-files'])).toBeNull()
  })

  it('opens a Realtor-only page in the Realtor CRM only', () => {
    expect(resolveTeamAdminPage('realtor', ['listings-transactions'])?.item.label).toBe(
      'Listings & Transactions',
    )
    expect(resolveTeamAdminPage('mortgage', ['listings-transactions'])).toBeNull()
  })

  it('does not find an unknown CRM, an unknown page or a Super Admin page', () => {
    expect(resolveTeamAdminPage('commercial', ['users'])).toBeNull()
    expect(resolveTeamAdminPage('mortgage', ['not-a-page'])).toBeNull()
    expect(resolveTeamAdminPage('mortgage', ['tenants'])).toBeNull()
    expect(resolveTeamAdminPage('mortgage', ['white-label-partners'])).toBeNull()
    expect(resolveTeamAdminPage('mortgage', [])).toBeNull()
  })
})
