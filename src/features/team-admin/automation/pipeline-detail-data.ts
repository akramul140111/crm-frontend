import type { Automation, StageTask } from '@/features/team-admin/automation/automation-types'
import { OPEN_LEAD_STATUSES, slaState, type SlaState } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { Pipeline, PipelineStage } from '@/mocks/pipeline-builder/types'

/** A lead of a pipeline, with the stage it is in and how it stands against that stage's time limit. */
export interface PipelineLeadRow {
  lead: LeadRecord
  stage: PipelineStage | undefined
  /** Where the stage is in the pipeline, counting from 1; 0 when the stage is gone. */
  place: number
  sla: SlaState
}

/** The leads of a pipeline (merged duplicates left out), in the order of the stages and, in a stage, the longest-waiting first. */
export function pipelineLeadRows(pipeline: Pipeline, leads: readonly LeadRecord[]): PipelineLeadRow[] {
  return leads
    .filter((l) => l.pipelineId === pipeline.id && l.status !== 'MERGED')
    .map((lead) => {
      const index = pipeline.stages.findIndex((s) => s.id === lead.stageId)
      const stage = pipeline.stages[index]
      return { lead, stage, place: index + 1, sla: slaState(lead, stage) }
    })
    .sort((a, b) => a.place - b.place || b.lead.daysInStage - a.lead.daysInStage)
}

export interface StageStat {
  stage: PipelineStage
  /** The place of the stage, counting from 1. */
  place: number
  leads: number
  /** The estimated value of the open leads in the stage. */
  value: number
  approaching: number
  past: number
  stuck: number
  /** Average days the leads here have been in the stage, or null when there are none. */
  averageDays: number | null
  tasks: number
  requiredTasks: number
  automations: number
  /** The leads here against the busiest stage, 0 to 1: the length of the bar. */
  share: number
}

/** For each stage of a pipeline: its leads, their value and health, its tasks and the automations tied to it. */
export function stageStats(
  pipeline: Pipeline,
  rows: readonly PipelineLeadRow[],
  stageTasks: readonly StageTask[],
  automations: readonly Pick<Automation, 'pipelineId' | 'stageId'>[],
): StageStat[] {
  const stats = pipeline.stages.map((stage, index) => {
    const here = rows.filter((r) => r.lead.stageId === stage.id)
    const tasks = stageTasks.filter((t) => t.pipelineId === pipeline.id && t.stageId === stage.id)
    return {
      stage,
      place: index + 1,
      leads: here.length,
      value: here
        .filter((r) => OPEN_LEAD_STATUSES.has(r.lead.status))
        .reduce((sum, r) => sum + (r.lead.estimatedValue ?? 0), 0),
      approaching: here.filter((r) => r.sla === 'APPROACHING').length,
      past: here.filter((r) => r.sla === 'PAST').length,
      stuck: here.filter((r) => r.sla === 'STUCK').length,
      averageDays:
        here.length === 0
          ? null
          : Math.round((here.reduce((sum, r) => sum + r.lead.daysInStage, 0) / here.length) * 10) / 10,
      tasks: tasks.length,
      requiredTasks: tasks.filter((t) => t.isMandatory).length,
      automations: automations.filter((a) => a.pipelineId === pipeline.id && a.stageId === stage.id).length,
      share: 0,
    }
  })
  const busiest = Math.max(0, ...stats.map((s) => s.leads))
  return stats.map((s) => ({ ...s, share: busiest === 0 ? 0 : s.leads / busiest }))
}

export interface PipelineTotals {
  /** Every lead in the pipeline, merged ones left out. */
  leads: number
  /** The leads still being worked. */
  open: number
  /** The estimated value of the open leads. */
  openValue: number
  /** The open leads' value weighted by each stage's chance to close. */
  forecast: number
  onTrack: number
  approaching: number
  past: number
  stuck: number
  /** Open leads past the limit of their stage, or stuck in it. */
  late: number
}

/** The headline figures of a pipeline and how its open leads are doing against the time limits of their stages. */
export function pipelineTotals(rows: readonly PipelineLeadRow[]): PipelineTotals {
  const open = rows.filter((r) => OPEN_LEAD_STATUSES.has(r.lead.status))
  const count = (sla: SlaState) => open.filter((r) => r.sla === sla).length
  const past = count('PAST')
  const stuck = count('STUCK')
  const approaching = count('APPROACHING')
  return {
    leads: rows.length,
    open: open.length,
    openValue: open.reduce((sum, r) => sum + (r.lead.estimatedValue ?? 0), 0),
    forecast: Math.round(
      open.reduce(
        (sum, r) => sum + (r.lead.estimatedValue ?? 0) * ((r.stage?.probabilityPercent ?? 0) / 100),
        0,
      ),
    ),
    onTrack: open.length - past - stuck - approaching,
    approaching,
    past,
    stuck,
    late: past + stuck,
  }
}

/** "3 days", "1 day", or the words for no limit. */
export const daysText = (value: number | null, none: string) =>
  value === null ? none : `${value} ${value === 1 ? 'day' : 'days'}`
