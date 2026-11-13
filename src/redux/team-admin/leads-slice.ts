import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  buildAssignments,
  buildCollaborators,
  buildConnections,
  buildDuplicates,
  buildEvents,
  buildFlags,
  buildLeads,
  buildRules,
  buildSources,
  buildTagAssignments,
  buildTags,
  nextId,
  nowIso,
} from '@/features/team-admin/leads-crm/leads-data'
import { integrations } from '@/mocks/modules/integrations'
import { attestKey, checkMove, type LeadFacts } from '@/features/team-admin/workflow/evaluate'
import { DISPOSITIONS } from '@/features/team-admin/workflow/phases'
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
  SourceSwitch,
  TagAssignment,
} from '@/features/team-admin/leads-crm/types'

export interface LeadsState {
  leads: LeadRecord[]
  tags: LeadTag[]
  tagAssignments: TagAssignment[]
  collaborators: Collaborator[]
  duplicates: DuplicateMatch[]
  flags: QualityFlag[]
  rules: RoutingRule[]
  sources: LeadSource[]
  /** Sources an organization has switched off. */
  switchedOff: SourceSwitch[]
  events: LeadEvent[]
  assignments: AssignmentRecord[]
  connections: Connection[]
  /** Criteria a person confirmed, which the records cannot show. */
  confirmations: Confirmation[]
}

/** The sample leads and what hangs off them, for every organization. Changes live in this store only. */
export const makeInitialLeadsState = (): LeadsState => ({
  leads: buildLeads(),
  tags: buildTags(),
  tagAssignments: buildTagAssignments(),
  collaborators: buildCollaborators(),
  duplicates: buildDuplicates(),
  flags: buildFlags(),
  rules: buildRules(),
  sources: buildSources(),
  switchedOff: [],
  events: buildEvents(),
  assignments: buildAssignments(),
  connections: buildConnections(),
  confirmations: [],
})

/** The keys of the confirmed criteria, for `checkMove` and `evaluatePhase`. */
export const confirmedKeys = (confirmations: readonly Confirmation[]): Set<string> =>
  new Set(confirmations.map((c) => attestKey(c.leadId, c.criterionId)))

const logEvent = (
  state: LeadsState,
  lead: LeadRecord,
  type: string,
  summary: string,
  actorUserId: string | null,
) => {
  state.events.push({
    id: nextId('lead_activity', state.events),
    leadId: lead.id,
    tenantId: lead.tenantId,
    type,
    summary,
    actorUserId,
    occurredAt: nowIso(),
  })
}

export const leadsSlice = createSlice({
  name: 'teamAdminLeads',
  initialState: makeInitialLeadsState,
  reducers: {
    /** Gives leads a new owner. The old owner stays out; the new one becomes the primary agent. */
    leadsAssigned: (
      state,
      action: PayloadAction<{ leadIds: string[]; toUserId: string; toName: string; byUserId: string }>,
    ) => {
      const { leadIds, toUserId, toName, byUserId } = action.payload
      for (const lead of state.leads) {
        if (!leadIds.includes(lead.id) || lead.primaryAgentUserId === toUserId) continue
        const from = lead.primaryAgentUserId
        lead.primaryAgentUserId = toUserId
        lead.updatedAt = nowIso()
        state.collaborators = state.collaborators.filter(
          (c) => !(c.leadId === lead.id && (c.role === 'PRIMARY' || c.userId === toUserId)),
        )
        state.collaborators.push({ leadId: lead.id, userId: toUserId, role: 'PRIMARY' })
        state.assignments.push({
          id: nextId('lead_assignment', state.assignments),
          leadId: lead.id,
          tenantId: lead.tenantId,
          fromUserId: from,
          toUserId,
          method: 'MANUAL',
          routingRuleId: null,
          assignedAt: nowIso(),
        })
        logEvent(state, lead, 'ASSIGNMENT', `Assigned to ${toName}`, byUserId)
      }
    },
    /** Moves leads to a stage of their pipeline. Reaching a won stage converts a lead; a lead taken back to an open stage is open again. */
    leadsStageMoved: (
      state,
      action: PayloadAction<{
        leadIds: string[]
        stageId: string
        stageName: string
        category: string
        byUserId: string
        /** What is true of each lead's records, when the screen worked it out; the sample's are read for a lead it leaves out. */
        facts?: Record<string, LeadFacts>
      }>,
    ) => {
      const { leadIds, stageId, stageName, category, byUserId, facts } = action.payload
      const confirmed = confirmedKeys(state.confirmations)
      for (const lead of state.leads) {
        if (!leadIds.includes(lead.id) || lead.stageId === stageId) continue
        // A lead moves forward only when the exit criteria of the phases it passes are met.
        if (!checkMove({ lead, targetStageId: stageId, confirmed, facts: facts?.[lead.id] }).allowed) continue
        lead.stageId = stageId
        lead.daysInStage = 0
        lead.isStuck = false
        lead.stageEnteredAt = nowIso()
        lead.updatedAt = nowIso()
        if (category === 'WON') lead.status = 'CONVERTED'
        else if (category === 'OPEN' && (lead.status === 'CONVERTED' || lead.status === 'DEAD'))
          lead.status = 'CONTACTED'
        logEvent(state, lead, 'STAGE_CHANGE', `Moved to ${stageName}`, byUserId)
      }
    },
    /** A person says a criterion of a phase is met (or takes that back). */
    criterionConfirmed: (
      state,
      action: PayloadAction<{ leadId: string; criterionId: string; confirmed: boolean; byUserId: string }>,
    ) => {
      const { leadId, criterionId, confirmed, byUserId } = action.payload
      state.confirmations = state.confirmations.filter(
        (c) => !(c.leadId === leadId && c.criterionId === criterionId),
      )
      if (confirmed) state.confirmations.push({ leadId, criterionId, byUserId, at: nowIso() })
    },
    /**
     * Takes a lead out of the line with a reason (no response, not interested, and so on), or puts it back. A lost reason
     * makes the lead dead; nurture keeps it for long-term follow-up; `null` reopens it.
     */
    leadDispositioned: (
      state,
      action: PayloadAction<{ leadId: string; disposition: string | null; byUserId: string }>,
    ) => {
      const lead = state.leads.find((l) => l.id === action.payload.leadId)
      if (!lead) return
      if (action.payload.disposition === null) {
        lead.dispositionReason = null
        lead.status = 'CONTACTED'
        lead.temperature = lead.temperature === 'DEAD' ? 'COLD' : lead.temperature
        lead.updatedAt = nowIso()
        logEvent(state, lead, 'NOTE', 'Lead reopened', action.payload.byUserId)
        return
      }
      const crm = lead.vertical === 'MORTGAGE' ? 'MORTGAGE' : 'REALTOR'
      const found = DISPOSITIONS[crm].find((d) => d.id === action.payload.disposition)
      if (!found) return
      lead.dispositionReason = found.id
      lead.status = found.status
      if (found.status === 'DEAD') lead.temperature = 'DEAD'
      lead.updatedAt = nowIso()
      logEvent(state, lead, 'NOTE', `Marked: ${found.label}`, action.payload.byUserId)
    },
    /** A person writes something on the lead's timeline: a note, or a call, email, text or meeting they had. */
    leadNoteAdded: (
      state,
      action: PayloadAction<{ leadId: string; kind: string; text: string; byUserId: string }>,
    ) => {
      const lead = state.leads.find((l) => l.id === action.payload.leadId)
      const text = action.payload.text.trim()
      if (!lead || !text) return
      logEvent(state, lead, action.payload.kind, text, action.payload.byUserId)
    },
    /** Sets when the lead is to be followed up next. */
    followUpScheduled: (state, action: PayloadAction<{ leadId: string; at: string; byUserId: string }>) => {
      const lead = state.leads.find((l) => l.id === action.payload.leadId)
      if (!lead || Number.isNaN(Date.parse(action.payload.at))) return
      lead.nextFollowUpAt = action.payload.at
      lead.updatedAt = nowIso()
      logEvent(
        state,
        lead,
        'NOTE',
        `Follow-up set for ${action.payload.at.slice(0, 16).replace('T', ' ')} UTC`,
        action.payload.byUserId,
      )
    },
    /** Records that the contact was asked for permission to be reached. */
    consentRequested: (state, action: PayloadAction<{ leadId: string; byUserId: string }>) => {
      const lead = state.leads.find((l) => l.id === action.payload.leadId)
      if (!lead) return
      logEvent(
        state,
        lead,
        'NOTE',
        'Asked the contact for permission to call, text and email',
        action.payload.byUserId,
      )
    },
    /** Adds a tag to leads, or takes it off. */
    leadsTagged: (state, action: PayloadAction<{ leadIds: string[]; tagId: string; apply: boolean }>) => {
      const { leadIds, tagId, apply } = action.payload
      if (apply) {
        for (const leadId of leadIds) {
          if (!state.tagAssignments.some((a) => a.leadId === leadId && a.tagId === tagId)) {
            state.tagAssignments.push({ leadId, tagId })
          }
        }
      } else {
        state.tagAssignments = state.tagAssignments.filter(
          (a) => !(leadIds.includes(a.leadId) && a.tagId === tagId),
        )
      }
    },
    tagCreated: (state, action: PayloadAction<LeadTag>) => {
      state.tags.push(action.payload)
    },
    leadsAdded: (state, action: PayloadAction<{ leads: LeadRecord[]; byUserId: string }>) => {
      for (const lead of action.payload.leads) {
        state.leads.unshift(lead)
        if (lead.primaryAgentUserId) {
          state.collaborators.push({ leadId: lead.id, userId: lead.primaryAgentUserId, role: 'PRIMARY' })
        }
        logEvent(state, lead, 'STAGE_CHANGE', 'Entered pipeline', action.payload.byUserId)
      }
    },
    collaboratorAdded: (
      state,
      action: PayloadAction<{ leadId: string; userId: string; byUserId: string; name: string }>,
    ) => {
      const { leadId, userId, byUserId, name } = action.payload
      const lead = state.leads.find((l) => l.id === leadId)
      if (!lead || state.collaborators.some((c) => c.leadId === leadId && c.userId === userId)) return
      state.collaborators.push({ leadId, userId, role: 'COLLABORATOR' })
      logEvent(state, lead, 'NOTE', `${name} added as a collaborator`, byUserId)
    },
    collaboratorRemoved: (state, action: PayloadAction<{ leadId: string; userId: string }>) => {
      // The primary agent owns the lead and is never removed this way; change the owner instead.
      state.collaborators = state.collaborators.filter(
        (c) =>
          !(
            c.leadId === action.payload.leadId &&
            c.userId === action.payload.userId &&
            c.role === 'COLLABORATOR'
          ),
      )
    },
    /** Merges a suspected duplicate into the lead that survives, or says it is not a duplicate. */
    duplicateResolved: (
      state,
      action: PayloadAction<{
        id: string
        resolution: 'MERGE' | 'DISMISS'
        survivingLeadId?: string
        byUserId: string
      }>,
    ) => {
      const match = state.duplicates.find((d) => d.id === action.payload.id)
      if (!match || match.status !== 'PENDING_REVIEW') return
      if (action.payload.resolution === 'DISMISS') {
        match.status = 'DISMISSED'
        return
      }
      const survivingId = action.payload.survivingLeadId ?? match.matchedLeadId
      if (survivingId !== match.leadId && survivingId !== match.matchedLeadId) return
      const mergedId = survivingId === match.leadId ? match.matchedLeadId : match.leadId
      const merged = state.leads.find((l) => l.id === mergedId)
      const survivor = state.leads.find((l) => l.id === survivingId)
      if (!merged || !survivor) return
      merged.status = 'MERGED'
      merged.mergedIntoLeadId = survivingId
      merged.updatedAt = nowIso()
      for (const assignment of state.tagAssignments.filter((a) => a.leadId === mergedId)) {
        if (!state.tagAssignments.some((a) => a.leadId === survivingId && a.tagId === assignment.tagId)) {
          state.tagAssignments.push({ leadId: survivingId, tagId: assignment.tagId })
        }
      }
      match.status = 'MERGED'
      match.survivingLeadId = survivingId
      logEvent(
        state,
        survivor,
        'NOTE',
        `Merged duplicate lead ${mergedId} into this lead`,
        action.payload.byUserId,
      )
    },
    /**
     * Deletes a lead for good, with what hangs off it: its tags, agents, suspected duplicates, flags, confirmations and
     * timeline. The screen refuses a lead that has a loan file, listing, offer or deal, so a record never loses its lead.
     */
    leadDeleted: (state, action: PayloadAction<{ leadId: string; byUserId: string }>) => {
      const { leadId } = action.payload
      if (!state.leads.some((l) => l.id === leadId)) return
      state.leads = state.leads.filter((l) => l.id !== leadId)
      state.tagAssignments = state.tagAssignments.filter((a) => a.leadId !== leadId)
      state.collaborators = state.collaborators.filter((c) => c.leadId !== leadId)
      state.duplicates = state.duplicates.filter((d) => d.leadId !== leadId && d.matchedLeadId !== leadId)
      state.flags = state.flags.filter((f) => f.leadId !== leadId)
      state.confirmations = state.confirmations.filter((c) => c.leadId !== leadId)
      state.assignments = state.assignments.filter((a) => a.leadId !== leadId)
      state.events = state.events.filter((e) => e.leadId !== leadId)
    },
    flagResolved: (state, action: PayloadAction<string>) => {
      const flag = state.flags.find((f) => f.id === action.payload)
      if (flag) flag.status = 'RESOLVED'
    },

    ruleAdded: (state, action: PayloadAction<RoutingRule>) => {
      state.rules.push(action.payload)
    },
    ruleUpdated: (
      state,
      action: PayloadAction<{
        id: string
        changes: Partial<Pick<RoutingRule, 'name' | 'method' | 'teamId' | 'memberUserIds' | 'conditions'>>
      }>,
    ) => {
      const rule = state.rules.find((r) => r.id === action.payload.id)
      if (rule) Object.assign(rule, action.payload.changes)
    },
    ruleToggled: (state, action: PayloadAction<string>) => {
      const rule = state.rules.find((r) => r.id === action.payload)
      if (rule) rule.isActive = !rule.isActive
    },
    /** Swaps a rule's priority with its neighbour in the organization's list, so it is tried earlier or later. */
    rulePriorityMoved: (state, action: PayloadAction<{ id: string; direction: 'up' | 'down' }>) => {
      const rule = state.rules.find((r) => r.id === action.payload.id)
      if (!rule) return
      const ordered = state.rules
        .filter((r) => r.tenantId === rule.tenantId)
        .sort((a, b) => a.priority - b.priority)
      const index = ordered.findIndex((r) => r.id === rule.id)
      const other = ordered[action.payload.direction === 'up' ? index - 1 : index + 1]
      if (!other) return
      const keep = rule.priority
      rule.priority = other.priority
      other.priority = keep
    },

    sourceToggled: (state, action: PayloadAction<SourceSwitch>) => {
      const { tenantId, sourceId } = action.payload
      const off = state.switchedOff.some((s) => s.tenantId === tenantId && s.sourceId === sourceId)
      state.switchedOff = off
        ? state.switchedOff.filter((s) => !(s.tenantId === tenantId && s.sourceId === sourceId))
        : [...state.switchedOff, { tenantId, sourceId }]
    },
    sourceAdded: (state, action: PayloadAction<LeadSource>) => {
      state.sources.push(action.payload)
    },
    /**
     * Connects an organization to an outside service, or connects it again. Only the last four characters of a key are
     * kept, with a reference to where the secret would be stored: the key itself is never kept. A service the platform does
     * not offer is refused.
     */
    connectionSaved: (
      state,
      action: PayloadAction<{
        tenantId: string
        integrationId: string
        accountName: string
        /** The key that was entered, or null for a service that needs none. */
        key: string | null
        byUserId: string
        at: string
      }>,
    ) => {
      const p = action.payload
      const integration = integrations.find((i) => i.id === p.integrationId && i.isAvailable)
      const accountName = p.accountName.trim()
      if (!integration || !accountName) return
      const hint = p.key && p.key.length >= 4 ? p.key.slice(-4) : null
      const credentialRef = `vault://session/${p.tenantId}/${integration.key.toLowerCase()}`
      const found = state.connections.find(
        (c) => c.tenantId === p.tenantId && c.integrationId === p.integrationId,
      )
      const values = {
        status: 'CONNECTED',
        lastError: null,
        credentialRef,
        keyHint: hint,
        connectedByUserId: p.byUserId,
        connectedAt: p.at,
      }
      if (found) {
        Object.assign(found, values, { settings: { ...found.settings, accountName } })
        return
      }
      state.connections.push({
        id: nextId('integration_config', state.connections),
        tenantId: p.tenantId,
        integrationId: p.integrationId,
        name: integration.name,
        category: integration.category,
        lastSyncAt: null,
        settings: { accountName },
        ...values,
      })
    },
    /** Disconnects a service. The connection stays on record, so it can be connected again. */
    connectionDisconnected: (state, action: PayloadAction<{ tenantId: string; integrationId: string }>) => {
      const c = state.connections.find(
        (x) => x.tenantId === action.payload.tenantId && x.integrationId === action.payload.integrationId,
      )
      if (!c) return
      c.status = 'DISCONNECTED'
      c.lastError = null
      c.keyHint = null
    },
  },
})

export const {
  leadsAssigned,
  leadsStageMoved,
  leadsTagged,
  criterionConfirmed,
  leadDispositioned,
  tagCreated,
  leadsAdded,
  collaboratorAdded,
  collaboratorRemoved,
  consentRequested,
  duplicateResolved,
  followUpScheduled,
  leadNoteAdded,
  flagResolved,
  leadDeleted,
  ruleAdded,
  ruleUpdated,
  ruleToggled,
  rulePriorityMoved,
  sourceToggled,
  sourceAdded,
  connectionSaved,
  connectionDisconnected,
} = leadsSlice.actions
export const leadsReducer = leadsSlice.reducer

type WithLeads = { teamAdminLeads: LeadsState }
export const selectLeadsState = (state: WithLeads) => state.teamAdminLeads
