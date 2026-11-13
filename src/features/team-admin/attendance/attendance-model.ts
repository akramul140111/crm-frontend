import { z } from 'zod'
import type { StatusTone } from '@/components/admin/status-badge'
import {
  ATTENDANCE_STATUSES,
  LEAVE_TYPES,
  type AttendanceBreak,
  type AttendanceCorrection,
  type AttendanceRecord,
  type AttendanceStatus,
  type CaptureMode,
  type CorrectionValues,
  type Holiday,
  type LeaveRecord,
  type LeaveType,
} from '@/features/team-admin/attendance/attendance-types'

// --- The working day -----------------------------------------------------------------------------------------------

/**
 * The working day the sample data follows: it starts at 15:00 UTC (09:00 on the account's clock), a check-in from 15:10 is
 * late, and a day worked for less than four hours is a half day. Read from the sample records: no document gives them.
 */
export const WORKDAY = { startUtc: '15:00', lateAfterMinutes: 10, halfDayMinutes: 240 } as const

const MINUTE = 60_000
const DAY = 86_400_000

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  LATE: 'Late',
  HALF_DAY: 'Half day',
  LEAVE: 'On leave',
  ABSENT: 'Absent',
  ON_BREAK: 'On break',
  BACK_FROM_BREAK: 'Back from break',
  REMOTE: 'Remote',
  HOLIDAY: 'Holiday',
  MANUAL_CORRECTION_PENDING: 'Correction pending',
}

export const STATUS_TONE: Record<AttendanceStatus, StatusTone> = {
  PRESENT: 'success',
  LATE: 'warning',
  HALF_DAY: 'warning',
  LEAVE: 'info',
  ABSENT: 'danger',
  ON_BREAK: 'info',
  BACK_FROM_BREAK: 'success',
  REMOTE: 'info',
  HOLIDAY: 'neutral',
  MANUAL_CORRECTION_PENDING: 'warning',
}

/** What a person sees for a day: a status, or why there is none yet. */
export type DayStatus = AttendanceStatus | 'NOT_IN' | 'DAY_OFF'
export const DAY_LABEL: Record<DayStatus, string> = {
  ...STATUS_LABEL,
  NOT_IN: 'Not clocked in',
  DAY_OFF: 'Day off',
}
export const DAY_TONE: Record<DayStatus, StatusTone> = {
  ...STATUS_TONE,
  NOT_IN: 'neutral',
  DAY_OFF: 'neutral',
}

export const CAPTURE_LABEL: Record<CaptureMode, string> = {
  WEB_APP: 'Web app',
  MOBILE_APP: 'Mobile app',
  MANUAL: 'Entered by hand',
}

export const LEAVE_LABEL: Record<LeaveType, string> = {
  SICK: 'Sick',
  PERSONAL: 'Personal',
  VACATION: 'Vacation',
}

/** Statuses of a day the person came to work (including a day they have not finished). */
const ATTENDED: ReadonlySet<AttendanceStatus> = new Set([
  'PRESENT',
  'LATE',
  'HALF_DAY',
  'REMOTE',
  'ON_BREAK',
  'BACK_FROM_BREAK',
  'MANUAL_CORRECTION_PENDING',
])
export const didAttend = (status: AttendanceStatus) => ATTENDED.has(status)

// --- Dates and times -----------------------------------------------------------------------------------------------

export const dateOf = (at: number | string) =>
  (typeof at === 'number' ? new Date(at).toISOString() : at).slice(0, 10)
export const timeIso = (date: string, hhmm: string) => `${date}T${hhmm}:00Z`
/** "15:07" from a moment, in UTC. */
export const clockText = (iso: string | null) => (iso ? iso.slice(11, 16) : '')

export const isWeekend = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return day === 0 || day === 6
}
export const addDays = (date: string, n: number) => dateOf(Date.parse(`${date}T00:00:00Z`) + n * DAY)

/** "3h 25m" from minutes. */
export function durationText(minutes: number | null): string {
  if (minutes === null || Number.isNaN(minutes)) return '-'
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  return h === 0 ? `${m}m` : `${h}h ${String(m % 60).padStart(2, '0')}m`
}
/** Hours with two places, "8.05", for the reports. */
export const hoursOf = (minutes: number) => Math.round((minutes / 60) * 100) / 100

/** True when a check-in is late by the working day's rule. */
export function isLateCheckIn(checkInAt: string | null): boolean {
  if (!checkInAt) return false
  const date = dateOf(checkInAt)
  const limit = Date.parse(timeIso(date, WORKDAY.startUtc)) + WORKDAY.lateAfterMinutes * MINUTE
  return Date.parse(checkInAt) >= limit
}

/** The days from one date to another, both included. Empty when the end is before the start. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

export const holidayOn = (holidays: readonly Holiday[], date: string) => holidays.find((h) => h.date === date)

/** A working day is a weekday that is not a holiday of the organization. */
export const isWorkday = (date: string, holidays: readonly Pick<Holiday, 'date'>[]) =>
  !isWeekend(date) && !holidays.some((h) => h.date === date)

export const leaveOn = (leaves: readonly LeaveRecord[], userId: string, date: string) =>
  leaves.find((l) => l.userId === userId && l.startDate <= date && date <= l.endDate)

/** The working days a leave takes: weekdays that are not holidays. */
export const leaveDays = (
  leave: Pick<LeaveRecord, 'startDate' | 'endDate'>,
  holidays: readonly Pick<Holiday, 'date'>[],
) => datesBetween(leave.startDate, leave.endDate).filter((d) => isWorkday(d, holidays)).length

/** True when a new leave for a person overlaps one they already have. */
export const leaveOverlaps = (
  leaves: readonly LeaveRecord[],
  userId: string,
  startDate: string,
  endDate: string,
  exceptId?: string,
) =>
  leaves.some(
    (l) => l.id !== exceptId && l.userId === userId && l.startDate <= endDate && startDate <= l.endDate,
  )

// --- Totals --------------------------------------------------------------------------------------------------------

/** Minutes of the breaks that have ended. A break still going counts up to `until` when given. */
export function breakMinutesOf(breaks: readonly AttendanceBreak[], until?: number): number {
  return breaks.reduce((sum, b) => {
    const end = b.end ? Date.parse(b.end) : until
    if (end === undefined) return sum
    return sum + Math.max(0, Math.round((end - Date.parse(b.start)) / MINUTE))
  }, 0)
}

/** Minutes worked between a check-in and a check-out with the breaks taken off, or null when either is missing. */
export function workMinutes(
  checkInAt: string | null,
  checkOutAt: string | null,
  breakMinutes: number,
): number | null {
  if (!checkInAt || !checkOutAt) return null
  const span = Math.round((Date.parse(checkOutAt) - Date.parse(checkInAt)) / MINUTE)
  return span < 0 ? null : Math.max(0, span - breakMinutes)
}

/** Minutes worked so far on a day that is not over: from the check-in to `now`, breaks taken off. */
export function workedSoFar(
  record: Pick<AttendanceRecord, 'checkInAt' | 'checkOutAt' | 'breaks' | 'totalWorkMinutes'>,
  now: number,
) {
  if (record.totalWorkMinutes !== null) return record.totalWorkMinutes
  if (!record.checkInAt) return null
  const end = record.checkOutAt ? Date.parse(record.checkOutAt) : now
  const span = Math.round((end - Date.parse(record.checkInAt)) / MINUTE)
  return Math.max(0, span - breakMinutesOf(record.breaks, end))
}

/** Seconds of the breaks. One that is still going counts up to `until`. */
export function breakSecondsOf(breaks: readonly AttendanceBreak[], until: number): number {
  return breaks.reduce((sum, b) => {
    const end = b.end ? Date.parse(b.end) : until
    return sum + Math.max(0, Math.round((end - Date.parse(b.start)) / 1000))
  }, 0)
}

/**
 * Seconds worked in a day, for a timer that counts as the day goes: from check-in to check-out, or to `now` while the day is
 * open, with the breaks taken off (a break still going stops the count). A finished day is the total that was recorded. Null
 * before a check-in.
 */
export function workedSeconds(
  record: Pick<AttendanceRecord, 'checkInAt' | 'checkOutAt' | 'breaks' | 'totalWorkMinutes'>,
  now: number,
): number | null {
  if (record.totalWorkMinutes !== null) return record.totalWorkMinutes * 60
  if (!record.checkInAt) return null
  const end = record.checkOutAt ? Date.parse(record.checkOutAt) : now
  const span = Math.round((end - Date.parse(record.checkInAt)) / 1000)
  return Math.max(0, span - breakSecondsOf(record.breaks, end))
}

/** Seconds since the break that is going started, or null when none is. */
export function currentBreakSeconds(breaks: readonly AttendanceBreak[], now: number): number | null {
  const open = breaks.find((b) => b.end === null)
  return open ? Math.max(0, Math.round((now - Date.parse(open.start)) / 1000)) : null
}

/** "07:42:15" from seconds: hours, minutes and seconds, each with two digits. Never negative. */
export function clockHms(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}

/**
 * The status of a day that has a check-in, worked out from its times: remote stays remote, a day under four hours is a half
 * day, a late check-in is late, anything else is present.
 */
export function statusFromTimes(record: {
  checkInAt: string | null
  totalWorkMinutes: number | null
  status: AttendanceStatus
}): AttendanceStatus {
  if (record.status === 'REMOTE') return 'REMOTE'
  if (record.totalWorkMinutes !== null && record.totalWorkMinutes < WORKDAY.halfDayMinutes) return 'HALF_DAY'
  return isLateCheckIn(record.checkInAt) ? 'LATE' : 'PRESENT'
}

/** True when a record counts as a late arrival: marked late, or checked in late and still on or back from a break. */
export const wasLate = (r: Pick<AttendanceRecord, 'status' | 'checkInAt'>) =>
  r.status === 'LATE' ||
  ((r.status === 'ON_BREAK' || r.status === 'BACK_FROM_BREAK' || r.status === 'MANUAL_CORRECTION_PENDING') &&
    isLateCheckIn(r.checkInAt))

// --- The day board -------------------------------------------------------------------------------------------------

interface BoardUser {
  id: string
}

export interface BoardRow<U extends BoardUser> {
  user: U
  record: AttendanceRecord | null
  status: DayStatus
  /** Minutes worked so far, or null when the person has not clocked in. */
  worked: number | null
}

/** One row for each person for a day: their record, or why they have none (leave, a holiday, a day off, not clocked in). */
export function boardRows<U extends BoardUser>(
  users: readonly U[],
  date: string,
  records: readonly AttendanceRecord[],
  leaves: readonly LeaveRecord[],
  holidays: readonly Holiday[],
  now: number,
): BoardRow<U>[] {
  return users.map((user) => {
    const record = records.find((r) => r.userId === user.id && r.date === date) ?? null
    if (record) return { user, record, status: record.status, worked: workedSoFar(record, now) }
    let status: DayStatus = 'NOT_IN'
    if (holidayOn(holidays, date)) status = 'HOLIDAY'
    else if (leaveOn(leaves, user.id, date)) status = 'LEAVE'
    else if (isWeekend(date)) status = 'DAY_OFF'
    return { user, record: null, status, worked: null }
  })
}

export interface DaySummary {
  total: number
  /** In: came to work, late or not, including remote and on break. */
  in: number
  late: number
  remote: number
  onBreak: number
  away: number
  notIn: number
}

export function summarizeBoard(rows: readonly Pick<BoardRow<BoardUser>, 'status' | 'record'>[]): DaySummary {
  const count = (pred: (s: DayStatus) => boolean) => rows.filter((r) => pred(r.status)).length
  return {
    total: rows.length,
    in: rows.filter((r) => r.record && didAttend(r.record.status)).length,
    late: rows.filter((r) => r.record && wasLate(r.record)).length,
    remote: count((s) => s === 'REMOTE'),
    onBreak: count((s) => s === 'ON_BREAK'),
    away: count((s) => s === 'LEAVE' || s === 'HOLIDAY' || s === 'ABSENT'),
    notIn: count((s) => s === 'NOT_IN'),
  }
}

// --- Corrections ---------------------------------------------------------------------------------------------------

const valueText = (key: keyof CorrectionValues, v: CorrectionValues[keyof CorrectionValues]) => {
  if (key === 'status') return v ? STATUS_LABEL[v as AttendanceStatus] : 'none'
  return v ? `${clockText(v as string)} UTC` : 'none'
}
const FIELD_LABEL: Record<keyof CorrectionValues, string> = {
  status: 'Status',
  checkInAt: 'Check-in',
  checkOutAt: 'Check-out',
}

/** What a correction changes, in words: "Check-out none → 23:50 UTC". */
export function describeCorrection(
  c: Pick<AttendanceCorrection, 'previousValues' | 'requestedValues'>,
): string[] {
  const keys = Object.keys(c.requestedValues) as Array<keyof CorrectionValues>
  return keys.map(
    (k) =>
      `${FIELD_LABEL[k]} ${valueText(k, c.previousValues[k] ?? null)} → ${valueText(k, c.requestedValues[k])}`,
  )
}

/** The fields of a record a correction changes, with what they were. */
export function previousOf(record: AttendanceRecord, requested: CorrectionValues): CorrectionValues {
  const out: CorrectionValues = {}
  if ('status' in requested) out.status = record.status
  if ('checkInAt' in requested) out.checkInAt = record.checkInAt
  if ('checkOutAt' in requested) out.checkOutAt = record.checkOutAt
  return out
}

// --- Reports -------------------------------------------------------------------------------------------------------

export interface SummaryRow {
  userId: string
  /** Working days in the range up to today. */
  workdays: number
  /** Days at work on time. */
  present: number
  late: number
  halfDays: number
  remote: number
  leave: number
  holidays: number
  /** Marked absent, or a working day with no record at all. */
  absent: number
  hours: number
  /** Hours a day over the days with a finished record. */
  averageHours: number | null
  /** Whole percent of the days the person was expected that they came, or null when none were expected. */
  rate: number | null
}

/**
 * The attendance summary of the documentation (8.2.4): for each person over a range, the days present, late, on leave and
 * absent, the hours worked and the share of expected days they came. A weekend and a holiday are not expected days, a day of
 * leave is not either, and today counts only once the person has a record.
 */
export function attendanceSummary(
  userIds: readonly string[],
  from: string,
  to: string,
  records: readonly AttendanceRecord[],
  leaves: readonly LeaveRecord[],
  holidays: readonly Holiday[],
  today: string,
): SummaryRow[] {
  const days = datesBetween(from, to).filter((d) => d <= today && !isWeekend(d))
  return userIds.map((userId) => {
    const row: SummaryRow = {
      userId,
      workdays: 0,
      present: 0,
      late: 0,
      halfDays: 0,
      remote: 0,
      leave: 0,
      holidays: 0,
      absent: 0,
      hours: 0,
      averageHours: null,
      rate: null,
    }
    let minutes = 0
    let finished = 0
    let attended = 0
    for (const date of days) {
      const record = records.find((r) => r.userId === userId && r.date === date)
      if (!record && holidayOn(holidays, date)) {
        row.holidays += 1
        continue
      }
      if (!record && leaveOn(leaves, userId, date)) {
        row.leave += 1
        continue
      }
      if (!record && date === today) continue
      row.workdays += 1
      if (!record) {
        row.absent += 1
        continue
      }
      switch (record.status) {
        case 'HOLIDAY':
          row.holidays += 1
          row.workdays -= 1
          break
        case 'LEAVE':
          row.leave += 1
          row.workdays -= 1
          break
        case 'ABSENT':
          row.absent += 1
          break
        default:
          attended += 1
          if (wasLate(record)) row.late += 1
          else if (record.status === 'HALF_DAY') row.halfDays += 1
          else if (record.status === 'REMOTE') row.remote += 1
          else row.present += 1
      }
      if (record.totalWorkMinutes !== null) {
        minutes += record.totalWorkMinutes
        finished += 1
      }
    }
    row.hours = hoursOf(minutes)
    row.averageHours = finished === 0 ? null : hoursOf(minutes / finished)
    row.rate = row.workdays === 0 ? null : Math.round((attended / row.workdays) * 100)
    return row
  })
}

export type ExceptionKind =
  'LATE' | 'ABSENT' | 'HALF_DAY' | 'PENDING_CORRECTION' | 'MISSING_CHECKOUT' | 'NO_RECORD'
export const EXCEPTION_LABEL: Record<ExceptionKind, string> = {
  LATE: 'Late arrival',
  ABSENT: 'Absent',
  HALF_DAY: 'Half day',
  PENDING_CORRECTION: 'Correction pending',
  MISSING_CHECKOUT: 'No check-out',
  NO_RECORD: 'No record',
}
export const EXCEPTION_TONE: Record<ExceptionKind, StatusTone> = {
  LATE: 'warning',
  ABSENT: 'danger',
  HALF_DAY: 'warning',
  PENDING_CORRECTION: 'info',
  MISSING_CHECKOUT: 'warning',
  NO_RECORD: 'danger',
}

export interface ExceptionRow {
  key: string
  userId: string
  date: string
  kind: ExceptionKind
  detail: string
  recordId: string | null
}

/**
 * The attendance exception report (8.2.4): the days that need a look. Late arrivals, absences, half days, corrections still
 * waiting, a past day that was never checked out of, and a past working day with no record. Newest first.
 */
export function exceptionRows(
  userIds: readonly string[],
  from: string,
  to: string,
  records: readonly AttendanceRecord[],
  leaves: readonly LeaveRecord[],
  holidays: readonly Holiday[],
  today: string,
): ExceptionRow[] {
  const ids = new Set(userIds)
  const rows: ExceptionRow[] = []
  for (const r of records) {
    if (!ids.has(r.userId) || r.date < from || r.date > to) continue
    const push = (kind: ExceptionKind, detail: string) =>
      rows.push({ key: `${r.id}-${kind}`, userId: r.userId, date: r.date, kind, detail, recordId: r.id })
    if (wasLate(r)) push('LATE', `Checked in at ${clockText(r.checkInAt)} UTC`)
    if (r.status === 'ABSENT') push('ABSENT', 'Marked absent')
    if (r.status === 'HALF_DAY') push('HALF_DAY', `Worked ${durationText(r.totalWorkMinutes)}`)
    if (r.status === 'MANUAL_CORRECTION_PENDING') push('PENDING_CORRECTION', 'Waiting for approval')
    if (r.date < today && r.checkInAt && !r.checkOutAt && r.status !== 'LEAVE' && r.status !== 'HOLIDAY')
      push('MISSING_CHECKOUT', `Checked in at ${clockText(r.checkInAt)} UTC, never checked out`)
  }
  for (const userId of userIds) {
    for (const date of datesBetween(from, to)) {
      if (date >= today || !isWorkday(date, holidays)) continue
      if (records.some((r) => r.userId === userId && r.date === date)) continue
      if (leaveOn(leaves, userId, date)) continue
      rows.push({
        key: `none-${userId}-${date}`,
        userId,
        date,
        kind: 'NO_RECORD',
        detail: 'No attendance recorded',
        recordId: null,
      })
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.userId.localeCompare(b.userId))
}

// --- Forms ---------------------------------------------------------------------------------------------------------

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const optionalTime = z
  .string()
  .trim()
  .refine((v) => v === '' || TIME.test(v), 'Use the form 15:00')

/** The statuses an admin can give a day by hand. The two break statuses only come from the clock. */
export const MANUAL_STATUSES = ATTENDANCE_STATUSES.filter(
  (s) => s !== 'ON_BREAK' && s !== 'BACK_FROM_BREAK' && s !== 'MANUAL_CORRECTION_PENDING',
)
const NEEDS_TIMES: ReadonlySet<AttendanceStatus> = new Set(['PRESENT', 'LATE', 'HALF_DAY', 'REMOTE'])

export const markSchema = z
  .object({
    userId: z.string().min(1, 'Choose the person'),
    date: z.string().regex(DATE, 'Choose the day'),
    status: z.enum(MANUAL_STATUSES as [AttendanceStatus, ...AttendanceStatus[]]),
    checkIn: optionalTime,
    checkOut: optionalTime,
    breakMinutes: z
      .string()
      .trim()
      .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= 480), 'Use whole minutes, 0 to 480'),
    remarks: z.string().trim().max(300, 'Use 300 characters or fewer'),
    reason: z.string().trim().min(1, 'Say why you are changing it').max(300, 'Use 300 characters or fewer'),
  })
  .superRefine((v, ctx) => {
    if (NEEDS_TIMES.has(v.status) && v.checkIn === '')
      ctx.addIssue({ code: 'custom', path: ['checkIn'], message: 'Enter the check-in time' })
    if (v.checkIn !== '' && v.checkOut !== '' && TIME.test(v.checkIn) && TIME.test(v.checkOut)) {
      if (v.checkOut <= v.checkIn)
        ctx.addIssue({ code: 'custom', path: ['checkOut'], message: 'Check-out must be after check-in' })
      else {
        const span =
          (Date.parse(timeIso(v.date, v.checkOut)) - Date.parse(timeIso(v.date, v.checkIn))) / MINUTE
        if (v.breakMinutes !== '' && Number(v.breakMinutes) >= span)
          ctx.addIssue({
            code: 'custom',
            path: ['breakMinutes'],
            message: 'The breaks are longer than the day',
          })
      }
    }
    if (v.checkOut !== '' && v.checkIn === '')
      ctx.addIssue({ code: 'custom', path: ['checkIn'], message: 'Enter the check-in time too' })
  })
export type MarkInput = z.input<typeof markSchema>
export type MarkValues = z.output<typeof markSchema>

export const requestSchema = z
  .object({
    status: z.string(),
    checkIn: optionalTime,
    checkOut: optionalTime,
    reason: z
      .string()
      .trim()
      .min(1, 'Say why you need the correction')
      .max(300, 'Use 300 characters or fewer'),
  })
  .superRefine((v, ctx) => {
    if (v.status === '' && v.checkIn === '' && v.checkOut === '')
      ctx.addIssue({ code: 'custom', path: ['status'], message: 'Change at least one thing' })
  })
export type RequestInput = z.input<typeof requestSchema>
export type RequestValues = z.output<typeof requestSchema>

export const leaveSchema = z
  .object({
    userId: z.string().min(1, 'Choose the person'),
    leaveType: z.enum(LEAVE_TYPES),
    startDate: z.string().regex(DATE, 'Choose the first day'),
    endDate: z.string().regex(DATE, 'Choose the last day'),
  })
  .superRefine((v, ctx) => {
    if (DATE.test(v.startDate) && DATE.test(v.endDate) && v.endDate < v.startDate)
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'The last day cannot be before the first' })
  })
export type LeaveInput = z.input<typeof leaveSchema>
export type LeaveValues = z.output<typeof leaveSchema>

export const holidaySchema = z.object({
  name: z.string().trim().min(1, 'Name the holiday').max(80, 'Use 80 characters or fewer'),
  date: z.string().regex(DATE, 'Choose the day'),
})
export type HolidayInput = z.input<typeof holidaySchema>
export type HolidayValues = z.output<typeof holidaySchema>

/** Turns the form of a correction request into the values to change: only what was filled in. */
export function requestedValues(date: string, v: RequestValues): CorrectionValues {
  const out: CorrectionValues = {}
  if (v.status !== '') out.status = v.status as AttendanceStatus
  if (v.checkIn !== '') out.checkInAt = timeIso(date, v.checkIn)
  if (v.checkOut !== '') out.checkOutAt = timeIso(date, v.checkOut)
  return out
}
