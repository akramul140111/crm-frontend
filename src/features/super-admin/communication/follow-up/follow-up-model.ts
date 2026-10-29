import { z } from 'zod'
import type { FollowUpDisplay } from '@/features/super-admin/communication/shared/labels'
import type { CrmModule } from '@/lib/crm-module'
import type { FollowUp, StepChannel } from '@/mocks/communication/types'

/** The words each CRM uses for a closed file and for the schedule that follows it. */
export const TERMS: Record<CrmModule, { record: string; records: string; schedule: string; intro: string }> =
  {
    mortgage: {
      record: 'closed loan',
      records: 'Closed loans',
      schedule: 'Post-closing retention playbook',
      intro:
        'After a loan funds, the borrower moves into retention: a referral ask, a refinance check-in and an annual review.',
    },
    realtor: {
      record: 'closed transaction',
      records: 'Closed transactions',
      schedule: 'Past client nurture playbook',
      intro:
        'After a closing, the client moves into past-client nurture: a thank-you, a referral ask and a home anniversary note.',
    },
  }

/** Today's date (YYYY-MM-DD) for the Communication pages. */
export const todayKey = (now: number) => new Date(now).toISOString().slice(0, 10)

/** What a follow-up shows: a scheduled one whose date has passed is overdue. */
export function displayStatus(followUp: FollowUp, today: string): FollowUpDisplay {
  if (followUp.status === 'SCHEDULED' && followUp.dueOn < today) return 'OVERDUE'
  return followUp.status
}

export interface FollowUpSummary {
  upcoming: number
  overdue: number
  completed: number
  skipped: number
}

export function summarizeFollowUps(followUps: readonly FollowUp[], today: string): FollowUpSummary {
  const out: FollowUpSummary = { upcoming: 0, overdue: 0, completed: 0, skipped: 0 }
  for (const f of followUps) {
    const status = displayStatus(f, today)
    if (status === 'SCHEDULED') out.upcoming += 1
    else if (status === 'OVERDUE') out.overdue += 1
    else if (status === 'COMPLETED') out.completed += 1
    else out.skipped += 1
  }
  return out
}

/** The day a follow-up falls due when its closing date and the step's offset are known. */
export function dueDateFor(closedOn: string, offsetDays: number): string {
  return new Date(Date.parse(closedOn) + offsetDays * 86_400_000).toISOString().slice(0, 10)
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The form that adds a follow-up by hand. */
export const addFollowUpSchema = z.object({
  contactId: z.string().min(1, 'Choose a contact'),
  label: z.string().trim().min(1, 'Describe the follow-up').max(80, 'Keep it to 80 characters or fewer'),
  channel: z.enum(['SMS', 'EMAIL', 'CALL']),
  templateId: z.string(),
  dueOn: z.string().regex(DATE, { error: 'Enter the due date', abort: true }),
  assigneeUserId: z.string().min(1, 'Choose who does it'),
})
export type AddFollowUpInput = z.input<typeof addFollowUpSchema>

/** The form that edits a schedule: each step keeps its name, and its timing, channel and template can change. */
export const playbookSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED']),
  steps: z
    .array(
      z.object({
        id: z.string(),
        key: z.string(),
        label: z.string().trim().min(1, 'Name the step').max(80, 'Keep it to 80 characters or fewer'),
        offsetDays: z.coerce
          .number({ error: 'Enter the days as a number' })
          .int('Use whole days')
          .min(0, 'Use 0 or more days')
          .max(3650, 'Use 3,650 days (ten years) or fewer'),
        channel: z.enum(['SMS', 'EMAIL', 'CALL']),
        templateId: z.string(),
      }),
    )
    .min(1, 'A schedule needs at least one step'),
})
export type PlaybookInput = z.input<typeof playbookSchema>
export type PlaybookValues = z.output<typeof playbookSchema>

export const CHANNEL_OPTIONS: { value: StepChannel; label: string }[] = [
  { value: 'SMS', label: 'Text' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'CALL', label: 'Call task' },
]
