'use client'

import { useCallback, useMemo } from 'react'
import type {
  Automation,
  EscalationRecord,
  PipelineVersionRow,
  SlaSettings,
  StageTask,
} from '@/features/team-admin/automation/automation-types'
import type { StageOption } from '@/features/team-admin/leads-crm/leads-data'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useTenantTasks, type TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { workflowExecutionLogs, type WorkflowExecutionLog } from '@/mocks/modules/pipeline-workflow'
import type { Pipeline, PipelineTemplate } from '@/mocks/pipeline-builder/types'
import { useAppSelector } from '@/redux/hooks'
import { selectPipelines, selectTemplates } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { selectAutomationState } from '@/redux/team-admin/automation-slice'

/** The late-by limits an organization has until it changes them. */
export const DEFAULT_SLA: SlaSettings = { untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 24 }

/** The signed-in organization's pipelines and automations, with the people, leads and tasks they act on. */
export interface TenantAutomation {
  tasks: TenantTasks
  leads: TenantLeads
  /** The organization's pipelines for its CRM. */
  pipelines: Pipeline[]
  /** The templates it can start a pipeline from: the platform's active ones and the ones a partner pushed to it. */
  templates: PipelineTemplate[]
  /** Every template of the CRM, to name the one a pipeline was made from. */
  allTemplates: PipelineTemplate[]
  /** The organization's own automations. */
  own: Automation[]
  /** The organization's own automations and the platform's rule, which it can read but not change. */
  automations: Automation[]
  runs: WorkflowExecutionLog[]
  escalations: EscalationRecord[]
  sla: SlaSettings
  stageTasks: StageTask[]
  versions: PipelineVersionRow[]
  nameOf: TenantTasks['nameOf']
  now: number
  pipelineName: (pipelineId: string | null) => string
  /** A stage of one of the organization's pipelines, or undefined when it is gone. */
  stageOf: (pipelineId: string, stageId: string) => (StageOption & { pipelineName: string }) | undefined
  stageName: (pipelineId: string | null, stageId: string | null) => string
  roleName: (roleId: string) => string
  taskTypeName: (typeId: string) => string
}

/** The pipelines and automations of the signed-in organization, or null while the session loads or when it has no CRM. */
export function useTenantAutomation(): TenantAutomation | null {
  const tasks = useTenantTasks()
  const leads = useTenantLeads()
  const crm = tasks?.people.crm ?? 'mortgage'
  const tenantId = tasks?.people.tenantId ?? ''
  const builderPipelines = useAppSelector((s) => selectPipelines(s, crm))
  const builderTemplates = useAppSelector((s) => selectTemplates(s, crm))
  const state = useAppSelector(selectAutomationState)

  const pipelines = useMemo(
    () => builderPipelines.filter((p) => p.tenantId === tenantId),
    [builderPipelines, tenantId],
  )
  const templates = useMemo(
    () =>
      builderTemplates.filter((t) =>
        t.scope === 'SYSTEM' ? t.status === 'ACTIVE' : t.pushedToTenantIds.includes(tenantId),
      ),
    [builderTemplates, tenantId],
  )
  const pipelineName = useCallback(
    (id: string | null) =>
      id === null ? 'All pipelines' : (pipelines.find((p) => p.id === id)?.name ?? 'A removed pipeline'),
    [pipelines],
  )
  const stageOf = useCallback(
    (pipelineId: string, stageId: string) => {
      const pipeline = pipelines.find((p) => p.id === pipelineId)
      const index = pipeline?.stages.findIndex((s) => s.id === stageId) ?? -1
      const stage = pipeline?.stages[index]
      return pipeline && stage
        ? {
            id: stage.id,
            name: stage.name,
            order: index + 1,
            category: stage.category,
            slaDays: stage.slaDays,
            stuckAfterDays: stage.stuckAfterDays,
            pipelineName: pipeline.name,
          }
        : undefined
    },
    [pipelines],
  )
  const stageName = useCallback(
    (pipelineId: string | null, stageId: string | null) =>
      pipelineId && stageId
        ? (pipelines.find((p) => p.id === pipelineId)?.stages.find((s) => s.id === stageId)?.name ??
          'A removed stage')
        : 'Any stage',
    [pipelines],
  )

  return useMemo(() => {
    if (!tasks || !leads) return null
    const { people } = tasks
    const own = state.automations.filter((a) => a.tenantId === people.tenantId)
    return {
      tasks,
      leads,
      pipelines,
      templates,
      allTemplates: builderTemplates,
      own,
      automations: [...state.automations.filter((a) => a.tenantId === null), ...own],
      runs: workflowExecutionLogs.filter((r) => r.tenantId === people.tenantId),
      escalations: state.escalations.filter((e) => e.tenantId === people.tenantId),
      sla: state.sla[people.tenantId] ?? DEFAULT_SLA,
      stageTasks: state.stageTasks.filter((t) => t.tenantId === people.tenantId),
      versions: state.versions.filter(
        (v) => v.tenantId === people.tenantId || pipelines.some((p) => p.id === v.pipelineId),
      ),
      nameOf: tasks.nameOf,
      now: tasks.now,
      pipelineName,
      stageOf,
      stageName,
      roleName: (id: string) => people.roles.find((r) => r.id === id)?.name ?? id,
      taskTypeName: (id: string) => tasks.types.find((t) => t.id === id)?.name ?? 'Task',
    }
  }, [tasks, leads, state, pipelines, templates, builderTemplates, pipelineName, stageOf, stageName])
}
