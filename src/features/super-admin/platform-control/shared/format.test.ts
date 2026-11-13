import { describe, expect, it } from 'vitest'
import {
  MOCK_NOW,
  formatAgo,
  formatDate,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatPercent,
  formatTime,
  humanize,
  initials,
} from '@/features/super-admin/platform-control/shared/format'

describe('MOCK_NOW', () => {
  it('is the moment the sample data was taken', () => {
    expect(new Date(MOCK_NOW).toISOString()).toBe('2026-10-20T16:00:00.000Z')
  })
})

describe('dates', () => {
  it('are shown in UTC, so the server and the browser agree', () => {
    expect(formatDate('2026-10-14T23:30:00Z')).toBe('Oct 14, 2026')
    expect(formatDateTime('2026-10-14T15:02:00Z')).toBe('Oct 14, 2026, 15:02 UTC')
    expect(formatTime('2026-10-14T09:05:00Z')).toBe('09:05 UTC')
  })

  it('say "Never" when there is no date', () => {
    expect(formatDate(null)).toBe('Never')
    expect(formatDate(undefined)).toBe('Never')
    expect(formatDateTime(null)).toBe('Never')
  })

  it('show midnight as 00:00, not 24:00', () => {
    expect(formatDateTime('2026-10-14T00:00:00Z')).toBe('Oct 14, 2026, 00:00 UTC')
  })
})

describe('formatDuration', () => {
  it.each([
    [0, '0 sec'],
    [45, '45 sec'],
    [60, '1 min'],
    [2_340, '39 min'],
    [3_600, '1 h'],
    [4_200, '1 h 10 min'],
    [90_000, '1 d'],
  ])('writes %s seconds as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text)
  })

  it('never shows a negative time', () => {
    expect(formatDuration(-5)).toBe('0 sec')
  })
})

describe('formatAgo', () => {
  const ago = (ms: number) => new Date(MOCK_NOW - ms).toISOString()

  it.each([
    [10_000, 'Just now'],
    [5 * 60_000, '5 min ago'],
    [3 * 3_600_000, '3 h ago'],
    [86_400_000, '1 day ago'],
    [5 * 86_400_000, '5 days ago'],
  ])('writes %s ms before the sample moment as "%s"', (ms, text) => {
    expect(formatAgo(ago(ms))).toBe(text)
  })

  it('says "Never" with no date and "Just now" for a time in the future', () => {
    expect(formatAgo(null)).toBe('Never')
    expect(formatAgo(new Date(MOCK_NOW + 60_000).toISOString())).toBe('Just now')
  })
})

describe('numbers', () => {
  it('groups thousands and rounds percentages', () => {
    expect(formatNumber(538392)).toBe('538,392')
    expect(formatPercent(61.6)).toBe('62%')
    expect(formatPercent(0)).toBe('0%')
  })
})

describe('humanize', () => {
  it('gives an empty text for a value that is not there', () => {
    expect(humanize(null)).toBe('')
    expect(humanize(undefined)).toBe('')
    expect(humanize('')).toBe('')
  })

  it('turns an upper-case code into a sentence-case label', () => {
    expect(humanize('SKILL_BASED')).toBe('Skill based')
    expect(humanize('ACTIVE')).toBe('Active')
  })

  it('keeps acronyms and iOS in their own case', () => {
    expect(humanize('IAM')).toBe('IAM')
    expect(humanize('ai_draft')).toBe('AI draft')
    expect(humanize('MOBILE_IOS')).toBe('Mobile iOS')
    expect(humanize('dnc_entry')).toBe('DNC entry')
  })

  it('copes with an empty value and stray underscores', () => {
    expect(humanize('')).toBe('')
    expect(humanize('__a__')).toBe('A')
  })
})

describe('initials', () => {
  it('uses the first letter of the first and last word', () => {
    expect(initials('Avery Lindqvist')).toBe('AL')
    expect(initials('mary jane watson')).toBe('MW')
  })

  it('handles one word and nothing', () => {
    expect(initials('Cher')).toBe('C')
    expect(initials('')).toBe('')
    expect(initials('   ')).toBe('')
  })
})
