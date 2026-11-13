import { InboxIcon, SendIcon, StarIcon, Trash2Icon, type LucideIcon } from 'lucide-react'
import type { ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import { formatDate } from '@/features/super-admin/communication/shared/format'

export type Folder = 'INBOX' | 'STARRED' | 'SENT' | 'DELETED'

export interface FolderDef {
  id: Folder
  label: string
  icon: LucideIcon
  /** Said when the folder has nothing in it. */
  empty: string
}

/**
 * The folders of the email page. The sample has conversations, not folders, so each folder is a way of looking at them:
 * Inbox is every conversation that is not deleted, Starred the ones a person starred, Sent items the ones we wrote in, and
 * Deleted items the archived ones. There are no drafts or spam in the sample, so there are no such folders.
 */
export const FOLDERS: readonly FolderDef[] = [
  { id: 'INBOX', label: 'Inbox', icon: InboxIcon, empty: 'No email in the inbox.' },
  { id: 'STARRED', label: 'Starred', icon: StarIcon, empty: 'Star an email to find it here.' },
  { id: 'SENT', label: 'Sent items', icon: SendIcon, empty: 'No email has been sent from here.' },
  { id: 'DELETED', label: 'Deleted items', icon: Trash2Icon, empty: 'Nothing has been deleted.' },
]

const deleted = (row: ConversationRow) => row.conversation.status === 'ARCHIVED'

export function inFolder(row: ConversationRow, folder: Folder): boolean {
  if (folder === 'DELETED') return deleted(row)
  if (deleted(row)) return false
  if (folder === 'STARRED') return row.conversation.starred === true
  if (folder === 'SENT') return row.messages.some((m) => m.direction === 'OUTBOUND')
  return true
}

export interface FolderCount {
  total: number
  unread: number
}

/** How many conversations each folder holds, and how many of those are unread. */
export function folderCounts(rows: readonly ConversationRow[]): Record<Folder, FolderCount> {
  const out = {} as Record<Folder, FolderCount>
  for (const f of FOLDERS) {
    const mine = rows.filter((r) => inFolder(r, f.id))
    out[f.id] = { total: mine.length, unread: mine.filter((r) => r.conversation.unread).length }
  }
  return out
}

const DAY = 24 * 3600 * 1000
const dayStart = (ms: number) => Math.floor(ms / DAY) * DAY

/** "Today", "Yesterday" or the date, for the heading of a day in the list. UTC, like every time in the sample. */
export function dayLabel(at: number, now: number): string {
  const diff = dayStart(now) - dayStart(at)
  if (diff === 0) return 'Today'
  if (diff === DAY) return 'Yesterday'
  return formatDate(new Date(at).toISOString())
}

/** The time of a message in the list: the clock for today, the date for an earlier day. */
export function listTime(at: number, now: number): string {
  const iso = new Date(at).toISOString()
  return dayStart(at) === dayStart(now) ? iso.slice(11, 16) : formatDate(iso)
}

export interface DayGroup {
  label: string
  rows: ConversationRow[]
}

/** Puts the conversations under a heading for the day of their last message, keeping their order. */
export function groupByDay(rows: readonly ConversationRow[], now: number): DayGroup[] {
  const out: DayGroup[] = []
  for (const row of rows) {
    const label = row.lastAt === 0 ? 'No messages' : dayLabel(row.lastAt, now)
    const last = out.at(-1)
    if (last && last.label === label) last.rows.push(row)
    else out.push({ label, rows: [row] })
  }
  return out
}
