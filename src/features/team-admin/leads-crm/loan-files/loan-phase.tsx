'use client'

import { useMemo } from 'react'
import type { LoanFileRow } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { evaluatePhase, leadFacts } from '@/features/team-admin/workflow/evaluate'
import { CriteriaList } from '@/features/team-admin/workflow/phase-checklist'
import { MORTGAGE_PHASES } from '@/features/team-admin/workflow/phases'

/** The phase of the Mortgage workflow the file is in and what is left to finish it. Read only: the loan team moves the file. */
export function LoanPhase({ file, scope }: { file: LoanFileRow; scope: TenantLeads }) {
  const phase = MORTGAGE_PHASES.find((p) => p.id === file.phaseId)
  const lead = scope.allLeads.find((l) => l.id === file.leadId)
  const results = useMemo(
    () =>
      phase && lead
        ? evaluatePhase(phase, lead, leadFacts(lead, undefined, scope.records), scope.confirmed)
        : [],
    [phase, lead, scope.confirmed, scope.records],
  )
  return (
    <div className="flex flex-col gap-3">
      {!phase ? (
        <p className="text-muted-foreground text-sm">
          This file is not moving forward, so it has no phase to finish.
        </p>
      ) : (
        <>
          <p className="text-sm">
            Phase {phase.number}: <span className="font-semibold">{phase.name}</span>
          </p>
          {lead ? (
            <CriteriaList label={`Exit criteria of ${phase.name}`} results={results} />
          ) : (
            <p className="text-muted-foreground text-sm">
              The lead this file came from is not in this account.
            </p>
          )}
        </>
      )}
    </div>
  )
}
