import { describe, expect, it } from 'vitest'
import notifications from '@/mocks/26-notifications-support/notifications.json'
import { notificationsFor, shortDate } from '@/features/notifications/notifications'

const inAppFor = (id: string) =>
  notifications.filter((n) => n.recipientType === 'USER' && n.recipientId === id && n.channel === 'IN_APP')

describe('notificationsFor', () => {
  it('returns nothing without a user', () => {
    expect(notificationsFor(undefined)).toEqual({ items: [], unread: 0 })
    expect(notificationsFor(null)).toEqual({ items: [], unread: 0 })
    expect(notificationsFor('')).toEqual({ items: [], unread: 0 })
  })

  it('returns nothing for a user with no notifications', () => {
    expect(notificationsFor('user_999')).toEqual({ items: [], unread: 0 })
  })

  it('lists the user’s in-app notifications, newest first, at most five', () => {
    const { items } = notificationsFor('user_001')
    expect(items.length).toBeGreaterThan(0)
    expect(items.length).toBeLessThanOrEqual(5)
    const dates = items.map((i) => i.createdAt)
    expect([...dates].sort().reverse()).toEqual(dates)
  })

  it('never shows another user’s, portal, email or SMS notifications', () => {
    const own = new Set(inAppFor('user_001').map((n) => n.id))
    for (const item of notificationsFor('user_001', 100).items) expect(own.has(item.id)).toBe(true)
  })

  it('counts every unread one, even beyond the list limit', () => {
    const expected = inAppFor('user_001').filter((n) => n.status === 'UNREAD').length
    expect(notificationsFor('user_001', 1).unread).toBe(expected)
    expect(notificationsFor('user_001', 1).items).toHaveLength(1)
  })

  it('marks each item unread or read from its status', () => {
    for (const item of notificationsFor('user_001', 100).items) {
      const source = notifications.find((n) => n.id === item.id)
      expect(item.unread).toBe(source?.status === 'UNREAD')
    }
  })

  it('treats a zero or negative limit as an empty list', () => {
    expect(notificationsFor('user_001', 0).items).toEqual([])
    expect(notificationsFor('user_001', -3).items).toEqual([])
  })
})

describe('shortDate', () => {
  it('formats in UTC', () => {
    expect(shortDate('2026-10-16T23:59:00Z')).toBe('Oct 16')
    expect(shortDate('2026-01-02T00:00:00Z')).toBe('Jan 2')
  })

  it('returns an empty string for an invalid date', () => {
    expect(shortDate('not a date')).toBe('')
    expect(shortDate('')).toBe('')
  })
})
