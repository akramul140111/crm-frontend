import { describe, expect, it } from 'vitest'
import {
  NO_CALL,
  dialRows,
  milestoneOf,
  neighbours,
  statusOf,
} from '@/features/team-admin/communications/calls/dialer-model'
import type { CallLog, Contact } from '@/mocks/communication/types'

const contact = (id: string, patch: Partial<Contact> = {}) =>
  ({ id, fullName: 'Contact ' + id, role: 'Borrower', record: null, ...patch }) as Contact
const call = (id: string, contactId: string, startedAt: string, disposition: CallLog['disposition']) =>
  ({ id, contactId, startedAt, disposition }) as CallLog

describe('the rows of the dialer list', () => {
  const contacts = [contact('a'), contact('b'), contact('c')]
  const calls = [
    call('1', 'a', '2026-10-01T10:00:00Z', 'NO_ANSWER'),
    call('2', 'a', '2026-10-05T10:00:00Z', 'CONNECTED'),
    call('3', 'b', '2026-10-03T10:00:00Z', 'VOICEMAIL'),
  ]

  it('gives each contact its newest call and how many calls there are', () => {
    const rows = dialRows(contacts, calls)
    expect(rows.map((r) => [r.contact.id, r.lastCall?.id ?? null, r.calls])).toEqual([
      ['a', '2', 2],
      ['b', '3', 1],
      ['c', null, 0],
    ])
  })

  it('keeps the order of the contacts and handles no contacts or no calls', () => {
    expect(dialRows([], calls)).toEqual([])
    expect(dialRows(contacts, []).every((r) => r.lastCall === null && r.calls === 0)).toBe(true)
  })

  it('does not change the calls it is given', () => {
    const copy = [...calls]
    dialRows(contacts, calls)
    expect(calls).toEqual(copy)
  })
})

describe('the status of a row', () => {
  it('is how the last call went, or that there was none', () => {
    expect(statusOf({ lastCall: call('1', 'a', '2026-10-01T10:00:00Z', 'VOICEMAIL') })).toBe('VOICEMAIL')
    expect(statusOf({ lastCall: null })).toBe(NO_CALL)
  })
})

describe('moving along the list', () => {
  const rows = [{ contact: contact('a') }, { contact: contact('b') }, { contact: contact('c') }]
  it('gives the place and the contacts before and after', () => {
    expect(neighbours(rows, 'b')).toEqual({ position: 2, total: 3, previous: 'a', next: 'c' })
  })
  it('has no contact before the first or after the last', () => {
    expect(neighbours(rows, 'a')).toMatchObject({ position: 1, previous: null, next: 'b' })
    expect(neighbours(rows, 'c')).toMatchObject({ position: 3, previous: 'b', next: null })
  })
  it('is null for a contact that is not in the list, and for an empty list', () => {
    expect(neighbours(rows, 'z')).toBeNull()
    expect(neighbours([], 'a')).toBeNull()
  })
})

describe('the milestone words', () => {
  it('are the linked record, or the role of the contact without one', () => {
    expect(
      milestoneOf({
        record: { kind: 'LOAN', id: 'l', label: 'Purchase loan · 4 Lake View' },
        role: 'Borrower',
      }),
    ).toBe('Purchase loan · 4 Lake View')
    expect(milestoneOf({ record: null, role: 'Referral partner' })).toBe('Referral partner')
  })
})
