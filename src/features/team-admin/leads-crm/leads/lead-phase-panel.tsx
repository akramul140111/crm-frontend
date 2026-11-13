'use client'

import { CheckIcon, FlagOffIcon, RotateCcwIcon, StepForwardIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import {
  evaluatePhase,
  leadFacts,
  pipelineSlots,
  slotIndexOfStage,
  type PhaseSlot,
} from '@/features/team-admin/workflow/evaluate'
import { CriteriaList } from '@/features/team-admin/workflow/phase-checklist'
import { DISPOSITIONS, dispositionLabel, type WorkflowCrm } from '@/features/team-admin/workflow/phases'
import { cn } from '@/lib/utils'
import { useAppDispatch } from '@/redux/hooks'
import { criterionConfirmed, leadDispositioned } from '@/redux/team-admin/leads-slice'

/** The first stage of the next phase the pipeline has a stage for, after the lead's own. Null at the end of the line. */
export function nextPhaseTarget(slots: readonly PhaseSlot[], currentIndex: number) {
  for (let i = currentIndex + 1; i < slots.length; i += 1) {
    if (slots[i].stages.length > 0) return { slot: slots[i], stage: slots[i].stages[0] }
  }
  return null
}

/**
 * Where a lead is in the workflow: the phases as a row, the exit criteria of its current phase (with checkboxes for what a
 * person confirms), a button to move to the next phase, and a way to take the lead out of the line with a reason.
 */
export function LeadPhasePanel({
  lead,
  scope,
  onRequestMove,
}: {
  lead: LeadRecord
  scope: TenantLeads
  /** Asks to move the lead to a stage; the page checks the criteria. */
  onRequestMove: (lead: LeadRecord, stageId: string) => void
}) {
  const dispatch = useAppDispatch()
  const [reason, setReason] = useState(ALL)
  const crm: WorkflowCrm = lead.vertical === 'MORTGAGE' ? 'MORTGAGE' : 'REALTOR'
  const canUpdate = scope.people.can('lead:update')
  const slots = useMemo(() => pipelineSlots(lead.pipelineId), [lead.pipelineId])
  const facts = useMemo(() => leadFacts(lead, undefined, scope.records), [lead, scope.records])
  const index = slots ? slotIndexOfStage(slots, lead.stageId) : -1
  const slot = slots && index >= 0 ? slots[index] : null
  const results = useMemo(
    () => (slot ? evaluatePhase(slot.phase, lead, facts, scope.confirmed) : []),
    [slot, lead, facts, scope.confirmed],
  )
  const next = slots && index >= 0 ? nextPhaseTarget(slots, index) : null
  const ready = results.length > 0 && results.every((r) => r.met)
  const out = lead.dispositionReason !== null

  if (!slots || !slot) {
    return (
      <p className="text-muted-foreground text-sm">
        This lead is in a custom pipeline, which has no fixed phases to check.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-wrap gap-1.5" aria-label="Phases of the workflow">
        {slots.map((s, i) => (
          <li
            key={s.phase.id}
            aria-current={i === index ? 'step' : undefined}
            title={s.phase.name}
            className={cn(
              'flex h-7 min-w-7 items-center justify-center gap-1 rounded-full border px-2 text-xs font-medium',
              i === index && 'border-primary bg-primary text-primary-foreground',
              i < index && 'bg-success/15 text-success border-transparent',
              i > index && 'text-muted-foreground',
            )}
          >
            {i < index ? <CheckIcon className="size-3" aria-hidden /> : null}
            {s.phase.number}
          </li>
        ))}
      </ol>
      <p className="text-sm">
        Phase {slot.phase.number}: <span className="font-semibold">{slot.phase.name}</span>
        {slot.stages.length > 1 && (
          <span className="text-muted-foreground">
            {' '}
            · {slot.stages.find((s) => s.id === lead.stageId)?.name}
          </span>
        )}
      </p>

      <section className="flex flex-col gap-2" aria-labelledby="exit-criteria">
        <h3 id="exit-criteria" className="text-sm font-semibold">
          To leave this phase
        </h3>
        <CriteriaList
          label={`Exit criteria of ${slot.phase.name}`}
          results={results}
          onConfirm={
            canUpdate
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

      {canUpdate && next && (
        <Button
          className="self-start"
          variant={ready ? 'default' : 'outline'}
          onClick={() => onRequestMove(lead, next.stage.id)}
        >
          <StepForwardIcon data-icon="inline-start" aria-hidden />
          Move to {next.slot.phase.name}
        </Button>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="disposition">
        <h3 id="disposition" className="text-sm font-semibold">
          Take out of the line
        </h3>
        {out ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{dispositionLabel(crm, lead.dispositionReason)}</Badge>
            {canUpdate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  dispatch(
                    leadDispositioned({ leadId: lead.id, disposition: null, byUserId: scope.people.actorId }),
                  )
                  notify.success('Lead reopened', `${lead.contactName} is back in the line.`)
                }}
              >
                <RotateCcwIcon data-icon="inline-start" aria-hidden />
                Reopen
              </Button>
            )}
          </div>
        ) : (
          canUpdate && (
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                label="Reason"
                value={reason}
                onValueChange={setReason}
                allLabel="Choose a reason"
                options={DISPOSITIONS[crm].map((d) => ({ value: d.id, label: d.label }))}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={reason === ALL}
                onClick={() => {
                  dispatch(
                    leadDispositioned({
                      leadId: lead.id,
                      disposition: reason,
                      byUserId: scope.people.actorId,
                    }),
                  )
                  notify.success('Lead updated', `${lead.contactName}: ${dispositionLabel(crm, reason)}.`)
                  setReason(ALL)
                }}
              >
                <FlagOffIcon data-icon="inline-start" aria-hidden />
                Apply
              </Button>
            </div>
          )
        )}
      </section>
    </div>
  )
}
