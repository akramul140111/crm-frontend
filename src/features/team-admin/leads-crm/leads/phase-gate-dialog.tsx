'use client'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { checkMove, leadFacts } from '@/features/team-admin/workflow/evaluate'
import { CriteriaList } from '@/features/team-admin/workflow/phase-checklist'
import { useAppDispatch } from '@/redux/hooks'
import { criterionConfirmed } from '@/redux/team-admin/leads-slice'

/**
 * Shown when a lead is asked to move forward before its phase is finished. It lists the exit criteria of every phase the
 * move passes. What the records show is read only; what a person can confirm has a checkbox. The move is offered only once
 * every criterion is met, so a lead cannot skip a phase.
 */
export function PhaseGateDialog({
  scope,
  request,
  onClose,
  onMove,
}: {
  scope: TenantLeads
  /** The lead and the stage it is being moved to, or null when closed. */
  request: { leadId: string; stageId: string } | null
  onClose: () => void
  /** Moves the lead once the criteria are met. */
  onMove: (leadId: string, stageId: string) => void
}) {
  const dispatch = useAppDispatch()
  const lead = request ? scope.leads.find((l) => l.id === request.leadId) : undefined
  const check =
    lead && request
      ? checkMove({
          lead,
          targetStageId: request.stageId,
          confirmed: scope.confirmed,
          facts: leadFacts(lead, undefined, scope.records),
        })
      : null
  const canConfirm = scope.people.can('lead:update')

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {lead && request && check && (
          <>
            <DialogHeader>
              <DialogTitle>Not ready to move {lead.contactName}</DialogTitle>
              <DialogDescription>
                A lead leaves a phase only when its exit criteria are met. Finish these to move it to{' '}
                {scope.stages.stageName(request.stageId)}.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-5">
              {check.passed.map(({ phase, results }) => (
                <section key={phase.id} aria-labelledby={`gate-${phase.id}`} className="flex flex-col gap-2">
                  <h3 id={`gate-${phase.id}`} className="text-sm font-semibold">
                    Phase {phase.number}: {phase.name}
                  </h3>
                  <CriteriaList
                    label={`Exit criteria of ${phase.name}`}
                    results={results}
                    onConfirm={
                      canConfirm
                        ? (criterionId, confirmed) =>
                            dispatch(
                              criterionConfirmed({
                                leadId: lead.id,
                                criterionId,
                                confirmed,
                                byUserId: scope.people.actorId,
                              }),
                            )
                        : undefined
                    }
                  />
                </section>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                disabled={!check.allowed}
                onClick={() => {
                  onMove(lead.id, request.stageId)
                  onClose()
                }}
              >
                Move to {scope.stages.stageName(request.stageId)}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
