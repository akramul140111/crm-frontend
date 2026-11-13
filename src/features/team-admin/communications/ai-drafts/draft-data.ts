import {
  channelStates,
  type ChannelState,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { checkDraft, type GuardrailFlag } from '@/features/team-admin/communications/ai-drafts/guardrails'
import { fullName } from '@/features/team-admin/people/people-data'
import type { TeamUser } from '@/features/team-admin/people/types'
import {
  aiExecutionLogs,
  aiGuardrailEvents,
  aiModels,
  type AiExecutionLog,
  type AiGuardrailEvent,
} from '@/mocks/modules/ai-features'
import { complianceChecks, type ComplianceCheck } from '@/mocks/modules/compliance'
import { contacts } from '@/mocks/modules/lead-management'
import { tenantSettings } from '@/mocks/modules/tenant-management'
import type { DraftChannel, DraftRecord } from '@/redux/team-admin/ai-drafts-slice'

export const CHANNEL_LABEL: Record<DraftChannel, string> = {
  SMS: 'Text message',
  EMAIL: 'Email',
  VOICEMAIL_SCRIPT: 'Voicemail script',
}

/** The channel of contact a draft is for: a voicemail script is spoken on a call. */
export const CONTACT_CHANNEL: Record<DraftChannel, 'SMS' | 'EMAIL' | 'CALL'> = {
  SMS: 'SMS',
  EMAIL: 'EMAIL',
  VOICEMAIL_SCRIPT: 'CALL',
}

/** An AI draft with everything the reviewer needs beside it. */
export interface DraftRow {
  draft: DraftRecord
  contactName: string
  lead: LeadRecord
  /** The agent the draft is written for. */
  agentName: string
  reviewerName: string | null
  execution: AiExecutionLog | null
  modelName: string | null
  guardrailEvents: AiGuardrailEvent[]
  complianceChecks: ComplianceCheck[]
  /** Whether the contact may be reached on the draft's channel right now. */
  permission: ChannelState
  /** What the checks find in the text as it is now (not what the sample data recorded). */
  flags: GuardrailFlag[]
}

/**
 * The drafts of one organization in one CRM: a draft belongs to the CRM of its lead. Each carries its contact, the agent it
 * is for, the AI run that wrote it, the guardrail and compliance records about it, and the contact's permission.
 */
export function buildDraftRows(
  drafts: readonly DraftRecord[],
  tenantId: string,
  leads: readonly LeadRecord[],
  users: readonly TeamUser[],
): DraftRow[] {
  const leadOf = new Map(leads.map((l) => [l.id, l]))
  const nameOf = (id: string | null) => {
    const user = users.find((u) => u.id === id)
    return user ? fullName(user) : id === null ? null : 'Former member'
  }
  const rows: DraftRow[] = []
  for (const draft of drafts) {
    const lead = leadOf.get(draft.leadId)
    if (draft.tenantId !== tenantId || !lead) continue
    const execution = aiExecutionLogs.find((l) => l.id === draft.aiExecutionLogId) ?? null
    const model = aiModels.find((m) => m.id === execution?.modelId)
    rows.push({
      draft,
      contactName: contacts.find((c) => c.id === draft.contactId)?.fullName ?? lead.contactName,
      lead,
      agentName: nameOf(draft.draftedForUserId) ?? 'Not set',
      reviewerName: nameOf(draft.reviewedByUserId),
      execution,
      modelName: model ? `${model.name} ${model.version}` : null,
      guardrailEvents: aiGuardrailEvents.filter(
        (e) => e.entityType === 'AI_DRAFT' && e.entityId === draft.id,
      ),
      complianceChecks: complianceChecks.filter(
        (c) => c.entityType === 'AI_DRAFT' && c.entityId === draft.id,
      ),
      permission: channelStates(lead)[CONTACT_CHANNEL[draft.channel]],
      flags: checkDraft(draft.body),
    })
  }
  return rows
}

/** The organization's rules for AI drafts: whether drafting is on, and which kinds need a person's review. */
export function draftPolicy(
  tenantId: string,
  /** The organization's current switches, when the page has them; else the sample's. */
  prefs?: {
    aiToggles: { drafting: boolean; nurtureBot: boolean }
    hitlRequired: { smsDrafts: boolean; emailDrafts: boolean; voicemailScripts: boolean }
  },
) {
  const s = prefs ?? tenantSettings.find((t) => t.tenantId === tenantId)
  return {
    drafting: s?.aiToggles.drafting ?? false,
    nurtureBot: s?.aiToggles.nurtureBot ?? false,
    review: {
      SMS: s?.hitlRequired.smsDrafts ?? true,
      EMAIL: s?.hitlRequired.emailDrafts ?? true,
      VOICEMAIL_SCRIPT: s?.hitlRequired.voicemailScripts ?? true,
    } satisfies Record<DraftChannel, boolean>,
  }
}
