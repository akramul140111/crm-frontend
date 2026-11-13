import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { checkMove, leadFacts, type LeadFacts } from '@/features/team-admin/workflow/evaluate'
import type { useAppDispatch } from '@/redux/hooks'
import { leadsStageMoved } from '@/redux/team-admin/leads-slice'

/**
 * Moves each lead to the stage when the workflow lets it, and hands back the ones it does not: a lead going forward must
 * have met the exit criteria of every phase it passes. The leads must share a pipeline, because a stage belongs to one.
 */
export function moveLeadsToStage(
  dispatch: ReturnType<typeof useAppDispatch>,
  scope: TenantLeads,
  leads: readonly LeadRecord[],
  stageId: string,
): { moved: LeadRecord[]; blocked: LeadRecord[]; stageName: string | null } {
  const stage = leads[0]
    ? scope.stages.stagesOf(leads[0].pipelineId).find((s) => s.id === stageId)
    : undefined
  if (!stage) return { moved: [], blocked: [...leads], stageName: null }
  const moved: LeadRecord[] = []
  const blocked: LeadRecord[] = []
  const facts: Record<string, LeadFacts> = {}
  for (const lead of leads) {
    if (lead.stageId === stageId) continue
    facts[lead.id] = leadFacts(lead, undefined, scope.records)
    const check = checkMove({
      lead,
      targetStageId: stageId,
      confirmed: scope.confirmed,
      facts: facts[lead.id],
    })
    if (check.allowed) moved.push(lead)
    else blocked.push(lead)
  }
  if (moved.length > 0) {
    dispatch(
      leadsStageMoved({
        leadIds: moved.map((l) => l.id),
        stageId: stage.id,
        stageName: stage.name,
        category: stage.category,
        byUserId: scope.people.actorId,
        facts,
      }),
    )
  }
  return { moved, blocked, stageName: stage.name }
}
