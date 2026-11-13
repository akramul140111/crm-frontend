import { rates } from '@/features/super-admin/communication/campaigns/campaign-form'
import { describeDelay } from '@/features/super-admin/communication/shared/steps'
import type { Campaign, CampaignMetrics, CampaignStatus, Template } from '@/mocks/communication/types'

/** A share as a whole percent, or null when there is nothing to take it of (never "NaN%" or "Infinity%"). */
export const percent = (part: number, whole: number): number | null =>
  whole <= 0 ? null : Math.round((part / whole) * 100)

export interface FunnelStage {
  key: keyof CampaignMetrics
  label: string
  count: number
  /** Share of the people the campaign was meant for, or null when it has none. */
  ofRecipients: number | null
  /** Share of the stage before it, or null for the first stage and when the stage before it is empty. */
  ofPrevious: number | null
}

/**
 * The path a message takes, from the people it was meant for to a reply. Opens and clicks are tracked only for email, so
 * a text campaign has no such stages instead of showing a zero that would read as "nobody opened it".
 */
export function campaignFunnel(c: Pick<Campaign, 'channel' | 'metrics'>): FunnelStage[] {
  const m = c.metrics
  const stages: [keyof CampaignMetrics, string][] = [
    ['recipients', 'Recipients'],
    ['sent', 'Sent'],
    ['delivered', 'Delivered'],
    ...(c.channel === 'EMAIL'
      ? ([
          ['opened', 'Opened'],
          ['clicked', 'Clicked'],
        ] as [keyof CampaignMetrics, string][])
      : []),
    ['replied', 'Replied'],
  ]
  return stages.map(([key, label], index) => ({
    key,
    label,
    count: m[key],
    ofRecipients: percent(m[key], m.recipients),
    ofPrevious: index === 0 ? null : percent(m[key], m[stages[index - 1][0]]),
  }))
}

/** What happened to the people who did not get, or did not keep, the message. */
export function campaignLosses(c: Pick<Campaign, 'metrics'>) {
  const m = c.metrics
  return [
    { key: 'bounced', label: 'Bounced', count: m.bounced, note: 'The address or number did not accept it' },
    {
      key: 'unsubscribed',
      label: 'Unsubscribed',
      count: m.unsubscribed,
      note: 'Asked to stop hearing from us',
    },
    {
      key: 'suppressed',
      label: 'Left out',
      count: m.suppressed,
      note: 'No consent for the channel, or a suppressed address',
    },
  ] as const
}

export interface CampaignRates {
  delivery: number | null
  open: number | null
  click: number | null
  reply: number | null
  bounce: number | null
}

/** The rates of a campaign; a rate with nothing to take it of is null, shown as a dash. */
export function campaignRates(c: Pick<Campaign, 'channel' | 'metrics'>): CampaignRates {
  const m = c.metrics
  const r = rates(m)
  const email = c.channel === 'EMAIL'
  return {
    delivery: percent(m.delivered, m.sent),
    open: email && m.delivered > 0 ? r.open : null,
    click: email && m.delivered > 0 ? r.click : null,
    reply: m.delivered > 0 ? r.reply : null,
    bounce: m.sent > 0 ? r.bounce : null,
  }
}

/** Whether the campaign has sent anything, so its results mean something. */
export const hasResults = (c: Pick<Campaign, 'metrics'>) => c.metrics.sent > 0

export interface StatusAction {
  label: string
  to: CampaignStatus
  /** The one the person most likely wants, shown as the main button. */
  primary?: boolean
}

/** The ways a campaign can move on from its status. Archived ones come back only as a draft. */
export function statusActions(status: CampaignStatus): StatusAction[] {
  switch (status) {
    case 'DRAFT':
    case 'SCHEDULED':
      return [
        { label: 'Activate', to: 'ACTIVE', primary: true },
        { label: 'Archive', to: 'ARCHIVED' },
      ]
    case 'PAUSED':
      return [
        { label: 'Resume', to: 'ACTIVE', primary: true },
        { label: 'Mark completed', to: 'COMPLETED' },
        { label: 'Archive', to: 'ARCHIVED' },
      ]
    case 'ACTIVE':
      return [
        { label: 'Pause', to: 'PAUSED', primary: true },
        { label: 'Mark completed', to: 'COMPLETED' },
        { label: 'Archive', to: 'ARCHIVED' },
      ]
    case 'COMPLETED':
      return [{ label: 'Archive', to: 'ARCHIVED' }]
    case 'ARCHIVED':
      return [{ label: 'Restore as draft', to: 'DRAFT' }]
  }
}

export interface StepView {
  id: string
  order: number
  when: string
  condition: string | null
  /** The template the step sends, or null when the step has none or it is no longer in the CRM. */
  template: Template | null
}

/** The steps in the order they run, each with when it runs and the message it sends. */
export function stepTimeline(c: Pick<Campaign, 'steps'>, templates: readonly Template[]): StepView[] {
  return [...c.steps]
    .sort((a, b) => a.order - b.order)
    .map((step) => ({
      id: step.id,
      order: step.order,
      when: describeDelay(step.delayHours),
      condition: step.condition,
      template: templates.find((t) => t.id === step.templateId) ?? null,
    }))
}

/** "Starts Nov 12, 2026, no end date" in words the page can show under the title. */
export function scheduleWords(
  c: Pick<Campaign, 'startAt' | 'endAt'>,
  format: (iso: string) => string,
): string {
  if (!c.startAt) return c.endAt ? `No start date, ends ${format(c.endAt)}` : 'Not scheduled yet'
  return c.endAt ? `${format(c.startAt)} to ${format(c.endAt)}` : `Starts ${format(c.startAt)}, no end date`
}
