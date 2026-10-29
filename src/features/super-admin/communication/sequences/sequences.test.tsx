import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CampaignsPage } from '@/features/super-admin/communication/campaigns/campaigns-page'
import { campaignSchema, rates } from '@/features/super-admin/communication/campaigns/campaign-form'
import { SequencesPage } from '@/features/super-admin/communication/sequences/sequences-page'
import { sequenceSchema } from '@/features/super-admin/communication/sequences/sequence-form'
import { describeDelay, stepsOutOfOrder } from '@/features/super-admin/communication/shared/steps'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { selectCommunication } from '@/redux/communication/communication-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const tableOf = (name: RegExp) => screen.getByRole('table', { name })
const find = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  await user.clear(screen.getByRole('searchbox', { name: label }))
  await user.type(screen.getByRole('searchbox', { name: label }), text)
}

describe('step helpers', () => {
  it('describes a delay in hours and days', () => {
    expect(describeDelay(0)).toBe('Right away')
    expect(describeDelay(1)).toBe('1 hour after the start')
    expect(describeDelay(24)).toBe('Day 1')
    expect(describeDelay(30)).toBe('Day 1, 6 hours in')
    expect(describeDelay(168)).toBe('Day 7')
  })

  it('finds the first step that comes before the one above it', () => {
    expect(stepsOutOfOrder([0, 1, 24, 72])).toBe(-1)
    expect(stepsOutOfOrder([0, 48, 24])).toBe(2)
    expect(stepsOutOfOrder([5])).toBe(-1)
  })
})

describe('sequence and campaign forms', () => {
  const step = { channel: 'SMS', delayHours: 0, templateId: 'tpl', condition: '' }
  const sequence = {
    name: 'S',
    description: '',
    status: 'DRAFT',
    exitOnReply: true,
    respectsCallWindow: true,
    steps: [step],
  }
  it('needs a name, at least one step, a template for a message step and steps in time order', () => {
    expect(sequenceSchema.safeParse(sequence).success).toBe(true)
    expect(sequenceSchema.safeParse({ ...sequence, name: ' ' }).success).toBe(false)
    expect(sequenceSchema.safeParse({ ...sequence, steps: [] }).success).toBe(false)
    expect(sequenceSchema.safeParse({ ...sequence, steps: [{ ...step, templateId: '' }] }).success).toBe(
      false,
    )
    expect(
      sequenceSchema.safeParse({ ...sequence, steps: [{ ...step, channel: 'CALL', templateId: '' }] })
        .success,
    ).toBe(true)
    expect(
      sequenceSchema.safeParse({
        ...sequence,
        steps: [
          { ...step, delayHours: 48 },
          { ...step, delayHours: 24 },
        ],
      }).success,
    ).toBe(false)
    expect(sequenceSchema.safeParse({ ...sequence, steps: [{ ...step, delayHours: -1 }] }).success).toBe(
      false,
    )
    expect(sequenceSchema.safeParse({ ...sequence, steps: [{ ...step, delayHours: 'abc' }] }).success).toBe(
      false,
    )
  })

  const campaign = {
    name: 'C',
    campaignType: 'EMAIL_DRIP',
    channel: 'EMAIL',
    audience: 'People',
    audienceSize: '10',
    status: 'DRAFT',
    startOn: '',
    endOn: '',
    steps: [step],
  }
  it('needs an audience, a size, and a start date when scheduled; the end cannot precede the start', () => {
    expect(campaignSchema.safeParse(campaign).success).toBe(true)
    expect(campaignSchema.safeParse({ ...campaign, audience: '' }).success).toBe(false)
    expect(campaignSchema.safeParse({ ...campaign, audienceSize: '0' }).success).toBe(false)
    expect(campaignSchema.safeParse({ ...campaign, audienceSize: 'many' }).success).toBe(false)
    expect(campaignSchema.safeParse({ ...campaign, status: 'SCHEDULED' }).success).toBe(false)
    expect(
      campaignSchema.safeParse({ ...campaign, startOn: '2026-12-10', endOn: '2026-12-01' }).success,
    ).toBe(false)
  })

  it('works out rates from delivered messages, and none for no deliveries', () => {
    expect(
      rates({
        recipients: 0,
        sent: 0,
        delivered: 0,
        opened: 0,
        clicked: 0,
        replied: 0,
        bounced: 0,
        unsubscribed: 0,
        suppressed: 0,
      }).open,
    ).toBe(0)
    expect(
      rates({
        recipients: 10,
        sent: 10,
        delivered: 8,
        opened: 4,
        clicked: 2,
        replied: 1,
        bounced: 2,
        unsubscribed: 0,
        suppressed: 0,
      }),
    ).toEqual({ open: 50, click: 25, reply: 13, bounce: 20 })
  })
})

describe('Follow-Up Sequences page', () => {
  it('lists the sequences of its CRM with cards that add up', () => {
    renderWithStore(<SequencesPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Follow-Up Sequences' })).toBeInTheDocument()
    expect(card('Sequences')).toHaveTextContent('5')
    expect(card('Active')).toHaveTextContent('2')
    expect(
      within(tableOf(/Follow-up sequences of the/)).getByText('New mortgage lead - 7 day multi-touch'),
    ).toBeInTheDocument()
  })

  it('shows different sequences in the other CRM', () => {
    renderWithStore(<SequencesPage crm="realtor" />)
    expect(screen.queryByText('New mortgage lead - 7 day multi-touch')).not.toBeInTheDocument()
    expect(screen.getByText('New buyer lead - speed to lead')).toBeInTheDocument()
  })

  it('filters by status and finds nothing for an unknown search', async () => {
    const user = userEvent.setup()
    renderWithStore(<SequencesPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Archived' }))
    expect(within(tableOf(/Follow-up sequences of the/)).getAllByRole('row')).toHaveLength(2)
    await find(user, 'Search sequences', 'zzzz')
    expect(screen.getByText('No sequences match')).toBeInTheDocument()
  })

  it('shows the steps, their timing and their templates in the details, and says nothing runs', async () => {
    const user = userEvent.setup()
    renderWithStore(<SequencesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New mortgage lead - 7 day multi-touch' }))
    const sheet = await screen.findByRole('dialog')
    const steps = within(sheet).getByRole('list', { name: 'Sequence steps' })
    expect(within(steps).getAllByRole('listitem')).toHaveLength(5)
    expect(within(steps).getByText(/Day 7/)).toBeInTheDocument()
    expect(within(steps).getByText('Mortgage welcome email')).toBeInTheDocument()
    expect(within(sheet).getByText(/does not run/)).toBeInTheDocument()
  })

  it('pauses an active sequence and activates a paused one', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SequencesPage crm="mortgage" />)
    const status = (id: string) =>
      selectCommunication(store.getState(), 'mortgage').sequences.find((s) => s.id === id)?.status
    await user.click(screen.getByRole('button', { name: 'Actions for Pre-approval document chase' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Pause' }))
    expect(status('mtg_seq_02')).toBe('PAUSED')
    await user.click(screen.getByRole('button', { name: 'Actions for Pre-approval document chase' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activate' }))
    expect(status('mtg_seq_02')).toBe('ACTIVE')
  })

  it('will not activate a sequence whose template is still a draft', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SequencesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Dormant lead rate check' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activate' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').sequences.find((s) => s.id === 'mtg_seq_04')?.status,
    ).toBe('DRAFT')
  })

  it('duplicates and archives a sequence', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SequencesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Pre-approval document chase' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }))
    const data = selectCommunication(store.getState(), 'mortgage')
    const copy = data.sequences.find((s) => s.name === 'Copy of Pre-approval document chase')
    expect(copy).toMatchObject({ status: 'DRAFT', enrollments: { active: 0, completed: 0, exited: 0 } })
    await user.click(screen.getByRole('button', { name: 'Actions for Pre-approval document chase' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').sequences.find((s) => s.id === 'mtg_seq_02')?.status,
    ).toBe('ARCHIVED')
  })

  it('creates a sequence with a step and a template, after validating the form', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SequencesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New sequence' }))
    const dialog = await screen.findByRole('dialog', { name: 'New sequence' })
    await user.click(within(dialog).getByRole('button', { name: 'Create sequence' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Choose a template').length).toBeGreaterThan(0)
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Closing week nudges')
    await user.click(within(dialog).getByRole('combobox', { name: 'Template' }))
    await user.click(await screen.findByRole('option', { name: 'Missed-you snippet' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add step' }))
    const hours = within(dialog).getAllByRole('textbox', { name: 'Hours after start' })
    await user.type(hours[1], '24')
    await user.click(within(dialog).getAllByRole('combobox', { name: 'Channel' })[1])
    await user.click(await screen.findByRole('option', { name: 'Call task' }))
    await user.click(within(dialog).getByRole('button', { name: 'Create sequence' }))
    const created = selectCommunication(store.getState(), 'mortgage').sequences.find(
      (s) => s.name === 'Closing week nudges',
    )
    expect(created?.status).toBe('DRAFT')
    expect(created?.steps.map((s) => [s.channel, s.delayHours, s.createsTask])).toEqual([
      ['SMS', 0, false],
      ['CALL', 24, true],
    ])
    expect(
      selectCommunication(store.getState(), 'realtor').sequences.some(
        (s) => s.name === 'Closing week nudges',
      ),
    ).toBe(false)
  })

  it('rejects steps out of time order', async () => {
    const user = userEvent.setup()
    renderWithStore(<SequencesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New sequence' }))
    const dialog = await screen.findByRole('dialog', { name: 'New sequence' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Backwards')
    await user.click(within(dialog).getByRole('button', { name: 'Add step' }))
    const hours = within(dialog).getAllByRole('textbox', { name: 'Hours after start' })
    await user.clear(hours[0])
    await user.type(hours[0], '48')
    await user.type(hours[1], '24')
    await user.click(within(dialog).getByRole('button', { name: 'Create sequence' }))
    expect(await within(dialog).findByText(/comes before the one above it/)).toBeInTheDocument()
  })
})

describe('Drip & Nurture Campaigns page', () => {
  it('lists the campaigns with cards and a chart', () => {
    renderWithStore(<CampaignsPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Drip & Nurture Campaigns' })).toBeInTheDocument()
    expect(card('Active campaigns')).toHaveTextContent('2')
    expect(card('Scheduled')).toHaveTextContent('1')
    expect(screen.getByText('Engagement by campaign')).toBeInTheDocument()
  })

  it('keeps the CRMs apart', () => {
    renderWithStore(<CampaignsPage crm="realtor" />)
    expect(screen.getByText('Monthly market update')).toBeInTheDocument()
    expect(screen.queryByText('Rate watch - past leads')).not.toBeInTheDocument()
  })

  it('shows results and steps in the details, labelled as sample data', async () => {
    const user = userEvent.setup()
    renderWithStore(<CampaignsPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Rate watch - past leads' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Results (sample data)')).toBeInTheDocument()
    expect(within(sheet).getByText('Only if: Opened the previous email')).toBeInTheDocument()
    expect(within(sheet).getByText(/leaves out|are left out/)).toBeInTheDocument()
  })

  it('pauses an active campaign, and activates a scheduled one', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CampaignsPage crm="mortgage" />)
    const status = (id: string) =>
      selectCommunication(store.getState(), 'mortgage').campaigns.find((c) => c.id === id)?.status
    await user.click(screen.getByRole('button', { name: 'Actions for Rate watch - past leads' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Pause' }))
    expect(status('mtg_cmp_01')).toBe('PAUSED')
    await user.click(screen.getByRole('button', { name: 'Actions for Annual mortgage review' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activate' }))
    expect(status('mtg_cmp_03')).toBe('ACTIVE')
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    renderWithStore(<CampaignsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Completed' }))
    expect(within(tableOf(/Campaigns of the/)).getAllByRole('row')).toHaveLength(2)
    await find(user, 'Search campaigns', 'zzzz')
    expect(screen.getByText('No campaigns match')).toBeInTheDocument()
  })

  it('creates a campaign, validating the audience first', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CampaignsPage crm="realtor" />)
    await user.click(screen.getByRole('button', { name: 'New campaign' }))
    const dialog = await screen.findByRole('dialog', { name: 'New campaign' })
    await user.click(within(dialog).getByRole('button', { name: 'Create campaign' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(within(dialog).getByText('Describe who receives it')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Fall open houses')
    await user.type(within(dialog).getByRole('textbox', { name: 'Audience' }), 'Buyers near Wash Park')
    await user.type(within(dialog).getByRole('textbox', { name: 'Estimated audience size' }), '75')
    await user.click(within(dialog).getByRole('combobox', { name: 'Template' }))
    await user.click(await screen.findByRole('option', { name: 'Open house follow-up' }))
    await user.click(within(dialog).getByRole('button', { name: 'Create campaign' }))
    const created = selectCommunication(store.getState(), 'realtor').campaigns.find(
      (c) => c.name === 'Fall open houses',
    )
    expect(created).toMatchObject({ status: 'DRAFT', audienceSize: 75, channel: 'EMAIL' })
    expect(
      selectCommunication(store.getState(), 'mortgage').campaigns.some((c) => c.name === 'Fall open houses'),
    ).toBe(false)
  })
})
