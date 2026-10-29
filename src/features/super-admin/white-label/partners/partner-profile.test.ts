import { describe, expect, it } from 'vitest'
import {
  buildPartnerProfile,
  historyMonths,
  partnerActivatedAt,
  partnerMeters,
  partnerPeriod,
  partnerStaffCount,
  subTenantActiveSince,
  teamsOfSubTenant,
} from '@/features/super-admin/white-label/partners/partner-profile'
import {
  nextPartnerSessionId,
  partnerImpersonationProblem,
  partnerTarget,
  startPartnerSession,
} from '@/features/super-admin/white-label/partners/partner-impersonation'
import { summarizeRevenue } from '@/features/super-admin/white-label/revenue/revenue'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import type { Partner } from '@/mocks/white-label/types'
import { CURRENT_MONTH } from '@/features/super-admin/commercial/shared/format'

const NOW = Date.parse('2026-10-20T12:00:00Z')
const data = {
  mortgage: initialCrmWhiteLabelData('mortgage'),
  realtor: initialCrmWhiteLabelData('realtor'),
}
const tenants = {
  mortgage: initialCrmTenantData('mortgage').tenants,
  realtor: initialCrmTenantData('realtor').tenants,
}
const partnerOf = (crm: 'mortgage' | 'realtor', id: string) => data[crm].partners.find((p) => p.id === id)!
const profile = (crm: 'mortgage' | 'realtor', id: string) =>
  buildPartnerProfile({
    partner: partnerOf(crm, id),
    crm,
    plans: data[crm].plans,
    subTenants: data[crm].subTenants,
    revenue: data[crm].revenue,
    tenants: tenants[crm],
    now: NOW,
  })

describe('activation dates', () => {
  it('has one for a live partner and none for a pending one, and a pending partner activates later', () => {
    for (const crm of ['mortgage', 'realtor'] as const)
      for (const p of data[crm].partners) {
        if (p.status === 'PENDING') expect(partnerActivatedAt(p), p.id).toBeNull()
        else expect(partnerActivatedAt(p), p.id).not.toBeNull()
      }
  })

  it('is not the creation date for a generated partner whose gateway went live later', () => {
    const summit = partnerOf('mortgage', 'reseller_001')
    expect(partnerActivatedAt(summit)).toBe('2025-12-01T12:00:00Z')
    expect(summit.createdAt).not.toBe(partnerActivatedAt(summit))
  })

  it('falls back to the creation date when a live partner has none recorded', () => {
    const p = { ...partnerOf('mortgage', 'partner_m_1'), activatedAt: undefined }
    expect(partnerActivatedAt(p)).toBe(p.createdAt)
  })

  it('has no active-since date for a sub-tenant on a trial', () => {
    expect(subTenantActiveSince({ status: 'TRIAL', createdAt: '2026-01-01T00:00:00Z' })).toBeNull()
    expect(subTenantActiveSince({ status: 'ACTIVE', createdAt: '2026-01-01T00:00:00Z' })).toBe(
      '2026-01-01T00:00:00Z',
    )
  })
})

describe('partnerPeriod', () => {
  it('starts on the activation day and renews at the next cycle after now', () => {
    const p = partnerOf('mortgage', 'partner_m_1')
    const plan = data.mortgage.plans.find((x) => x.id === p.planId)
    const period = partnerPeriod(p, plan, NOW)
    expect(period.startsAt).toBe(partnerActivatedAt(p))
    expect(Date.parse(period.endsAt as string)).toBeGreaterThan(NOW)
    expect(period.endsLabel).toBe('Renews on')
    expect(period.daysLeft).toBeGreaterThanOrEqual(0)
  })

  it('has not started for a pending partner, and says a suspended one only has a period end', () => {
    expect(partnerPeriod(partnerOf('mortgage', 'partner_m_3'), undefined, NOW)).toMatchObject({
      startsAt: null,
      endsAt: null,
      daysLeft: null,
    })
    const suspended = data.mortgage.partners.find((x) => x.status === 'SUSPENDED')!
    expect(partnerPeriod(suspended, undefined, NOW).endsLabel).toBe('Period ends on')
  })
})

describe('credit meters', () => {
  const p = partnerOf('mortgage', 'partner_m_1')
  const plan = data.mortgage.plans.find((x) => x.id === p.planId)

  it('allocates the credits of the partner plan, and the numbers add up', () => {
    const meters = partnerMeters(p, plan, 3)
    expect(meters.map((m) => m.key)).toEqual(['ai', 'sms', 'email', 'voicemail'])
    expect(meters[0].total).toBe(plan!.limits.aiTokens)
    expect(meters[1].total).toBe(plan!.limits.smsCredits)
    expect(meters[2].total).toBe(plan!.limits.smsCredits * 5)
    expect(meters[3].total).toBe(Math.round(plan!.limits.callMinutes / 5))
    for (const m of meters) {
      expect(m.used + m.remaining).toBe(m.total)
      expect(m.percent).toBe(Math.round((m.used / m.total) * 100))
    }
  })

  it('ends the history on the amount used now, with a month for each of the last six', () => {
    for (const m of partnerMeters(p, plan, 3)) {
      expect(m.history).toHaveLength(6)
      expect(m.history.map((h) => h.month)).toEqual(historyMonths())
      expect(m.history.at(-1)?.used).toBe(m.used)
      expect(m.history.at(-1)?.month).toBe(CURRENT_MONTH)
      expect(m.history.every((h) => h.used >= 0 && h.used <= m.total)).toBe(true)
    }
  })

  it('has no usage before the partner went live, and none at all while pending', () => {
    const late = { ...p, activatedAt: `${CURRENT_MONTH}-01T00:00:00Z` }
    const meters = partnerMeters(late, plan, 3)
    for (const m of meters) expect(m.history.slice(0, -1).every((h) => h.used === 0)).toBe(true)
    for (const m of partnerMeters({ ...p, status: 'PENDING' }, plan, 3)) {
      expect(m.used).toBe(0)
      expect(m.history.every((h) => h.used === 0)).toBe(true)
    }
  })

  it('has nothing allocated without a plan, uses far less with no sub-tenants, and is the same every time', () => {
    for (const m of partnerMeters(p, undefined, 3)) expect([m.total, m.used, m.percent]).toEqual([0, 0, 0])
    const few = partnerMeters(p, plan, 0)
    const many = partnerMeters(p, plan, 3)
    expect(few[0].used).toBeLessThan(many[0].used)
    expect(partnerMeters(p, plan, 3)).toEqual(many)
  })

  it('lists six months ending with the given one', () => {
    expect(historyMonths(3, '2026-02')).toEqual(['2025-12', '2026-01', '2026-02'])
  })
})

describe('buildPartnerProfile', () => {
  it('counts only the sub-tenants of the partner, in the same CRM', () => {
    for (const crm of ['mortgage', 'realtor'] as const)
      for (const p of data[crm].partners) {
        const own = data[crm].subTenants.filter((s) => s.partnerId === p.id)
        const prof = profile(crm, p.id)
        expect(prof.stats.subTenants, p.id).toBe(own.length)
        expect(prof.subTenantRows.map((r) => r.id).sort()).toEqual(own.map((s) => s.id).sort())
        expect(own.every((s) => s.crm === crm)).toBe(true)
      }
  })

  it('adds up users and teams from the sub-tenants and the partner staff', () => {
    const prof = profile('mortgage', 'partner_m_1')
    expect(prof.stats.subTenantUsers).toBe(prof.subTenantRows.reduce((n, r) => n + r.users, 0))
    expect(prof.stats.users).toBe(prof.stats.partnerStaff + prof.stats.subTenantUsers)
    expect(prof.stats.teams).toBe(prof.subTenantRows.reduce((n, r) => n + r.teams, 0))
    expect(prof.stats.partnerStaff).toBe(partnerStaffCount(partnerOf('mortgage', 'partner_m_1')))
  })

  it('takes revenue and the Super Admin commission from the revenue records of the partner', () => {
    const p = partnerOf('mortgage', 'partner_m_1')
    const mine = data.mortgage.revenue.filter((r) => r.partnerId === p.id)
    const prof = profile('mortgage', p.id)
    expect(prof.stats.revenue).toEqual(summarizeRevenue(mine))
    expect(prof.stats.revenue.total).toBeCloseTo(
      prof.stats.revenue.partnerShare + prof.stats.revenue.commission,
      2,
    )
    expect(prof.stats.revenue.commission).toBeGreaterThan(0)
    // The commission follows the partner platform share, not another formula.
    expect(prof.stats.revenue.commission / prof.stats.revenue.total).toBeCloseTo(
      p.platformSharePercent / 100,
      1,
    )
    // The revenue of each sub-tenant adds up to the total.
    expect(prof.subTenantRows.reduce((n, r) => n + r.revenue, 0)).toBeCloseTo(prof.stats.revenue.total, 2)
  })

  it('shows the plan of each sub-tenant, not the partner plan for all, and the shares add up', () => {
    for (const crm of ['mortgage', 'realtor'] as const)
      for (const p of data[crm].partners) {
        const prof = profile(crm, p.id)
        expect(
          prof.planMix.reduce((n, m) => n + m.count, 0),
          p.id,
        ).toBe(prof.stats.subTenants)
        if (prof.stats.subTenants > 0) {
          expect(prof.planMix.reduce((n, m) => n + m.percent, 0)).toBeGreaterThanOrEqual(98)
          expect(prof.planMix.reduce((n, m) => n + m.percent, 0)).toBeLessThanOrEqual(102)
        }
      }
    const plans = new Set(
      ['partner_m_1', 'reseller_001', 'reseller_002'].flatMap((id) =>
        profile('mortgage', id).planMix.map((m) => m.planId),
      ),
    )
    expect(plans.size).toBeGreaterThan(1)
  })

  it('finds the add-ons and optional modules the sub-tenants use, each with those sub-tenants only', () => {
    const prof = profile('mortgage', 'partner_m_1')
    const names = new Set(prof.subTenantRows.map((r) => r.name))
    for (const m of [...prof.addOns, ...prof.optionalModules]) {
      expect(m.subTenants.length).toBeGreaterThan(0)
      expect(m.subTenants.every((n) => names.has(n))).toBe(true)
    }
    const ids = [...prof.addOns, ...prof.optionalModules].map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(prof.addOns.some((m) => prof.optionalModules.some((o) => o.id === m.id))).toBe(false)
  })

  it('has no modules, plans or sub-tenants for a partner with none, and no revenue', () => {
    const prof = profile('mortgage', 'partner_m_3')
    expect(prof.stats.subTenants).toBe(0)
    expect(prof.planMix).toEqual([])
    expect(prof.addOns).toEqual([])
    expect(prof.optionalModules).toEqual([])
    expect(prof.stats.revenue.total).toBe(0)
    expect(prof.stats.users).toBe(0)
  })

  it('keeps the two CRMs apart for an account that works in both', () => {
    const m = profile('mortgage', 'reseller_001')
    const r = profile('realtor', 'reseller_001')
    // A sub-tenant that has both products is one record in each CRM, so only its own CRM is counted in each.
    for (const row of m.subTenantRows)
      expect(data.mortgage.subTenants.some((x) => x.id === row.id && x.partnerId === 'reseller_001')).toBe(
        true,
      )
    for (const row of r.subTenantRows)
      expect(data.realtor.subTenants.some((x) => x.id === row.id && x.partnerId === 'reseller_001')).toBe(
        true,
      )
    expect(m.stats.revenue.total).not.toBe(r.stats.revenue.total)
  })

  it('links a sub-tenant to its tenant page only when it is also a tenant of the CRM', () => {
    const rows = profile('mortgage', 'reseller_001').subTenantRows
    for (const row of rows)
      expect(row.tenantId === null || tenants.mortgage.some((t) => t.id === row.tenantId)).toBe(true)
  })

  it('counts teams from the records of a generated sub-tenant, and from users for a made-up one', () => {
    expect(teamsOfSubTenant({ id: 'sub_m_999', activeUserCount: 11 }, 'mortgage')).toBe(3)
    expect(teamsOfSubTenant({ id: 'sub_m_999', activeUserCount: 0 }, 'mortgage')).toBe(0)
    expect(teamsOfSubTenant({ id: 'tenant_001', activeUserCount: 6 }, 'mortgage')).toBeGreaterThan(0)
  })
})

describe('impersonation rules', () => {
  const active = { name: 'X', status: 'ACTIVE' as const }

  it('only lets a Super Admin in, one session at a time, into a live partner', () => {
    expect(partnerImpersonationProblem({ partner: active, isSuperAdmin: true, active: null })).toBeNull()
    expect(partnerImpersonationProblem({ partner: active, isSuperAdmin: false, active: null })).toMatch(
      /Only a Super Admin/,
    )
    expect(
      partnerImpersonationProblem({ partner: active, isSuperAdmin: true, active: { subjectName: 'Y' } }),
    ).toMatch(/already impersonating Y/)
    expect(
      partnerImpersonationProblem({
        partner: { name: 'P', status: 'PENDING' },
        isSuperAdmin: true,
        active: null,
      }),
    ).toMatch(/not activated/)
    expect(
      partnerImpersonationProblem({
        partner: { name: 'S', status: 'SUSPENDED' },
        isSuperAdmin: true,
        active: null,
      }),
    ).toMatch(/suspended/)
  })

  it('acts as the white-label admin on record, or the contact person', () => {
    const generated = partnerTarget(partnerOf('mortgage', 'reseller_001'))
    expect(generated.id.startsWith('user_')).toBe(true)
    expect(partnerTarget(partnerOf('mortgage', 'partner_m_1'))).toEqual({
      id: 'partner_m_1_contact',
      name: 'Leah Hartman',
    })
  })

  it('builds the record and the session together, with the page to return to', () => {
    const p = partnerOf('mortgage', 'partner_m_1') as Partner
    const { record, session } = startPartnerSession({
      partner: p,
      existingIds: ['login_as_m_4', 'login_as_r_9'],
      adminUserId: 'user_001',
      returnTo: '/super-admin/mortgage/white-label-partners',
      at: '2026-10-20T12:00:00.000Z',
    })
    expect(record).toMatchObject({
      id: 'login_as_m_5',
      status: 'ACTIVE',
      endedAt: null,
      targetTenantId: 'partner_m_1',
    })
    expect(session).toMatchObject({
      loginAsSessionId: 'login_as_m_5',
      subjectId: 'partner_m_1',
      returnTo: '/super-admin/mortgage/white-label-partners',
    })
    expect(nextPartnerSessionId('realtor', [])).toBe('login_as_r_1')
  })
})
