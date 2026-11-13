import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { checkDraft } from '@/features/team-admin/communications/ai-drafts/guardrails'
import { aiDrafts } from '@/mocks/modules/ai-features'

export type DraftStatus =
  'PENDING_REVIEW' | 'APPROVED' | 'EDITED_AND_APPROVED' | 'REJECTED' | 'BLOCKED_GUARDRAIL'
export type DraftChannel = 'SMS' | 'EMAIL' | 'VOICEMAIL_SCRIPT'

/** An AI draft, as the sample data has it, with what a reviewer changed: the text before an edit, and a reason for a rejection. */
export interface DraftRecord {
  id: string
  tenantId: string
  leadId: string
  contactId: string
  channel: DraftChannel
  draftedForUserId: string
  body: string
  hitlRequired: boolean
  reviewStatus: DraftStatus
  guardrailFlags: string[]
  reviewedByUserId: string | null
  reviewedAt: string | null
  communicationId: string | null
  aiExecutionLogId: string
  createdAt: string
  /** The text the AI wrote, kept when a person rewrote it. */
  originalBody: string | null
  /** The flags the AI text had, kept when a person rewrote it. */
  originalFlags: string[]
  /** Why a person rejected the draft. */
  rejectionNote: string | null
}

export interface DraftsState {
  drafts: DraftRecord[]
}

export const makeInitialDraftsState = (): DraftsState => ({
  drafts: aiDrafts.map((d) => ({
    ...d,
    channel: d.channel as DraftChannel,
    reviewStatus: d.reviewStatus as DraftStatus,
    guardrailFlags: [...d.guardrailFlags] as string[],
    originalBody: null,
    originalFlags: [],
    rejectionNote: null,
  })),
})

/** Drafts a person can still decide on. */
const OPEN: ReadonlySet<DraftStatus> = new Set(['PENDING_REVIEW', 'BLOCKED_GUARDRAIL'])
export const isDraftOpen = (status: DraftStatus) => OPEN.has(status)

interface Stamp {
  id: string
  byUserId: string
  at: string
}

/**
 * Review of the AI drafts. A draft that is waiting can be approved as written, rewritten and approved, or rejected; one
 * blocked by a guardrail can only be rewritten (and the rewrite must pass the checks) or rejected. A decided draft does not
 * change again. Approving records the decision only: nothing is sent, the agent sends an approved draft.
 */
export const aiDraftsSlice = createSlice({
  name: 'teamAdminAiDrafts',
  initialState: makeInitialDraftsState,
  reducers: {
    draftApproved: (state, action: PayloadAction<Stamp>) => {
      const draft = state.drafts.find((d) => d.id === action.payload.id)
      // Only a waiting draft that trips no check is approved as it is written.
      if (!draft || draft.reviewStatus !== 'PENDING_REVIEW' || checkDraft(draft.body).length > 0) return
      draft.reviewStatus = 'APPROVED'
      draft.reviewedByUserId = action.payload.byUserId
      draft.reviewedAt = action.payload.at
    },
    draftEdited: (state, action: PayloadAction<Stamp & { body: string }>) => {
      const draft = state.drafts.find((d) => d.id === action.payload.id)
      const body = action.payload.body.trim()
      if (!draft || !OPEN.has(draft.reviewStatus) || body === '' || body === draft.body) return
      // The rewrite has to pass the same checks, or it is no better than the original.
      if (checkDraft(body).length > 0) return
      draft.originalBody = draft.body
      draft.originalFlags = [...draft.guardrailFlags]
      draft.body = body
      draft.guardrailFlags = []
      draft.reviewStatus = 'EDITED_AND_APPROVED'
      draft.reviewedByUserId = action.payload.byUserId
      draft.reviewedAt = action.payload.at
    },
    draftRejected: (state, action: PayloadAction<Stamp & { note: string }>) => {
      const draft = state.drafts.find((d) => d.id === action.payload.id)
      if (!draft || !OPEN.has(draft.reviewStatus)) return
      draft.reviewStatus = 'REJECTED'
      draft.rejectionNote = action.payload.note.trim() || null
      draft.reviewedByUserId = action.payload.byUserId
      draft.reviewedAt = action.payload.at
    },
  },
})

export const { draftApproved, draftEdited, draftRejected } = aiDraftsSlice.actions
export const aiDraftsReducer = aiDraftsSlice.reducer

type WithDrafts = { teamAdminAiDrafts: DraftsState }
export const selectDrafts = (state: WithDrafts) => state.teamAdminAiDrafts.drafts
