/** The statuses of a day of attendance (features PDF 8.2.2: Present, Late, Half Day, Leave, Absent, On Break, Back from Break, Remote, Holiday, Manual Correction Pending). */
export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'LATE',
  'HALF_DAY',
  'LEAVE',
  'ABSENT',
  'ON_BREAK',
  'BACK_FROM_BREAK',
  'REMOTE',
  'HOLIDAY',
  'MANUAL_CORRECTION_PENDING',
] as const
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

/** How a day was captured: the web app, the mobile app, or entered by hand by an admin. */
export const CAPTURE_MODES = ['WEB_APP', 'MOBILE_APP', 'MANUAL'] as const
export type CaptureMode = (typeof CAPTURE_MODES)[number]

export interface AttendanceBreak {
  start: string
  /** Null while the break is still going. */
  end: string | null
}

export interface AttendanceRecord {
  id: string
  userId: string
  tenantId: string
  roleId: string
  teamId: string | null
  /** The day, "2026-10-20". */
  date: string
  status: AttendanceStatus
  captureMode: CaptureMode
  checkInAt: string | null
  checkOutAt: string | null
  breaks: AttendanceBreak[]
  breakMinutes: number
  /** Minutes worked, breaks taken off. Null until the person has clocked out. */
  totalWorkMinutes: number | null
  remarks: string | null
  correctionId: string | null
  approverUserId: string | null
}

export type CorrectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

/** What a correction changes on a record. Only the fields that change are set. */
export interface CorrectionValues {
  status?: AttendanceStatus
  checkInAt?: string | null
  checkOutAt?: string | null
}

export interface AttendanceCorrection {
  id: string
  attendanceRecordId: string
  tenantId: string
  requestedByUserId: string
  reason: string
  previousValues: CorrectionValues
  requestedValues: CorrectionValues
  status: CorrectionStatus
  approverUserId: string
  requestedAt: string
  decidedAt: string | null
  /** The status the day had before it was put on hold for this correction. Missing in the sample, then it is worked out from the times. */
  statusBefore?: AttendanceStatus
}

export const LEAVE_TYPES = ['SICK', 'PERSONAL', 'VACATION'] as const
export type LeaveType = (typeof LEAVE_TYPES)[number]

export interface LeaveRecord {
  id: string
  userId: string
  tenantId: string
  /** First and last day of the leave, "2026-11-03". */
  startDate: string
  endDate: string
  leaveType: LeaveType
  markedByUserId: string
  markedAt: string
}

/** The states of a leave application. Approving one makes the leave; denying or cancelling one does not. */
export const LEAVE_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'DENIED', 'CANCELLED'] as const
export type LeaveRequestStatus = (typeof LEAVE_REQUEST_STATUSES)[number]

/** A leave application: who is asking to be away, when, why, and what was decided. */
export interface LeaveRequest {
  id: string
  tenantId: string
  /** The person who would be away. */
  userId: string
  leaveType: LeaveType
  startDate: string
  endDate: string
  reason: string
  status: LeaveRequestStatus
  appliedByUserId: string
  appliedAt: string
  decidedByUserId: string | null
  decidedAt: string | null
  /** What the person who decided said; a denial always has one. */
  decisionNote: string | null
  cancelledByUserId: string | null
  cancelledAt: string | null
  /** The leave an approved application made. Null until it is approved, and again if it is cancelled. */
  leaveId: string | null
}

export interface Holiday {
  id: string
  tenantId: string
  date: string
  name: string
  markedByUserId: string
}
