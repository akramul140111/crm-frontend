import { z } from 'zod'
import type { CallRules, CallWindow } from '@/redux/team-admin/call-rules-slice'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const count = (label: string, min: number, max: number) =>
  z.coerce
    .number({ error: `Enter ${label} as a number` })
    .int('Use a whole number')
    .min(min, `Use ${min} or more`)
    .max(max, `Use ${max} or fewer`)

export const callRulesSchema = z
  .object({
    start: z.string().regex(TIME, 'Use the form 08:00'),
    end: z.string().regex(TIME, 'Use the form 20:00'),
    weekendsAllowed: z.boolean(),
    smsPerContactPerWeek: count('the text limit', 1, 100),
    emailPerContactPerWeek: count('the email limit', 1, 100),
    aiVoiceCallsPerContactPerMonth: count('the AI call limit', 0, 50),
  })
  .superRefine((value, ctx) => {
    if (TIME.test(value.start) && TIME.test(value.end) && value.end <= value.start)
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'The window must end after it starts' })
  })

export type CallRulesInput = z.input<typeof callRulesSchema>
export type CallRulesValues = z.output<typeof callRulesSchema>

export const rulesToForm = (rules: CallRules): CallRulesInput => ({
  start: rules.callWindow.start,
  end: rules.callWindow.end,
  weekendsAllowed: rules.callWindow.weekendsAllowed,
  smsPerContactPerWeek: rules.frequencyCaps.smsPerContactPerWeek,
  emailPerContactPerWeek: rules.frequencyCaps.emailPerContactPerWeek,
  aiVoiceCallsPerContactPerMonth: rules.frequencyCaps.aiVoiceCallsPerContactPerMonth,
})

/** Where a moment falls on a contact's own clock: the weekday, and minutes since midnight. */
export function localClock(
  timezone: string,
  at: number,
): { weekday: string; minutes: number; label: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(at))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const hour = Number(get('hour'))
  const minute = Number(get('minute'))
  return {
    weekday: get('weekday'),
    minutes: hour * 60 + minute,
    label: `${get('weekday')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  }
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export type WindowState = 'OPEN' | 'OUTSIDE_HOURS' | 'WEEKEND'

/**
 * Whether a call or text may go to a contact at a moment: inside the window on the contact's own clock, and on a weekday
 * unless weekends are allowed. A contact with no known time zone is read in the account's default, Denver.
 */
export function windowState(
  window: CallWindow,
  timezone: string | null | undefined,
  at: number,
): WindowState {
  const clock = localClock(timezone || 'America/Denver', at)
  if (!window.weekendsAllowed && (clock.weekday === 'Sat' || clock.weekday === 'Sun')) return 'WEEKEND'
  return clock.minutes >= toMinutes(window.start) && clock.minutes < toMinutes(window.end)
    ? 'OPEN'
    : 'OUTSIDE_HOURS'
}

export const WINDOW_LABEL: Record<WindowState, string> = {
  OPEN: 'Can be reached now',
  OUTSIDE_HOURS: 'Outside the window',
  WEEKEND: 'Weekend: not allowed',
}
