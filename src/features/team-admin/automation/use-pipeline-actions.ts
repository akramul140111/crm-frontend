'use client'

import { notify } from '@/components/admin/notify'
import { duplicatePipeline } from '@/features/super-admin/pipeline-builder/pipelines/pipelines'
import { leadsInPipeline } from '@/features/team-admin/automation/pipeline-model'
import type { TenantAutomation } from '@/features/team-admin/automation/use-tenant-automation'
import type { Pipeline } from '@/mocks/pipeline-builder/types'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  pipelineAdded,
  pipelineDeleted,
  pipelineStatusChanged,
  selectPipelines,
} from '@/redux/pipeline-builder/pipeline-builder-slice'
import { stageTasksPruned, versionLogged } from '@/redux/team-admin/automation-slice'

/**
 * What a person can do to a pipeline from the list or from its own page: switch it on or off, copy it and delete it. Each
 * change is kept in the pipeline's history. Shared so the list and the page act the same way.
 */
export function usePipelineActions(scope: TenantAutomation) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const crm = people.crm
  const all = useAppSelector((s) => selectPipelines(s, crm))

  const leadCount = (p: Pipeline) => leadsInPipeline(scope.leads.allLeads, p.id)

  const logVersion = (p: Pipeline, summary: string, version = p.version) =>
    dispatch(
      versionLogged({
        tenantId: people.tenantId,
        pipelineId: p.id,
        version,
        summary,
        previousValues: {},
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )

  const switchStatus = (p: Pipeline) => {
    const status = p.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    dispatch(pipelineStatusChanged({ crm, id: p.id, status, at: communicationNowIso() }))
    logVersion(p, `Switched ${status === 'ACTIVE' ? 'on' : 'off'}`)
    notify.success(
      status === 'ACTIVE' ? 'Pipeline switched on' : 'Pipeline switched off',
      `${p.name} was changed in this session only.`,
    )
  }

  /** Makes a draft copy and returns it. */
  const duplicate = (p: Pipeline): Pipeline => {
    const copy = duplicatePipeline(p, all, people.actorId, communicationNowIso())
    dispatch(pipelineAdded(copy))
    logVersion(copy, `Copied from “${p.name}”`, 1)
    notify.success('Pipeline copied', `${copy.name} is a draft you can change.`)
    return copy
  }

  /** Why a pipeline cannot be deleted, or null when it can: leads in it, or automations tied to it. */
  const deleteProblem = (p: Pipeline): string | null => {
    const leads = leadCount(p)
    const automations = scope.own.filter((a) => a.pipelineId === p.id).length
    if (leads === 0 && automations === 0) return null
    const parts = [
      leads > 0 ? `${leads} ${leads === 1 ? 'lead is' : 'leads are'} in it` : '',
      automations > 0
        ? `${automations} ${automations === 1 ? 'automation is' : 'automations are'} tied to it`
        : '',
    ].filter(Boolean)
    return `${p.name} cannot be deleted: ${parts.join(' and ')}. Move the leads and change the automations first, or switch the pipeline off instead.`
  }

  const remove = (p: Pipeline) => {
    dispatch(pipelineDeleted({ crm, id: p.id }))
    dispatch(stageTasksPruned({ pipelineId: p.id }))
    notify.success('Pipeline deleted', `${p.name} is gone from this session.`)
  }

  return { leadCount, switchStatus, duplicate, deleteProblem, remove }
}
