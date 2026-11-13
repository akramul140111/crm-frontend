import { describe, expect, it } from 'vitest'
import {
  byFeature,
  draftStats,
  featureLabel,
  runStats,
  suggestionStats,
  type RunLike,
} from '@/features/team-admin/reports/ai-agent-model'

const run = (over: Partial<RunLike> = {}): RunLike => ({
  feature: 'AI_DRAFTING',
  status: 'SUCCESS',
  tokensUsed: 100,
  latencyMs: 1000,
  hitlReviewRequired: false,
  ...over,
})

describe('runStats', () => {
  it('counts runs, results, speed, tokens and the runs a person reviews', () => {
    const s = runStats([
      run(),
      run({ status: 'BLOCKED', latencyMs: 2000, hitlReviewRequired: true }),
      run({ tokensUsed: 300, latencyMs: 600 }),
    ])
    expect(s).toEqual({
      runs: 3,
      succeeded: 2,
      blocked: 1,
      successRate: 66.7,
      avgLatencyMs: 1200,
      tokens: 500,
      needReview: 1,
    })
  })
  it('has no rate and no speed with no runs', () => {
    expect(runStats([])).toEqual({
      runs: 0,
      succeeded: 0,
      blocked: 0,
      successRate: null,
      avgLatencyMs: null,
      tokens: 0,
      needReview: 0,
    })
  })
})

describe('byFeature', () => {
  it('groups by feature, the busiest first, and ties by name', () => {
    const rows = byFeature([
      run({ feature: 'B' }),
      run({ feature: 'A' }),
      run({ feature: 'C' }),
      run({ feature: 'C' }),
    ])
    expect(rows.map((r) => [r.feature, r.runs])).toEqual([
      ['C', 2],
      ['A', 1],
      ['B', 1],
    ])
  })
  it('is empty with no runs', () => {
    expect(byFeature([])).toEqual([])
  })
})

describe('featureLabel', () => {
  it('writes a feature in words, without the AI prefix, keeping OCR and NLP in capitals', () => {
    expect(featureLabel('AI_CALL_SUMMARIZATION')).toBe('Call summarization')
    expect(featureLabel('DOCUMENT_INTAKE_OCR_NLP')).toBe('Document intake OCR NLP')
  })
})

describe('draftStats', () => {
  it('counts each outcome, and the approval and rewrite rates', () => {
    const s = draftStats(
      ['APPROVED', 'APPROVED', 'EDITED_AND_APPROVED', 'REJECTED', 'BLOCKED_GUARDRAIL', 'PENDING_REVIEW'].map(
        (reviewStatus) => ({ reviewStatus }),
      ) as never,
    )
    expect(s).toEqual({
      total: 6,
      approved: 3,
      edited: 1,
      rejected: 1,
      blocked: 1,
      pending: 1,
      approvalRate: 75,
      editRate: 33.3,
    })
  })
  it('has no rate before a draft is decided', () => {
    expect(draftStats([{ reviewStatus: 'PENDING_REVIEW' }] as never)).toMatchObject({
      approvalRate: null,
      editRate: null,
    })
    expect(draftStats([])).toMatchObject({ total: 0, approvalRate: null })
  })
})

describe('suggestionStats', () => {
  it('works out the acceptance of the answered suggestions, leaving out waiting and expired ones', () => {
    const s = suggestionStats(
      ['ACCEPTED', 'ACCEPTED', 'REJECTED', 'OVERRIDDEN', 'PENDING', 'EXPIRED'].map((status) => ({ status })),
    )
    expect(s).toEqual({
      total: 6,
      pending: 1,
      accepted: 2,
      rejected: 1,
      overridden: 1,
      expired: 1,
      acceptanceRate: 50,
    })
  })
  it('has no rate when none is answered', () => {
    expect(suggestionStats([{ status: 'PENDING' }]).acceptanceRate).toBeNull()
    expect(suggestionStats([]).acceptanceRate).toBeNull()
  })
})
