import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import { auditLogs } from '@/mocks/modules/compliance'
import { productionGoals } from '@/mocks/modules/dashboard-reporting'

export type GoalScope = 'COMPANY' | 'TEAM' | 'INDIVIDUAL'
export type GoalPeriod = 'YEARLY' | 'MONTHLY'

/** What an organization, a team or a person is expected to earn and close over a year or a month (features PDF 7.4). */
export interface ProductionGoal {
  id: string
  scopeType: GoalScope
  tenantId: string
  teamId: string | null
  userId: string | null
  period: GoalPeriod
  /** The first day of the year or the month, "2026-01-01". */
  periodStart: string
  periodEnd: string
  revenueGoal: number
  unitsGoal: number
  setByUserId: string
  setAt: string
}

export interface AuditChange {
  field: string
  oldValue: unknown
  newValue: unknown
}

export interface AuditEntry {
  id: string
  tenantId: string | null
  actorType: string
  actorUserId: string | null
  impersonatedByUserId: string | null
  impersonationSessionId: string | null
  action: string
  entityType: string
  entityId: string
  changes: AuditChange[]
  ipAddress: string
  occurredAt: string
  category: string
}

/** A report run and kept, with the rows it had on the day. */
export interface ReportSnapshot {
  id: string
  reportDefinitionId: string
  tenantId: string
  parameters: Record<string, string | number>
  rows: Array<Record<string, unknown>>
  rowCount: number
  generatedByUserId: string
  generatedAt: string
}

export interface ReportsState {
  goals: ProductionGoal[]
  snapshots: ReportSnapshot[]
  /** What was done in this session, appended after the sample audit entries. The audit log only ever grows. */
  audit: AuditEntry[]
}

export const makeInitialReportsState = (): ReportsState => ({
  goals: productionGoals.map((g) => ({
    ...g,
    scopeType: g.scopeType as GoalScope,
    period: g.period as GoalPeriod,
  })),
  snapshots: [],
  audit: [],
})

/** The last day of the year or the month a goal starts in. */
export function periodEndOf(period: GoalPeriod, periodStart: string): string {
  const [y, m] = periodStart.split('-').map(Number)
  return period === 'YEARLY' ? `${y}-12-31` : new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** The first day a goal of this period starts on, for a date: January 1 for a year, the 1st for a month. */
export const periodStartFor = (period: GoalPeriod, date: string) =>
  period === 'YEARLY' ? `${date.slice(0, 4)}-01-01` : `${date.slice(0, 7)}-01`

export interface GoalFields {
  scopeType: GoalScope
  teamId: string | null
  userId: string | null
  period: GoalPeriod
  periodStart: string
  revenueGoal: number
  unitsGoal: number
}

const sameScope = (a: GoalFields, b: GoalFields) =>
  a.scopeType === b.scopeType &&
  a.teamId === b.teamId &&
  a.userId === b.userId &&
  a.period === b.period &&
  a.periodStart === b.periodStart

/**
 * The production goals of every organization, the reports kept from a run, and what this session added to the audit log.
 * Changing or removing a goal, and exporting, are written in the audit log; the log is never edited or shortened.
 */
export const reportsSlice = createSlice({
  name: 'teamAdminReports',
  initialState: makeInitialReportsState,
  reducers: {
    /** Makes a goal, or changes one. A scope has one goal for a period, and a goal needs a team or a person when it is for one. */
    goalSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        fields: GoalFields
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, fields: f, byUserId, at } = action.payload
      if (!(f.revenueGoal > 0) || !Number.isInteger(f.unitsGoal) || f.unitsGoal < 0) return
      if (f.scopeType === 'TEAM' && !f.teamId) return
      if (f.scopeType === 'INDIVIDUAL' && !f.userId) return
      if (f.scopeType === 'COMPANY' && (f.teamId || f.userId)) return
      if (state.goals.some((g) => g.id !== id && g.tenantId === tenantId && sameScope(g, f))) return
      const values = {
        scopeType: f.scopeType,
        teamId: f.scopeType === 'TEAM' ? f.teamId : null,
        userId: f.scopeType === 'INDIVIDUAL' ? f.userId : null,
        period: f.period,
        periodStart: f.periodStart,
        periodEnd: periodEndOf(f.period, f.periodStart),
        revenueGoal: Math.round(f.revenueGoal * 100) / 100,
        unitsGoal: f.unitsGoal,
        setByUserId: byUserId,
        setAt: at,
      }
      const audit = (entityId: string, changes: AuditChange[]) =>
        state.audit.push({
          id: nextId('audit', [...auditLogs, ...state.audit]),
          tenantId,
          actorType: 'USER',
          actorUserId: byUserId,
          impersonatedByUserId: null,
          impersonationSessionId: null,
          action: 'PRODUCTION_GOAL_UPDATED',
          entityType: 'PRODUCTION_GOAL',
          entityId,
          changes,
          ipAddress: 'This session',
          occurredAt: at,
          category: 'CONFIGURATION',
        })
      if (id) {
        const g = state.goals.find((x) => x.id === id && x.tenantId === tenantId)
        if (!g) return
        const changes: AuditChange[] = []
        if (g.revenueGoal !== values.revenueGoal)
          changes.push({ field: 'revenueGoal', oldValue: g.revenueGoal, newValue: values.revenueGoal })
        if (g.unitsGoal !== values.unitsGoal)
          changes.push({ field: 'unitsGoal', oldValue: g.unitsGoal, newValue: values.unitsGoal })
        Object.assign(g, values)
        if (changes.length > 0) audit(g.id, changes)
        return
      }
      const made: ProductionGoal = { id: nextId('production_goal', state.goals), tenantId, ...values }
      state.goals.push(made)
      audit(made.id, [
        { field: 'revenueGoal', oldValue: null, newValue: made.revenueGoal },
        { field: 'unitsGoal', oldValue: null, newValue: made.unitsGoal },
      ])
    },
    goalDeleted: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; byUserId: string; at: string }>,
    ) => {
      const { id, tenantId, byUserId, at } = action.payload
      const g = state.goals.find((x) => x.id === id && x.tenantId === tenantId)
      if (!g) return
      state.goals = state.goals.filter((x) => x.id !== id)
      state.audit.push({
        id: nextId('audit', [...auditLogs, ...state.audit]),
        tenantId,
        actorType: 'USER',
        actorUserId: byUserId,
        impersonatedByUserId: null,
        impersonationSessionId: null,
        action: 'PRODUCTION_GOAL_DELETED',
        entityType: 'PRODUCTION_GOAL',
        entityId: id,
        changes: [
          { field: 'revenueGoal', oldValue: g.revenueGoal, newValue: null },
          { field: 'unitsGoal', oldValue: g.unitsGoal, newValue: null },
        ],
        ipAddress: 'This session',
        occurredAt: at,
        category: 'CONFIGURATION',
      })
    },
    /** Keeps a report as it was run: its parameters and its rows. */
    snapshotSaved: (
      state,
      action: PayloadAction<{
        tenantId: string
        reportDefinitionId: string
        parameters: Record<string, string | number>
        rows: Array<Record<string, unknown>>
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      state.snapshots.push({
        id: nextId('report_snapshot', state.snapshots),
        tenantId: p.tenantId,
        reportDefinitionId: p.reportDefinitionId,
        parameters: { ...p.parameters },
        rows: p.rows.map((r) => ({ ...r })),
        rowCount: p.rows.length,
        generatedByUserId: p.byUserId,
        generatedAt: p.at,
      })
    },
    /** Writes one line in the audit log, such as an export of data. */
    auditLogged: (
      state,
      action: PayloadAction<{
        tenantId: string
        action: string
        category: string
        entityType: string
        entityId: string
        changes: AuditChange[]
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      state.audit.push({
        id: nextId('audit', [...auditLogs, ...state.audit]),
        tenantId: p.tenantId,
        actorType: 'USER',
        actorUserId: p.byUserId,
        impersonatedByUserId: null,
        impersonationSessionId: null,
        action: p.action,
        entityType: p.entityType,
        entityId: p.entityId,
        changes: p.changes,
        ipAddress: 'This session',
        occurredAt: p.at,
        category: p.category,
      })
    },
  },
})

export const { goalSaved, goalDeleted, snapshotSaved, auditLogged } = reportsSlice.actions
export const reportsReducer = reportsSlice.reducer

type WithReports = { teamAdminReports: ReportsState }
export const selectReportsState = (state: WithReports) => state.teamAdminReports
