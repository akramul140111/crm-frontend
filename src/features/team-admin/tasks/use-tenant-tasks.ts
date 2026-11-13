'use client'

import { useCallback, useMemo } from 'react'
import { fullName } from '@/features/team-admin/people/people-data'
import { useTenantPeople, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type {
  RecurringSchedule,
  TaskAssignment,
  TaskAttachment,
  TaskComment,
  TaskHistoryItem,
  TaskRecord,
  TaskType,
} from '@/features/team-admin/tasks/task-types'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { selectTasksState } from '@/redux/team-admin/tasks-slice'

/** The signed-in organization's tasks and what hangs off them, with who is looking. */
export interface TenantTasks {
  people: TenantPeople
  tasks: TaskRecord[]
  assignments: TaskAssignment[]
  comments: TaskComment[]
  attachments: TaskAttachment[]
  history: TaskHistoryItem[]
  schedules: RecurringSchedule[]
  /** The task types every organization has, and this organization's own. */
  types: TaskType[]
  /** What this organization calls the statuses it renamed. */
  statusLabels: Record<string, string>
  /** "Now" for the page: the sample's snapshot moment, running forward. */
  now: number
  nameOf: (userId: string | null | undefined) => string
  /** The team a person belongs to, for a task assigned to them; falls back to the first team of the CRM. */
  teamOf: (userId: string | null) => string
}

/** The tasks of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantTasks(): TenantTasks | null {
  const people = useTenantPeople()
  const state = useAppSelector(selectTasksState)
  const now = communicationNow()
  // The lists are rebuilt when the state changes or a minute passes, not on every render.
  const minute = Math.floor(now / 60_000)
  const nameOf = useCallback(
    (userId: string | null | undefined) => {
      const user = people?.users.find((u) => u.id === userId)
      return user ? fullName(user) : userId ? 'Former member' : 'Unassigned'
    },
    [people],
  )
  const teamOf = useCallback(
    (userId: string | null) =>
      people?.users.find((u) => u.id === userId)?.primaryTeamId ?? people?.teams[0]?.id ?? '',
    [people],
  )
  return useMemo(() => {
    if (!people) return null
    const mine = <T extends { tenantId: string | null }>(items: readonly T[]) =>
      items.filter((i) => i.tenantId === people.tenantId)
    return {
      people,
      tasks: mine(state.tasks),
      assignments: mine(state.assignments),
      comments: mine(state.comments),
      attachments: mine(state.attachments),
      history: mine(state.history),
      schedules: mine(state.schedules),
      types: state.types.filter((t) => t.tenantId === null || t.tenantId === people.tenantId),
      statusLabels: state.statusLabels[people.tenantId] ?? {},
      now,
      nameOf,
      teamOf,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the page time is read at the minute it was rebuilt
  }, [people, state, nameOf, teamOf, minute])
}
