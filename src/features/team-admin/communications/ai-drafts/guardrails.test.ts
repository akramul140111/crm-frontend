import { describe, expect, it } from 'vitest'
import {
  FLAG_HELP,
  FLAG_LABEL,
  GUARDRAIL_FLAGS,
  GUARDRAIL_OF_FLAG,
  checkDraft,
  flagLabel,
} from '@/features/team-admin/communications/ai-drafts/guardrails'
import { aiDrafts } from '@/mocks/modules/ai-features'

describe('the safety checks on an AI draft', () => {
  it('passes a plain, friendly text', () => {
    expect(checkDraft('Hi Carlos, want to book 15 minutes to review your options?')).toEqual([])
    expect(checkDraft('')).toEqual([])
  })

  it('catches a quoted interest rate', () => {
    expect(checkDraft('I can lock you at 5.99% if you call me.')).toEqual(['RATE_QUOTE_DETECTED'])
    expect(checkDraft('Today the rate is 6 %.')).toContain('RATE_QUOTE_DETECTED')
    expect(checkDraft('Your APR could be 7.125%')).toContain('RATE_QUOTE_DETECTED')
  })

  it('does not call a percentage without a rate word a rate quote, or a rate word without a number', () => {
    expect(checkDraft('You put down 20% of the price.')).toEqual([])
    expect(checkDraft('Rates moved today, want to talk?')).toEqual([])
  })

  it('catches pressure to decide now', () => {
    expect(checkDraft('Sign tonight or lose it.')).toEqual(['URGENCY_PRESSURE'])
    expect(checkDraft('This is your LAST CHANCE')).toEqual(['URGENCY_PRESSURE'])
    expect(checkDraft('Act now!')).toEqual(['URGENCY_PRESSURE'])
  })

  it('does not call an ordinary mention of today pressure', () => {
    expect(checkDraft('The market moved today.')).toEqual([])
  })

  it('catches a guarantee', () => {
    expect(checkDraft('You are guaranteed approval if you refinance this month!')).toEqual([
      'RISKY_LANGUAGE_GUARANTEE',
    ])
    expect(checkDraft('We guarantee the best price')).toContain('RISKY_LANGUAGE_GUARANTEE')
    expect(checkDraft('A risk-free offer, no risk at all')).toContain('RISKY_LANGUAGE_GUARANTEE')
  })

  it('catches an underwriting decision stated by the AI', () => {
    expect(checkDraft('Good news, you are approved!')).toEqual(['UNDERWRITING_DECISION_DETECTED'])
    expect(checkDraft('Your loan has been denied.')).toEqual(['UNDERWRITING_DECISION_DETECTED'])
  })

  it('catches legal advice', () => {
    expect(checkDraft('This is not legal advice, but you should sue.')).toContain('LEGAL_ADVICE_DETECTED')
  })

  it('reports each flag once, in a fixed order, when a text trips several', () => {
    expect(
      checkDraft('Hi Carlos, I can lock you at 5.99% if you sign tonight. Guaranteed approval!'),
    ).toEqual(['RATE_QUOTE_DETECTED', 'URGENCY_PRESSURE', 'RISKY_LANGUAGE_GUARANTEE'])
  })

  it('has a label, help text and a documented guardrail for every flag', () => {
    for (const flag of GUARDRAIL_FLAGS) {
      expect(FLAG_LABEL[flag].length).toBeGreaterThan(0)
      expect(FLAG_HELP[flag].length).toBeGreaterThan(0)
      expect(['NO_RATE_QUOTES', 'RISKY_LANGUAGE', 'NO_UNDERWRITING_DECISIONS', 'NO_LEGAL_ADVICE']).toContain(
        GUARDRAIL_OF_FLAG[flag],
      )
    }
  })

  it('names a flag in words, and shows an unknown one as it is', () => {
    expect(flagLabel('RATE_QUOTE_DETECTED')).toBe('Quotes an interest rate')
    expect(flagLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW')
  })
})

describe('the checks against the sample drafts', () => {
  it('finds nothing in a draft the sample data approved', () => {
    for (const d of aiDrafts.filter(
      (x) => x.reviewStatus === 'APPROVED' || x.reviewStatus === 'EDITED_AND_APPROVED',
    )) {
      expect(checkDraft(d.body), d.id).toEqual([])
    }
  })

  it('finds every flag the sample data recorded on a blocked or rejected draft', () => {
    for (const d of aiDrafts.filter((x) => x.guardrailFlags.length > 0)) {
      const found = checkDraft(d.body)
      for (const flag of d.guardrailFlags) expect(found, `${d.id} ${flag}`).toContain(flag)
    }
  })
})
