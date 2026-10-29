import { describe, expect, it } from 'vitest'
import { initialsOf } from '@/features/auth/initials'

describe('initialsOf', () => {
  it('uses the first and last initial', () => {
    expect(initialsOf('Avery Lindqvist')).toBe('AL')
    expect(initialsOf('Mary Jane Watson')).toBe('MW')
  })

  it('handles a single name and lower case', () => {
    expect(initialsOf('Cher')).toBe('C')
    expect(initialsOf('ada lovelace')).toBe('AL')
  })

  it('ignores extra spaces', () => {
    expect(initialsOf('  Ada   Lovelace  ')).toBe('AL')
  })

  it('falls back to ? for blank input', () => {
    expect(initialsOf('')).toBe('?')
    expect(initialsOf('   ')).toBe('?')
    expect(initialsOf(null)).toBe('?')
    expect(initialsOf(undefined)).toBe('?')
  })
})
