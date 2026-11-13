'use client'

import { useCallback, useMemo } from 'react'
import { dateOf } from '@/features/team-admin/attendance/attendance-model'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import type {
  CommissionLike,
  LeadDeal,
  PerfActivity,
  PerfLead,
} from '@/features/team-admin/reports/report-model'
import { fullName } from '@/features/team-admin/people/people-data'
import { commissionRecords } from '@/mocks/modules/financial-governance'
import { leadActivities } from '@/mocks/modules/lead-management'
import { mortgageLoans } from '@/mocks/modules/mortgage-crm'
import { transactions } from '@/mocks/modules/offers-transactions'
import { pipelineStages } from '@/mocks/modules/pipeline-workflow'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { selectPipelines } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { selectReportsState, type ProductionGoal } from '@/redux/team-admin/reports-slice'

/** The signed-in organization's leads, deals, activity, goals and commissions, for the reports. */
export interface TenantReports {
  leads: TenantLeads
  perfLeads: PerfLead[]
  activities: PerfActivity[]
  deals: ReadonlyMap<string, LeadDeal>
  /** The chance to close, in percent, of a stage. */
  probability: (stageId: string) => number
  /** The stages of the organization's pipelines, to forecast over. */
  stages: Array<{ id: string; name: string; pipelineName: string }>
  goals: ProductionGoal[]
  commissions: CommissionLike[]
  today: string
  now: number
  nameOf: (userId: string | null | undefined) => string
  teamName: (teamId: string | null | undefined) => string
}

/** The reports data of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantReports(): TenantReports | null {
  const leads = useTenantLeads()
  const state = useAppSelector(selectReportsState)
  const crm = leads?.people.crm ?? 'mortgage'
  const tenantId = leads?.people.tenantId ?? ''
  const builder = useAppSelector((s) => selectPipelines(s, crm))
  const now = communicationNow()
  const minute = Math.floor(now / 60_000)
  const people = leads?.people ?? null

  const nameOf = useCallback(
    (userId: string | null | undefined) => {
      const user = people?.users.find((u) => u.id === userId)
      return user ? fullName(user) : userId ? 'Former member' : 'Nobody'
    },
    [people],
  )
  const teamName = useCallback(
    (teamId: string | null | undefined) => people?.teams.find((t) => t.id === teamId)?.name ?? 'No team',
    [people],
  )

  const deals = useMemo(() => {
    const map = new Map<string, LeadDeal>()
    if (crm === 'mortgage') {
      for (const l of mortgageLoans) {
        if (l.tenantId !== tenantId || !l.leadId) continue
        const closed = l.status === 'CLOSED'
        const deal: LeadDeal = {
          closed,
          stopped: l.status === 'WITHDRAWN' || l.status === 'DENIED',
          closedAt: closed ? (l.closedAt ?? null) : null,
        }
        if (!map.has(l.leadId) || closed) map.set(l.leadId, deal)
      }
    } else {
      for (const t of transactions) {
        if (t.tenantId !== tenantId || !t.leadId) continue
        const closed = t.status === 'CLOSED'
        const deal: LeadDeal = {
          closed,
          stopped: false,
          closedAt: closed ? (t.actualClosingDate ?? null) : null,
        }
        if (!map.has(t.leadId) || closed) map.set(t.leadId, deal)
      }
    }
    return map
  }, [crm, tenantId])

  const chance = useMemo(() => {
    const map = new Map<string, number>(pipelineStages.map((s) => [s.id, s.probabilityPercent]))
    for (const p of builder) for (const s of p.stages) map.set(s.id, s.probabilityPercent)
    return map
  }, [builder])

  return useMemo(() => {
    if (!leads) return null
    const own = builder.filter((p) => p.tenantId === tenantId)
    return {
      leads,
      perfLeads: leads.allLeads,
      activities: leadActivities.filter((a) => a.tenantId === tenantId),
      deals,
      probability: (stageId: string) => chance.get(stageId) ?? 0,
      stages: own.flatMap((p) => p.stages.map((s) => ({ id: s.id, name: s.name, pipelineName: p.name }))),
      goals: state.goals.filter((g) => g.tenantId === tenantId),
      commissions: commissionRecords.filter((c) => c.tenantId === tenantId),
      today: dateOf(now),
      now,
      nameOf,
      teamName,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the page time is read at the minute it was rebuilt
  }, [leads, builder, tenantId, deals, chance, state.goals, nameOf, teamName, minute])
}
