import { z } from 'zod'
import type { CommunicationSettings } from '@/mocks/communication/types'

export const DAYS = [
  { value: 'MON', label: 'Monday' },
  { value: 'TUE', label: 'Tuesday' },
  { value: 'WED', label: 'Wednesday' },
  { value: 'THU', label: 'Thursday' },
  { value: 'FRI', label: 'Friday' },
  { value: 'SAT', label: 'Saturday' },
  { value: 'SUN', label: 'Sunday' },
] as const

export const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
].map((value) => ({ value, label: value.replace('America/', '').replace('_', ' ') }))

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const PHONE = /^\+?[\d\s().-]{7,20}$/
const count = (label: string, max: number) =>
  z.coerce
    .number({ error: `Enter ${label} as a number` })
    .int('Use a whole number')
    .min(1, 'Use 1 or more')
    .max(max, `Use ${max} or fewer`)

export const settingsSchema = z
  .object({
    senderName: z.string().trim().min(1, 'Enter the sender name').max(80, 'Use 80 characters or fewer'),
    fromEmail: z.email({ error: 'Enter a valid email address' }),
    replyToEmail: z.email({ error: 'Enter a valid email address' }),
    smsSenderNumber: z.string().trim().regex(PHONE, 'Enter a phone number such as +1-303-555-0105'),
    signature: z.string().trim().max(200, 'Use 200 characters or fewer'),
    days: z
      .array(z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']))
      .min(1, 'Choose at least one day'),
    start: z.string().regex(TIME, 'Use the form 08:00'),
    end: z.string().regex(TIME, 'Use the form 18:00'),
    timezone: z.string().min(1, 'Choose a time zone'),
    outsideHoursAutoReply: z.boolean(),
    outsideHoursMessage: z.string().trim().max(300, 'Use 300 characters or fewer'),
    smsCap: count('the text limit', 100),
    emailCap: count('the email limit', 100),
    notifyInbound: z.boolean(),
    notifyAssignment: z.boolean(),
    notifyMissedCall: z.boolean(),
    notifyFollowUp: z.boolean(),
    notifyConsent: z.boolean(),
    digest: z.enum(['OFF', 'DAILY', 'WEEKLY']),
    footerText: z.string().trim().min(1, 'Add the unsubscribe line').max(300, 'Use 300 characters or fewer'),
    honorKeywords: z.boolean(),
    keywords: z.string(),
    confirmationReply: z
      .string()
      .trim()
      .min(1, 'Write the confirmation reply')
      .max(300, 'Use 300 characters or fewer'),
    addEmailsToSuppression: z.boolean(),
    messagesMonths: count('the months', 120),
    recordingsMonths: count('the months', 120),
    logsMonths: count('the months', 120),
  })
  .superRefine((value, ctx) => {
    if (TIME.test(value.start) && TIME.test(value.end) && value.end <= value.start)
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'The end time must be after the start time' })
    if (value.outsideHoursAutoReply && !value.outsideHoursMessage.trim())
      ctx.addIssue({ code: 'custom', path: ['outsideHoursMessage'], message: 'Write the automatic reply' })
    if (value.honorKeywords && parseKeywords(value.keywords).length === 0)
      ctx.addIssue({
        code: 'custom',
        path: ['keywords'],
        message: 'Add at least one opt-out word, such as STOP',
      })
    if (parseKeywords(value.keywords).some((k) => !/^[A-Z]{2,20}$/.test(k)))
      ctx.addIssue({
        code: 'custom',
        path: ['keywords'],
        message: 'Use single words of letters only, separated by commas',
      })
  })

export type SettingsInput = z.input<typeof settingsSchema>
export type SettingsValues = z.output<typeof settingsSchema>

/** The opt-out words in a comma-separated box: upper case, trimmed, no blanks or repeats. */
export function parseKeywords(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((k) => k.trim().toUpperCase())
        .filter(Boolean),
    ),
  ]
}

export const settingsToForm = (s: CommunicationSettings): SettingsInput => ({
  senderName: s.senderName,
  fromEmail: s.fromEmail,
  replyToEmail: s.replyToEmail,
  smsSenderNumber: s.smsSenderNumber,
  signature: s.signature,
  days: [...s.businessHours.days],
  start: s.businessHours.start,
  end: s.businessHours.end,
  timezone: s.businessHours.timezone,
  outsideHoursAutoReply: s.outsideHoursAutoReply,
  outsideHoursMessage: s.outsideHoursMessage,
  smsCap: s.frequencyCaps.smsPerContactPerWeek,
  emailCap: s.frequencyCaps.emailPerContactPerWeek,
  notifyInbound: s.notifications.newInboundMessage,
  notifyAssignment: s.notifications.assignmentChanged,
  notifyMissedCall: s.notifications.missedCall,
  notifyFollowUp: s.notifications.followUpDue,
  notifyConsent: s.notifications.consentChanged,
  digest: s.notifications.digest,
  footerText: s.unsubscribe.footerText,
  honorKeywords: s.unsubscribe.honorKeywords,
  keywords: s.unsubscribe.optOutKeywords.join(', '),
  confirmationReply: s.unsubscribe.confirmationReply,
  addEmailsToSuppression: s.unsubscribe.addEmailsToSuppression,
  messagesMonths: s.retention.messagesMonths,
  recordingsMonths: s.retention.recordingsMonths,
  logsMonths: s.retention.deliveryLogsMonths,
})

/** The settings a valid form makes. Integration indicators are not editable here and stay as they were. */
export function formToSettings(
  values: SettingsValues,
  current: CommunicationSettings,
  stamp: { at: string; byUserId: string },
): CommunicationSettings {
  return {
    crm: current.crm,
    senderName: values.senderName.trim(),
    fromEmail: values.fromEmail,
    replyToEmail: values.replyToEmail,
    smsSenderNumber: values.smsSenderNumber.trim(),
    signature: values.signature,
    businessHours: { days: values.days, start: values.start, end: values.end, timezone: values.timezone },
    outsideHoursAutoReply: values.outsideHoursAutoReply,
    outsideHoursMessage: values.outsideHoursMessage,
    frequencyCaps: { smsPerContactPerWeek: values.smsCap, emailPerContactPerWeek: values.emailCap },
    notifications: {
      newInboundMessage: values.notifyInbound,
      assignmentChanged: values.notifyAssignment,
      missedCall: values.notifyMissedCall,
      followUpDue: values.notifyFollowUp,
      consentChanged: values.notifyConsent,
      digest: values.digest,
    },
    unsubscribe: {
      footerText: values.footerText,
      honorKeywords: values.honorKeywords,
      optOutKeywords: parseKeywords(values.keywords),
      confirmationReply: values.confirmationReply,
      addEmailsToSuppression: values.addEmailsToSuppression,
    },
    retention: {
      messagesMonths: values.messagesMonths,
      recordingsMonths: values.recordingsMonths,
      deliveryLogsMonths: values.logsMonths,
    },
    integrations: current.integrations,
    updatedAt: stamp.at,
    updatedByUserId: stamp.byUserId,
  }
}
