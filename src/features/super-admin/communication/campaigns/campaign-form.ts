import { z } from 'zod'
import { MAX_STEPS, stepSchema, stepsOutOfOrder } from '@/features/super-admin/communication/shared/steps'
import type { CrmModule } from '@/lib/crm-module'
import type { Campaign, CampaignMetrics } from '@/mocks/communication/types'

const DATE = /^\d{4}-\d{2}-\d{2}$/

export const CAMPAIGN_TYPES = {
  EMAIL_DRIP: 'Drip',
  RE_ENGAGEMENT: 'Re-engagement',
  MARKET_UPDATE: 'Market update',
  OPEN_HOUSE_INVITE: 'Open house invite',
  NEW_LISTING: 'New listing',
} as const

/** The campaign types that fit each CRM: open houses and listings are a Realtor matter. */
export const TYPES_FOR: Record<CrmModule, readonly (keyof typeof CAMPAIGN_TYPES)[]> = {
  mortgage: ['EMAIL_DRIP', 'RE_ENGAGEMENT'],
  realtor: ['EMAIL_DRIP', 'RE_ENGAGEMENT', 'MARKET_UPDATE', 'OPEN_HOUSE_INVITE', 'NEW_LISTING'],
}

export const campaignSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(80, 'Keep the name to 80 characters or fewer'),
    campaignType: z.enum([
      'EMAIL_DRIP',
      'RE_ENGAGEMENT',
      'MARKET_UPDATE',
      'OPEN_HOUSE_INVITE',
      'NEW_LISTING',
    ]),
    channel: z.enum(['SMS', 'EMAIL']),
    audience: z
      .string()
      .trim()
      .min(1, 'Describe who receives it')
      .max(120, 'Keep it to 120 characters or fewer'),
    audienceSize: z.coerce
      .number({ error: 'Enter the audience size as a number' })
      .int('Use a whole number')
      .min(1, 'Use 1 or more')
      .max(1_000_000, 'Use 1,000,000 or fewer'),
    status: z.enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED']),
    startOn: z.string().refine((v) => v === '' || DATE.test(v), 'Enter a valid start date'),
    endOn: z.string().refine((v) => v === '' || DATE.test(v), 'Enter a valid end date'),
    steps: z
      .array(stepSchema)
      .min(1, 'Add at least one step')
      .max(MAX_STEPS, `Use ${MAX_STEPS} steps or fewer`),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'SCHEDULED' && !value.startOn)
      ctx.addIssue({ code: 'custom', path: ['startOn'], message: 'A scheduled campaign needs a start date' })
    if (value.startOn && value.endOn && value.endOn < value.startOn)
      ctx.addIssue({ code: 'custom', path: ['endOn'], message: 'The end date is before the start date' })
    value.steps.forEach((step, index) => {
      if (!step.templateId)
        ctx.addIssue({ code: 'custom', path: ['steps', index, 'templateId'], message: 'Choose a template' })
    })
    const bad = stepsOutOfOrder(value.steps.map((s) => s.delayHours))
    if (bad >= 0)
      ctx.addIssue({
        code: 'custom',
        path: ['steps', bad, 'delayHours'],
        message: 'This step comes before the one above it. Use more hours, or move it up.',
      })
  })

export type CampaignInput = z.input<typeof campaignSchema>
export type CampaignValues = z.output<typeof campaignSchema>

export const emptyCampaignForm = (crm: CrmModule): CampaignInput => ({
  name: '',
  campaignType: crm === 'mortgage' ? 'EMAIL_DRIP' : 'MARKET_UPDATE',
  channel: 'EMAIL',
  audience: '',
  audienceSize: '',
  status: 'DRAFT',
  startOn: '',
  endOn: '',
  steps: [{ channel: 'EMAIL', delayHours: 0, templateId: '', condition: '' }],
})

export const campaignToForm = (c: Campaign): CampaignInput => ({
  name: c.name,
  campaignType: c.campaignType,
  channel: c.channel,
  audience: c.audience,
  audienceSize: c.audienceSize,
  status: c.status,
  startOn: c.startAt ? c.startAt.slice(0, 10) : '',
  endOn: c.endAt ? c.endAt.slice(0, 10) : '',
  steps: c.steps.map((s) => ({
    channel: c.channel,
    delayHours: s.delayHours,
    templateId: s.templateId ?? '',
    condition: s.condition ?? '',
  })),
})

export const campaignNameTaken = (campaigns: readonly Campaign[], name: string, ignoreId?: string) =>
  campaigns.some((c) => c.id !== ignoreId && c.name.trim().toLowerCase() === name.trim().toLowerCase())

const ZERO: CampaignMetrics = {
  recipients: 0,
  sent: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  replied: 0,
  bounced: 0,
  unsubscribed: 0,
  suppressed: 0,
}

/** The campaign a valid form makes. Its numbers stay as they were; a new campaign has none yet. */
export function formToCampaign(
  values: CampaignValues,
  base: { id: string; crm: CrmModule; existing?: Campaign },
  stamp: { at: string; byUserId: string },
): Campaign {
  return {
    id: base.id,
    crm: base.crm,
    name: values.name.trim(),
    campaignType: values.campaignType,
    channel: values.channel,
    audience: values.audience,
    audienceSize: values.audienceSize,
    status: values.status,
    steps: values.steps.map((s, i) => ({
      id: `${base.id}_s${i + 1}`,
      order: i + 1,
      triggerType: s.condition ? 'EVENT' : 'TIME_DELAY',
      delayHours: s.delayHours,
      condition: s.condition || null,
      templateId: s.templateId || null,
    })),
    startAt: values.startOn ? `${values.startOn}T09:00:00.000Z` : null,
    endAt: values.endOn ? `${values.endOn}T17:00:00.000Z` : null,
    metrics: base.existing?.metrics ?? { ...ZERO, recipients: values.audienceSize },
    createdByUserId: base.existing?.createdByUserId ?? stamp.byUserId,
    createdAt: base.existing?.createdAt ?? stamp.at,
  }
}

/** Rates for the table: opened and clicked as a share of delivered. */
export function rates(m: CampaignMetrics) {
  const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 100))
  return {
    open: pct(m.opened, m.delivered),
    click: pct(m.clicked, m.delivered),
    reply: pct(m.replied, m.delivered),
    bounce: pct(m.bounced, m.sent),
  }
}
