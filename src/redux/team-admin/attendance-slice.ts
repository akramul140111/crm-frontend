import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  DEFAULT_ALLOWANCES,
  applicationProblem,
  leaveApplications,
  type Allowances,
} from '@/features/team-admin/attendance/leave-model'
import {
  breakMinutesOf,
  isLateCheckIn,
  leaveOverlaps,
  previousOf,
  statusFromTimes,
  workMinutes,
} from '@/features/team-admin/attendance/attendance-model'
import type {
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceStatus,
  CaptureMode,
  CorrectionValues,
  Holiday,
  LeaveRecord,
  LeaveRequest,
  LeaveRequestStatus,
  LeaveType,
} from '@/features/team-admin/attendance/attendance-types'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import {
  attendanceCorrections,
  attendanceRecords,
  holidays,
  leaveRecords,
  leaveRequests,
} from '@/mocks/modules/hr-team-communication'

export interface AttendanceState {
  records: AttendanceRecord[]
  corrections: AttendanceCorrection[]
  leaves: LeaveRecord[]
  /** Leave applications, and what was decided on them. */
  requests: LeaveRequest[]
  /** The working days of leave a year that an organization set for each type, over the defaults. */
  allowances: Record<string, Partial<Allowances>>
  holidays: Holiday[]
}

/** The yearly allowance of each type of leave for an organization. */
export const allowancesOf = (state: Pick<AttendanceState, 'allowances'>, tenantId: string): Allowances => ({
  ...DEFAULT_ALLOWANCES,
  ...state.allowances[tenantId],
})

export const makeInitialAttendanceState = (): AttendanceState => ({
  records: attendanceRecords.map((r) => ({
    ...r,
    status: r.status as AttendanceStatus,
    captureMode: r.captureMode as CaptureMode,
    breaks: r.breaks.map((b) => ({ ...b })),
  })),
  corrections: attendanceCorrections.map((c) => ({
    ...c,
    status: c.status as AttendanceCorrection['status'],
    previousValues: { ...(c.previousValues as CorrectionValues) },
    requestedValues: { ...(c.requestedValues as CorrectionValues) },
  })),
  leaves: leaveRecords.map((l) => ({ ...l, leaveType: l.leaveType as LeaveType })),
  requests: leaveRequests.map((r) => ({
    ...r,
    leaveType: r.leaveType as LeaveType,
    status: r.status as LeaveRequestStatus,
  })),
  allowances: {},
  holidays: holidays.map((h) => ({ ...h })),
})

/** Why an organization's leave cannot be asked for or approved as it stands, or null: the rules of `applicationProblem`. */
function problemOf(
  state: AttendanceState,
  tenantId: string,
  want: { userId: string; leaveType: LeaveType; startDate: string; endDate: string; exceptId?: string },
): string | null {
  const holidays = state.holidays.filter((h) => h.tenantId === tenantId)
  const leaves = state.leaves.filter((l) => l.tenantId === tenantId)
  return applicationProblem({
    ...want,
    apps: leaveApplications(
      state.requests.filter((r) => r.tenantId === tenantId),
      leaves,
      holidays,
    ),
    leaves,
    holidays,
    allowances: allowancesOf(state, tenantId),
  })
}

/** Sets the totals of a record from its times and breaks. */
function refresh(record: AttendanceRecord) {
  record.breakMinutes = breakMinutesOf(record.breaks)
  record.totalWorkMinutes = workMinutes(record.checkInAt, record.checkOutAt, record.breakMinutes)
}

/** What an admin can set on a day by hand. */
export interface MarkFields {
  status: AttendanceStatus
  checkInAt: string | null
  checkOutAt: string | null
  breakMinutes: number
  remarks: string | null
}

const blank = (v: string | null | undefined) =>
  v === undefined || v === null || v.trim() === '' ? null : v.trim()

/**
 * The attendance of every organization: the daily records (clock in and out, breaks), the correction requests and their
 * decisions, the leave that was marked and the holidays. Nothing leaves the tab.
 */
export const attendanceSlice = createSlice({
  name: 'teamAdminAttendance',
  initialState: makeInitialAttendanceState,
  reducers: {
    /** Starts a person's day. A person has one record a day, so a second check-in is ignored. */
    clockedIn: (
      state,
      action: PayloadAction<{
        tenantId: string
        userId: string
        roleId: string
        teamId: string | null
        captureMode: Exclude<CaptureMode, 'MANUAL'>
        remote: boolean
        at: string
      }>,
    ) => {
      const p = action.payload
      const date = p.at.slice(0, 10)
      if (state.records.some((r) => r.tenantId === p.tenantId && r.userId === p.userId && r.date === date))
        return
      state.records.push({
        id: nextId('attendance', state.records),
        userId: p.userId,
        tenantId: p.tenantId,
        roleId: p.roleId,
        teamId: p.teamId,
        date,
        status: p.remote ? 'REMOTE' : isLateCheckIn(p.at) ? 'LATE' : 'PRESENT',
        captureMode: p.captureMode,
        checkInAt: p.at,
        checkOutAt: null,
        breaks: [],
        breakMinutes: 0,
        totalWorkMinutes: null,
        remarks: null,
        correctionId: null,
        approverUserId: null,
      })
    },
    breakStarted: (state, action: PayloadAction<{ id: string; at: string }>) => {
      const r = state.records.find((x) => x.id === action.payload.id)
      if (!r || !r.checkInAt || r.checkOutAt || r.breaks.some((b) => b.end === null)) return
      if (Date.parse(action.payload.at) < Date.parse(r.checkInAt)) return
      r.breaks.push({ start: action.payload.at, end: null })
      r.status = 'ON_BREAK'
    },
    breakEnded: (state, action: PayloadAction<{ id: string; at: string }>) => {
      const r = state.records.find((x) => x.id === action.payload.id)
      const open = r?.breaks.find((b) => b.end === null)
      if (!r || !open || Date.parse(action.payload.at) < Date.parse(open.start)) return
      open.end = action.payload.at
      refresh(r)
      r.status = 'BACK_FROM_BREAK'
    },
    /** Ends a person's day: a break still going ends with it, the hours are worked out, and the status follows them. */
    clockedOut: (state, action: PayloadAction<{ id: string; at: string }>) => {
      const r = state.records.find((x) => x.id === action.payload.id)
      if (!r || !r.checkInAt || r.checkOutAt || Date.parse(action.payload.at) < Date.parse(r.checkInAt))
        return
      const open = r.breaks.find((b) => b.end === null)
      if (open) open.end = action.payload.at
      r.checkOutAt = action.payload.at
      refresh(r)
      if (r.status !== 'MANUAL_CORRECTION_PENDING') {
        r.status = statusFromTimes({
          checkInAt: r.checkInAt,
          totalWorkMinutes: r.totalWorkMinutes,
          status: r.status === 'REMOTE' ? 'REMOTE' : 'PRESENT',
        })
      }
    },

    /**
     * An admin gives a person's day by hand: a new record, or the correction of an existing one. A correction is written
     * down as a request the admin approved, with the reason, so there is always a trail.
     */
    attendanceMarked: (
      state,
      action: PayloadAction<{
        tenantId: string
        userId: string
        roleId: string
        teamId: string | null
        date: string
        fields: MarkFields
        reason: string
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const reason = p.reason.trim()
      if (!reason) return
      const f = p.fields
      const existing = state.records.find(
        (r) => r.tenantId === p.tenantId && r.userId === p.userId && r.date === p.date,
      )
      const apply = (r: AttendanceRecord) => {
        r.status = f.status
        r.checkInAt = f.checkInAt
        r.checkOutAt = f.checkOutAt
        r.breaks = []
        r.breakMinutes = f.breakMinutes
        r.totalWorkMinutes = workMinutes(f.checkInAt, f.checkOutAt, f.breakMinutes)
        r.remarks = blank(f.remarks)
      }
      if (!existing) {
        const made: AttendanceRecord = {
          id: nextId('attendance', state.records),
          userId: p.userId,
          tenantId: p.tenantId,
          roleId: p.roleId,
          teamId: p.teamId,
          date: p.date,
          status: f.status,
          captureMode: 'MANUAL',
          checkInAt: null,
          checkOutAt: null,
          breaks: [],
          breakMinutes: 0,
          totalWorkMinutes: null,
          remarks: null,
          correctionId: null,
          approverUserId: p.byUserId,
        }
        apply(made)
        state.records.push(made)
        return
      }
      const requested: CorrectionValues = {
        status: f.status,
        checkInAt: f.checkInAt,
        checkOutAt: f.checkOutAt,
      }
      const id = nextId('attendance_correction', state.corrections)
      state.corrections.push({
        id,
        attendanceRecordId: existing.id,
        tenantId: p.tenantId,
        requestedByUserId: p.byUserId,
        reason,
        previousValues: previousOf(existing, requested),
        requestedValues: requested,
        status: 'APPROVED',
        approverUserId: p.byUserId,
        requestedAt: p.at,
        decidedAt: p.at,
      })
      apply(existing)
      existing.correctionId = id
      existing.approverUserId = p.byUserId
    },

    /** A person asks for a correction to a day. The day waits as "correction pending" until someone decides. */
    correctionRequested: (
      state,
      action: PayloadAction<{
        recordId: string
        tenantId: string
        byUserId: string
        approverUserId: string
        reason: string
        requested: CorrectionValues
        at: string
      }>,
    ) => {
      const p = action.payload
      const record = state.records.find((r) => r.id === p.recordId && r.tenantId === p.tenantId)
      const reason = p.reason.trim()
      if (!record || !reason || Object.keys(p.requested).length === 0) return
      if (state.corrections.some((c) => c.attendanceRecordId === record.id && c.status === 'PENDING')) return
      const id = nextId('attendance_correction', state.corrections)
      state.corrections.push({
        id,
        attendanceRecordId: record.id,
        tenantId: p.tenantId,
        requestedByUserId: p.byUserId,
        reason,
        previousValues: previousOf(record, p.requested),
        requestedValues: { ...p.requested },
        status: 'PENDING',
        approverUserId: p.approverUserId,
        requestedAt: p.at,
        decidedAt: null,
        statusBefore: record.status,
      })
      record.correctionId = id
      record.status = 'MANUAL_CORRECTION_PENDING'
    },
    /** Approves or rejects a request. Nobody decides their own request. Approving applies it and works the day out again. */
    correctionDecided: (
      state,
      action: PayloadAction<{ id: string; decision: 'APPROVED' | 'REJECTED'; byUserId: string; at: string }>,
    ) => {
      const { id, decision, byUserId, at } = action.payload
      const c = state.corrections.find((x) => x.id === id)
      if (!c || c.status !== 'PENDING' || c.requestedByUserId === byUserId) return
      const r = state.records.find((x) => x.id === c.attendanceRecordId)
      c.status = decision
      c.decidedAt = at
      if (!r) return
      r.approverUserId = byUserId
      const before = c.statusBefore ?? 'PRESENT'
      if (decision === 'APPROVED') {
        if ('checkInAt' in c.requestedValues) r.checkInAt = c.requestedValues.checkInAt ?? null
        if ('checkOutAt' in c.requestedValues) r.checkOutAt = c.requestedValues.checkOutAt ?? null
        refresh(r)
        r.status =
          c.requestedValues.status ??
          statusFromTimes({ checkInAt: r.checkInAt, totalWorkMinutes: r.totalWorkMinutes, status: before })
      } else {
        r.status = statusFromTimes({
          checkInAt: r.checkInAt,
          totalWorkMinutes: r.totalWorkMinutes,
          status: before,
        })
      }
    },

    /** Marks leave for a person, or changes one. Two leaves of one person cannot overlap. */
    leaveMarked: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        userId: string
        leaveType: LeaveType
        startDate: string
        endDate: string
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      if (p.endDate < p.startDate) return
      if (
        leaveOverlaps(
          state.leaves.filter((l) => l.tenantId === p.tenantId),
          p.userId,
          p.startDate,
          p.endDate,
          p.id ?? undefined,
        )
      )
        return
      if (p.id) {
        if (state.requests.some((r) => r.leaveId === p.id)) return
        const item = state.leaves.find((l) => l.id === p.id && l.tenantId === p.tenantId)
        if (!item) return
        Object.assign(item, {
          userId: p.userId,
          leaveType: p.leaveType,
          startDate: p.startDate,
          endDate: p.endDate,
          markedByUserId: p.byUserId,
          markedAt: p.at,
        })
        return
      }
      state.leaves.push({
        id: nextId('leave', state.leaves),
        userId: p.userId,
        tenantId: p.tenantId,
        startDate: p.startDate,
        endDate: p.endDate,
        leaveType: p.leaveType,
        markedByUserId: p.byUserId,
        markedAt: p.at,
      })
    },
    /** Removes leave. An application that made it is cancelled, so nothing says the person is still away. */
    leaveDeleted: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; byUserId?: string; at?: string }>,
    ) => {
      const { id, tenantId, byUserId, at } = action.payload
      state.leaves = state.leaves.filter((l) => !(l.id === id && l.tenantId === tenantId))
      for (const r of state.requests)
        if (r.leaveId === id && r.tenantId === tenantId) {
          r.status = 'CANCELLED'
          r.leaveId = null
          r.cancelledByUserId = byUserId ?? null
          r.cancelledAt = at ?? null
        }
    },

    /** A leave application, waiting for a decision. Refused when the rules refuse it (see `applicationProblem`). */
    leaveApplied: (
      state,
      action: PayloadAction<{
        tenantId: string
        userId: string
        leaveType: LeaveType
        startDate: string
        endDate: string
        reason: string
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const reason = p.reason.trim()
      if (p.endDate < p.startDate || reason.length < 5) return
      if (problemOf(state, p.tenantId, p)) return
      state.requests.push({
        id: nextId('leave_request', state.requests),
        tenantId: p.tenantId,
        userId: p.userId,
        leaveType: p.leaveType,
        startDate: p.startDate,
        endDate: p.endDate,
        reason,
        status: 'PENDING',
        appliedByUserId: p.byUserId,
        appliedAt: p.at,
        decidedByUserId: null,
        decidedAt: null,
        decisionNote: null,
        cancelledByUserId: null,
        cancelledAt: null,
        leaveId: null,
      })
    },
    /** Changes an application that is still waiting. */
    leaveRequestEdited: (
      state,
      action: PayloadAction<{
        id: string
        tenantId: string
        userId: string
        leaveType: LeaveType
        startDate: string
        endDate: string
        reason: string
      }>,
    ) => {
      const p = action.payload
      const item = state.requests.find((r) => r.id === p.id && r.tenantId === p.tenantId)
      const reason = p.reason.trim()
      if (!item || item.status !== 'PENDING') return
      if (p.endDate < p.startDate || reason.length < 5) return
      if (problemOf(state, p.tenantId, { ...p, exceptId: p.id })) return
      Object.assign(item, {
        userId: p.userId,
        leaveType: p.leaveType,
        startDate: p.startDate,
        endDate: p.endDate,
        reason,
      })
    },
    /**
     * Approves or denies an application that is waiting. Nobody decides their own; a denial needs a note; an approval is
     * refused when the days have since been taken or the allowance is used up. Approving makes the leave.
     */
    leaveRequestDecided: (
      state,
      action: PayloadAction<{
        id: string
        tenantId: string
        decision: 'APPROVED' | 'DENIED'
        note: string
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const item = state.requests.find((r) => r.id === p.id && r.tenantId === p.tenantId)
      if (!item || item.status !== 'PENDING' || item.userId === p.byUserId) return
      const note = p.note.trim()
      if (p.decision === 'DENIED' && note.length < 3) return
      if (p.decision === 'APPROVED') {
        if (problemOf(state, p.tenantId, { ...item, exceptId: item.id })) return
        const leave: LeaveRecord = {
          id: nextId('leave', state.leaves),
          userId: item.userId,
          tenantId: item.tenantId,
          startDate: item.startDate,
          endDate: item.endDate,
          leaveType: item.leaveType,
          markedByUserId: p.byUserId,
          markedAt: p.at,
        }
        state.leaves.push(leave)
        item.leaveId = leave.id
      }
      item.status = p.decision
      item.decidedByUserId = p.byUserId
      item.decidedAt = p.at
      item.decisionNote = note === '' ? null : note
    },
    /** Cancels an application that is waiting, or an approved one that has not started (its leave is taken away). */
    leaveRequestCancelled: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; byUserId: string; at: string; today: string }>,
    ) => {
      const p = action.payload
      const item = state.requests.find((r) => r.id === p.id && r.tenantId === p.tenantId)
      if (!item) return
      const waiting = item.status === 'PENDING'
      const notStarted = item.status === 'APPROVED' && item.startDate > p.today
      if (!waiting && !notStarted) return
      if (notStarted && item.leaveId) state.leaves = state.leaves.filter((l) => l.id !== item.leaveId)
      item.status = 'CANCELLED'
      item.leaveId = null
      item.cancelledByUserId = p.byUserId
      item.cancelledAt = p.at
    },
    /** Sets the working days of leave a year for each type, for an organization. */
    leaveAllowancesSet: (state, action: PayloadAction<{ tenantId: string; allowances: Allowances }>) => {
      const { tenantId, allowances } = action.payload
      for (const days of Object.values(allowances)) if (!Number.isInteger(days) || days < 0) return
      state.allowances[tenantId] = { ...allowances }
    },

    /** Marks a holiday, or changes one. An organization has one holiday a day. */
    holidayMarked: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        name: string
        date: string
        byUserId: string
      }>,
    ) => {
      const p = action.payload
      const name = p.name.trim()
      if (!name) return
      if (state.holidays.some((h) => h.id !== p.id && h.tenantId === p.tenantId && h.date === p.date)) return
      if (p.id) {
        const item = state.holidays.find((h) => h.id === p.id && h.tenantId === p.tenantId)
        if (item) Object.assign(item, { name, date: p.date, markedByUserId: p.byUserId })
        return
      }
      state.holidays.push({
        id: nextId('holiday', state.holidays),
        tenantId: p.tenantId,
        date: p.date,
        name,
        markedByUserId: p.byUserId,
      })
    },
    holidayDeleted: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      state.holidays = state.holidays.filter(
        (h) => !(h.id === action.payload.id && h.tenantId === action.payload.tenantId),
      )
    },
  },
})

export const {
  clockedIn,
  breakStarted,
  breakEnded,
  clockedOut,
  attendanceMarked,
  correctionRequested,
  correctionDecided,
  leaveMarked,
  leaveDeleted,
  leaveApplied,
  leaveRequestEdited,
  leaveRequestDecided,
  leaveRequestCancelled,
  leaveAllowancesSet,
  holidayMarked,
  holidayDeleted,
} = attendanceSlice.actions
export const attendanceReducer = attendanceSlice.reducer

type WithAttendance = { teamAdminAttendance: AttendanceState }
export const selectAttendanceState = (state: WithAttendance) => state.teamAdminAttendance
