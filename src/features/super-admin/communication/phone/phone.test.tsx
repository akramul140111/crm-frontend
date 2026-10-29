import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CallLogsPage } from '@/features/super-admin/communication/phone/call-logs-page'
import {
  contactByNumber,
  digitsOf,
  formatTyped,
  summarizeCalls,
} from '@/features/super-admin/communication/phone/phone-model'
import { WebPhonePage } from '@/features/super-admin/communication/phone/web-phone-page'
import { formatClock } from '@/features/super-admin/communication/shared/format'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageCalls, mortgageContacts } from '@/mocks/communication/mortgage'
import { selectCommunication } from '@/redux/communication/communication-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

afterEach(() => vi.useRealTimers())

describe('phone model', () => {
  it('compares numbers by their digits, with or without the country code', () => {
    expect(digitsOf('+1-303-555-0146')).toBe('3035550146')
    expect(contactByNumber(mortgageContacts, '(303) 555-0146')?.fullName).toBe('Michael Turner')
    expect(contactByNumber(mortgageContacts, '3035550146')?.fullName).toBe('Michael Turner')
  })

  it('finds no contact for a short, empty or unknown number', () => {
    expect(contactByNumber(mortgageContacts, '')).toBeUndefined()
    expect(contactByNumber(mortgageContacts, '555')).toBeUndefined()
    expect(contactByNumber(mortgageContacts, '720-555-0114')).toBeUndefined()
  })

  it('formats what is typed and the length of a call', () => {
    expect(formatTyped('30355')).toBe('(303) 55')
    expect(formatTyped('3035550146')).toBe('(303) 555-0146')
    expect(formatClock(402)).toBe('6:42')
    expect(formatClock(9)).toBe('0:09')
    expect(formatClock(3725)).toBe('1:02:05')
  })

  it('counts calls by outcome, and the average talk time of connected calls only', () => {
    const summary = summarizeCalls(mortgageCalls)
    expect(summary.total).toBe(mortgageCalls.length)
    expect(summary.connected + summary.missed + summary.notPlaced).toBe(summary.total)
    expect(summarizeCalls([]).averageSeconds).toBe(0)
  })
})

describe('Web Phone / Dialer', () => {
  it('says it is a practice dialer and links to Call Routing instead of repeating it', () => {
    renderWithStore(<WebPhonePage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Web Phone / Dialer' })).toBeInTheDocument()
    expect(screen.getByText('Practice mode')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Call Routing' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/call-routing',
    )
  })

  it('types digits on the dial pad and clears them', async () => {
    const user = userEvent.setup()
    renderWithStore(<WebPhonePage crm="mortgage" />)
    for (const key of ['3', '0', '3']) await user.click(screen.getByRole('button', { name: `Digit ${key}` }))
    expect(screen.getByTestId('dial-display')).toHaveTextContent('303')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByTestId('dial-display').textContent?.trim()).toBe('')
  })

  it('refuses a number that is not a contact of this CRM', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<WebPhonePage crm="mortgage" />)
    for (const key of '7205550114') await user.click(screen.getByRole('button', { name: `Digit ${key}` }))
    await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
    expect(screen.getByText(/not a contact of this CRM/)).toBeInTheDocument()
    expect(selectCommunication(store.getState(), 'mortgage').calls).toHaveLength(mortgageCalls.length)
  })

  it('cannot find a contact of the other CRM in the search', async () => {
    const user = userEvent.setup()
    renderWithStore(<WebPhonePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Chloe')
    expect(screen.getByText('No contact of this CRM matches.')).toBeInTheDocument()
  })

  it('runs a simulated call with a timer and saves a call log marked simulated', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<WebPhonePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Michael')
    await user.click(await screen.findByRole('button', { name: /Michael Turner/ }))
    expect(screen.getByText('Granted')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
    expect(screen.getByRole('timer')).toHaveTextContent('0:00')
    await user.click(screen.getByRole('button', { name: 'Skip 1 minute' }))
    expect(screen.getByRole('timer')).toHaveTextContent('1:00')
    await user.click(screen.getByRole('button', { name: 'End call' }))
    await user.type(screen.getByRole('textbox', { name: 'Call note' }), 'Confirmed the date')
    await user.click(screen.getByRole('button', { name: 'Save call log' }))
    const call = selectCommunication(store.getState(), 'mortgage').calls[0]
    expect(call).toMatchObject({
      contactId: 'mtg_ct_01',
      disposition: 'CONNECTED',
      simulated: true,
      summary: 'Confirmed the date',
      recording: null,
    })
    expect(call.durationSeconds).toBeGreaterThanOrEqual(60)
  })

  it('counts seconds while connected', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithStore(<WebPhonePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Michael')
    await user.click(await screen.findByRole('button', { name: /Michael Turner/ }))
    await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByRole('timer').textContent).not.toBe('0:00')
  })

  it('stops a call to a contact on the do-not-call list and logs it as not placed', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<WebPhonePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Hannah')
    await user.click(await screen.findByRole('button', { name: /Hannah Cole/ }))
    expect(screen.getByText('This call would be stopped')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(selectCommunication(store.getState(), 'mortgage').calls[0]).toMatchObject({
      disposition: 'NOT_PLACED',
      blockReason: 'INTERNAL_DNC',
      simulated: true,
    })
  })

  it('does not open a microphone or play audio', () => {
    const { container } = renderWithStore(<WebPhonePage crm="mortgage" />)
    expect(container.querySelector('audio, video')).toBeNull()
    expect('getUserMedia' in (navigator.mediaDevices ?? {})).toBe(false)
  })

  it('lists recent calls of its own CRM only', () => {
    renderWithStore(<WebPhonePage crm="realtor" />)
    const recent = screen.getByRole('list', { name: 'Recent calls' })
    expect(within(recent).queryByText('Michael Turner')).not.toBeInTheDocument()
    expect(within(recent).getAllByRole('listitem').length).toBeGreaterThan(0)
  })
})

describe('Call Logs & Recordings', () => {
  const table = () => screen.getByRole('table', { name: /Call logs of the/ })
  const rows = () => within(table()).getAllByRole('row').slice(1)

  it('lists the calls of its CRM with cards that add up', () => {
    renderWithStore(<CallLogsPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Call Logs & Recordings' })).toBeInTheDocument()
    expect(card('Total calls')).toHaveTextContent(String(mortgageCalls.length))
    expect(rows()).toHaveLength(8)
    expect(screen.getByText(`Showing 1 to 8 of ${mortgageCalls.length} calls`)).toBeInTheDocument()
  })

  it('filters by outcome and shows an empty state when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallLogsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Outcome' }))
    await user.click(await screen.findByRole('option', { name: 'Not placed' }))
    expect(rows().length).toBe(mortgageCalls.filter((c) => c.disposition === 'NOT_PLACED').length)
    await user.type(screen.getByRole('searchbox', { name: 'Search call logs' }), 'zzzz')
    expect(screen.getByText('No calls match')).toBeInTheDocument()
  })

  it('warns about a start date after the end date', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallLogsPage crm="mortgage" />)
    await user.type(screen.getByLabelText('Started from'), '2026-10-10')
    await user.type(screen.getByLabelText('Started to'), '2026-10-01')
    expect(screen.getByText(/start date is after the end date/)).toBeInTheDocument()
    expect(screen.getByText('No calls match')).toBeInTheDocument()
  })

  it('shows recording details only, with no audio player', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallLogsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Recording' }))
    await user.click(await screen.findByRole('option', { name: 'Has recording details' }))
    await user.click(
      within(table()).getAllByRole('button', { name: /Michael Turner|Aisha Rahman|Sophie Lang/ })[0],
    )
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Mock recording: details only')).toBeInTheDocument()
    expect(within(sheet).getByText(/no audio to play/)).toBeInTheDocument()
    expect(sheet.querySelector('audio')).toBeNull()
  })

  it('edits the note of a call', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CallLogsPage crm="mortgage" />)
    await user.click(screen.getAllByRole('button', { name: /Actions for .* call/ })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Edit note' }))
    const sheet = await screen.findByRole('dialog')
    const box = within(sheet).getByRole('textbox', { name: 'Call note' })
    await user.clear(box)
    await user.type(box, 'Updated note')
    await user.click(within(sheet).getByRole('button', { name: 'Save note' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').calls.some((c) => c.summary === 'Updated note'),
    ).toBe(true)
  })

  it('shows different calls in the other CRM', () => {
    renderWithStore(<CallLogsPage crm="realtor" />)
    expect(within(table()).queryByText('Michael Turner')).not.toBeInTheDocument()
    expect(card('Total calls')).toHaveTextContent('14')
  })
})
