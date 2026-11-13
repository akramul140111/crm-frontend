import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DeliveryLogsPage } from '@/features/super-admin/communication/delivery-logs/delivery-logs-page'
import { SmsInboxPage } from '@/features/super-admin/communication/inbox/sms-inbox-page'
import { buildTimeline } from '@/features/super-admin/communication/timeline/timeline-model'
import { TimelinePage } from '@/features/super-admin/communication/timeline/timeline-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import { selectCommunication } from '@/redux/communication/communication-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: /Delivery logs of the/ })

describe('timeline model', () => {
  it('is newest first and covers messages, calls, consent, changes and follow-ups', () => {
    const events = buildTimeline('mortgage', mortgageCommunication)
    const times = events.map((e) => Date.parse(e.at))
    expect([...times].sort((a, b) => b - a)).toEqual(times)
    const kinds = new Set(events.map((e) => e.kind))
    for (const kind of [
      'SMS',
      'EMAIL',
      'VOICEMAIL',
      'CALL',
      'CONSENT',
      'ASSIGNMENT',
      'STATUS_CHANGE',
      'NOTE',
      'FOLLOW_UP',
    ] as const)
      expect(kinds.has(kind)).toBe(true)
  })

  it('only mentions contacts of its own CRM, and links stay inside that CRM', () => {
    const mortgageIds = new Set(mortgageCommunication.contacts.map((c) => c.id))
    const events = buildTimeline('mortgage', mortgageCommunication)
    expect(events.every((e) => mortgageIds.has(e.contactId))).toBe(true)
    expect(events.every((e) => e.href === null || e.href.startsWith('/super-admin/mortgage/'))).toBe(true)
    const realtor = buildTimeline('realtor', realtorCommunication)
    expect(realtor.every((e) => e.href === null || e.href.startsWith('/super-admin/realtor/'))).toBe(true)
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length)
  })

  it('shows a blocked message as blocked with its reason, not as sent', () => {
    const blocked = buildTimeline('mortgage', mortgageCommunication).filter((e) =>
      e.title.includes('blocked'),
    )
    expect(blocked.length).toBeGreaterThan(0)
    expect(blocked.every((e) => /consent|do-not|suppressed/i.test(e.detail))).toBe(true)
  })
})

describe('Delivery Logs page', () => {
  it('labels every event as mock and says no provider confirmed it', () => {
    renderWithStore(<DeliveryLogsPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Delivery Logs' })).toBeInTheDocument()
    expect(screen.getByText('Mock events, not provider reports')).toBeInTheDocument()
    expect(within(table()).getAllByText('Sample data').length).toBeGreaterThan(0)
  })

  it('has tabs for SMS and Email that narrow the table', async () => {
    const user = userEvent.setup()
    renderWithStore(<DeliveryLogsPage crm="mortgage" />)
    const total = Number(card('Messages').querySelector('[data-slot="stat-value"]')?.textContent)
    await user.click(screen.getByRole('tab', { name: 'Email' }))
    const emails = Number(card('Messages').querySelector('[data-slot="stat-value"]')?.textContent)
    await user.click(screen.getByRole('tab', { name: 'SMS' }))
    const texts = Number(card('Messages').querySelector('[data-slot="stat-value"]')?.textContent)
    expect(emails + texts).toBe(total)
    expect(emails).toBeGreaterThan(0)
    expect(texts).toBeGreaterThan(0)
  })

  it('filters by status and shows the failure reason in the details', async () => {
    const user = userEvent.setup()
    renderWithStore(<DeliveryLogsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Blocked before sending' }))
    await user.click(within(table()).getAllByRole('button', { name: /Daniel Brooks|Elena Vasquez/ })[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Why it was blocked')).toBeInTheDocument()
    expect(within(sheet).getByText('No: this is a mock event')).toBeInTheDocument()
  })

  it('shows email engagement for an email and a provider only for email', async () => {
    const user = userEvent.setup()
    renderWithStore(<DeliveryLogsPage crm="mortgage" />)
    await user.click(screen.getByRole('tab', { name: 'Email' }))
    await user.click(within(within(table()).getAllByRole('row')[1]).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Email engagement (mock)')).toBeInTheDocument()
    expect(within(sheet).getByText('MOCK_EMAIL_PROVIDER')).toBeInTheDocument()
  })

  it('filters by a date range, and complains about a backwards one', async () => {
    const user = userEvent.setup()
    renderWithStore(<DeliveryLogsPage crm="mortgage" />)
    await user.type(screen.getByLabelText('Sent from'), '2030-01-01')
    expect(screen.getByText('No delivery events match')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Sent to'), '2029-01-01')
    expect(screen.getByText(/start date is after the end date/)).toBeInTheDocument()
  })

  it('adds a simulated row when a reply is written in the inbox, in this CRM only', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: /Michael Turner/ }))
    await user.type(screen.getByRole('textbox', { name: 'Text reply' }), 'Ok')
    await user.click(screen.getByRole('button', { name: 'Send text' }))
    const mortgage = selectCommunication(store.getState(), 'mortgage').deliveryLogs
    expect(mortgage.filter((l) => l.origin === 'SIMULATED')).toHaveLength(1)
    expect(
      selectCommunication(store.getState(), 'realtor').deliveryLogs.filter((l) => l.origin === 'SIMULATED'),
    ).toHaveLength(0)
  })

  it('shows only the logs of its own CRM', () => {
    renderWithStore(<DeliveryLogsPage crm="realtor" />)
    expect(within(table()).queryByText('Michael Turner')).not.toBeInTheDocument()
  })
})

describe('Conversation Timeline page', () => {
  it('lists events of its CRM, grouped by day, with links to records', () => {
    renderWithStore(<TimelinePage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Conversation Timeline' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Open record' }).length).toBeGreaterThan(0)
    expect(screen.queryByText('Chloe Martin')).not.toBeInTheDocument()
  })

  it('filters by contact, event type and search', async () => {
    const user = userEvent.setup()
    renderWithStore(<TimelinePage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Contact' }))
    await user.click(await screen.findByRole('option', { name: 'Daniel Brooks' }))
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('data-kind'))
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((li) => li.textContent?.includes('Daniel Brooks'))).toBe(true)
    await user.click(screen.getByRole('combobox', { name: 'Event type' }))
    await user.click(await screen.findByRole('option', { name: 'Consent change' }))
    expect(
      screen
        .getAllByRole('listitem')
        .filter((li) => li.getAttribute('data-kind') !== 'CONSENT' && li.hasAttribute('data-kind')),
    ).toHaveLength(0)
    await user.type(screen.getByRole('searchbox', { name: 'Search the timeline' }), 'zzzz')
    expect(screen.getByText('No events match')).toBeInTheDocument()
  })

  it('filters by tenant and by date', async () => {
    const user = userEvent.setup()
    renderWithStore(<TimelinePage crm="mortgage" />)
    await user.type(screen.getByLabelText('Event from'), '2040-01-01')
    expect(screen.getByText('No events match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await user.click(screen.getByRole('combobox', { name: 'Tenant' }))
    expect((await screen.findAllByRole('option')).length).toBeGreaterThan(2)
  })

  it('shows a reply written in the inbox as a simulated event', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(
      <>
        <SmsInboxPage crm="mortgage" />
        <TimelinePage crm="mortgage" />
      </>,
    )
    await user.click(screen.getByRole('button', { name: /Michael Turner/ }))
    await user.type(screen.getByRole('textbox', { name: 'Text reply' }), 'Timeline check')
    await user.click(screen.getByRole('button', { name: 'Send text' }))
    expect(screen.getAllByText('Simulated').length).toBeGreaterThan(0)
    expect(selectCommunication(store.getState(), 'mortgage').messages.at(-1)?.body).toBe('Timeline check')
  })
})
