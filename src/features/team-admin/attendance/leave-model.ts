import { z } from 'zod'
import type { StatusTone } from '@/components/admin/status-badge'
import {
  LEAVE_LABEL,
  datesBetween,
  isWorkday,
  leaveDays,
  leaveOverlaps,
} from '@/features/team-admin/attendance/attendance-model'
import {
  LEAVE_TYPES,
  type Holiday,
  type LeaveRecord,
  type LeaveRequest,
  type LeaveRequestStatus,
  type LeaveType,
} from '@/features/team-admin/attendance/attendance-types'

export const REQUEST_STATUS_LABEL: Record<LeaveRequestStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DENIED: 'Denied',
  CANCELLED: 'Cancelled',
}
export const REQUEST_STATUS_TONE: Record<LeaveRequestStatus, StatusTone> = {
  PENDING: 'warning',
  APPROVED: 'success',
  DENIED: 'danger',
  CANCELLED: 'neutral',
}

/**
 * The working days of leave each person has a year, by type, until an organization sets its own. The documents give no
 * numbers, so these are a starting point that the page lets an admin change.
 */
export const DEFAULT_ALLOWANCES: Record<LeaveType, number> = { VACATION: 15, SICK: 10, PERSONAL: 5 }
export const MAX_ALLOWANCE = 60

export type Allowances = Record<LeaveType, number>

// --- One list of applications ---------------------------------------------------------------------------------------------

/**
 * A leave application as the page lists it. It is a request someone made (pending, approved, denied or cancelled), or a leave
 * an admin marked directly, which has no request and counts as approved.
 */
export interface LeaveApplication {
  id: string
  source: 'REQUEST' | 'MARKED'
  userId: string
  leaveType: LeaveType
  startDate: string
  endDate: string
  /** Working days now: weekends and today's list of holidays are not counted. */
  days: number
  reason: string | null
  status: LeaveRequestStatus
  appliedByUserId: string
  appliedAt: string
  decidedByUserId: string | null
  decidedAt: string | null
  decisionNote: string | null
  cancelledByUserId: string | null
  cancelledAt: string | null
  /** The leave an approved request made, or the marked leave itself. */
  leaveId: string | null
}

/** The requests and the leave nobody asked for, as one list. */
export function leaveApplications(
  requests: readonly LeaveRequest[],
  leaves: readonly LeaveRecord[],
  holidays: readonly Pick<Holiday, 'date'>[],
): LeaveApplication[] {
  const fromRequests: LeaveApplication[] = requests.map((r) => ({
    id: r.id,
    source: 'REQUEST',
    userId: r.userId,
    leaveType: r.leaveType,
    startDate: r.startDate,
    endDate: r.endDate,
    days: leaveDays(r, holidays),
    reason: r.reason,
    status: r.status,
    appliedByUserId: r.appliedByUserId,
    appliedAt: r.appliedAt,
    decidedByUserId: r.decidedByUserId,
    decidedAt: r.decidedAt,
    decisionNote: r.decisionNote,
    cancelledByUserId: r.cancelledByUserId,
    cancelledAt: r.cancelledAt,
    leaveId: r.leaveId,
  }))
  const asked = new Set(requests.map((r) => r.leaveId).filter(Boolean))
  const marked: LeaveApplication[] = leaves
    .filter((l) => !asked.has(l.id))
    .map((l) => ({
      id: l.id,
      source: 'MARKED',
      userId: l.userId,
      leaveType: l.leaveType,
      startDate: l.startDate,
      endDate: l.endDate,
      days: leaveDays(l, holidays),
      reason: null,
      status: 'APPROVED',
      appliedByUserId: l.markedByUserId,
      appliedAt: l.markedAt,
      decidedByUserId: l.markedByUserId,
      decidedAt: l.markedAt,
      decisionNote: null,
      cancelledByUserId: null,
      cancelledAt: null,
      leaveId: l.id,
    }))
  return [...fromRequests, ...marked].sort((a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt))
}

/** How many applications are in each status, and in all. */
export function countByStatus(apps: readonly LeaveApplication[]): Record<LeaveRequestStatus | 'ALL', number> {
  const counts = { ALL: apps.length, PENDING: 0, APPROVED: 0, DENIED: 0, CANCELLED: 0 }
  for (const a of apps) counts[a.status] += 1
  return counts
}

export interface TimelineEvent {
  key: string
  label: string
  userId: string | null
  at: string | null
  note: string | null
  tone: StatusTone
}

/** What happened to an application, in order: it was made, decided, and perhaps cancelled. */
export function leaveTimeline(app: LeaveApplication): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      key: 'applied',
      label: app.source === 'MARKED' ? 'Marked as leave' : 'Applied',
      userId: app.appliedByUserId,
      at: app.appliedAt,
      note: app.reason,
      tone: 'info',
    },
  ]
  // A request that was decided keeps who decided it; only an approved one can be cancelled afterwards.
  if (app.source === 'REQUEST' && app.decidedAt !== null) {
    const denied = app.status === 'DENIED'
    events.push({
      key: 'decided',
      label: denied ? 'Denied' : 'Approved',
      userId: app.decidedByUserId,
      at: app.decidedAt,
      note: app.decisionNote,
      tone: denied ? 'danger' : 'success',
    })
  }
  if (app.status === 'CANCELLED')
    events.push({
      key: 'cancelled',
      label: 'Cancelled',
      userId: app.cancelledByUserId,
      at: app.cancelledAt,
      note: null,
      tone: 'neutral',
    })
  return events
}

// --- Balances -----------------------------------------------------------------------------------------------------------------

/** The working days of an application that fall in a year. A leave across New Year counts in both. */
export const daysInYear = (
  app: Pick<LeaveApplication, 'startDate' | 'endDate'>,
  year: number,
  holidays: readonly Pick<Holiday, 'date'>[],
) =>
  datesBetween(app.startDate, app.endDate).filter((d) => d.startsWith(`${year}-`) && isWorkday(d, holidays))
    .length

export interface BalanceRow {
  leaveType: LeaveType
  allowance: number
  /** Working days of approved leave. */
  used: number
  /** Working days of applications waiting for a decision. */
  pending: number
  /** What is left after the approved leave and the applications waiting. It can be below zero if leave was marked past the allowance. */
  left: number
}

/** One person's balance for each type of leave in a year. */
export function balanceOf(
  apps: readonly LeaveApplication[],
  holidays: readonly Pick<Holiday, 'date'>[],
  userId: string,
  year: number,
  allowances: Allowances,
  exceptId?: string,
): BalanceRow[] {
  return LEAVE_TYPES.map((leaveType) => {
    const mine = apps.filter((a) => a.userId === userId && a.leaveType === leaveType && a.id !== exceptId)
    const sum = (status: LeaveRequestStatus) =>
      mine.filter((a) => a.status === status).reduce((n, a) => n + daysInYear(a, year, holidays), 0)
    const used = sum('APPROVED')
    const pending = sum('PENDING')
    const allowance = allowances[leaveType]
    return { leaveType, allowance, used, pending, left: allowance - used - pending }
  })
}

// --- What may be asked --------------------------------------------------------------------------------------------------------

/**
 * Why leave cannot be asked for, or approved, or null when it can: no working day in it, the person already has leave or an
 * application waiting on those days, or it takes more of a type than is left of the year's allowance. `exceptId` is the
 * application being changed or decided, which is not counted against itself.
 */
export function applicationProblem(args: {
  userId: string
  leaveType: LeaveType
  startDate: string
  endDate: string
  exceptId?: string
  apps: readonly LeaveApplication[]
  leaves: readonly LeaveRecord[]
  holidays: readonly Pick<Holiday, 'date'>[]
  allowances: Allowances
}): string | null {
  const { userId, leaveType, startDate, endDate, exceptId, apps, leaves, holidays, allowances } = args
  const days = leaveDays({ startDate, endDate }, holidays)
  if (days === 0) return 'These days are all weekend or holidays, so there is no working day to take.'
  const own = apps.find((a) => a.id === exceptId)
  if (
    leaveOverlaps(
      leaves,
      userId,
      startDate,
      endDate,
      // the leave an approved request already made is not in the way of that request
      own?.leaveId ?? undefined,
    )
  )
    return 'This person already has leave on some of these days.'
  const waiting = apps.some(
    (a) =>
      a.status === 'PENDING' &&
      a.id !== exceptId &&
      a.userId === userId &&
      a.startDate <= endDate &&
      startDate <= a.endDate,
  )
  if (waiting) return 'This person already has an application waiting on some of these days.'
  const years = [...new Set(datesBetween(startDate, endDate).map((d) => Number(d.slice(0, 4))))]
  for (const year of years) {
    const row = balanceOf(apps, holidays, userId, year, allowances, exceptId).find(
      (b) => b.leaveType === leaveType,
    )
    const wanted = daysInYear({ startDate, endDate }, year, holidays)
    if (row && wanted > row.left)
      return `Not enough ${LEAVE_LABEL[leaveType].toLowerCase()} leave left in ${year}: ${Math.max(0, row.left)} working ${
        Math.max(0, row.left) === 1 ? 'day' : 'days'
      } left, and this takes ${wanted}.`
  }
  return null
}

/** Whether an application can still be changed: only one waiting for a decision. */
export const canEdit = (app: Pick<LeaveApplication, 'source' | 'status'>) =>
  app.source === 'REQUEST' && app.status === 'PENDING'
/** Whether it can be decided: only one waiting, and never by the person it is for. */
export const canDecide = (app: Pick<LeaveApplication, 'source' | 'status' | 'userId'>, deciderId: string) =>
  app.source === 'REQUEST' && app.status === 'PENDING' && app.userId !== deciderId
/** Whether it can be cancelled: one waiting, or an approved one that has not started. A marked leave is deleted instead. */
export const canCancel = (app: Pick<LeaveApplication, 'source' | 'status' | 'startDate'>, today: string) =>
  app.source === 'REQUEST' &&
  (app.status === 'PENDING' || (app.status === 'APPROVED' && app.startDate > today))

// --- Forms ------------------------------------------------------------------------------------------------------------------------

const DATE = /^\d{4}-\d{2}-\d{2}$/
const realDate = (v: string) => {
  if (!DATE.test(v)) return false
  const t = Date.parse(`${v}T00:00:00Z`)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v
}

export const applicationSchema = z
  .object({
    userId: z.string().min(1, 'Choose the person'),
    leaveType: z.enum(LEAVE_TYPES, { message: 'Choose the type' }),
    startDate: z.string().refine(realDate, 'Choose the first day'),
    endDate: z.string().refine(realDate, 'Choose the last day'),
    reason: z
      .string()
      .trim()
      .min(5, 'Say why, in at least 5 characters')
      .max(300, 'Use 300 characters or fewer'),
  })
  .superRefine((v, ctx) => {
    if (realDate(v.startDate) && realDate(v.endDate) && v.endDate < v.startDate)
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'The last day cannot be before the first' })
  })
export type ApplicationInput = z.input<typeof applicationSchema>
export type ApplicationValues = z.output<typeof applicationSchema>

/** Approving takes an optional note; denying needs one, so the person knows why. */
export const approveSchema = z.object({ note: z.string().trim().max(300, 'Use 300 characters or fewer') })
export const denySchema = z.object({
  note: z.string().trim().min(3, 'Say why it is denied').max(300, 'Use 300 characters or fewer'),
})
export type DecisionInput = z.input<typeof denySchema>

const allowance = z
  .string()
  .trim()
  .regex(/^\d{1,2}$/, 'Enter a whole number of days')
  .refine((v) => Number(v) <= MAX_ALLOWANCE, `Use ${MAX_ALLOWANCE} days or fewer`)
export const allowanceSchema = z.object({ VACATION: allowance, SICK: allowance, PERSONAL: allowance })
export type AllowanceInput = z.input<typeof allowanceSchema>
export type AllowanceValues = z.output<typeof allowanceSchema>

export const allowanceDefaults = (a: Allowances): AllowanceInput => ({
  VACATION: String(a.VACATION),
  SICK: String(a.SICK),
  PERSONAL: String(a.PERSONAL),
})
