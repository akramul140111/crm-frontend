import { describe, expect, it } from 'vitest'
import { resolveTeamAdminCrm } from '@/features/team-admin/session/use-team-admin-session'
import { teamAdminAccessFor, teamAdminStartPath } from '@/features/team-admin/navigation/access'

const mortgageOnly = teamAdminAccessFor({ roleId: 'role_team_admin', tenantId: 'tenant_001' })
const realtorOnly = teamAdminAccessFor({ roleId: 'role_team_admin', tenantId: 'tenant_002' })
const both = teamAdminAccessFor({ roleId: 'role_team_admin', tenantId: 'tenant_004' })
const suspended = teamAdminAccessFor({ roleId: 'role_team_admin', tenantId: 'tenant_007' })

describe('teamAdminAccessFor', () => {
  it('gives the CRMs the tenant has switched on', () => {
    expect(mortgageOnly.crms).toEqual(['mortgage'])
    expect(realtorOnly.crms).toEqual(['realtor'])
    expect(both.crms).toEqual(['mortgage', 'realtor'])
  })

  it('gives a tenant on a trial its CRM, and a suspended tenant none', () => {
    expect(teamAdminAccessFor({ roleId: 'role_team_admin', tenantId: 'tenant_005' }).crms).toEqual([
      'realtor',
    ])
    expect(suspended.crms).toEqual([])
  })

  it('gives nothing to an unknown tenant, user role or no tenant', () => {
    const none = teamAdminAccessFor({ roleId: 'role_does_not_exist', tenantId: null })
    expect(none.crms).toEqual([])
    expect(none.permissions.size).toBe(0)
    expect(none.modules.size).toBe(0)
  })
})

describe('resolveTeamAdminCrm', () => {
  it('has no CRM until the access is known', () => {
    expect(resolveTeamAdminCrm(null, 'mortgage')).toBeNull()
  })

  it('uses the CRM in the URL when the tenant has it', () => {
    expect(resolveTeamAdminCrm(both, 'realtor')).toBe('realtor')
    expect(resolveTeamAdminCrm(mortgageOnly, 'mortgage')).toBe('mortgage')
  })

  it('ignores a URL CRM the tenant does not have, so each Team Admin stays in their own CRM', () => {
    expect(resolveTeamAdminCrm(realtorOnly, 'mortgage')).toBe('realtor')
    expect(resolveTeamAdminCrm(mortgageOnly, 'realtor')).toBe('mortgage')
  })

  it('uses the tenant first CRM for a path without one', () => {
    expect(resolveTeamAdminCrm(realtorOnly, null)).toBe('realtor')
    expect(resolveTeamAdminCrm(both, null)).toBe('mortgage')
  })

  it('has no CRM for a tenant with none switched on', () => {
    expect(resolveTeamAdminCrm(suspended, 'mortgage')).toBeNull()
  })
})

describe('teamAdminStartPath', () => {
  it('starts each Team Admin in the dashboard of their own CRM', () => {
    expect(teamAdminStartPath({ tenantId: 'tenant_001' })).toBe('/team-admin/mortgage/dashboard')
    expect(teamAdminStartPath({ tenantId: 'tenant_002' })).toBe('/team-admin/realtor/dashboard')
  })

  it('has no start page for a tenant with no CRM on, an unknown tenant or none', () => {
    expect(teamAdminStartPath({ tenantId: 'tenant_007' })).toBeNull()
    expect(teamAdminStartPath({ tenantId: 'nope' })).toBeNull()
    expect(teamAdminStartPath({ tenantId: null })).toBeNull()
  })
})
