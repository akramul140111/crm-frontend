import { z } from 'zod'
import type {
  ConsentChannel,
  ConsentSource,
  Contact,
  CrmCommunicationData,
} from '@/mocks/communication/types'
import { CONSENT_CHANNELS } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { activeDnc, activeSuppression, consentState, type ConsentState } from '@/redux/communication/rules'

export interface ConsentRow {
  contact: Contact
  states: Record<ConsentChannel, ConsentState>
  dnc: boolean
  suppressed: boolean
}

/** One row per contact of the CRM, with the consent state of each channel. A channel with no record is "No record". */
export function buildConsentRows(data: CrmCommunicationData, now: number): ConsentRow[] {
  return data.contacts.map((contact) => ({
    contact,
    states: Object.fromEntries(
      CONSENT_CHANNELS.map((channel) => [channel, consentState(data, contact.id, channel, now)]),
    ) as Record<ConsentChannel, ConsentState>,
    dnc: activeDnc(data.dncEntries, contact.id) !== undefined,
    suppressed: activeSuppression(data.suppressions, contact.id) !== undefined,
  }))
}

export interface ConsentSummary {
  contacts: number
  smsGranted: number
  withdrawn: number
  noRecord: number
  pending: number
}

export function summarizeConsent(rows: readonly ConsentRow[]): ConsentSummary {
  const states = rows.flatMap((r) => CONSENT_CHANNELS.map((c) => r.states[c]))
  return {
    contacts: rows.length,
    smsGranted: rows.filter((r) => r.states.SMS === 'GRANTED').length,
    withdrawn: rows.filter((r) => CONSENT_CHANNELS.some((c) => r.states[c] === 'REVOKED')).length,
    noRecord: states.filter((s) => s === 'UNKNOWN').length,
    pending: states.filter((s) => s === 'PENDING').length,
  }
}

/** The sources a person can pick when they record a consent by hand. */
export const RECORDABLE_SOURCES: { value: ConsentSource; label: string }[] = [
  { value: 'ADMIN', label: 'Recorded by staff' },
  { value: 'CONSENT_PAGE', label: 'Consent page' },
  { value: 'WEB_FORM', label: 'Web form' },
  { value: 'PORTAL', label: 'Customer portal' },
  { value: 'IMPORT', label: 'Import' },
]

export const SOURCE_LABEL: Record<ConsentSource, string> = {
  ADMIN: 'Recorded by staff',
  CONSENT_PAGE: 'Consent page',
  WEB_FORM: 'Web form',
  PORTAL: 'Customer portal',
  IMPORT: 'Import',
  SMS_KEYWORD: 'Text keyword',
  OPEN_HOUSE_SIGNIN: 'Open house sign-in',
  SYSTEM_EXPIRY: 'System expiry',
  API_LEAD_PROVIDER: 'Lead provider',
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

export const recordConsentSchema = z
  .object({
    channel: z.enum(['SMS', 'EMAIL', 'CALL', 'RECORDING']),
    status: z.enum(['GRANTED', 'REVOKED']),
    source: z.enum(['ADMIN', 'CONSENT_PAGE', 'WEB_FORM', 'PORTAL', 'IMPORT']),
    note: z
      .string()
      .trim()
      .min(1, 'Say where this consent came from or why it changed')
      .max(200, 'Use 200 characters or fewer'),
    validUntil: z.string().refine((v) => v === '' || DATE.test(v), 'Enter a valid date'),
  })
  .superRefine((value, ctx) => {
    if (
      value.status === 'GRANTED' &&
      value.validUntil &&
      value.validUntil <= new Date(communicationNow()).toISOString().slice(0, 10)
    )
      ctx.addIssue({ code: 'custom', path: ['validUntil'], message: 'The end date must be in the future' })
  })
export type RecordConsentInput = z.input<typeof recordConsentSchema>

export const requestSchema = z.object({
  channels: z.array(z.enum(['SMS', 'EMAIL', 'CALL', 'RECORDING'])).min(1, 'Choose at least one channel'),
  sentVia: z.enum(['SMS', 'EMAIL']),
})
export type RequestInput = z.input<typeof requestSchema>
