import type { Automation, StageTask } from '@/features/team-admin/automation/automation-types'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { Pipeline, PipelineStage } from '@/mocks/pipeline-builder/types'

/** How many open leads are in each stage of a pipeline, by stage id. Converted, lost and merged leads are left out. */
export function leadsByStage(
  leads: readonly Pick<LeadRecord, 'pipelineId' | 'stageId' | 'status'>[],
  pipelineId: string,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const lead of leads) {
    if (lead.pipelineId !== pipelineId) continue
    if (lead.status === 'MERGED') continue
    counts.set(lead.stageId, (counts.get(lead.stageId) ?? 0) + 1)
  }
  return counts
}

/** The leads of a pipeline, merged ones left out: what stops it from being deleted. */
export const leadsInPipeline = (
  leads: readonly Pick<LeadRecord, 'pipelineId' | 'status'>[],
  pipelineId: string,
) => leads.filter((l) => l.pipelineId === pipelineId && l.status !== 'MERGED').length

export interface Removal {
  stage: PipelineStage
  leads: number
  automations: number
}

/**
 * The stages a change takes out of a pipeline, each with the leads in it and the automations tied to it. A stage that still
 * has leads or automations cannot be removed: they would be left in a stage that is not there.
 */
export function removedStages(
  before: readonly PipelineStage[],
  afterIds: ReadonlySet<string>,
  pipelineId: string,
  leads: readonly Pick<LeadRecord, 'pipelineId' | 'stageId' | 'status'>[],
  automations: readonly Pick<Automation, 'pipelineId' | 'stageId'>[],
): Removal[] {
  const counts = leadsByStage(leads, pipelineId)
  return before
    .filter((s) => !afterIds.has(s.id))
    .map((stage) => ({
      stage,
      leads: counts.get(stage.id) ?? 0,
      automations: automations.filter((a) => a.pipelineId === pipelineId && a.stageId === stage.id).length,
    }))
}

/** "Moving them first": why stages cannot be removed, or null when they can. */
export function removalProblem(removals: readonly Removal[]): string | null {
  const blocked = removals.filter((r) => r.leads > 0 || r.automations > 0)
  if (blocked.length === 0) return null
  const parts = blocked.map((r) => {
    const what = [
      r.leads > 0 ? `${r.leads} ${r.leads === 1 ? 'lead' : 'leads'}` : '',
      r.automations > 0 ? `${r.automations} ${r.automations === 1 ? 'automation' : 'automations'}` : '',
    ]
      .filter(Boolean)
      .join(' and ')
    return `“${r.stage.name}” still has ${what}`
  })
  return `${parts.join('; ')}. Move the leads and change the automations first.`
}

const days = (n: number | null, none = 'no limit') => (n === null ? none : `${n} ${n === 1 ? 'day' : 'days'}`)

export interface Change {
  /** A sentence for the history: "Underwriting SLA 5 → 7 days". */
  summary: string
  /** What the value was before, keyed by what changed. */
  previous: Record<string, unknown>
}

/**
 * What an edit changed, as sentences for the pipeline's history: renamed, added, removed or reordered stages, changed
 * chance to close, SLA, stuck limit, kind and required fields, and the name, type and status of the pipeline itself.
 */
export function describeChanges(
  before: Pick<Pipeline, 'name' | 'pipelineType' | 'status' | 'stages' | 'description'>,
  after: Pick<Pipeline, 'name' | 'pipelineType' | 'status' | 'stages' | 'description'>,
): Change[] {
  const out: Change[] = []
  if (before.name !== after.name)
    out.push({
      summary: `Renamed the pipeline “${before.name}” to “${after.name}”`,
      previous: { name: before.name },
    })
  if (before.description !== after.description)
    out.push({ summary: 'Changed the description', previous: { description: before.description } })
  if (before.pipelineType !== after.pipelineType)
    out.push({
      summary: `Type ${before.pipelineType} → ${after.pipelineType}`,
      previous: { pipelineType: before.pipelineType },
    })
  if (before.status !== after.status)
    out.push({ summary: `Status ${before.status} → ${after.status}`, previous: { status: before.status } })

  const old = new Map(before.stages.map((s) => [s.id, s]))
  const kept = new Set(after.stages.map((s) => s.id))
  for (const stage of before.stages) {
    if (!kept.has(stage.id))
      out.push({ summary: `Removed the stage “${stage.name}”`, previous: { stageName: stage.name } })
  }
  for (const stage of after.stages) {
    const was = old.get(stage.id)
    if (!was) {
      out.push({ summary: `Added the stage “${stage.name}”`, previous: { stages: before.stages.length } })
      continue
    }
    if (was.name !== stage.name)
      out.push({ summary: `Renamed “${was.name}” to “${stage.name}”`, previous: { stageName: was.name } })
    if (was.probabilityPercent !== stage.probabilityPercent)
      out.push({
        summary: `${stage.name} probability ${was.probabilityPercent}% → ${stage.probabilityPercent}%`,
        previous: { probabilityPercent: was.probabilityPercent },
      })
    if (was.slaDays !== stage.slaDays)
      out.push({
        summary: `${stage.name} SLA ${days(was.slaDays)} → ${days(stage.slaDays)}`,
        previous: { slaDays: was.slaDays },
      })
    if (was.stuckAfterDays !== stage.stuckAfterDays)
      out.push({
        summary: `${stage.name} stuck after ${days(was.stuckAfterDays, 'never')} → ${days(stage.stuckAfterDays, 'never')}`,
        previous: { stuckAfterDays: was.stuckAfterDays },
      })
    if (was.category !== stage.category)
      out.push({
        summary: `${stage.name} kind ${was.category} → ${stage.category}`,
        previous: { category: was.category },
      })
    if (was.requiredFields.join(',') !== stage.requiredFields.join(','))
      out.push({
        summary: `${stage.name} required fields changed`,
        previous: { requiredFields: was.requiredFields },
      })
  }
  const sameOrder =
    before.stages
      .filter((s) => kept.has(s.id))
      .map((s) => s.id)
      .join('|') ===
    after.stages
      .filter((s) => old.has(s.id))
      .map((s) => s.id)
      .join('|')
  if (!sameOrder) out.push({ summary: 'Reordered the stages', previous: {} })
  return out
}

/** A single line for a version row: the changes joined, or a plain "Saved" when nothing a person would notice changed. */
export const summarizeChanges = (changes: readonly Change[]) =>
  changes.length === 0 ? 'Saved with no visible change' : changes.map((c) => c.summary).join('; ')

/** The tasks of a stage, mandatory ones first. */
export const tasksOfStage = (tasks: readonly StageTask[], pipelineId: string, stageId: string) =>
  tasks
    .filter((t) => t.pipelineId === pipelineId && t.stageId === stageId)
    .sort((a, b) => Number(b.isMandatory) - Number(a.isMandatory) || a.title.localeCompare(b.title))
