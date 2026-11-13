'use client'

import { useState } from 'react'
import { notify } from '@/components/admin/notify'
import { moveLeadsToStage } from '@/features/team-admin/leads-crm/leads/move-leads'
import { PhaseGateDialog } from '@/features/team-admin/leads-crm/leads/phase-gate-dialog'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useAppDispatch } from '@/redux/hooks'

/**
 * Moves one lead to a stage the way the workflow allows. When the lead may go, it goes and a message says so. When its
 * phase is not finished, nothing moves and `gateDialog` shows what is missing: render it once on the page.
 */
export function useLeadMove(scope: TenantLeads) {
  const dispatch = useAppDispatch()
  const [gate, setGate] = useState<{ leadId: string; stageId: string } | null>(null)

  const moveLead = (lead: LeadRecord, stageId: string) => {
    const { moved, blocked, stageName } = moveLeadsToStage(dispatch, scope, [lead], stageId)
    if (blocked.length > 0) setGate({ leadId: lead.id, stageId })
    else if (moved.length > 0) notify.success('Stage changed', `${lead.contactName} moved to ${stageName}.`)
  }

  const gateDialog = (
    <PhaseGateDialog
      scope={scope}
      request={gate}
      onClose={() => setGate(null)}
      onMove={(leadId, stageId) => {
        const lead = scope.leads.find((l) => l.id === leadId)
        if (lead) moveLead(lead, stageId)
      }}
    />
  )
  return {
    moveLead,
    openGate: (lead: LeadRecord, stageId: string) => setGate({ leadId: lead.id, stageId }),
    gateDialog,
  }
}
