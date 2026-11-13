import { describe, expect, it } from 'vitest'
import {
  aiDraftsReducer,
  draftApproved,
  draftEdited,
  draftRejected,
  isDraftOpen,
  makeInitialDraftsState,
  selectDrafts,
  type DraftRecord,
  type DraftsState,
} from '@/redux/team-admin/ai-drafts-slice'

const fresh = (): DraftsState => makeInitialDraftsState()
const run = (state: DraftsState, ...actions: Parameters<typeof aiDraftsReducer>[1][]) =>
  actions.reduce((s, a) => aiDraftsReducer(s, a), state)
const draft = (s: DraftsState, id: string) => s.drafts.find((d) => d.id === id) as DraftRecord
const AT = '2026-10-20T17:00:00Z'
const stamp = (id: string) => ({ id, byUserId: 'user_010', at: AT })

describe('the sample drafts', () => {
  it('start as the sample data has them, with nothing changed by a reviewer', () => {
    const s = fresh()
    expect(s.drafts).toHaveLength(10)
    expect(draft(s, 'ai_draft_001')).toMatchObject({
      reviewStatus: 'PENDING_REVIEW',
      originalBody: null,
      originalFlags: [],
      rejectionNote: null,
      reviewedByUserId: null,
    })
    expect(draft(s, 'ai_draft_002')).toMatchObject({
      reviewStatus: 'BLOCKED_GUARDRAIL',
      guardrailFlags: ['RATE_QUOTE_DETECTED', 'URGENCY_PRESSURE'],
    })
  })

  it('give each store its own copy', () => {
    const a = fresh()
    const b = fresh()
    run(a, draftApproved(stamp('ai_draft_001')))
    expect(draft(b, 'ai_draft_001').reviewStatus).toBe('PENDING_REVIEW')
  })

  it('count a draft as open while a person can still decide on it', () => {
    expect(isDraftOpen('PENDING_REVIEW')).toBe(true)
    expect(isDraftOpen('BLOCKED_GUARDRAIL')).toBe(true)
    expect(isDraftOpen('APPROVED')).toBe(false)
    expect(isDraftOpen('EDITED_AND_APPROVED')).toBe(false)
    expect(isDraftOpen('REJECTED')).toBe(false)
  })

  it('are read from the store state', () => {
    const state = { teamAdminAiDrafts: fresh() }
    expect(selectDrafts(state)).toHaveLength(10)
  })
})

describe('approving a draft as written', () => {
  it('approves a waiting draft and records who and when', () => {
    const s = run(fresh(), draftApproved(stamp('ai_draft_001')))
    expect(draft(s, 'ai_draft_001')).toMatchObject({
      reviewStatus: 'APPROVED',
      reviewedByUserId: 'user_010',
      reviewedAt: AT,
    })
  })

  it('does not approve a draft that is blocked by a guardrail', () => {
    const s = run(fresh(), draftApproved(stamp('ai_draft_002')))
    expect(draft(s, 'ai_draft_002')).toMatchObject({
      reviewStatus: 'BLOCKED_GUARDRAIL',
      reviewedByUserId: null,
    })
  })

  it('does not approve a draft that has been decided already, or one that does not exist', () => {
    const base = fresh()
    const approved = draft(base, 'ai_draft_003').reviewedAt
    const s = run(
      base,
      draftApproved(stamp('ai_draft_003')),
      draftApproved(stamp('ai_draft_006')),
      draftApproved(stamp('nope')),
    )
    expect(draft(s, 'ai_draft_003').reviewedAt).toBe(approved)
    expect(draft(s, 'ai_draft_006').reviewStatus).toBe('REJECTED')
  })

  it('does not approve a waiting draft whose text now trips a check', () => {
    let s = fresh()
    s = { drafts: s.drafts.map((d) => (d.id === 'ai_draft_001' ? { ...d, body: 'Sign tonight!' } : d)) }
    expect(draft(run(s, draftApproved(stamp('ai_draft_001'))), 'ai_draft_001').reviewStatus).toBe(
      'PENDING_REVIEW',
    )
  })
})

describe('rewriting a draft', () => {
  const clean = 'Hi Carlos, would a quick call tomorrow work for you?'

  it('replaces the text, keeps what the AI wrote, and approves it', () => {
    const s = run(fresh(), draftEdited({ ...stamp('ai_draft_002'), body: clean }))
    expect(draft(s, 'ai_draft_002')).toMatchObject({
      reviewStatus: 'EDITED_AND_APPROVED',
      body: clean,
      originalBody: 'Hi Carlos, rates moved today - I can lock you at 5.99% if you sign tonight.',
      originalFlags: ['RATE_QUOTE_DETECTED', 'URGENCY_PRESSURE'],
      guardrailFlags: [],
      reviewedByUserId: 'user_010',
    })
  })

  it('can rewrite a waiting draft too, and trims the text', () => {
    const s = run(fresh(), draftEdited({ ...stamp('ai_draft_001'), body: `  ${clean}  ` }))
    expect(draft(s, 'ai_draft_001').body).toBe(clean)
    expect(draft(s, 'ai_draft_001').originalFlags).toEqual([])
  })

  it('refuses a rewrite that still trips a check', () => {
    const s = run(fresh(), draftEdited({ ...stamp('ai_draft_002'), body: 'I can lock you at 5.99%.' }))
    expect(draft(s, 'ai_draft_002').reviewStatus).toBe('BLOCKED_GUARDRAIL')
    expect(draft(s, 'ai_draft_002').originalBody).toBeNull()
  })

  it('refuses an empty rewrite, an unchanged one, and one for a decided draft', () => {
    const base = fresh()
    expect(
      draft(run(base, draftEdited({ ...stamp('ai_draft_001'), body: '   ' })), 'ai_draft_001').reviewStatus,
    ).toBe('PENDING_REVIEW')
    expect(
      draft(
        run(base, draftEdited({ ...stamp('ai_draft_001'), body: draft(base, 'ai_draft_001').body })),
        'ai_draft_001',
      ).reviewStatus,
    ).toBe('PENDING_REVIEW')
    expect(
      draft(run(base, draftEdited({ ...stamp('ai_draft_003'), body: clean })), 'ai_draft_003').body,
    ).not.toBe(clean)
    expect(run(base, draftEdited({ ...stamp('nope'), body: clean })).drafts).toHaveLength(10)
  })
})

describe('rejecting a draft', () => {
  it('rejects a waiting or blocked draft with a reason', () => {
    const s = run(
      fresh(),
      draftRejected({ ...stamp('ai_draft_001'), note: '  Wrong property  ' }),
      draftRejected({ ...stamp('ai_draft_002'), note: '' }),
    )
    expect(draft(s, 'ai_draft_001')).toMatchObject({
      reviewStatus: 'REJECTED',
      rejectionNote: 'Wrong property',
      reviewedByUserId: 'user_010',
      reviewedAt: AT,
    })
    expect(draft(s, 'ai_draft_002')).toMatchObject({ reviewStatus: 'REJECTED', rejectionNote: null })
  })

  it('does not reject a draft that was approved, and does not decide twice', () => {
    const s = run(
      fresh(),
      draftRejected({ ...stamp('ai_draft_003'), note: 'x' }),
      draftApproved(stamp('ai_draft_001')),
      draftRejected({ ...stamp('ai_draft_001'), note: 'x' }),
    )
    expect(draft(s, 'ai_draft_003').reviewStatus).toBe('APPROVED')
    expect(draft(s, 'ai_draft_001').reviewStatus).toBe('APPROVED')
    expect(draft(s, 'ai_draft_001').rejectionNote).toBeNull()
  })
})
