'use client'

import { useMemo } from 'react'
import { VERTICAL } from '@/features/team-admin/leads-crm/leads-data'
import type { RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import { makeStageLookup, type StageLookup } from '@/features/team-admin/leads-crm/stage-lookup'
import type {
  AssignmentRecord,
  Collaborator,
  Confirmation,
  Connection,
  DuplicateMatch,
  LeadEvent,
  LeadRecord,
  LeadSource,
  LeadTag,
  QualityFlag,
  RoutingRule,
  TagAssignment,
} from '@/features/team-admin/leads-crm/types'
import { useTenantPeople, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppSelector } from '@/redux/hooks'
import { selectPipelines } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { confirmedKeys, selectLeadsState } from '@/redux/team-admin/leads-slice'

/** The signed-in organization's leads and what hangs off them, for the CRM it is in, with who is looking. */
export interface TenantLeads {
  people: TenantPeople
  /** The leads of this CRM, merged duplicates left out. */
  leads: LeadRecord[]
  /** Every lead of this CRM, merged duplicates included. */
  allLeads: LeadRecord[]
  /** The name of any lead of the organization, in either CRM: a duplicate can pair a buyer lead with a borrower lead. */
  nameOfLead: (leadId: string) => string
  /** Tags every organization has, and this organization's own. */
  tags: LeadTag[]
  tagAssignments: TagAssignment[]
  collaborators: Collaborator[]
  duplicates: DuplicateMatch[]
  flags: QualityFlag[]
  /** Rules of this CRM's teams, and the ones that are not tied to a team. In priority order. */
  rules: RoutingRule[]
  /** Sources that serve this CRM, and the ones this organization added. */
  sources: LeadSource[]
  /** Ids of the sources this organization has switched off. */
  switchedOff: ReadonlySet<string>
  events: LeadEvent[]
  assignments: AssignmentRecord[]
  connections: Connection[]
  /** Criteria of the phases that people confirmed for these leads. */
  confirmations: Confirmation[]
  /** The same, as keys for the exit checks. */
  confirmed: ReadonlySet<string>
  /** The names and stages of the pipelines as they are now. */
  stages: StageLookup
  /** The loan files, listings, offers and deals: the sample, plus what was made from a lead in this tab. */
  records: RecordsData
}

/** The leads of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantLeads(): TenantLeads | null {
  const people = useTenantPeople()
  const state = useAppSelector(selectLeadsState)
  const pipelines = useAppSelector((s) => selectPipelines(s, people?.crm ?? 'mortgage'))
  const records = useRecordsData()

  return useMemo(() => {
    if (!people) return null
    const { tenantId, crm } = people
    const vertical = VERTICAL[crm]
    const mine = state.leads.filter((l) => l.tenantId === tenantId && l.vertical === vertical)
    const leadIds = new Set(mine.map((l) => l.id))
    const teamCrm = new Map(people.teams.map((t) => [t.id, t.crm]))
    return {
      people,
      leads: mine.filter((l) => l.status !== 'MERGED'),
      allLeads: mine,
      nameOfLead: (leadId: string) =>
        state.leads.find((l) => l.id === leadId && l.tenantId === tenantId)?.contactName ?? leadId,
      tags: state.tags.filter((t) => t.tenantId === null || t.tenantId === tenantId),
      tagAssignments: state.tagAssignments.filter((a) => leadIds.has(a.leadId)),
      collaborators: state.collaborators.filter((c) => leadIds.has(c.leadId)),
      // A pair belongs to this CRM if either lead does: a buyer lead and a borrower lead can be the same customer.
      duplicates: state.duplicates.filter(
        (d) => d.tenantId === tenantId && (leadIds.has(d.leadId) || leadIds.has(d.matchedLeadId)),
      ),
      flags: state.flags.filter((f) => f.tenantId === tenantId && leadIds.has(f.leadId)),
      rules: state.rules
        .filter((r) => r.tenantId === tenantId && (r.teamId === null || teamCrm.get(r.teamId) === crm))
        .sort((a, b) => a.priority - b.priority),
      sources: state.sources.filter(
        (s) => (s.tenantId === null || s.tenantId === tenantId) && s.verticals.includes(vertical),
      ),
      switchedOff: new Set(state.switchedOff.filter((s) => s.tenantId === tenantId).map((s) => s.sourceId)),
      events: state.events.filter((e) => e.tenantId === tenantId && leadIds.has(e.leadId)),
      assignments: state.assignments.filter((a) => a.tenantId === tenantId && leadIds.has(a.leadId)),
      connections: state.connections.filter((c) => c.tenantId === tenantId),
      confirmations: state.confirmations.filter((c) => leadIds.has(c.leadId)),
      confirmed: confirmedKeys(state.confirmations.filter((c) => leadIds.has(c.leadId))),
      stages: makeStageLookup(pipelines),
      records,
    }
  }, [people, state, pipelines, records])
}
