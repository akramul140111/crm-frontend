import { createSlice, current, type PayloadAction } from '@reduxjs/toolkit'
import type {
  Automation,
  AutomationAction,
  EscalationReason,
  EscalationRecord,
  PipelineVersionRow,
  SlaSettings,
  StageTask,
  TriggerType,
} from '@/features/team-admin/automation/automation-types'
import { nextId } from '@/features/team-admin/leads-crm/leads-data'
import {
  escalations,
  pipelineStageTasks,
  pipelineVersions,
  workflowAutomations,
} from '@/mocks/modules/pipeline-workflow'
import { tenantSettings } from '@/mocks/modules/tenant-management'

export interface AutomationState {
  automations: Automation[]
  escalations: EscalationRecord[]
  /** The late-by limits of each organization, by tenant id. */
  sla: Record<string, SlaSettings>
  stageTasks: StageTask[]
  versions: PipelineVersionRow[]
}

export const makeInitialAutomationState = (): AutomationState => ({
  automations: workflowAutomations.map((a) => ({
    id: a.id,
    tenantId: a.tenantId,
    pipelineId: a.pipelineId,
    stageId: a.stageId,
    name: a.name,
    triggerType: a.triggerType as TriggerType,
    triggerConfig: { ...(a.triggerConfig as Record<string, unknown>) },
    actions: (a.actions as AutomationAction[]).map((x) => ({ ...x })),
    requiresHitlForAiContent: a.requiresHitlForAiContent,
    isActive: a.isActive,
    version: a.version,
    createdByUserId: a.createdByUserId,
    createdAt: a.createdAt,
    updatedAt: null,
  })),
  escalations: escalations.map((e) => ({
    id: e.id,
    tenantId: e.tenantId,
    automationId: e.automationId,
    entityType: e.entityType,
    entityId: e.entityId,
    reason: e.reason as EscalationReason,
    idleDays: e.idleDays,
    escalatedToUserId: e.escalatedToUserId,
    status: e.status as EscalationRecord['status'],
    note: null,
    triggeredAt: e.triggeredAt,
    acknowledgedAt: e.acknowledgedAt,
    resolvedAt: e.resolvedAt,
  })),
  sla: Object.fromEntries(
    tenantSettings.map((s) => [
      s.tenantId,
      {
        untouchedFileEscalationDays: s.slaDefaults.untouchedFileEscalationDays,
        overdueTaskEscalationHours: s.slaDefaults.overdueTaskEscalationHours,
      },
    ]),
  ),
  stageTasks: pipelineStageTasks.map((t) => ({ ...t })),
  versions: pipelineVersions.map((v) => ({
    ...v,
    previousValues: { ...(v.previousValues as Record<string, unknown>) },
  })),
})

/** What the automation form can change. */
export interface AutomationFields {
  name: string
  triggerType: TriggerType
  triggerConfig: Record<string, unknown>
  actions: AutomationAction[]
  pipelineId: string | null
  stageId: string | null
  requiresHitlForAiContent: boolean
  isActive: boolean
}

/** What the stage task form can change. */
export interface StageTaskFields {
  title: string
  taskTypeId: string
  isMandatory: boolean
  dueOffsetHours: number
  assigneeRoleId: string
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const wholeAtLeast = (n: number, min: number) => Number.isInteger(n) && n >= min

/**
 * The automations, escalations, late-by limits, stage tasks and pipeline history of every organization. The platform's own
 * rule (no organization) can be read and copied but never changed. Nothing runs and nothing is sent: it all stays in the tab.
 */
export const automationSlice = createSlice({
  name: 'teamAdminAutomation',
  initialState: makeInitialAutomationState,
  reducers: {
    /** Makes an automation, or changes one of the organization's own (which raises its version). */
    automationSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        fields: AutomationFields
        byUserId: string
        at: string
      }>,
    ) => {
      const { id, tenantId, fields, byUserId, at } = action.payload
      const name = fields.name.trim()
      if (!name || fields.actions.length === 0) return
      if (state.automations.some((a) => a.id !== id && a.tenantId === tenantId && sameName(a.name, name)))
        return
      if (id) {
        const item = state.automations.find((a) => a.id === id)
        if (!item || item.tenantId !== tenantId) return
        Object.assign(item, {
          name,
          triggerType: fields.triggerType,
          triggerConfig: fields.triggerConfig,
          actions: fields.actions,
          pipelineId: fields.pipelineId,
          stageId: fields.stageId,
          requiresHitlForAiContent: fields.requiresHitlForAiContent,
          isActive: fields.isActive,
          version: item.version + 1,
          updatedAt: at,
        })
        return
      }
      state.automations.push({
        id: nextId('automation', state.automations),
        tenantId,
        pipelineId: fields.pipelineId,
        stageId: fields.stageId,
        name,
        triggerType: fields.triggerType,
        triggerConfig: fields.triggerConfig,
        actions: fields.actions,
        requiresHitlForAiContent: fields.requiresHitlForAiContent,
        isActive: fields.isActive,
        version: 1,
        createdByUserId: byUserId,
        createdAt: at,
        updatedAt: null,
      })
    },
    automationToggled: (state, action: PayloadAction<{ id: string; tenantId: string; at: string }>) => {
      const item = state.automations.find((a) => a.id === action.payload.id)
      if (!item || item.tenantId !== action.payload.tenantId) return
      item.isActive = !item.isActive
      item.updatedAt = action.payload.at
    },
    automationDeleted: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      state.automations = state.automations.filter(
        (a) => !(a.id === action.payload.id && a.tenantId === action.payload.tenantId),
      )
    },
    /** A copy of an automation the organization can see (its own, or the platform's) as its own, switched off. */
    automationCopied: (
      state,
      action: PayloadAction<{ id: string; tenantId: string; byUserId: string; at: string }>,
    ) => {
      const { id, tenantId, byUserId, at } = action.payload
      const source = state.automations.find((a) => a.id === id)
      if (!source || (source.tenantId !== null && source.tenantId !== tenantId)) return
      const taken = state.automations.filter((a) => a.tenantId === tenantId).map((a) => a.name)
      let name = `${source.name} (copy)`
      for (let n = 2; taken.some((t) => sameName(t, name)); n += 1) name = `${source.name} (copy ${n})`
      state.automations.push({
        ...structuredClone(current(source)),
        id: nextId('automation', state.automations),
        tenantId,
        name,
        isActive: false,
        version: 1,
        createdByUserId: byUserId,
        createdAt: at,
        updatedAt: null,
      })
    },

    /** Raises an escalation by hand. An item that already has one open (or acknowledged) for the reason is not raised twice. */
    escalationRaised: (
      state,
      action: PayloadAction<{
        tenantId: string
        entityType: string
        entityId: string
        reason: EscalationReason
        idleDays: number
        toUserId: string
        automationId: string | null
        note: string
        at: string
      }>,
    ) => {
      const p = action.payload
      if (
        state.escalations.some(
          (e) =>
            e.tenantId === p.tenantId &&
            e.entityType === p.entityType &&
            e.entityId === p.entityId &&
            e.reason === p.reason &&
            e.status !== 'RESOLVED',
        )
      )
        return
      state.escalations.push({
        id: nextId('escalation', state.escalations),
        tenantId: p.tenantId,
        automationId: p.automationId,
        entityType: p.entityType,
        entityId: p.entityId,
        reason: p.reason,
        idleDays: p.idleDays,
        escalatedToUserId: p.toUserId,
        status: 'OPEN',
        note: p.note.trim() || null,
        triggeredAt: p.at,
        acknowledgedAt: null,
        resolvedAt: null,
      })
    },
    escalationAcknowledged: (state, action: PayloadAction<{ id: string; at: string }>) => {
      const item = state.escalations.find((e) => e.id === action.payload.id)
      if (!item || item.status !== 'OPEN') return
      item.status = 'ACKNOWLEDGED'
      item.acknowledgedAt = action.payload.at
    },
    escalationResolved: (state, action: PayloadAction<{ id: string; at: string }>) => {
      const item = state.escalations.find((e) => e.id === action.payload.id)
      if (!item || item.status === 'RESOLVED') return
      item.status = 'RESOLVED'
      item.acknowledgedAt = item.acknowledgedAt ?? action.payload.at
      item.resolvedAt = action.payload.at
    },
    escalationReopened: (state, action: PayloadAction<{ id: string }>) => {
      const item = state.escalations.find((e) => e.id === action.payload.id)
      if (!item || item.status !== 'RESOLVED') return
      item.status = 'OPEN'
      item.acknowledgedAt = null
      item.resolvedAt = null
    },
    /** Gives an escalation that is not finished to someone else. */
    escalationReassigned: (state, action: PayloadAction<{ id: string; toUserId: string }>) => {
      const item = state.escalations.find((e) => e.id === action.payload.id)
      if (!item || item.status === 'RESOLVED' || item.escalatedToUserId === action.payload.toUserId) return
      item.escalatedToUserId = action.payload.toUserId
    },

    slaSaved: (state, action: PayloadAction<{ tenantId: string; settings: SlaSettings }>) => {
      const { untouchedFileEscalationDays: days, overdueTaskEscalationHours: hours } = action.payload.settings
      if (!wholeAtLeast(days, 1) || days > 90 || !wholeAtLeast(hours, 1) || hours > 720) return
      state.sla[action.payload.tenantId] = {
        untouchedFileEscalationDays: days,
        overdueTaskEscalationHours: hours,
      }
    },

    /** Makes a stage task, or changes one of the organization's own. */
    stageTaskSaved: (
      state,
      action: PayloadAction<{
        id: string | null
        tenantId: string
        pipelineId: string
        stageId: string
        fields: StageTaskFields
      }>,
    ) => {
      const { id, tenantId, pipelineId, stageId, fields } = action.payload
      const title = fields.title.trim()
      if (!title || !wholeAtLeast(fields.dueOffsetHours, 0)) return
      if (id) {
        const item = state.stageTasks.find((t) => t.id === id)
        if (!item || item.tenantId !== tenantId) return
        Object.assign(item, { ...fields, title })
        return
      }
      state.stageTasks.push({
        id: nextId('stage_task', state.stageTasks),
        pipelineId,
        stageId,
        tenantId,
        ...fields,
        title,
      })
    },
    stageTaskDeleted: (state, action: PayloadAction<{ id: string; tenantId: string }>) => {
      state.stageTasks = state.stageTasks.filter(
        (t) => !(t.id === action.payload.id && t.tenantId === action.payload.tenantId),
      )
    },
    /** Drops the tasks of stages that were removed from a pipeline, or of a pipeline that was deleted (no stage ids). */
    stageTasksPruned: (state, action: PayloadAction<{ pipelineId: string; stageIds?: string[] }>) => {
      const { pipelineId, stageIds } = action.payload
      state.stageTasks = state.stageTasks.filter(
        (t) => !(t.pipelineId === pipelineId && (!stageIds || stageIds.includes(t.stageId))),
      )
    },
    /** One line of a pipeline's change history. */
    versionLogged: (
      state,
      action: PayloadAction<{
        tenantId: string
        pipelineId: string
        version: number
        summary: string
        previousValues: Record<string, unknown>
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const summary = p.summary.trim()
      if (!summary) return
      state.versions.push({
        id: nextId('pipeline_version', state.versions),
        pipelineId: p.pipelineId,
        tenantId: p.tenantId,
        version: p.version,
        changedByUserId: p.byUserId,
        changeSummary: summary,
        previousValues: p.previousValues,
        changedAt: p.at,
      })
    },
  },
})

export const {
  automationSaved,
  automationToggled,
  automationDeleted,
  automationCopied,
  escalationRaised,
  escalationAcknowledged,
  escalationResolved,
  escalationReopened,
  escalationReassigned,
  slaSaved,
  stageTaskSaved,
  stageTaskDeleted,
  stageTasksPruned,
  versionLogged,
} = automationSlice.actions
export const automationReducer = automationSlice.reducer

type WithAutomation = { teamAdminAutomation: AutomationState }
export const selectAutomationState = (state: WithAutomation) => state.teamAdminAutomation
