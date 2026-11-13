import { describe, expect, it } from 'vitest'
import { leads } from '@/mocks/modules/lead-management'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { computeUserProfile, trendOf } from '@/features/team-admin/people/users/user-profile-data'

const kpi = (profile: ReturnType<typeof computeUserProfile>, id: string) => {
  const found = profile.kpis.find((k) => k.id === id)
  if (!found) throw new Error(`no kpi ${id}`)
  return found
}

describe('trendOf', () => {
  it('is the percent change against the 30 days before, rounded to a tenth', () => {
    expect(trendOf(18, 16)).toEqual({ pct: 12.5, direction: 'up', good: true })
    expect(trendOf(1, 3)).toEqual({ pct: -66.7, direction: 'down', good: false })
  })

  it('counts a fall as good when lower is better, as with a response time', () => {
    expect(trendOf(14, 17.8, true)).toMatchObject({ direction: 'down', good: true })
    expect(trendOf(20, 10, true)).toMatchObject({ direction: 'up', good: false })
  })

  it('has no percentage when there was nothing before, and calls a figure above zero new', () => {
    expect(trendOf(4, 0)).toEqual({ pct: null, direction: 'up', good: true })
    expect(trendOf(4, 0, true)).toEqual({ pct: null, direction: 'up', good: false })
    expect(trendOf(0, 0)).toEqual({ pct: null, direction: 'flat', good: null })
  })

  it('is flat when nothing changed', () => {
    expect(trendOf(5, 5)).toEqual({ pct: 0, direction: 'flat', good: null })
  })
})

describe('computeUserProfile for a loan officer in the Mortgage CRM', () => {
  const profile = computeUserProfile('user_012', 'tenant_001', 'mortgage')

  it('has the four headline numbers', () => {
    expect(profile.kpis.map((k) => k.id)).toEqual(['active-leads', 'closed', 'pipeline', 'response'])
  })

  it('counts the open leads and how many were assigned in the last 30 days, against the 30 before', () => {
    expect(kpi(profile, 'active-leads').value).toBe('4')
    expect(kpi(profile, 'active-leads').hint).toBe('4 assigned in the last 30 days')
    expect(kpi(profile, 'active-leads').trend?.direction).toBe('up')
  })

  it('counts the loans the person funded this year, with their value', () => {
    expect(kpi(profile, 'closed').value).toBe('1')
    expect(kpi(profile, 'closed').hint).toBe('$308K funded')
  })

  it('adds up the value and expected revenue of the open leads', () => {
    expect(kpi(profile, 'pipeline').value).toBe('$1.1M')
    expect(kpi(profile, 'pipeline').hint).toBe('$11.4K expected revenue')
  })

  it('averages the first response time over the leads that were answered', () => {
    expect(kpi(profile, 'response').value).toBe('4h 5m')
    expect(kpi(profile, 'response').hint).toBe('Across 8 leads')
  })

  it('lists the newest assignments first, with the contact, value and source', () => {
    expect(profile.assignments.length).toBeGreaterThan(0)
    expect(profile.assignments.length).toBeLessThanOrEqual(8)
    const dates = profile.assignments.map((a) => Date.parse(a.assignedAt))
    expect(dates).toEqual([...dates].sort((a, b) => b - a))
    expect(
      profile.assignments.every((a) => a.contact !== 'Unknown contact' && a.source !== 'Unknown source'),
    ).toBe(true)
  })

  it('lists every lead the person owns, the largest first', () => {
    expect(profile.leads).toHaveLength(8)
    const values = profile.leads.map((l) => l.value ?? 0)
    expect(values).toEqual([...values].sort((a, b) => b - a))
    expect(profile.leads.every((l) => l.stage !== 'No stage')).toBe(true)
  })

  it('counts the plate: open and overdue tasks, coming appointments, days worked', () => {
    expect(profile.workload).toEqual({
      openTasks: 8,
      overdueTasks: 1,
      upcomingAppointments: 2,
      workedDays: 7,
      recordedDays: 7,
    })
  })

  it('merges sign-ins, audit entries and lead activity, newest first', () => {
    const times = profile.activity.map((a) => Date.parse(a.at))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(new Set(profile.activity.map((a) => a.kind))).toEqual(new Set(['SIGN_IN', 'AUDIT', 'LEAD']))
    const signIn = profile.activity.find((a) => a.kind === 'SIGN_IN')
    expect(signIn?.title).toMatch(/^Signed in on /)
    expect(signIn?.detail).toMatch(/MFA: Text message code|MFA: Authenticator app|No MFA/)
  })
})

describe('computeUserProfile for other people', () => {
  it('counts closed sales and expected revenue for an agent in the Realtor CRM', () => {
    const profile = computeUserProfile('user_022', 'tenant_002', 'realtor')
    expect(kpi(profile, 'closed').value).toBe('1')
    expect(kpi(profile, 'closed').hint).toBe('$372K in sales')
    expect(profile.leads).toHaveLength(7)
  })

  it('shows zeroes, not errors, for someone with no leads, such as a processor', () => {
    const profile = computeUserProfile('user_014', 'tenant_001', 'mortgage')
    expect(kpi(profile, 'active-leads').value).toBe('0')
    expect(kpi(profile, 'closed').hint).toBe('No closed deals yet')
    expect(kpi(profile, 'pipeline').value).toBe('$0')
    expect(kpi(profile, 'response').value).toBe('No data')
    expect(kpi(profile, 'response').trend).toBeNull()
    // They own no lead, so the lists show the leads they work with instead of nothing.
    expect(profile.leadsScope).toBe('INVOLVED')
    expect(profile.leads.length).toBeGreaterThan(0)
    expect(
      profile.leads.every((l) => l.relation === 'Collaborator' || l.relation === 'Has a task on it'),
    ).toBe(true)
    // Their tasks and the changes they made are still there.
    expect(profile.workload.openTasks).toBeGreaterThan(0)
    expect(profile.activity.some((a) => a.kind === 'AUDIT')).toBe(true)
  })

  it('shows only the leads of the CRM it is asked for', () => {
    const profile = computeUserProfile('user_012', 'tenant_001', 'realtor')
    expect(profile.leads).toEqual([])
    expect(profile.assignments).toEqual([])
    expect(kpi(profile, 'active-leads').hint).toBe('0 assigned in the last 30 days')
  })

  it('never reads another organization’s records for a user', () => {
    const profile = computeUserProfile('user_012', 'tenant_002', 'mortgage')
    expect(profile.leads).toEqual([])
    expect(profile.assignments).toEqual([])
    expect(profile.activity).toEqual([])
    expect(profile.workload).toEqual({
      openTasks: 0,
      overdueTasks: 0,
      upcomingAppointments: 0,
      workedDays: 0,
      recordedDays: 0,
    })
  })

  it('copes with a user and an organization that do not exist', () => {
    const profile = computeUserProfile('nobody', 'tenant_does_not_exist', 'mortgage')
    expect(profile.kpis).toHaveLength(4)
    expect(profile.activity).toEqual([])
  })

  it('gives the same answer for the same moment, so the server and the browser agree', () => {
    expect(computeUserProfile('user_012', 'tenant_001', 'mortgage', MOCK_NOW)).toEqual(
      computeUserProfile('user_012', 'tenant_001', 'mortgage'),
    )
  })

  it('has no trend later in time than the sample data can show', () => {
    // A year on, nothing was assigned in the last 30 days or the 30 before.
    const later = computeUserProfile('user_012', 'tenant_001', 'mortgage', MOCK_NOW + 400 * 86_400_000)
    expect(kpi(later, 'active-leads').trend).toEqual({ pct: null, direction: 'flat', good: null })
  })
})

describe('leads and assignments for everyone', () => {
  const people: Array<[string, string, 'mortgage' | 'realtor']> = [
    ['user_010', 'tenant_001', 'mortgage'],
    ['user_011', 'tenant_001', 'mortgage'],
    ['user_012', 'tenant_001', 'mortgage'],
    ['user_014', 'tenant_001', 'mortgage'],
    ['user_015', 'tenant_001', 'mortgage'],
    ['user_016', 'tenant_001', 'mortgage'],
    ['user_020', 'tenant_002', 'realtor'],
    ['user_023', 'tenant_002', 'realtor'],
    ['user_024', 'tenant_002', 'realtor'],
    ['user_040', 'tenant_004', 'mortgage'],
    ['user_040', 'tenant_004', 'realtor'],
    ['user_043', 'tenant_004', 'realtor'],
  ]
  it('lists some leads and some assignments for every user of an organization that has them', () => {
    for (const [id, tenant, crm] of people) {
      const p = computeUserProfile(id, tenant, crm)
      expect(p.leads.length, `${id} leads`).toBeGreaterThan(0)
      expect(p.assignments.length, `${id} assignments`).toBeGreaterThan(0)
      expect(
        p.leads.every((l) => l.relation !== ''),
        id,
      ).toBe(true)
    }
  })
  it('lists a person’s own leads first and only those', () => {
    const p = computeUserProfile('user_012', 'tenant_001', 'mortgage')
    expect(p.leadsScope).toBe('OWNED')
    expect(p.leads.every((l) => l.relation === 'Owner' && l.ownerUserId === 'user_012')).toBe(true)
    expect(p.assignmentsScope).toBe('ASSIGNED')
    expect(p.assignments.every((a) => a.toUserId === 'user_012' && a.relation === 'Assigned to them')).toBe(
      true,
    )
  })
  it('falls back from the leads a person works on, to their team’s, to the organization’s', () => {
    expect(computeUserProfile('user_014', 'tenant_001', 'mortgage').leadsScope).toBe('INVOLVED')
    expect(computeUserProfile('user_011', 'tenant_001', 'mortgage').leadsScope).toBe('TEAM')
    expect(computeUserProfile('user_016', 'tenant_001', 'mortgage').leadsScope).toBe('ORGANIZATION')
  })
  it('lists assignments on the leads a person works on when none went to them', () => {
    const p = computeUserProfile('user_014', 'tenant_001', 'mortgage')
    expect(p.assignmentsScope).toBe('LEADS')
    expect(p.assignments.every((a) => a.relation === 'On a lead they support')).toBe(true)
  })
  it('lists the leads a person handed over when they have routed some', () => {
    const p = computeUserProfile('user_020', 'tenant_002', 'realtor')
    expect(p.assignmentsScope).toBe('HANDLED')
    expect(p.assignments.length).toBeGreaterThan(0)
  })
  it('never lists a lead of another organization or of the other CRM', () => {
    const own = new Set(
      leads.filter((l) => l.tenantId === 'tenant_001' && l.vertical === 'MORTGAGE').map((l) => l.id),
    )
    for (const id of ['user_011', 'user_014', 'user_016']) {
      for (const l of computeUserProfile(id, 'tenant_001', 'mortgage').leads)
        expect(own.has(l.id), l.id).toBe(true)
    }
    expect(computeUserProfile('user_011', 'tenant_001', 'realtor').leads).toEqual([])
  })
  it('keeps a person’s own numbers at zero when they own nothing', () => {
    const p = computeUserProfile('user_014', 'tenant_001', 'mortgage')
    expect(kpi(p, 'active-leads').value).toBe('0')
    expect(kpi(p, 'pipeline').value).toBe('$0')
  })
})

describe('live data from the stores', () => {
  it('counts the tasks and the attendance it is given for the workload', () => {
    const live = computeUserProfile('user_012', 'tenant_001', 'mortgage', MOCK_NOW, {
      tasks: [
        { tenantId: 'tenant_001', assignedUserId: 'user_012', status: 'NEW', dueAt: '2026-10-01T00:00:00Z' },
        { tenantId: 'tenant_001', assignedUserId: 'user_012', status: 'COMPLETED', dueAt: null },
        { tenantId: 'tenant_001', assignedUserId: 'user_013', status: 'NEW', dueAt: null },
      ],
      attendanceRecords: [
        { tenantId: 'tenant_001', userId: 'user_012', date: '2026-10-19', status: 'PRESENT' },
        { tenantId: 'tenant_001', userId: 'user_012', date: '2026-10-18', status: 'ABSENT' },
        { tenantId: 'tenant_001', userId: 'user_013', date: '2026-10-19', status: 'PRESENT' },
      ],
    })
    expect(live.workload).toMatchObject({ openTasks: 1, overdueTasks: 1, workedDays: 1, recordedDays: 2 })
  })

  it('has an empty workload when the stores hold nothing for the person', () => {
    const live = computeUserProfile('user_012', 'tenant_001', 'mortgage', MOCK_NOW, {
      tasks: [],
      attendanceRecords: [],
    })
    expect(live.workload).toMatchObject({ openTasks: 0, overdueTasks: 0, workedDays: 0, recordedDays: 0 })
  })

  it('reads the sample when the stores give nothing', () => {
    const sample = computeUserProfile('user_012', 'tenant_001', 'mortgage')
    expect(computeUserProfile('user_012', 'tenant_001', 'mortgage', MOCK_NOW, {}).workload).toEqual(
      sample.workload,
    )
  })
})
