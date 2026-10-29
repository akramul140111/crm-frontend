import type { CallLog, Contact } from '@/mocks/communication/types'

/** Only the digits of a phone number, without a leading US country code. */
export function digitsOf(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
}

/** The contact of this CRM that owns the number typed in, or undefined. Only contacts of the CRM's own data are searched. */
export function contactByNumber(contacts: readonly Contact[], typed: string): Contact | undefined {
  const digits = digitsOf(typed)
  if (digits.length < 7) return undefined
  return contacts.find((c) => digitsOf(c.phone) === digits)
}

/** "(303) 555-0146" from the digits typed so far; shorter input is shown as typed. */
export function formatTyped(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 10)
  if (d.length <= 3) return d
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

export interface CallSummary {
  total: number
  connected: number
  missed: number
  notPlaced: number
  averageSeconds: number
  recorded: number
}

/** Counts for the Call Logs cards. A missed call is one nobody answered or that went to voicemail. */
export function summarizeCalls(calls: readonly CallLog[]): CallSummary {
  const connected = calls.filter((c) => c.disposition === 'CONNECTED')
  const talk = connected.reduce((sum, c) => sum + c.durationSeconds, 0)
  return {
    total: calls.length,
    connected: connected.length,
    missed: calls.filter((c) => c.disposition === 'NO_ANSWER' || c.disposition === 'VOICEMAIL').length,
    notPlaced: calls.filter((c) => c.disposition === 'NOT_PLACED').length,
    averageSeconds: connected.length === 0 ? 0 : Math.round(talk / connected.length),
    recorded: calls.filter((c) => c.recording !== null).length,
  }
}

export const DIAL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'] as const
