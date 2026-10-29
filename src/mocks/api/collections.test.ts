import { describe, expect, it } from 'vitest'
import { childrenOf, findById, forTenant, indexById } from '@/mocks/api/collections'
import { leads } from '@/mocks/modules/lead-management'
import { loanMilestones, mortgageLoans } from '@/mocks/modules/mortgage-crm'
import { users } from '@/mocks/modules/users-roles-permissions'

describe('forTenant', () => {
  const rows = [
    { id: 'a', tenantId: 'tenant_001' },
    { id: 'b', tenantId: 'tenant_002' },
    { id: 'c', tenantId: null },
  ]

  it('keeps only the tenant’s rows', () => {
    expect(forTenant(rows, 'tenant_001').map((r) => r.id)).toEqual(['a'])
  })

  it('adds platform-level rows on request', () => {
    expect(forTenant(rows, 'tenant_001', { includePlatform: true }).map((r) => r.id)).toEqual(['a', 'c'])
  })

  it('returns nothing for an unknown tenant', () => {
    expect(forTenant(rows, 'tenant_999')).toEqual([])
  })
})

describe('findById / indexById / childrenOf', () => {
  it('finds a record or returns undefined', () => {
    expect(findById(users, 'user_001')?.fullName).toBe('Avery Lindqvist')
    expect(findById(users, 'user_999')).toBeUndefined()
  })

  it('indexes by id for joins', () => {
    const byId = indexById(users)
    expect(byId.size).toBe(users.length)
    expect(byId.get('user_012')?.email).toContain('sofia.martinez')
  })

  it('finds children through a foreign key', () => {
    expect(childrenOf(loanMilestones, 'loanId', 'loan_001')).toHaveLength(7)
    expect(childrenOf(loanMilestones, 'loanId', 'loan_999')).toEqual([])
  })
})

describe('the real mock data', () => {
  it('has tenant-scoped leads whose agents exist', () => {
    const byUser = indexById(users)
    const tenantLeads = forTenant(leads, 'tenant_001')
    expect(tenantLeads.length).toBeGreaterThan(0)
    for (const lead of tenantLeads) {
      if (lead.primaryAgentUserId) expect(byUser.has(lead.primaryAgentUserId)).toBe(true)
    }
  })

  it('has loans whose officers exist', () => {
    const byUser = indexById(users)
    for (const loan of mortgageLoans) expect(byUser.has(loan.loanOfficerId)).toBe(true)
  })
})
