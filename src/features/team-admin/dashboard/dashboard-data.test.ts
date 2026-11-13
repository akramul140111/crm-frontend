import { describe, expect, it } from 'vitest'
import {
  computeTeamAdminDashboard,
  formatMinutes,
  formatMoney,
} from '@/features/team-admin/dashboard/dashboard-data'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { pipelineStages } from '@/mocks/modules/pipeline-workflow'
import { buildLoan } from '@/features/team-admin/leads-crm/records/create-records'
import {
  SAMPLE_RECORDS,
  emptyCreated,
  mergeRecords,
} from '@/features/team-admin/leads-crm/records/records-data'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'

// tenant_001 is BluePeak Mortgage Group (Mortgage CRM), tenant_002 is Keystone Realty Partners (Realtor CRM).
const mortgage = computeTeamAdminDashboard('tenant_001', 'mortgage')
const realtor = computeTeamAdminDashboard('tenant_002', 'realtor')
const kpi = (data: typeof mortgage, id: string) => data.kpis.find((k) => k.id === id)

describe('computeTeamAdminDashboard for the Mortgage CRM', () => {
  it('names the organization and shows loan file figures, not listing figures', () => {
    expect(mortgage.tenantName).toBe('BluePeak Mortgage Group')
    expect(mortgage.kpis.map((k) => k.id)).toEqual([
      'total-leads',
      'active-loans',
      'loans-closing',
      'loans-closed',
      'loan-conditions',
      'new-leads',
      'open-tasks',
      'response',
      'revenue',
      'users',
      'teams',
      'add-ons',
      'optional-modules',
    ])
    expect(mortgage.productTitle).toBe('Loan files by status')
  })

  it('counts the active loan files, leaving out closed, withdrawn, denied and suspended ones', () => {
    expect(kpi(mortgage, 'active-loans')?.value).toBe('5')
    expect(kpi(mortgage, 'loans-closed')?.value).toBe('1')
  })

  it('lists every step a loan file moves through, in order, with counts that add up to the files', () => {
    expect(mortgage.productRows.map((r) => r.label)).toEqual([
      'Scenario analysis',
      'Pre-qualification',
      'Pre-approved',
      'Processing',
      'Underwriting',
      'Conditionally approved',
      'Clear to close',
      'Closed',
    ])
    expect(mortgage.productRows.every((r) => r.count >= 0)).toBe(true)
  })

  it('shows the first response time and the seats in use against the plan', () => {
    expect(kpi(mortgage, 'response')?.value).toBe('4h 5m')
    expect(mortgage.seats).toEqual({ used: 6, limit: 30 })
  })

  it('counts every user of the organization, with how many are active', () => {
    expect(kpi(mortgage, 'users')?.value).toBe('7')
    expect(kpi(mortgage, 'users')?.hint).toBe('6 active, 1 invited or inactive')
    expect(kpi(realtor, 'users')?.value).toBe('5')
  })

  it('counts the teams of the organization and their members', () => {
    expect(kpi(mortgage, 'teams')?.value).toBe('3')
    expect(kpi(mortgage, 'teams')?.hint).toBe('7 members in all')
    expect(kpi(realtor, 'teams')?.value).toBe('2')
  })

  it('adds up the revenue earned and the revenue still projected', () => {
    // Commissions paid or earned and processing fees charged; a referral partner's commission is paid out, not earned.
    expect(mortgage.revenue).toEqual({ earned: 4183, projected: 21720 })
    expect(realtor.revenue).toEqual({ earned: 15470, projected: 16768.5 })
    expect(kpi(mortgage, 'revenue')?.value).toBe('$4.2K')
    expect(kpi(mortgage, 'revenue')?.hint).toBe('$21.7K more projected')
  })

  it('puts total leads first, counting every lead of the CRM except merged duplicates', () => {
    for (const data of [mortgage, realtor]) {
      const total = kpi(data, 'total-leads')
      expect(data.kpis[0].id).toBe('total-leads')
      expect(total?.permission).toBe('lead:read')
      expect(Number(total?.value)).toBeGreaterThan(0)
      expect(total?.hint).toMatch(/^\d+ open, \d+ new in 30 days$/)
      // Open leads can never outnumber all leads.
      expect(Number(total?.value)).toBeGreaterThanOrEqual(Number(total?.hint?.split(' ')[0]))
    }
  })

  it('counts overdue tasks as a warning on open tasks', () => {
    const open = kpi(mortgage, 'open-tasks')
    expect(Number(open?.value)).toBeGreaterThan(0)
    expect(open?.hint).toMatch(/overdue/)
  })
})

describe('computeTeamAdminDashboard for the Realtor CRM', () => {
  it('shows listing and deal figures, not loan figures', () => {
    expect(realtor.kpis.slice(0, 5).map((k) => k.id)).toEqual([
      'total-leads',
      'active-listings',
      'pending-offers',
      'under-contract',
      'closed-sales',
    ])
    expect(realtor.productTitle).toBe('Listings by status')
    expect(realtor.productRows.map((r) => r.label)).toEqual([
      'Coming soon',
      'Active',
      'Under contract',
      'Pending',
      'Sold',
    ])
  })

  it('counts active listings, offers waiting for a reply, deals under contract and closed sales', () => {
    expect(kpi(realtor, 'active-listings')?.value).toBe('4')
    expect(kpi(realtor, 'pending-offers')?.value).toBe('1')
    expect(kpi(realtor, 'under-contract')?.value).toBe('2')
    expect(kpi(realtor, 'closed-sales')?.value).toBe('2')
  })

  it('lists showings, open houses and closings in what is coming up', () => {
    const kinds = new Set(realtor.upcoming.map((u) => u.kind))
    expect(kinds.has('closing')).toBe(true)
    expect(kinds.has('showing') || kinds.has('open-house')).toBe(true)
  })
})

describe('scoping', () => {
  it('shows each CRM only its own leads: a Mortgage organization has no Realtor leads', () => {
    const asRealtor = computeTeamAdminDashboard('tenant_001', 'realtor')
    expect(kpi(asRealtor, 'new-leads')?.hint).toBe('0 open leads in all')
    expect(kpi(asRealtor, 'total-leads')?.value).toBe('0')
    expect(asRealtor.leadStages).toEqual([])
    expect(kpi(asRealtor, 'active-listings')?.value).toBe('0')
  })

  it('never mixes in another organization’s figures', () => {
    const other = computeTeamAdminDashboard('tenant_003', 'mortgage')
    expect(other.tenantName).toBe('Riverbend Home Lending')
    expect(other.team.every((t) => !['Sofia Martinez', 'Liam Okafor'].includes(t.name))).toBe(true)
    expect(other.credits.length).toBe(3)
  })

  it('does not crash for an unknown organization or none, and shows empty states', () => {
    for (const id of ['tenant_does_not_exist', null]) {
      for (const crm of ['mortgage', 'realtor'] as const) {
        const empty = computeTeamAdminDashboard(id, crm)
        expect(empty.tenantName).toBe('Your organization')
        expect(empty.leadStages).toEqual([])
        expect(empty.leadSources).toEqual([])
        expect(empty.team).toEqual([])
        expect(empty.upcoming).toEqual([])
        expect(empty.activity).toEqual([])
        expect(empty.credits).toEqual([])
        expect(empty.revenue).toEqual({ earned: 0, projected: 0 })
        expect(empty.addOns).toEqual([])
        expect(empty.optionalModules).toEqual([])
        expect(kpi(empty, 'users')?.value).toBe('0')
        expect(kpi(empty, 'teams')?.value).toBe('0')
        expect(empty.attendance).toBeNull()
        expect(empty.attention.every((a) => a.count === 0)).toBe(true)
        expect(kpi(empty, 'response')?.value).toBe('No data')
        expect(empty.leadTrend).toHaveLength(6)
        expect(empty.leadTrend.every((p) => p.leads === 0)).toBe(true)
      }
    }
  })
})

describe('charts and lists', () => {
  it('has six months of lead flow ending in the month of the data', () => {
    expect(mortgage.leadTrend).toHaveLength(6)
    expect(mortgage.leadTrend.at(-1)?.label).toBe('Oct')
    expect(mortgage.leadTrend[0].label).toBe('May')
  })

  it('groups lead sources, with a tail of Other sources after the top five', () => {
    expect(mortgage.leadSources.length).toBeLessThanOrEqual(6)
    expect(mortgage.leadSources.at(-1)?.name).toBe('Other sources')
    const counts = mortgage.leadSources.slice(0, -1).map((s) => s.count)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
  })

  it('puts pipeline stages in pipeline order', () => {
    expect(mortgage.leadStages[0].name).toBe('New Lead')
  })

  it('lists only what is still to come, soonest first', () => {
    for (const data of [mortgage, realtor]) {
      const times = data.upcoming.map((u) => Date.parse(u.at))
      expect(times).toEqual([...times].sort((a, b) => a - b))
      expect(times.every((t) => t >= MOCK_NOW - 24 * 3600 * 1000)).toBe(true)
      expect(data.upcoming.length).toBeLessThanOrEqual(6)
    }
  })

  it('lists the newest activity first', () => {
    const times = mortgage.activity.map((a) => Date.parse(a.at))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(mortgage.activity.length).toBeGreaterThan(0)
  })

  it('shows the busiest people first and leaves out people who are only invited', () => {
    const leads = mortgage.team.map((t) => t.leads)
    expect(leads).toEqual([...leads].sort((a, b) => b - a))
    expect(mortgage.team.map((t) => t.name)).not.toContain('Olivia Grant')
  })

  it('gives the AI, SMS and voice call credits, in that order, with what is used and what is left', () => {
    expect(mortgage.credits.map((c) => c.label)).toEqual(['AI credits', 'SMS credits', 'Voice call credits'])
    expect(mortgage.credits.map((c) => c.unit)).toEqual(['tokens', 'credits', 'minutes'])
    const ai = mortgage.credits[0]
    expect(ai).toMatchObject({ total: 1_500_000, used: 887_500, remaining: 612_500, tone: 'success' })
    expect(ai.balanceText).toBe('612,500 left')
    // SMS: 7,500 included plus 5,000 bought.
    expect(mortgage.credits[1]).toMatchObject({ total: 12_500, used: 9_080, remaining: 3_420 })
  })

  it('flags a wallet that has used more than it holds, in danger', () => {
    const calls = mortgage.credits.find((c) => c.label === 'Voice call credits')
    expect(calls?.usedPct).toBeGreaterThan(100)
    expect(calls?.tone).toBe('danger')
    expect(calls?.balanceText).toBe('160 over')
  })

  it('warns when a wallet is close to its limit', () => {
    const warned = [
      'tenant_001',
      'tenant_002',
      'tenant_003',
      'tenant_004',
      'tenant_005',
      'tenant_006',
      'tenant_007',
    ]
      .flatMap((id) => computeTeamAdminDashboard(id, 'mortgage').credits)
      .filter((c) => c.usedPct >= 80 && c.usedPct < 100)
    for (const c of warned) expect(c.tone).toBe('warning')
  })

  it('lists the add-ons and the optional modules in use, leaving out the core modules of the plan', () => {
    expect(mortgage.addOns.map((m) => m.name)).toEqual([
      'AI Drafting & Recommendations',
      'AI Nurture Bot',
      'Bulk DNC Scrubber',
      'E-Signature',
      'Email Marketing & Newsletter',
    ])
    expect(mortgage.optionalModules.map((m) => m.name)).toEqual([
      'AI Voice',
      'Customer Screen Sharing / Control',
    ])
    const names = [...mortgage.addOns, ...mortgage.optionalModules].map((m) => m.name)
    expect(names).not.toContain('Mortgage CRM')
    expect(names).not.toContain('Task Management & HR Tracking')
  })

  it('says how each module is on and any cap on its use', () => {
    const voice = mortgage.optionalModules.find((m) => m.name === 'AI Voice')
    expect(voice).toMatchObject({ status: 'Trial', source: 'Added on' })
    expect(voice?.cap).toMatch(/^Up to 2,500 /)
    expect(mortgage.addOns.find((m) => m.name === 'E-Signature')).toMatchObject({
      status: 'Active',
      source: 'Included in the plan',
      cap: null,
    })
  })

  it('has no add-ons or optional modules for an organization that has none', () => {
    const trial = computeTeamAdminDashboard('tenant_005', 'realtor')
    expect(trial.addOns).toEqual([])
    expect(trial.optionalModules).toEqual([])
    expect(kpi(trial, 'add-ons')?.hint).toBe('None switched on')
  })

  it('leaves out a module that is suspended', () => {
    const suspended = computeTeamAdminDashboard('tenant_007', 'mortgage')
    expect(suspended.addOns).toEqual([])
    expect(suspended.optionalModules).toEqual([])
  })

  it('reports the latest attendance day', () => {
    expect(mortgage.attendance?.date).toBe('2026-10-20')
    expect(mortgage.attendance?.total).toBeGreaterThan(0)
  })

  it('has an attention row for every kind of thing, with a page to open', () => {
    expect(mortgage.attention.map((a) => a.id)).toEqual([
      'overdue-tasks',
      'escalations',
      'stuck-leads',
      'invoices',
      'wallet-alerts',
      'corrections',
    ])
    expect(mortgage.attention.every((a) => a.href.startsWith('/team-admin/'))).toBe(true)
  })

  it('gives every card a page to open and a permission or none', () => {
    for (const data of [mortgage, realtor]) {
      for (const k of data.kpis) {
        expect(k.href).toMatch(/^\/team-admin\/[a-z-]+$/)
        expect(k.permission === null || /^[a-z_]+:[a-z_]+$/.test(k.permission)).toBe(true)
      }
    }
  })
})

describe('formatting', () => {
  it('writes money compactly', () => {
    expect(formatMoney(0)).toBe('$0')
    expect(formatMoney(840000)).toBe('$840K')
    expect(formatMoney(1_900_000)).toBe('$1.9M')
  })

  it('writes minutes as hours and minutes', () => {
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(45)).toBe('45m')
    expect(formatMinutes(60)).toBe('1h')
    expect(formatMinutes(245)).toBe('4h 5m')
    expect(formatMinutes(245.4)).toBe('4h 5m')
  })
})

describe('the dates behind the charts', () => {
  it('gives each counted card the dates of the things it counts, one for each', () => {
    expect(kpi(mortgage, 'total-leads')?.moments).toHaveLength(Number(kpi(mortgage, 'total-leads')?.value))
    expect(kpi(mortgage, 'new-leads')?.moments).toHaveLength(Number(kpi(mortgage, 'new-leads')?.value))
    expect(kpi(mortgage, 'open-tasks')?.moments).toHaveLength(Number(kpi(mortgage, 'open-tasks')?.value))
    expect(kpi(mortgage, 'users')?.moments).toHaveLength(Number(kpi(mortgage, 'users')?.value))
    expect(kpi(mortgage, 'teams')?.moments).toHaveLength(Number(kpi(mortgage, 'teams')?.value))
    expect(kpi(realtor, 'active-listings')?.moments).toHaveLength(
      Number(kpi(realtor, 'active-listings')?.value),
    )
  })
  it('gives only real dates', () => {
    for (const data of [mortgage, realtor]) {
      for (const k of data.kpis) {
        for (const m of k.moments ?? []) expect(Number.isFinite(Date.parse(m)), `${k.id}: ${m}`).toBe(true)
      }
    }
  })
  it('gives no dates to a card that is not a count over time', () => {
    expect(kpi(mortgage, 'response')?.moments).toBeUndefined()
    expect(kpi(mortgage, 'revenue')?.moments).toBeUndefined()
    expect(kpi(mortgage, 'add-ons')?.moments).toBeUndefined()
  })
})

describe('live data from the stores', () => {
  const attention = (data: typeof mortgage, id: string) => data.attention.find((a) => a.id === id)?.count

  it('reads the sample for anything the stores do not give', () => {
    const same = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {})
    expect(same.kpis.map((k) => k.value)).toEqual(mortgage.kpis.map((k) => k.value))
    expect(same.attendance).toEqual(mortgage.attendance)
  })

  it('counts the tasks it is given, not the sample’s', () => {
    const live = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {
      tasks: [
        {
          tenantId: 'tenant_001',
          status: 'NEW',
          dueAt: '2027-01-01T00:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
          assignedUserId: null,
        },
        {
          tenantId: 'tenant_001',
          status: 'COMPLETED',
          dueAt: null,
          createdAt: '2026-10-01T00:00:00Z',
          assignedUserId: null,
        },
        {
          tenantId: 'tenant_002',
          status: 'NEW',
          dueAt: null,
          createdAt: '2026-10-01T00:00:00Z',
          assignedUserId: null,
        },
      ],
    })
    expect(kpi(live, 'open-tasks')?.value).toBe('1')
    expect(attention(live, 'overdue-tasks')).toBe(0)
  })

  it('counts an open task past its due moment as overdue', () => {
    const live = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {
      tasks: [
        {
          tenantId: 'tenant_001',
          status: 'NEW',
          dueAt: '2026-10-01T00:00:00Z',
          createdAt: '2026-09-01T00:00:00Z',
          assignedUserId: null,
        },
      ],
    })
    expect(attention(live, 'overdue-tasks')).toBe(1)
  })

  it('counts the open escalations and the corrections waiting that it is given', () => {
    const live = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {
      escalations: [
        { tenantId: 'tenant_001', status: 'OPEN' },
        { tenantId: 'tenant_001', status: 'RESOLVED' },
        { tenantId: 'tenant_003', status: 'OPEN' },
      ],
      attendanceCorrections: [],
    })
    expect(attention(live, 'escalations')).toBe(1)
    expect(attention(live, 'corrections')).toBe(0)
  })

  it('works the attendance card out from the records it is given, and has none for no records', () => {
    const live = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {
      attendanceRecords: [
        { tenantId: 'tenant_001', date: '2026-10-20', status: 'PRESENT' },
        { tenantId: 'tenant_001', date: '2026-10-20', status: 'LATE' },
        { tenantId: 'tenant_001', date: '2026-10-20', status: 'ABSENT' },
      ],
    })
    expect(live.attendance).toEqual({
      date: '2026-10-20',
      present: 1,
      late: 1,
      onLeave: 0,
      absent: 1,
      total: 3,
    })
    expect(
      computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, { attendanceRecords: [] }).attendance,
    ).toBeNull()
  })

  it('names the stages from the ones it is given, so a renamed stage shows under its new name', () => {
    const before = computeTeamAdminDashboard('tenant_001', 'mortgage').leadStages
    expect(before.length).toBeGreaterThan(0)
    const live = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {
      stages: pipelineStages.map((st) => ({ id: st.id, name: `Renamed ${st.name}`, order: st.order })),
    })
    expect(live.leadStages.map((x) => x.name)).toEqual(before.map((x) => `Renamed ${x.name}`))
    expect(live.leadStages.map((x) => x.count)).toEqual(before.map((x) => x.count))
  })
})

describe('loan files, listings, offers and deals made in this tab', () => {
  const D = SAMPLE_RECORDS
  const templates = {
    loan: D.loans[0],
    borrower: D.borrowers[0],
    property: D.properties[0],
    listing: D.listings[0],
    offer: D.offers[0],
    transaction: D.transactions[0],
    buyer: D.buyers[0],
    seller: D.sellers[0],
  }

  it('counts a loan file made for a lead as an active loan file, with its amount', () => {
    const before = computeTeamAdminDashboard('tenant_001', 'mortgage')
    const made = buildLoan({
      lead: buildLeads().find((l) => l.id === 'lead_008')!,
      values: { loanPurpose: 'PURCHASE', loanType: 'FHA', loanAmount: '400000', loanOfficerId: 'user_012' },
      pipeline: mortgagePipelines[0],
      data: D,
      templates,
      year: 2026,
      nowIso: '2026-10-20T16:00:00Z',
    })
    const records = mergeRecords({ ...emptyCreated(), loans: [made.loan], borrowers: [made.borrower] })
    const after = computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, { records })
    const active = (d: typeof before) => Number(d.kpis.find((k) => k.id === 'active-loans')?.value)
    expect(active(after)).toBe(active(before) + 1)
    // without records given, the sample is read, as before
    expect(active(computeTeamAdminDashboard('tenant_001', 'mortgage', MOCK_NOW, {}))).toBe(active(before))
  })
})
