'use client'

import { useMemo } from 'react'
import { notify } from '@/components/admin/notify'
import { LEAVE_LABEL } from '@/features/team-admin/attendance/attendance-model'
import type { LeaveRecord, LeaveType } from '@/features/team-admin/attendance/attendance-types'
import {
  applicationProblem,
  canCancel,
  canDecide,
  canEdit,
  type AllowanceValues,
  type ApplicationValues,
  type LeaveApplication,
} from '@/features/team-admin/attendance/leave-model'
import type { TenantAttendance } from '@/features/team-admin/attendance/use-tenant-attendance'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import {
  leaveAllowancesSet,
  leaveApplied,
  leaveDeleted,
  leaveRequestCancelled,
  leaveRequestDecided,
  leaveRequestEdited,
} from '@/redux/team-admin/attendance-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'

/** What an action says: that it was done, or why it was not. */
export type LeaveResult = { ok: true } | { ok: false; error: string }

const fail = (error: string): LeaveResult => ({ ok: false, error })

/**
 * Everything that can be done to leave: apply, change an application that waits, approve or deny it, cancel it, delete leave
 * that was marked directly, and set the yearly allowances. Each needs its permission (create to apply, approve to decide,
 * update to change, cancel or set allowances), checks the rules before it writes, and is written to the audit log and the
 * screen. Nothing is sent to anyone: it lasts for this browser tab.
 */
export function useLeaveActions(scope: TenantAttendance) {
  const dispatch = useAppDispatch()
  const { people } = scope

  return useMemo(() => {
    const audit = (
      action: string,
      entityId: string,
      changes: { field: string; oldValue: unknown; newValue: unknown }[],
      at: string,
    ) =>
      dispatch(
        auditLogged({
          tenantId: people.tenantId,
          action,
          category: 'USER_ACTION',
          entityType: 'LEAVE_REQUEST',
          entityId,
          changes,
          byUserId: people.actorId,
          at,
        }),
      )
    /** Why this leave cannot be asked for or approved, or null. `exceptId` is the application being changed or decided. */
    const problem = (
      want: { userId: string; leaveType: LeaveType; startDate: string; endDate: string },
      exceptId?: string,
    ) =>
      applicationProblem({
        ...want,
        exceptId,
        apps: scope.applications,
        leaves: scope.leaves,
        holidays: scope.holidays,
        allowances: scope.allowances,
      })
    const who = (app: Pick<LeaveApplication, 'userId'>) => scope.nameOf(app.userId)

    return {
      mayApply: people.can('attendance:create'),
      mayDecide: people.can('attendance:approve'),
      mayManage: people.can('attendance:update'),
      problem,

      apply(v: ApplicationValues): LeaveResult {
        if (!people.can('attendance:create')) return fail('You may not apply for leave.')
        const why = problem(v)
        if (why) return fail(why)
        const at = communicationNowIso()
        dispatch(
          leaveApplied({
            tenantId: people.tenantId,
            userId: v.userId,
            leaveType: v.leaveType,
            startDate: v.startDate,
            endDate: v.endDate,
            reason: v.reason,
            byUserId: people.actorId,
            at,
          }),
        )
        audit('LEAVE_APPLIED', v.userId, [{ field: 'status', oldValue: null, newValue: 'PENDING' }], at)
        notify.success(
          'Application sent',
          `${scope.nameOf(v.userId)}: ${LEAVE_LABEL[v.leaveType].toLowerCase()} leave, waiting for a decision.`,
        )
        return { ok: true }
      },

      edit(app: LeaveApplication, v: ApplicationValues): LeaveResult {
        if (!people.can('attendance:update')) return fail('You may not change leave applications.')
        if (!canEdit(app)) return fail('Only an application that is still waiting can be changed.')
        const why = problem(v, app.id)
        if (why) return fail(why)
        dispatch(
          leaveRequestEdited({
            id: app.id,
            tenantId: people.tenantId,
            userId: v.userId,
            leaveType: v.leaveType,
            startDate: v.startDate,
            endDate: v.endDate,
            reason: v.reason,
          }),
        )
        audit(
          'LEAVE_UPDATED',
          app.id,
          [
            {
              field: 'dates',
              oldValue: `${app.startDate} to ${app.endDate}`,
              newValue: `${v.startDate} to ${v.endDate}`,
            },
          ],
          communicationNowIso(),
        )
        notify.success('Application changed', `${scope.nameOf(v.userId)}: saved in this session.`)
        return { ok: true }
      },

      decide(app: LeaveApplication, decision: 'APPROVED' | 'DENIED', note: string): LeaveResult {
        if (!people.can('attendance:approve')) return fail('You may not decide leave.')
        if (!canDecide(app, people.actorId))
          return fail(
            app.userId === people.actorId
              ? 'You cannot decide your own application. Another admin has to.'
              : 'Only an application that is waiting can be decided.',
          )
        if (decision === 'DENIED' && note.trim().length < 3) return fail('Say why it is denied.')
        if (decision === 'APPROVED') {
          const why = problem(app, app.id)
          if (why) return fail(why)
        }
        const at = communicationNowIso()
        dispatch(
          leaveRequestDecided({
            id: app.id,
            tenantId: people.tenantId,
            decision,
            note,
            byUserId: people.actorId,
            at,
          }),
        )
        audit(
          decision === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_DENIED',
          app.id,
          [{ field: 'status', oldValue: 'PENDING', newValue: decision }],
          at,
        )
        notify.success(
          decision === 'APPROVED' ? 'Leave approved' : 'Leave denied',
          `${who(app)}: decided in this session only.`,
        )
        return { ok: true }
      },

      cancel(app: LeaveApplication): LeaveResult {
        if (!people.can('attendance:update')) return fail('You may not cancel leave applications.')
        if (!canCancel(app, scope.today)) return fail('This application cannot be cancelled now.')
        const at = communicationNowIso()
        dispatch(
          leaveRequestCancelled({
            id: app.id,
            tenantId: people.tenantId,
            byUserId: people.actorId,
            at,
            today: scope.today,
          }),
        )
        audit(
          'LEAVE_CANCELLED',
          app.id,
          [{ field: 'status', oldValue: app.status, newValue: 'CANCELLED' }],
          at,
        )
        notify.success('Application cancelled', `${who(app)}: the leave is not counted any more.`)
        return { ok: true }
      },

      removeMarked(leave: LeaveRecord): LeaveResult {
        if (!people.can('attendance:update')) return fail('You may not delete leave.')
        const at = communicationNowIso()
        dispatch(leaveDeleted({ id: leave.id, tenantId: people.tenantId, byUserId: people.actorId, at }))
        audit(
          'LEAVE_DELETED',
          leave.id,
          [{ field: 'leave', oldValue: `${leave.startDate} to ${leave.endDate}`, newValue: null }],
          at,
        )
        notify.success('Leave deleted', `${scope.nameOf(leave.userId)}'s leave is gone from this session.`)
        return { ok: true }
      },

      setAllowances(v: AllowanceValues): LeaveResult {
        if (!people.can('attendance:update')) return fail('You may not change the allowances.')
        const allowances = {
          VACATION: Number(v.VACATION),
          SICK: Number(v.SICK),
          PERSONAL: Number(v.PERSONAL),
        }
        dispatch(leaveAllowancesSet({ tenantId: people.tenantId, allowances }))
        audit(
          'LEAVE_ALLOWANCES_UPDATED',
          people.tenantId,
          (Object.keys(allowances) as LeaveType[])
            .filter((t) => allowances[t] !== scope.allowances[t])
            .map((t) => ({ field: t, oldValue: scope.allowances[t], newValue: allowances[t] })),
          communicationNowIso(),
        )
        notify.success('Allowances saved', 'Each person’s balance follows them.')
        return { ok: true }
      },
    }
  }, [dispatch, people, scope])
}

export type LeaveActions = ReturnType<typeof useLeaveActions>
