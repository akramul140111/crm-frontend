import { describe, expect, it } from 'vitest'
import { pageSearchScore } from '@/features/super-admin/layout/super-admin-search'

describe('pageSearchScore', () => {
  it('shows everything when nothing is typed', () => {
    expect(pageSearchScore('Invoices', '')).toBe(1)
    expect(pageSearchScore('Invoices', '   ')).toBe(1)
  })

  it('ranks a name that starts with the text highest, ignoring case', () => {
    expect(pageSearchScore('Consent Vault', 'consent')).toBe(1)
    expect(pageSearchScore('Consent Vault', 'CON')).toBe(1)
  })

  it('ranks a word that starts with the text above a plain substring', () => {
    const wordStart = pageSearchScore('All Plans', 'plans')
    const substring = pageSearchScore('Applications', 'plic')
    expect(wordStart).toBeGreaterThan(substring)
    expect(substring).toBeGreaterThan(0)
  })

  it('ranks an exact page above a longer one containing the word', () => {
    expect(pageSearchScore('Plans', 'plans')).toBeGreaterThan(pageSearchScore('All Plans', 'plans'))
  })

  it('matches the section name, but below any name match', () => {
    const bySection = pageSearchScore('Consent Vault', 'compliance', ['Compliance and Audit Logs'])
    expect(bySection).toBeGreaterThan(0)
    expect(bySection).toBeLessThan(
      pageSearchScore('Compliance Center', 'compliance', ['Compliance and Audit Logs']),
    )
  })

  it('hides pages that do not match, instead of fuzzy-matching scattered letters', () => {
    // These letters appear in order in "Call Routing", "Ecosystem" and "Control", but it is not a match.
    expect(pageSearchScore('Call Routing', 'consent', ['Platform & Ecosystem Control'])).toBe(0)
    expect(pageSearchScore('Invoices', 'zzz')).toBe(0)
  })

  it('does not treat the search text as a pattern', () => {
    expect(pageSearchScore('Rate Limits', '.*')).toBe(0)
    expect(pageSearchScore('Rate Limits', '(')).toBe(0)
  })
})
