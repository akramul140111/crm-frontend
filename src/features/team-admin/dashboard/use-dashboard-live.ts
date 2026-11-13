'use client'

import { useMemo } from 'react'
import type { DashboardLive } from '@/features/team-admin/dashboard/dashboard-data'
import type { CrmModule } from '@/lib/crm-module'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import { useAppSelector } from '@/redux/hooks'
import { selectPipelines } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { selectAttendanceState } from '@/redux/team-admin/attendance-slice'
import { selectAutomationState } from '@/redux/team-admin/automation-slice'
import { selectTasksState } from '@/redux/team-admin/tasks-slice'

/**
 * The tasks, escalations, attendance and pipeline stages as they are now in the stores, so the dashboard follows what is done
 * on the other pages: a task finished, an escalation resolved, a correction approved or a stage renamed shows here at once.
 */
export function useDashboardLive(crm: CrmModule): DashboardLive {
  const tasks = useAppSelector(selectTasksState).tasks
  const escalations = useAppSelector(selectAutomationState).escalations
  const attendance = useAppSelector(selectAttendanceState)
  const pipelines = useAppSelector((s) => selectPipelines(s, crm))
  const records = useRecordsData()
  return useMemo(
    () => ({
      tasks,
      escalations,
      attendanceRecords: attendance.records,
      attendanceCorrections: attendance.corrections,
      records,
      stages: pipelines.flatMap((p) => p.stages.map((s, i) => ({ id: s.id, name: s.name, order: i + 1 }))),
    }),
    [tasks, escalations, attendance.records, attendance.corrections, pipelines, records],
  )
}
