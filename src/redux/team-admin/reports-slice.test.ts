import { describe, expect, it } from 'vitest'
import {
  auditLogged,
  goalDeleted,
  goalSaved,
  makeInitialReportsState,
  periodEndOf,
  periodStartFor,
  reportsReducer,
  snapshotSaved,
  type GoalFields,
} from '@/redux/team-admin/reports-slice'
import { auditLogs } from '@/mocks/modules/compliance'

const AT = '2026-10-20T16:00:00Z'
const fresh = makeInitialReportsState()
const monthly: GoalFields = {
  scopeType: 'COMPANY',
  teamId: null,
  userId: null,
  period: 'MONTHLY',
  periodStart: '2027-03-01',
  revenueGoal: 12000,
  unitsGoal: 4,
}
const save = (state = fresh, id: string | null = null, fields: Partial<GoalFields> = {}) =>
  reportsReducer(
    state,
    goalSaved({
      id,
      tenantId: 'tenant_001',
      fields: { ...monthly, ...fields },
      byUserId: 'user_010',
      at: AT,
    }),
  )

describe('periods', () => {
  it('ends a year on December 31 and a month on its last day', () => {
    expect(periodEndOf('YEARLY', '2026-01-01')).toBe('2026-12-31')
    expect(periodEndOf('MONTHLY', '2026-02-01')).toBe('2026-02-28')
    expect(periodEndOf('MONTHLY', '2028-02-01')).toBe('2028-02-29')
    expect(periodEndOf('MONTHLY', '2026-12-01')).toBe('2026-12-31')
  })
  it('starts a year on January 1 and a month on its first day', () => {
    expect(periodStartFor('YEARLY', '2026-10-20')).toBe('2026-01-01')
    expect(periodStartFor('MONTHLY', '2026-10-20')).toBe('2026-10-01')
  })
})

describe('the sample', () => {
  it('starts with the sample goals, no kept reports and nothing added to the audit log', () => {
    expect(fresh.goals.length).toBeGreaterThan(0)
    expect(fresh.snapshots).toEqual([])
    expect(fresh.audit).toEqual([])
  })
})

describe('goalSaved', () => {
  it('makes a goal with the next id and writes it in the audit log', () => {
    const next = save()
    expect(next.goals).toHaveLength(fresh.goals.length + 1)
    const made = next.goals.at(-1)!
    expect(made).toMatchObject({
      tenantId: 'tenant_001',
      periodEnd: '2027-03-31',
      revenueGoal: 12000,
      unitsGoal: 4,
      setByUserId: 'user_010',
    })
    expect(fresh.goals.some((g) => g.id === made.id)).toBe(false)
    expect(next.audit).toHaveLength(1)
    expect(next.audit[0]).toMatchObject({
      action: 'PRODUCTION_GOAL_UPDATED',
      category: 'CONFIGURATION',
      entityId: made.id,
      tenantId: 'tenant_001',
      actorUserId: 'user_010',
    })
    expect(next.audit[0].changes).toEqual([
      { field: 'revenueGoal', oldValue: null, newValue: 12000 },
      { field: 'unitsGoal', oldValue: null, newValue: 4 },
    ])
  })
  it('gives each audit entry an id that no sample entry has', () => {
    const next = save(save(), null, { periodStart: '2027-04-01' })
    const ids = next.audit.map((a) => a.id)
    expect(new Set(ids).size).toBe(2)
    for (const id of ids) expect(auditLogs.some((a) => a.id === id)).toBe(false)
  })
  it('changes a goal and records the old and the new value, and records nothing when nothing changed', () => {
    const made = save()
    const id = made.goals.at(-1)!.id
    const changed = save(made, id, { revenueGoal: 15000 })
    expect(changed.goals.find((g) => g.id === id)!.revenueGoal).toBe(15000)
    expect(changed.audit).toHaveLength(2)
    expect(changed.audit[1].changes).toEqual([{ field: 'revenueGoal', oldValue: 12000, newValue: 15000 }])
    const same = save(changed, id, { revenueGoal: 15000 })
    expect(same.audit).toHaveLength(2)
  })
  it('rounds the revenue to cents', () => {
    expect(save(fresh, null, { revenueGoal: 1000.456 }).goals.at(-1)!.revenueGoal).toBe(1000.46)
  })
  it('refuses a goal that is not valid', () => {
    for (const bad of [
      { revenueGoal: 0 },
      { revenueGoal: -5 },
      { revenueGoal: Number.NaN },
      { unitsGoal: -1 },
      { unitsGoal: 1.5 },
      { scopeType: 'TEAM' as const },
      { scopeType: 'INDIVIDUAL' as const },
      { teamId: 'team_001' },
    ]) {
      expect(save(fresh, null, bad)).toBe(fresh)
    }
  })
  it('refuses a second goal for the same scope and period, but not for another', () => {
    const made = save()
    expect(save(made).goals).toHaveLength(made.goals.length)
    expect(save(made, null, { periodStart: '2027-04-01' }).goals).toHaveLength(made.goals.length + 1)
    expect(save(made, null, { scopeType: 'TEAM', teamId: 'team_001' }).goals).toHaveLength(
      made.goals.length + 1,
    )
  })
  it('does not change a goal of another organization', () => {
    const sample = fresh.goals.find((g) => g.tenantId === 'tenant_002')!
    const next = reportsReducer(
      fresh,
      goalSaved({
        id: sample.id,
        tenantId: 'tenant_001',
        fields: { ...monthly, period: sample.period, periodStart: sample.periodStart },
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(next.goals.find((g) => g.id === sample.id)).toEqual(sample)
  })
})

describe('goalDeleted', () => {
  it('removes the goal and writes the removal in the audit log', () => {
    const goal = fresh.goals.find((g) => g.tenantId === 'tenant_001')!
    const next = reportsReducer(
      fresh,
      goalDeleted({ id: goal.id, tenantId: 'tenant_001', byUserId: 'user_010', at: AT }),
    )
    expect(next.goals.some((g) => g.id === goal.id)).toBe(false)
    expect(next.audit[0]).toMatchObject({ action: 'PRODUCTION_GOAL_DELETED', entityId: goal.id })
    expect(next.audit[0].changes[0]).toEqual({
      field: 'revenueGoal',
      oldValue: goal.revenueGoal,
      newValue: null,
    })
  })
  it('does nothing for an unknown goal or one of another organization', () => {
    const goal = fresh.goals.find((g) => g.tenantId === 'tenant_002')!
    expect(
      reportsReducer(
        fresh,
        goalDeleted({ id: goal.id, tenantId: 'tenant_001', byUserId: 'user_010', at: AT }),
      ).goals,
    ).toHaveLength(fresh.goals.length)
    expect(
      reportsReducer(fresh, goalDeleted({ id: 'nope', tenantId: 'tenant_001', byUserId: 'user_010', at: AT }))
        .audit,
    ).toEqual([])
  })
})

describe('snapshotSaved and auditLogged', () => {
  it('keeps a copy of the rows, so a later change to the source does not change it', () => {
    const rows = [{ Person: 'A', Leads: 1 }]
    const next = reportsReducer(
      fresh,
      snapshotSaved({
        tenantId: 'tenant_001',
        reportDefinitionId: 'report_team_performance',
        parameters: { period: 'YTD' },
        rows,
        byUserId: 'user_010',
        at: AT,
      }),
    )
    rows[0].Leads = 99
    expect(next.snapshots).toHaveLength(1)
    expect(next.snapshots[0]).toMatchObject({
      id: 'report_snapshot_001',
      rowCount: 1,
      parameters: { period: 'YTD' },
    })
    expect(next.snapshots[0].rows[0].Leads).toBe(1)
  })
  it('numbers the kept reports one after the other', () => {
    const one = {
      tenantId: 'tenant_001',
      reportDefinitionId: 'r',
      parameters: {},
      rows: [],
      byUserId: 'u',
      at: AT,
    }
    const next = reportsReducer(reportsReducer(fresh, snapshotSaved(one)), snapshotSaved(one))
    expect(next.snapshots.map((s) => s.id)).toEqual(['report_snapshot_001', 'report_snapshot_002'])
  })
  it('adds a line to the end of the audit log', () => {
    const next = reportsReducer(
      fresh,
      auditLogged({
        tenantId: 'tenant_001',
        action: 'BULK_EXPORT',
        category: 'DATA_EXPORT',
        entityType: 'TENANT',
        entityId: 'tenant_001',
        changes: [],
        byUserId: 'user_010',
        at: AT,
      }),
    )
    expect(next.audit).toHaveLength(1)
    expect(next.audit[0]).toMatchObject({
      action: 'BULK_EXPORT',
      ipAddress: 'This session',
      actorType: 'USER',
    })
  })
})
