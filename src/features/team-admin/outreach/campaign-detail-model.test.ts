import { describe, expect, it } from 'vitest'
import {
  campaignFunnel,
  campaignLosses,
  campaignRates,
  hasResults,
  percent,
  scheduleWords,
  statusActions,
  stepTimeline,
} from '@/features/team-admin/outreach/campaign-detail-model'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import type { Campaign, CampaignMetrics, CampaignStatus, Template } from '@/mocks/communication/types'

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
const campaign = (patch: Partial<Campaign> = {}): Campaign => ({
  ...mortgageCommunication.campaigns[0],
  ...patch,
})
const email = campaign({
  channel: 'EMAIL',
  metrics: {
    ...ZERO,
    recipients: 200,
    sent: 190,
    delivered: 180,
    opened: 90,
    clicked: 30,
    replied: 9,
    bounced: 10,
    unsubscribed: 2,
    suppressed: 10,
  },
})
const text = campaign({
  channel: 'SMS',
  metrics: {
    ...ZERO,
    recipients: 100,
    sent: 100,
    delivered: 95,
    opened: 0,
    clicked: 0,
    replied: 19,
    bounced: 5,
    unsubscribed: 1,
    suppressed: 0,
  },
})

describe('percent', () => {
  it('rounds to a whole percent', () => {
    expect(percent(1, 3)).toBe(33)
    expect(percent(2, 3)).toBe(67)
    expect(percent(5, 5)).toBe(100)
    expect(percent(0, 5)).toBe(0)
  })

  it('is null, never NaN or Infinity, when there is nothing to take it of', () => {
    expect(percent(0, 0)).toBeNull()
    expect(percent(5, 0)).toBeNull()
    expect(percent(5, -1)).toBeNull()
  })
})

describe('the funnel', () => {
  it('goes from recipients to replies, with each step as a share of the recipients and of the step before', () => {
    const stages = campaignFunnel(email)
    expect(stages.map((s) => s.label)).toEqual([
      'Recipients',
      'Sent',
      'Delivered',
      'Opened',
      'Clicked',
      'Replied',
    ])
    expect(stages[0]).toMatchObject({ count: 200, ofRecipients: 100, ofPrevious: null })
    expect(stages[1]).toMatchObject({ count: 190, ofRecipients: 95, ofPrevious: 95 })
    expect(stages[3]).toMatchObject({ count: 90, ofRecipients: 45, ofPrevious: 50 })
    expect(stages[5]).toMatchObject({ count: 9, ofRecipients: 5, ofPrevious: 30 })
  })

  it('leaves out opens and clicks for a text campaign, which cannot track them', () => {
    expect(campaignFunnel(text).map((s) => s.label)).toEqual(['Recipients', 'Sent', 'Delivered', 'Replied'])
  })

  it('has no shares at all for a campaign that has not started', () => {
    const stages = campaignFunnel(campaign({ channel: 'EMAIL', metrics: ZERO }))
    expect(stages.every((s) => s.count === 0 && s.ofRecipients === null)).toBe(true)
    expect(stages.every((s) => s.ofPrevious === null)).toBe(true)
  })

  it('has no share of a step whose earlier step is empty', () => {
    const stages = campaignFunnel(
      campaign({ channel: 'EMAIL', metrics: { ...ZERO, recipients: 50, sent: 0, delivered: 0 } }),
    )
    expect(stages[1]).toMatchObject({ ofRecipients: 0, ofPrevious: 0 })
    expect(stages[2]).toMatchObject({ ofRecipients: 0, ofPrevious: null })
  })

  it('works for every campaign of both CRMs, with no impossible share', () => {
    for (const c of [...mortgageCommunication.campaigns, ...realtorCommunication.campaigns])
      for (const stage of campaignFunnel(c)) {
        expect(Number.isFinite(stage.count), c.id).toBe(true)
        for (const share of [stage.ofRecipients, stage.ofPrevious])
          if (share !== null) expect(share, `${c.id} ${stage.key}`).toBeGreaterThanOrEqual(0)
      }
  })
})

describe('the rates', () => {
  it('works them out from the right base', () => {
    expect(campaignRates(email)).toEqual({ delivery: 95, open: 50, click: 17, reply: 5, bounce: 5 })
  })

  it('has no open or click rate for text, and dashes for a campaign that sent nothing', () => {
    expect(campaignRates(text)).toMatchObject({ open: null, click: null, reply: 20, delivery: 95 })
    expect(campaignRates(campaign({ channel: 'EMAIL', metrics: ZERO }))).toEqual({
      delivery: null,
      open: null,
      click: null,
      reply: null,
      bounce: null,
    })
  })

  it('knows whether there are results', () => {
    expect(hasResults(email)).toBe(true)
    expect(hasResults(campaign({ metrics: ZERO }))).toBe(false)
  })
})

describe('what did not get through', () => {
  it('lists bounced, unsubscribed and left out, each with a reason', () => {
    const losses = campaignLosses(email)
    expect(losses.map((l) => [l.key, l.count])).toEqual([
      ['bounced', 10],
      ['unsubscribed', 2],
      ['suppressed', 10],
    ])
    expect(losses.every((l) => l.note.length > 0)).toBe(true)
  })
})

describe('what a status can become', () => {
  const labels = (status: CampaignStatus) => statusActions(status).map((a) => `${a.label}>${a.to}`)

  it('offers each status its own next steps', () => {
    expect(labels('DRAFT')).toEqual(['Activate>ACTIVE', 'Archive>ARCHIVED'])
    expect(labels('SCHEDULED')).toEqual(['Activate>ACTIVE', 'Archive>ARCHIVED'])
    expect(labels('PAUSED')).toEqual(['Resume>ACTIVE', 'Mark completed>COMPLETED', 'Archive>ARCHIVED'])
    expect(labels('ACTIVE')).toEqual(['Pause>PAUSED', 'Mark completed>COMPLETED', 'Archive>ARCHIVED'])
    expect(labels('COMPLETED')).toEqual(['Archive>ARCHIVED'])
    expect(labels('ARCHIVED')).toEqual(['Restore as draft>DRAFT'])
  })

  it('has one main action for a campaign that can move on, and none for a finished one', () => {
    for (const status of ['DRAFT', 'SCHEDULED', 'PAUSED', 'ACTIVE'] as const)
      expect(
        statusActions(status).filter((a) => a.primary),
        status,
      ).toHaveLength(1)
    for (const status of ['COMPLETED', 'ARCHIVED'] as const)
      expect(
        statusActions(status).filter((a) => a.primary),
        status,
      ).toHaveLength(0)
  })

  it('never offers a status the campaign already has', () => {
    for (const status of ['DRAFT', 'SCHEDULED', 'PAUSED', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const)
      expect(statusActions(status).some((a) => a.to === status)).toBe(false)
  })
})

describe('the steps', () => {
  const template = (id: string): Template => ({ ...mortgageCommunication.templates[0], id })

  it('are in the order they run, each with when it runs and its template', () => {
    const c = campaign({
      steps: [
        {
          id: 's2',
          order: 2,
          triggerType: 'TIME_DELAY',
          delayHours: 72,
          condition: 'Opened the first email',
          templateId: 't2',
        },
        { id: 's1', order: 1, triggerType: 'TIME_DELAY', delayHours: 0, condition: null, templateId: 't1' },
      ],
    })
    const steps = stepTimeline(c, [template('t1'), template('t2')])
    expect(steps.map((s) => [s.order, s.when, s.condition, s.template?.id])).toEqual([
      [1, 'Right away', null, 't1'],
      [2, 'Day 3', 'Opened the first email', 't2'],
    ])
  })

  it('say so when a template is missing or not chosen, and do not change the campaign', () => {
    const c = campaign({
      steps: [
        { id: 's1', order: 1, triggerType: 'TIME_DELAY', delayHours: 5, condition: null, templateId: null },
      ],
    })
    expect(stepTimeline(c, [])[0]).toMatchObject({ when: '5 hours after the start', template: null })
    expect(stepTimeline(campaign({ steps: [] }), [])).toEqual([])
    const before = JSON.stringify(c.steps)
    stepTimeline(c, [])
    expect(JSON.stringify(c.steps)).toBe(before)
  })
})

describe('the schedule in words', () => {
  const fmt = (iso: string) => iso.slice(0, 10)
  it('says what is known', () => {
    expect(scheduleWords({ startAt: null, endAt: null }, fmt)).toBe('Not scheduled yet')
    expect(scheduleWords({ startAt: '2026-11-12T00:00:00Z', endAt: null }, fmt)).toBe(
      'Starts 2026-11-12, no end date',
    )
    expect(scheduleWords({ startAt: '2026-11-12T00:00:00Z', endAt: '2026-12-01T00:00:00Z' }, fmt)).toBe(
      '2026-11-12 to 2026-12-01',
    )
    expect(scheduleWords({ startAt: null, endAt: '2026-12-01T00:00:00Z' }, fmt)).toBe(
      'No start date, ends 2026-12-01',
    )
  })
})
