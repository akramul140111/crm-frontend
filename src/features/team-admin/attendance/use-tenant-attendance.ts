'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { dateOf } from '@/features/team-admin/attendance/attendance-model'
import type {
  AttendanceCorrection,
  AttendanceRecord,
  Holiday,
  LeaveRecord,
  LeaveRequest,
} from '@/features/team-admin/attendance/attendance-types'
import {
  leaveApplications,
  type Allowances,
  type LeaveApplication,
} from '@/features/team-admin/attendance/leave-model'
import { fullName } from '@/features/team-admin/people/people-data'
import { useTenantPeople, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type { TeamUser } from '@/features/team-admin/people/types'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { allowancesOf, selectAttendanceState } from '@/redux/team-admin/attendance-slice'

/** The signed-in organization's attendance, with the people it is about and who is looking. */
export interface TenantAttendance {
  people: TenantPeople
  /** Everyone who works there and can clock in: the active users. */
  staff: TeamUser[]
  records: AttendanceRecord[]
  corrections: AttendanceCorrection[]
  leaves: LeaveRecord[]
  /** The leave applications of the organization, and what was decided on them. */
  requests: LeaveRequest[]
  /** Every application and every leave marked directly, as one list, newest first. */
  applications: LeaveApplication[]
  /** The working days of leave a year for each type. */
  allowances: Allowances
  holidays: Holiday[]
  /** "Now" for the page: the sample's snapshot moment, running forward. */
  now: number
  /** Today's date, "2026-10-20". */
  today: string
  nameOf: (userId: string | null | undefined) => string
  teamNameOf: (teamId: string | null | undefined) => string
  /** Who decides a correction asked for by a person: their manager, else another admin, else the person asking. */
  approverFor: (userId: string) => string
}

/** The attendance of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantAttendance(): TenantAttendance | null {
  const people = useTenantPeople()
  const state = useAppSelector(selectAttendanceState)
  // The clock moves on a minute at a time, so the live hours on the page follow it.
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 60_000)
    return () => clearInterval(timer)
  }, [])
  const now = communicationNow()
  // The lists are rebuilt when the state changes or a minute passes, not on every render.
  const minute = Math.floor(now / 60_000)
  const nameOf = useCallback(
    (userId: string | null | undefined) => {
      const user = people?.users.find((u) => u.id === userId)
      return user ? fullName(user) : userId ? 'Former member' : 'Nobody'
    },
    [people],
  )
  const teamNameOf = useCallback(
    (teamId: string | null | undefined) => people?.teams.find((t) => t.id === teamId)?.name ?? 'No team',
    [people],
  )
  return useMemo(() => {
    if (!people) return null
    const mine = <T extends { tenantId: string }>(items: readonly T[]) =>
      items.filter((i) => i.tenantId === people.tenantId)
    const staff = people.users.filter((u) => u.status === 'ACTIVE')
    const approverFor = (userId: string) => {
      const user = people.users.find((u) => u.id === userId)
      const manager = staff.find((u) => u.id === user?.managerUserId && u.id !== userId)
      if (manager) return manager.id
      return staff.find((u) => u.id === people.actorId && u.id !== userId)?.id ?? people.actorId
    }
    const leaves = mine(state.leaves)
    const requests = mine(state.requests)
    const orgHolidays = mine(state.holidays)
    return {
      people,
      staff,
      records: mine(state.records),
      corrections: mine(state.corrections),
      leaves,
      requests,
      applications: leaveApplications(requests, leaves, orgHolidays),
      allowances: allowancesOf(state, people.tenantId),
      holidays: orgHolidays,
      now,
      today: dateOf(now),
      nameOf,
      teamNameOf,
      approverFor,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the page time is read at the minute it was rebuilt
  }, [people, state, nameOf, teamNameOf, minute])
}
