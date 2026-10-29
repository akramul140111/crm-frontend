import { z } from 'zod'
import type { Template } from '@/mocks/communication/types'

export const MAX_STEPS = 20
export const MAX_DELAY_HOURS = 8760

/** One step as the forms hold it. The delay is hours after enrolment (or after the campaign starts), as in the sample data. */
export const stepSchema = z.object({
  channel: z.enum(['SMS', 'EMAIL', 'CALL']),
  delayHours: z.coerce
    .number({ error: 'Enter the hours as a number' })
    .int('Use whole hours')
    .min(0, 'Use 0 or more hours')
    .max(MAX_DELAY_HOURS, 'Use 8,760 hours (one year) or fewer'),
  templateId: z.string(),
  condition: z.string().trim().max(120, 'Use 120 characters or fewer'),
})

export type StepInput = z.input<typeof stepSchema>
export type StepValues = z.output<typeof stepSchema>

export const newStep = (channel: StepInput['channel'] = 'SMS'): StepInput => ({
  channel,
  delayHours: '',
  templateId: '',
  condition: '',
})

/** "Right away", "3 hours after the start", "Day 7". */
export function describeDelay(hours: number): string {
  if (hours <= 0) return 'Right away'
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} after the start`
  const days = Math.floor(hours / 24)
  const rest = hours % 24
  return rest === 0 ? `Day ${days}` : `Day ${days}, ${rest} ${rest === 1 ? 'hour' : 'hours'} in`
}

/** The active templates of a channel, plus the one a step already uses (so editing never loses it). */
export function templateChoices(
  templates: readonly Template[],
  channel: 'SMS' | 'EMAIL',
  keepId?: string,
): { value: string; label: string }[] {
  return templates
    .filter((t) => t.channel === channel && (t.status === 'ACTIVE' || t.id === keepId))
    .map((t) => ({
      value: t.id,
      label: t.status === 'ACTIVE' ? t.name : `${t.name} (${t.status.toLowerCase()})`,
    }))
}

/** Steps must run in time order: a step cannot come before the one above it. */
export function stepsOutOfOrder(delays: readonly number[]): number {
  for (let i = 1; i < delays.length; i += 1) if (delays[i] < delays[i - 1]) return i
  return -1
}
