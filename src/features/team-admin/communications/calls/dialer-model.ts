import type { StatusTone } from '@/components/admin/status-badge'
import type { CallLog, Contact } from '@/mocks/communication/types'

/** One contact on the dialer list: who they are, and how the last call to them went. */
export interface DialRow {
  contact: Contact
  /** The newest call with this contact, or null when there is none. */
  lastCall: CallLog | null
  /** How many calls there are with this contact. */
  calls: number
}

/** The contacts of a CRM as rows of the dialer list, with their last call. The order of the contacts is kept. */
export function dialRows(contacts: readonly Contact[], calls: readonly CallLog[]): DialRow[] {
  return contacts.map((contact) => {
    const mine = calls
      .filter((c) => c.contactId === contact.id)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    return { contact, lastCall: mine[0] ?? null, calls: mine.length }
  })
}

export const NO_CALL = 'NO_CALL'

/** What the status column says: how the last call went, or that there has been none. */
export const CALL_STATUS_LABEL: Record<string, string> = {
  CONNECTED: 'Connected',
  VOICEMAIL: 'Voicemail',
  NO_ANSWER: 'No answer',
  NOT_PLACED: 'Not placed',
  [NO_CALL]: 'No call yet',
}

export const CALL_STATUS_TONE: Record<string, StatusTone> = {
  CONNECTED: 'success',
  VOICEMAIL: 'info',
  NO_ANSWER: 'warning',
  NOT_PLACED: 'danger',
  [NO_CALL]: 'neutral',
}

export const statusOf = (row: Pick<DialRow, 'lastCall'>): string => row.lastCall?.disposition ?? NO_CALL

/** Where a contact stands in the list: its place, how many there are, and the ones before and after it. */
export function neighbours(rows: readonly Pick<DialRow, 'contact'>[], contactId: string) {
  const index = rows.findIndex((r) => r.contact.id === contactId)
  if (index < 0) return null
  return {
    position: index + 1,
    total: rows.length,
    previous: index > 0 ? rows[index - 1].contact.id : null,
    next: index < rows.length - 1 ? rows[index + 1].contact.id : null,
  }
}

/** The letters under the keys of a phone's dial pad. */
export const KEY_LETTERS: Record<string, string> = {
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
}

/** The words for the milestone column: the record the contact is linked to, or what they are to the organization. */
export const milestoneOf = (contact: Pick<Contact, 'record' | 'role'>): string =>
  contact.record ? contact.record.label : contact.role
