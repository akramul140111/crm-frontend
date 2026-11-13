import { createSlice, current, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmCommunicationData } from '@/mocks/communication/by-crm'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type {
  ActivityEvent,
  ActivityKind,
  BlockReason,
  CallDisposition,
  Campaign,
  CampaignStatus,
  CommunicationSettings,
  ConsentChannel,
  ConsentSource,
  ConsentStatus,
  Conversation,
  ConversationStatus,
  CrmCommunicationData,
  DeliveryLog,
  DncListType,
  FollowUp,
  Message,
  MessageChannel,
  Playbook,
  PlaybookStatus,
  Sequence,
  SequenceStatus,
  Template,
  TemplateStatus,
} from '@/mocks/communication/types'
import { blockReasonFor } from '@/redux/communication/rules'

/**
 * Sample data of the Communication & Conversations pages, kept per CRM. Every action names the CRM, so a change can only
 * reach that CRM's conversations, calls, templates, sequences, campaigns, follow-ups and consent: a record id of the
 * other CRM is not found and the action does nothing. Texts, emails and calls made here are simulated and marked as
 * such; they are checked against the contact's consent first, and a message that fails the check is recorded as
 * blocked, never as sent. Everything is in memory for the tab: no SMS, email or call provider is involved.
 */
export interface CommunicationState {
  byCrm: Record<CrmModule, CrmCommunicationData>
}

export const makeInitialCommunicationState = (): CommunicationState => ({
  byCrm: {
    mortgage: initialCrmCommunicationData('mortgage'),
    realtor: initialCrmCommunicationData('realtor'),
  },
})

const PREFIX: Record<CrmModule, string> = { mortgage: 'mtg', realtor: 'rlt' }

/** The next free id for a list: the CRM prefix, a kind, and a number that no record has used. */
function nextId(crm: CrmModule, kind: string, list: readonly { id: string }[]): string {
  let n = list.length + 1
  while (list.some((r) => r.id === `${PREFIX[crm]}_${kind}_${n}`)) n += 1
  return `${PREFIX[crm]}_${kind}_${n}`
}

interface Stamp {
  at: string
  byUserId: string
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const nowOf = (at: string) => Date.parse(at)

function addActivity(
  data: CrmCommunicationData,
  crm: CrmModule,
  contactId: string,
  kind: ActivityKind,
  at: string,
  byUserId: string | null,
  text: string,
  ref: ActivityEvent['ref'],
) {
  data.activity.push({ id: nextId(crm, 'ac', data.activity), crm, contactId, kind, at, byUserId, text, ref })
}

const hasContact = (data: CrmCommunicationData, contactId: string) =>
  data.contacts.some((c) => c.id === contactId)

/** The next free id for a new record of a kind (`tpl`, `seq`, `cmp`, `fu`), unique among the list. */
export const nextRecordId = (crm: CrmModule, kind: string, list: readonly { id: string }[]) =>
  nextId(crm, kind, list)

/** The id the next new conversation of a channel will get. */
export const nextConversationId = (
  crm: CrmModule,
  channel: MessageChannel,
  list: readonly { id: string }[],
) => nextId(crm, channel === 'SMS' ? 'sms' : 'em', list)

/** The templates used by a sequence, campaign or playbook step, so one in use is not deleted by mistake. */
export function templateUsers(data: CrmCommunicationData, templateId: string): string[] {
  return [
    ...data.sequences
      .filter((s) => s.steps.some((x) => x.templateId === templateId))
      .map((s) => `Sequence: ${s.name}`),
    ...data.campaigns
      .filter((c) => c.steps.some((x) => x.templateId === templateId))
      .map((c) => `Campaign: ${c.name}`),
    ...data.playbooks
      .filter((p) => p.steps.some((x) => x.templateId === templateId))
      .map((p) => `Schedule: ${p.name}`),
  ]
}

/** Whether an active sequence or campaign sends this template right now. */
export const isLive = (data: CrmCommunicationData, templateId: string) =>
  data.sequences.some((s) => s.status === 'ACTIVE' && s.steps.some((x) => x.templateId === templateId)) ||
  data.campaigns.some((c) => c.status === 'ACTIVE' && c.steps.some((x) => x.templateId === templateId))

/** Why a sequence or campaign cannot go live, or null. It needs at least one step, and every template it uses must be active. */
export function activationProblem(
  data: CrmCommunicationData,
  steps: readonly { templateId: string | null; channel?: string }[],
): string | null {
  if (steps.length === 0) return 'Add at least one step before activating.'
  for (const s of steps) {
    if (s.channel === 'CALL') continue
    if (s.templateId === null) return 'Every message step needs a template.'
    const template = data.templates.find((t) => t.id === s.templateId)
    if (!template) return 'A step uses a template that does not exist in this CRM.'
    if (template.status !== 'ACTIVE') return `The template "${template.name}" is not active.`
  }
  return null
}

const stepsUseKnownTemplates = (
  data: CrmCommunicationData,
  steps: readonly { templateId: string | null }[],
) => steps.every((s) => s.templateId === null || data.templates.some((t) => t.id === s.templateId))

export type ConsentRecordInput = {
  contactId: string
  channel: ConsentChannel
  status: Extract<ConsentStatus, 'GRANTED' | 'REVOKED'>
  source: ConsentSource
  note: string
  /** Only for a grant: when it ends. */
  validUntil: string | null
}

export const communicationSlice = createSlice({
  name: 'communication',
  initialState: makeInitialCommunicationState,
  reducers: {
    // ---- conversations -------------------------------------------------------------------------------------
    conversationReadChanged: (state, a: PayloadAction<{ crm: CrmModule; id: string; unread: boolean }>) => {
      const c = state.byCrm[a.payload.crm].conversations.find((x) => x.id === a.payload.id)
      if (c) c.unread = a.payload.unread
    },
    /** Stars a conversation, or takes the star off. */
    conversationStarToggled: (state, a: PayloadAction<{ crm: CrmModule; id: string }>) => {
      const c = state.byCrm[a.payload.crm].conversations.find((x) => x.id === a.payload.id)
      if (c) c.starred = !c.starred
    },
    conversationAssigned: (
      state,
      a: PayloadAction<
        {
          crm: CrmModule
          id: string
          assigneeUserId: string | null
          fromName: string
          toName: string
        } & Stamp
      >,
    ) => {
      const { crm, id, assigneeUserId, fromName, toName, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const c = data.conversations.find((x) => x.id === id)
      if (!c || c.assigneeUserId === assigneeUserId) return
      const previous = c.assigneeUserId
      c.assigneeUserId = assigneeUserId
      addActivity(
        data,
        crm,
        c.contactId,
        'ASSIGNMENT',
        at,
        byUserId,
        assigneeUserId === null
          ? `Unassigned from ${fromName}.`
          : previous === null
            ? `Assigned to ${toName}.`
            : `Reassigned from ${fromName} to ${toName}.`,
        { type: 'conversation', id },
      )
    },
    conversationStatusChanged: (
      state,
      a: PayloadAction<{ crm: CrmModule; id: string; status: ConversationStatus } & Stamp>,
    ) => {
      const { crm, id, status, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const c = data.conversations.find((x) => x.id === id)
      if (!c || c.status === status) return
      const reopened = c.status === 'RESOLVED' || c.status === 'ARCHIVED'
      c.status = status
      if (status === 'RESOLVED' || status === 'ARCHIVED') c.unread = false
      const text =
        status === 'RESOLVED'
          ? 'Conversation resolved.'
          : status === 'ARCHIVED'
            ? 'Conversation archived.'
            : reopened
              ? 'Conversation reopened.'
              : status === 'PENDING'
                ? 'Conversation marked as waiting for the contact.'
                : 'Conversation set to open.'
      addActivity(data, crm, c.contactId, 'STATUS_CHANGE', at, byUserId, text, { type: 'conversation', id })
    },
    noteAdded: (
      state,
      a: PayloadAction<{ crm: CrmModule; conversationId: string; body: string } & Stamp>,
    ) => {
      const { crm, conversationId, body, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const c = data.conversations.find((x) => x.id === conversationId)
      const text = body.trim()
      if (!c || !text) return
      c.notes.push({ id: `${conversationId}_n${c.notes.length + 1}`, authorUserId: byUserId, body: text, at })
      addActivity(data, crm, c.contactId, 'NOTE', at, byUserId, `Internal note: ${text}`, {
        type: 'conversation',
        id: conversationId,
      })
    },
    /** A reply written in the inbox. It is checked against the contact's consent; nothing is sent. */
    replySent: (
      state,
      a: PayloadAction<
        { crm: CrmModule; conversationId: string; body: string; subject: string | null } & Stamp
      >,
    ) => {
      const { crm, conversationId, body, subject, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const c = data.conversations.find((x) => x.id === conversationId)
      const text = body.trim()
      if (!c || c.channel === 'CALL' || !text) return
      recordOutbound(data, crm, c, text, c.channel === 'EMAIL' ? (subject ?? c.subject) : null, at, byUserId)
    },
    /** A new text or email thread to a contact of this CRM. */
    conversationStarted: (
      state,
      a: PayloadAction<
        {
          crm: CrmModule
          /** From `nextConversationId`, so the page knows which conversation to open. */
          id: string
          contactId: string
          channel: MessageChannel
          subject: string | null
          body: string
          assigneeUserId: string
        } & Stamp
      >,
    ) => {
      const { crm, id, contactId, channel, subject, body, assigneeUserId, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const text = body.trim()
      if (!hasContact(data, contactId) || !text || data.conversations.some((c) => c.id === id)) return
      const conversation: Conversation = {
        id,
        crm,
        channel,
        contactId,
        subject: channel === 'EMAIL' ? subject?.trim() || 'No subject' : null,
        assigneeUserId,
        status: 'OPEN',
        unread: false,
        inboxId: null,
        notes: [],
      }
      data.conversations.push(conversation)
      recordOutbound(data, crm, conversation, text, conversation.subject, at, byUserId)
    },

    // ---- calls ---------------------------------------------------------------------------------------------
    /** A practice call ended (or was stopped before it began). The consent check is repeated here. */
    callPlaced: (
      state,
      a: PayloadAction<
        {
          crm: CrmModule
          contactId: string
          disposition: Extract<CallDisposition, 'CONNECTED' | 'VOICEMAIL' | 'NO_ANSWER'>
          durationSeconds: number
          summary: string | null
        } & Stamp
      >,
    ) => {
      const { crm, contactId, disposition, durationSeconds, summary, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      if (!hasContact(data, contactId)) return
      const block = blockReasonFor(data, contactId, 'CALL', nowOf(at))
      const placed = block === null
      data.calls.unshift({
        id: nextId(crm, 'call', data.calls),
        crm,
        contactId,
        direction: 'OUTBOUND',
        assigneeUserId: byUserId,
        disposition: placed ? disposition : 'NOT_PLACED',
        startedAt: at,
        durationSeconds: placed && disposition === 'CONNECTED' ? Math.max(0, Math.round(durationSeconds)) : 0,
        recording: null,
        summary: placed ? summary : `Call stopped: ${BLOCK_REASON_LABEL[block].toLowerCase()}.`,
        blockReason: block,
        simulated: true,
      })
    },
    callNoteSaved: (state, a: PayloadAction<{ crm: CrmModule; id: string; summary: string }>) => {
      const call = state.byCrm[a.payload.crm].calls.find((x) => x.id === a.payload.id)
      if (call) call.summary = a.payload.summary.trim() || null
    },

    // ---- templates -----------------------------------------------------------------------------------------
    templateSaved: (state, a: PayloadAction<{ crm: CrmModule; template: Template }>) => {
      const { crm, template } = a.payload
      const data = state.byCrm[crm]
      if (template.crm !== crm) return
      const clash = data.templates.some(
        (t) => t.id !== template.id && t.channel === template.channel && sameText(t.name, template.name),
      )
      if (clash) return
      const index = data.templates.findIndex((t) => t.id === template.id)
      if (index >= 0) {
        const existing = data.templates[index]
        // A template that sequences or campaigns send keeps its channel and stays active while they are live.
        if (existing.channel !== template.channel && templateUsers(data, existing.id).length > 0) return
        if (template.status !== 'ACTIVE' && isLive(data, existing.id)) return
        data.templates[index] = template
      } else data.templates.push(template)
    },
    templateDuplicated: (state, a: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const source = data.templates.find((t) => t.id === id)
      if (!source) return
      let name = `Copy of ${source.name}`
      for (
        let n = 2;
        data.templates.some((t) => t.channel === source.channel && sameText(t.name, name));
        n += 1
      )
        name = `Copy of ${source.name} (${n})`
      data.templates.push({
        ...source,
        id: nextId(crm, 'tpl', data.templates),
        name,
        status: 'DRAFT',
        approvedForAiUse: false,
        updatedAt: at,
        updatedByUserId: byUserId,
      })
    },
    templateStatusChanged: (
      state,
      a: PayloadAction<{ crm: CrmModule; id: string; status: TemplateStatus } & Stamp>,
    ) => {
      const { crm, id, status, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const t = data.templates.find((x) => x.id === id)
      if (!t) return
      // A template that live sequences or campaigns send cannot be switched off from under them.
      if (status !== 'ACTIVE' && isLive(data, id)) return
      Object.assign(t, { status, updatedAt: at, updatedByUserId: byUserId })
    },
    templateDeleted: (state, a: PayloadAction<{ crm: CrmModule; id: string }>) => {
      const data = state.byCrm[a.payload.crm]
      if (templateUsers(data, a.payload.id).length > 0) return
      data.templates = data.templates.filter((t) => t.id !== a.payload.id)
    },

    // ---- sequences -----------------------------------------------------------------------------------------
    sequenceSaved: (state, a: PayloadAction<{ crm: CrmModule; sequence: Sequence }>) => {
      const { crm, sequence } = a.payload
      const data = state.byCrm[crm]
      if (sequence.crm !== crm || !stepsUseKnownTemplates(data, sequence.steps)) return
      if (data.sequences.some((s) => s.id !== sequence.id && sameText(s.name, sequence.name))) return
      if (sequence.status === 'ACTIVE' && activationProblem(data, sequence.steps)) return
      const index = data.sequences.findIndex((s) => s.id === sequence.id)
      if (index >= 0) data.sequences[index] = sequence
      else data.sequences.push(sequence)
    },
    sequenceDuplicated: (state, a: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const source = data.sequences.find((s) => s.id === id)
      if (!source) return
      let name = `Copy of ${source.name}`
      for (let n = 2; data.sequences.some((s) => sameText(s.name, name)); n += 1)
        name = `Copy of ${source.name} (${n})`
      const newId = nextId(crm, 'seq', data.sequences)
      data.sequences.push({
        ...structuredClone(current(source)),
        id: newId,
        name,
        status: 'DRAFT',
        steps: source.steps.map((s, i) => ({ ...s, id: `${newId}_s${i + 1}` })),
        enrollments: { active: 0, completed: 0, exited: 0 },
        createdByUserId: byUserId,
        createdAt: at,
        updatedAt: at,
      })
    },
    sequenceStatusChanged: (
      state,
      a: PayloadAction<{ crm: CrmModule; id: string; status: SequenceStatus; at: string }>,
    ) => {
      const { crm, id, status, at } = a.payload
      const data = state.byCrm[crm]
      const s = data.sequences.find((x) => x.id === id)
      if (!s) return
      if (status === 'ACTIVE' && activationProblem(data, s.steps)) return
      Object.assign(s, { status, updatedAt: at })
    },

    // ---- campaigns -----------------------------------------------------------------------------------------
    campaignSaved: (state, a: PayloadAction<{ crm: CrmModule; campaign: Campaign }>) => {
      const { crm, campaign } = a.payload
      const data = state.byCrm[crm]
      if (campaign.crm !== crm || !stepsUseKnownTemplates(data, campaign.steps)) return
      if (data.campaigns.some((c) => c.id !== campaign.id && sameText(c.name, campaign.name))) return
      if (campaign.status === 'ACTIVE' && activationProblem(data, campaign.steps)) return
      const index = data.campaigns.findIndex((c) => c.id === campaign.id)
      if (index >= 0) data.campaigns[index] = campaign
      else data.campaigns.push(campaign)
    },
    campaignDuplicated: (state, a: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const source = data.campaigns.find((c) => c.id === id)
      if (!source) return
      let name = `Copy of ${source.name}`
      for (let n = 2; data.campaigns.some((c) => sameText(c.name, name)); n += 1)
        name = `Copy of ${source.name} (${n})`
      const newId = nextId(crm, 'cmp', data.campaigns)
      data.campaigns.push({
        ...structuredClone(current(source)),
        id: newId,
        name,
        status: 'DRAFT',
        steps: source.steps.map((s, i) => ({ ...s, id: `${newId}_s${i + 1}` })),
        startAt: null,
        endAt: null,
        metrics: {
          recipients: source.audienceSize,
          sent: 0,
          delivered: 0,
          opened: 0,
          clicked: 0,
          replied: 0,
          bounced: 0,
          unsubscribed: 0,
          suppressed: 0,
        },
        createdByUserId: byUserId,
        createdAt: at,
      })
    },
    campaignStatusChanged: (
      state,
      a: PayloadAction<{ crm: CrmModule; id: string; status: CampaignStatus; at: string }>,
    ) => {
      const { crm, id, status, at } = a.payload
      const data = state.byCrm[crm]
      const c = data.campaigns.find((x) => x.id === id)
      if (!c) return
      if (status === 'ACTIVE' && activationProblem(data, c.steps)) return
      c.status = status
      if (status === 'ACTIVE' && !c.startAt) c.startAt = at
      if (status === 'COMPLETED') c.endAt = at
    },

    // ---- post-closing and long-term follow-up ---------------------------------------------------------------
    playbookSaved: (state, a: PayloadAction<{ crm: CrmModule; playbook: Playbook }>) => {
      const { crm, playbook } = a.payload
      const data = state.byCrm[crm]
      if (playbook.crm !== crm || !stepsUseKnownTemplates(data, playbook.steps)) return
      const index = data.playbooks.findIndex((p) => p.id === playbook.id)
      if (index >= 0) data.playbooks[index] = playbook
    },
    playbookStatusChanged: (
      state,
      a: PayloadAction<{ crm: CrmModule; id: string; status: PlaybookStatus }>,
    ) => {
      const p = state.byCrm[a.payload.crm].playbooks.find((x) => x.id === a.payload.id)
      if (p) p.status = a.payload.status
    },
    followUpAdded: (
      state,
      a: PayloadAction<{ crm: CrmModule; followUp: Omit<FollowUp, 'id' | 'crm' | 'history'> } & Stamp>,
    ) => {
      const { crm, followUp, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      if (!hasContact(data, followUp.contactId)) return
      if (followUp.templateId && !data.templates.some((t) => t.id === followUp.templateId)) return
      const id = nextId(crm, 'fu', data.followUps)
      data.followUps.push({ ...followUp, id, crm, history: [{ at, byUserId, text: 'Added by hand.' }] })
      addActivity(
        data,
        crm,
        followUp.contactId,
        'FOLLOW_UP',
        at,
        byUserId,
        `Follow-up scheduled: ${followUp.label}.`,
        { type: 'followUp', id },
      )
    },
    followUpChanged: (
      state,
      a: PayloadAction<
        {
          crm: CrmModule
          id: string
          change:
            | { type: 'complete'; note: string }
            | { type: 'skip'; reason: string }
            | { type: 'reopen' }
            | { type: 'reschedule'; dueOn: string }
            | { type: 'reassign'; assigneeUserId: string; toName: string }
        } & Stamp
      >,
    ) => {
      const { crm, id, change, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const f = data.followUps.find((x) => x.id === id)
      if (!f) return
      let text: string
      if (change.type === 'complete') {
        if (f.status !== 'SCHEDULED') return
        f.status = 'COMPLETED'
        text = change.note.trim() ? `Completed: ${change.note.trim()}` : 'Completed.'
        f.note = change.note.trim()
      } else if (change.type === 'skip') {
        if (f.status !== 'SCHEDULED' || !change.reason.trim()) return
        f.status = 'SKIPPED'
        f.note = change.reason.trim()
        text = `Skipped: ${change.reason.trim()}`
      } else if (change.type === 'reopen') {
        if (f.status === 'SCHEDULED') return
        f.status = 'SCHEDULED'
        text = 'Reopened.'
      } else if (change.type === 'reschedule') {
        if (f.status !== 'SCHEDULED' || !/^\d{4}-\d{2}-\d{2}$/.test(change.dueOn)) return
        text = `Rescheduled from ${f.dueOn} to ${change.dueOn}.`
        f.dueOn = change.dueOn
      } else {
        if (f.assigneeUserId === change.assigneeUserId) return
        f.assigneeUserId = change.assigneeUserId
        text = `Reassigned to ${change.toName}.`
      }
      f.history.push({ at, byUserId, text })
      addActivity(data, crm, f.contactId, 'FOLLOW_UP', at, byUserId, `${f.label}: ${text}`, {
        type: 'followUp',
        id,
      })
    },

    // ---- consent -------------------------------------------------------------------------------------------
    consentRecorded: (state, a: PayloadAction<{ crm: CrmModule; input: ConsentRecordInput } & Stamp>) => {
      const { crm, input, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      if (!hasContact(data, input.contactId) || !input.note.trim()) return
      data.consentEvents.push({
        id: nextId(crm, 'cs', data.consentEvents),
        crm,
        contactId: input.contactId,
        channel: input.channel,
        status: input.status,
        at,
        source: input.source,
        byUserId,
        validUntil: input.status === 'GRANTED' ? input.validUntil : null,
        disclosureVersion: input.status === 'GRANTED' ? 'v2026.1' : null,
        note: input.note.trim(),
      })
      // Withdrawing email consent also stops marketing mail, when the settings say unsubscribes are suppressed.
      if (
        input.status === 'REVOKED' &&
        input.channel === 'EMAIL' &&
        data.settings.unsubscribe.addEmailsToSuppression &&
        !data.suppressions.some((s) => s.contactId === input.contactId && s.status === 'ACTIVE')
      ) {
        const contact = data.contacts.find((c) => c.id === input.contactId)
        if (contact?.email)
          data.suppressions.push({
            id: nextId(crm, 'sup', data.suppressions),
            crm,
            contactId: input.contactId,
            email: contact.email,
            reason: 'UNSUBSCRIBE',
            addedAt: at,
            status: 'ACTIVE',
          })
      }
    },
    consentRequestSent: (
      state,
      a: PayloadAction<
        {
          crm: CrmModule
          contactId: string
          channels: ConsentChannel[]
          sentVia: MessageChannel
          expiresAt: string
        } & Stamp
      >,
    ) => {
      const { crm, contactId, channels, sentVia, expiresAt, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      if (!hasContact(data, contactId) || channels.length === 0) return
      data.consentRequests.unshift({
        id: nextId(crm, 'cr', data.consentRequests),
        crm,
        contactId,
        channelsRequested: channels,
        sentVia,
        status: 'SENT',
        sentAt: at,
        expiresAt,
        completedAt: null,
      })
      addActivity(
        data,
        crm,
        contactId,
        'STATUS_CHANGE',
        at,
        byUserId,
        `Consent request for ${channels.join(', ')} prepared (not sent: no provider).`,
        null,
      )
    },
    /** Simulates the contact answering a request: completing it records a grant for each requested channel. */
    consentRequestResolved: (
      state,
      a: PayloadAction<
        { crm: CrmModule; id: string; outcome: 'COMPLETED' | 'EXPIRED'; validUntil: string } & Stamp
      >,
    ) => {
      const { crm, id, outcome, validUntil, at } = a.payload
      const data = state.byCrm[crm]
      const request = data.consentRequests.find((r) => r.id === id)
      if (!request || request.status !== 'SENT') return
      request.status = outcome
      if (outcome === 'EXPIRED') return
      request.completedAt = at
      for (const channel of request.channelsRequested) {
        data.consentEvents.push({
          id: nextId(crm, 'cs', data.consentEvents),
          crm,
          contactId: request.contactId,
          channel,
          status: 'GRANTED',
          at,
          source: 'CONSENT_PAGE',
          byUserId: null,
          validUntil,
          disclosureVersion: 'v2026.1',
          note: 'Simulated answer to the consent request.',
        })
      }
    },
    dncAdded: (
      state,
      a: PayloadAction<{ crm: CrmModule; contactId: string; listType: DncListType } & Stamp>,
    ) => {
      const { crm, contactId, listType, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const contact = data.contacts.find((c) => c.id === contactId)
      if (!contact || data.dncEntries.some((d) => d.contactId === contactId && d.status === 'ACTIVE')) return
      data.dncEntries.push({
        id: nextId(crm, 'dnc', data.dncEntries),
        crm,
        contactId,
        phone: contact.phone,
        listType,
        status: 'ACTIVE',
        addedAt: at,
      })
      addActivity(
        data,
        crm,
        contactId,
        'STATUS_CHANGE',
        at,
        byUserId,
        `Added to the ${listType.toLowerCase()} do-not-contact list.`,
        null,
      )
    },
    dncReleased: (state, a: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const entry = data.dncEntries.find((d) => d.id === id)
      // Only a list the tenant keeps itself can be released here; the federal and state lists are external.
      if (!entry || entry.status !== 'ACTIVE' || entry.listType !== 'INTERNAL') return
      entry.status = 'RELEASED'
      addActivity(
        data,
        crm,
        entry.contactId,
        'STATUS_CHANGE',
        at,
        byUserId,
        'Released from the internal do-not-contact list.',
        null,
      )
    },
    suppressionRemoved: (state, a: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at, byUserId } = a.payload
      const data = state.byCrm[crm]
      const entry = data.suppressions.find((s) => s.id === id)
      // A hard bounce is not lifted by hand: the address does not work.
      if (!entry || entry.status !== 'ACTIVE' || entry.reason === 'HARD_BOUNCE') return
      entry.status = 'REMOVED'
      addActivity(
        data,
        crm,
        entry.contactId,
        'STATUS_CHANGE',
        at,
        byUserId,
        'Email address removed from the suppression list.',
        null,
      )
    },

    // ---- settings ------------------------------------------------------------------------------------------
    settingsSaved: (state, a: PayloadAction<{ crm: CrmModule; settings: CommunicationSettings }>) => {
      const { crm, settings } = a.payload
      if (settings.crm !== crm) return
      state.byCrm[crm].settings = settings
    },
  },
})

/** Adds an outbound text or email to a conversation, its delivery log row and the status change. */
function recordOutbound(
  data: CrmCommunicationData,
  crm: CrmModule,
  conversation: Conversation,
  body: string,
  subject: string | null,
  at: string,
  byUserId: string,
) {
  if (conversation.channel === 'CALL') return
  const channel = conversation.channel
  const block: BlockReason | null = blockReasonFor(data, conversation.contactId, channel, nowOf(at))
  const message: Message = {
    id: nextId(crm, 'msg', data.messages),
    conversationId: conversation.id,
    direction: 'OUTBOUND',
    subject,
    body,
    at,
    authorUserId: byUserId,
    status: block ? 'BLOCKED' : 'SENT',
    blockReason: block,
    simulated: true,
  }
  data.messages.push(message)
  const contact = data.contacts.find((c) => c.id === conversation.contactId)
  const log: DeliveryLog = {
    id: nextId(crm, 'dl', data.deliveryLogs),
    crm,
    channel,
    contactId: conversation.contactId,
    recipient: (channel === 'EMAIL' ? contact?.email : contact?.phone) ?? '',
    preview: channel === 'EMAIL' ? (subject ?? 'No subject') : body.slice(0, 80),
    provider: channel === 'EMAIL' ? 'MOCK_EMAIL_PROVIDER' : null,
    status: block ? 'BLOCKED' : 'SENT',
    failureReason: block ? BLOCK_REASON_LABEL[block] : null,
    at,
    opened: false,
    clicked: false,
    bounceType: null,
    origin: 'SIMULATED',
    messageId: message.id,
    source: 'CONVERSATION',
  }
  data.deliveryLogs.push(log)
  conversation.unread = false
  // A sent reply waits for the contact, and reopens a resolved or archived thread. A blocked one changes nothing.
  if (!block) conversation.status = 'PENDING'
}

export const {
  conversationReadChanged,
  conversationStarToggled,
  conversationAssigned,
  conversationStatusChanged,
  noteAdded,
  replySent,
  conversationStarted,
  callPlaced,
  callNoteSaved,
  templateSaved,
  templateDuplicated,
  templateStatusChanged,
  templateDeleted,
  sequenceSaved,
  sequenceDuplicated,
  sequenceStatusChanged,
  campaignSaved,
  campaignDuplicated,
  campaignStatusChanged,
  playbookSaved,
  playbookStatusChanged,
  followUpAdded,
  followUpChanged,
  consentRecorded,
  consentRequestSent,
  consentRequestResolved,
  dncAdded,
  dncReleased,
  suppressionRemoved,
  settingsSaved,
} = communicationSlice.actions
export const communicationReducer = communicationSlice.reducer

type WithCommunication = { communication: CommunicationState }
/** Everything the Communication pages keep for one CRM. */
export const selectCommunication = (state: WithCommunication, crm: CrmModule) =>
  state.communication.byCrm[crm]
