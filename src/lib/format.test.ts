import { describe, expect, it } from 'vitest'
import { fullName, humanize, shortId } from '@/lib/format'

describe('fullName', () => {
  it('joins first and last name', () => {
    expect(fullName({ firstName: 'Ada', lastName: 'Lovelace' })).toBe('Ada Lovelace')
  })

  it('falls back to email, then to a placeholder', () => {
    expect(fullName({ email: 'ada@example.com' })).toBe('ada@example.com')
    expect(fullName({})).toBe('Unnamed')
  })
})

describe('humanize', () => {
  it('turns snake and dot case into title case', () => {
    expect(humanize('lead_status.NEW')).toBe('Lead Status New')
  })
})

describe('shortId', () => {
  it('keeps the first 8 characters', () => {
    expect(shortId('0123456789abcdef')).toBe('01234567')
    expect(shortId(null)).toBe('—')
  })
})
