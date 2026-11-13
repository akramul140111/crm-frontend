import { describe, expect, it } from 'vitest'
import type { ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import {
  dayLabel,
  folderCounts,
  groupByDay,
  inFolder,
  listTime,
} from '@/features/team-admin/communications/email/email-folders'

const DAY = 24 * 3600 * 1000
const NOW = Date.parse('2026-10-20T12:00:00Z')

const row = (
  id: string,
  patch: {
    status?: string
    starred?: boolean
    unread?: boolean
    directions?: Array<'INBOUND' | 'OUTBOUND'>
    lastAt?: number
  } = {},
): ConversationRow => {
  const directions = patch.directions ?? ['INBOUND']
  return {
    conversation: {
      id,
      status: patch.status ?? 'OPEN',
      starred: patch.starred,
      unread: patch.unread ?? false,
    },
    contact: { id: 'c' + id, fullName: 'Contact ' + id },
    messages: directions.map((direction, i) => ({ id: id + i, direction })),
    last: undefined,
    lastAt: patch.lastAt ?? NOW,
  } as unknown as ConversationRow
}

describe('the folders of the email page', () => {
  it('puts every conversation that is not deleted in the inbox', () => {
    expect(inFolder(row('a'), 'INBOX')).toBe(true)
    expect(inFolder(row('a', { status: 'RESOLVED' }), 'INBOX')).toBe(true)
    expect(inFolder(row('a', { status: 'ARCHIVED' }), 'INBOX')).toBe(false)
  })

  it('puts the archived conversations, and only them, in the deleted items', () => {
    expect(inFolder(row('a', { status: 'ARCHIVED' }), 'DELETED')).toBe(true)
    expect(inFolder(row('a'), 'DELETED')).toBe(false)
  })

  it('puts the starred conversations in Starred, but not once they are deleted', () => {
    expect(inFolder(row('a', { starred: true }), 'STARRED')).toBe(true)
    expect(inFolder(row('a'), 'STARRED')).toBe(false)
    expect(inFolder(row('a', { starred: false }), 'STARRED')).toBe(false)
    expect(inFolder(row('a', { starred: true, status: 'ARCHIVED' }), 'STARRED')).toBe(false)
  })

  it('puts the conversations we wrote in, in the sent items', () => {
    expect(inFolder(row('a', { directions: ['INBOUND', 'OUTBOUND'] }), 'SENT')).toBe(true)
    expect(inFolder(row('a', { directions: ['INBOUND'] }), 'SENT')).toBe(false)
    expect(inFolder(row('a', { directions: [] }), 'SENT')).toBe(false)
    expect(inFolder(row('a', { directions: ['OUTBOUND'], status: 'ARCHIVED' }), 'SENT')).toBe(false)
  })

  it('counts each folder and its unread conversations', () => {
    const rows = [
      row('a', { unread: true }),
      row('b', { starred: true, directions: ['OUTBOUND'] }),
      row('c', { status: 'ARCHIVED', unread: true }),
    ]
    expect(folderCounts(rows)).toEqual({
      INBOX: { total: 2, unread: 1 },
      STARRED: { total: 1, unread: 0 },
      SENT: { total: 1, unread: 0 },
      DELETED: { total: 1, unread: 1 },
    })
  })

  it('counts nothing for no conversations', () => {
    expect(folderCounts([]).INBOX).toEqual({ total: 0, unread: 0 })
  })
})

describe('the days of the list', () => {
  it('calls the day today, yesterday, or by its date', () => {
    expect(dayLabel(NOW - 3600_000, NOW)).toBe('Today')
    expect(dayLabel(NOW - DAY, NOW)).toBe('Yesterday')
    expect(dayLabel(NOW - 5 * DAY, NOW)).toBe('Oct 15, 2026')
  })

  it('goes by the calendar day, not by 24 hours', () => {
    const lateNow = Date.parse('2026-10-20T00:30:00Z')
    expect(dayLabel(Date.parse('2026-10-19T23:50:00Z'), lateNow)).toBe('Yesterday')
    expect(dayLabel(Date.parse('2026-10-20T00:10:00Z'), lateNow)).toBe('Today')
  })

  it('shows the clock for today and the date for an earlier day', () => {
    expect(listTime(Date.parse('2026-10-20T09:05:00Z'), NOW)).toBe('09:05')
    expect(listTime(Date.parse('2026-10-18T09:05:00Z'), NOW)).toBe('Oct 18, 2026')
  })

  it('groups the conversations under a heading for each day, keeping their order', () => {
    const groups = groupByDay(
      [
        row('a', { lastAt: NOW }),
        row('b', { lastAt: NOW - 1000 }),
        row('c', { lastAt: NOW - DAY }),
        row('d', { lastAt: NOW - 9 * DAY }),
      ],
      NOW,
    )
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.conversation.id)])).toEqual([
      ['Today', ['a', 'b']],
      ['Yesterday', ['c']],
      ['Oct 11, 2026', ['d']],
    ])
  })

  it('puts a conversation with no message under its own heading', () => {
    expect(groupByDay([row('a', { lastAt: 0 })], NOW).map((g) => g.label)).toEqual(['No messages'])
    expect(groupByDay([], NOW)).toEqual([])
  })
})
