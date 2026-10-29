import notifications from '@/mocks/26-notifications-support/notifications.json'

export interface NotificationItem {
  id: string
  title: string
  body: string
  createdAt: string
  unread: boolean
}

export interface NotificationSummary {
  /** Newest first, in-app only, at most `limit`. */
  items: NotificationItem[]
  /** Unread in-app notifications for the user, not just the ones in `items`. */
  unread: number
}

/** The in-app notifications for one user, from the mock data (src/mocks/26-notifications-support). */
export function notificationsFor(userId: string | null | undefined, limit = 5): NotificationSummary {
  if (!userId) return { items: [], unread: 0 }
  const mine = notifications
    .filter((n) => n.recipientType === 'USER' && n.recipientId === userId && n.channel === 'IN_APP')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return {
    items: mine.slice(0, Math.max(limit, 0)).map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      createdAt: n.createdAt,
      unread: n.status === 'UNREAD',
    })),
    unread: mine.filter((n) => n.status === 'UNREAD').length,
  }
}

/** "Oct 20", always in UTC so the same text renders on the server and in every browser. */
export function shortDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
