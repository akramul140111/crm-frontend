import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EmailInboxPage } from '@/features/super-admin/communication/inbox/email-inbox-page'
import { buildRows } from '@/features/super-admin/communication/inbox/inbox-model'
import { SmsInboxPage } from '@/features/super-admin/communication/inbox/sms-inbox-page'
import { TeamInboxPage } from '@/features/super-admin/communication/inbox/team-inbox-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { selectCommunication } from '@/redux/communication/communication-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

const list = () => screen.getByRole('list', { name: /List of/ })
const names = () =>
  within(list())
    .getAllByRole('button')
    .map((b) => b.querySelector('span span span')?.textContent ?? b.textContent)
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const open = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(within(list()).getByRole('button', { name: new RegExp(name) }))
}

describe('inbox model', () => {
  it('lists only the asked channels, and only conversations whose contact is in the CRM data', () => {
    const { store } = renderWithStore(<div />)
    const data = selectCommunication(store.getState(), 'mortgage')
    const sms = buildRows(data, ['SMS'], false)
    expect(sms.length).toBeGreaterThan(0)
    expect(sms.every((r) => r.conversation.channel === 'SMS')).toBe(true)
    expect(
      buildRows(data, ['SMS', 'EMAIL', 'CALL'], true).every((r) => r.conversation.inboxId !== null),
    ).toBe(true)
    const orphan = { ...data, contacts: data.contacts.slice(1) }
    expect(buildRows(orphan, ['SMS'], false).length).toBeLessThan(sms.length)
  })
})

describe('SMS Inbox', () => {
  it('shows the text conversations of its own CRM only', () => {
    renderWithStore(<SmsInboxPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'SMS Inbox' })).toBeInTheDocument()
    expect(within(list()).getByText('Michael Turner')).toBeInTheDocument()
    expect(within(list()).queryByText('Chloe Martin')).not.toBeInTheDocument()
    expect(names().length).toBeLessThanOrEqual(6)
  })

  it('shows Realtor conversations in the Realtor CRM and none of the Mortgage ones', () => {
    renderWithStore(<SmsInboxPage crm="realtor" />)
    expect(within(list()).getByText('Chloe Martin')).toBeInTheDocument()
    expect(screen.queryByText('Michael Turner')).not.toBeInTheDocument()
  })

  it('has summary cards that match the list', () => {
    renderWithStore(<SmsInboxPage crm="mortgage" />)
    expect(card('Unread')).toHaveTextContent('4')
    expect(card('Unassigned')).toHaveTextContent('2')
  })

  it('searches, filters and resets, and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<SmsInboxPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search conversations' }), 'rate lock')
    expect(within(list()).getByText('Priya Nair')).toBeInTheDocument()
    expect(within(list()).queryByText('Michael Turner')).not.toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: 'Search conversations' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search conversations' }), 'zzzz nothing')
    expect(screen.getByText('No conversations match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(within(list()).getByText('Michael Turner')).toBeInTheDocument()
  })

  it('marks a conversation read when it is opened', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    const before = selectCommunication(store.getState(), 'mortgage').conversations.find(
      (c) => c.id === 'mtg_sms_01',
    )
    expect(before?.unread).toBe(true)
    await open(user, 'Michael Turner')
    expect(
      selectCommunication(store.getState(), 'mortgage').conversations.find((c) => c.id === 'mtg_sms_01')
        ?.unread,
    ).toBe(false)
    expect(screen.getByRole('list', { name: 'Messages' })).toBeInTheDocument()
  })

  it('records a reply as simulated, not sent, when the contact has SMS consent', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    await open(user, 'Michael Turner')
    await user.type(screen.getByRole('textbox', { name: 'Text reply' }), 'See you Thursday')
    await user.click(screen.getByRole('button', { name: 'Send text' }))
    const data = selectCommunication(store.getState(), 'mortgage')
    expect(data.messages.at(-1)).toMatchObject({
      body: 'See you Thursday',
      status: 'SENT',
      simulated: true,
      conversationId: 'mtg_sms_01',
    })
    expect(data.deliveryLogs.at(-1)).toMatchObject({ origin: 'SIMULATED', status: 'SENT' })
    expect(screen.getAllByText('Simulated, not sent').length).toBeGreaterThan(0)
  })

  it('warns, and records a blocked attempt, for a contact who opted out', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    await user.click(screen.getByRole('searchbox', { name: 'Search conversations' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search conversations' }), 'Daniel')
    await open(user, 'Daniel Brooks')
    expect(screen.getByText('Sending is blocked for this contact')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Text reply' }), 'Are you there?')
    await user.click(screen.getByRole('button', { name: 'Send text' }))
    expect(selectCommunication(store.getState(), 'mortgage').messages.at(-1)).toMatchObject({
      status: 'BLOCKED',
      blockReason: expect.any(String),
    })
  })

  it('validates an empty reply', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    await open(user, 'Michael Turner')
    const count = selectCommunication(store.getState(), 'mortgage').messages.length
    await user.click(screen.getByRole('button', { name: 'Send text' }))
    expect(screen.getByText('Write a text before sending.')).toBeInTheDocument()
    expect(selectCommunication(store.getState(), 'mortgage').messages).toHaveLength(count)
  })

  it('resolves and reopens a conversation and adds an internal note', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    await open(user, 'Michael Turner')
    await user.click(screen.getByRole('button', { name: 'Resolve' }))
    const status = () =>
      selectCommunication(store.getState(), 'mortgage').conversations.find((c) => c.id === 'mtg_sms_01')
        ?.status
    expect(status()).toBe('RESOLVED')
    await user.click(screen.getByRole('button', { name: 'Reopen' }))
    expect(status()).toBe('OPEN')
    await user.click(screen.getByRole('tab', { name: /Internal notes/ }))
    await user.type(screen.getByRole('textbox', { name: 'Internal note' }), 'Call before noon')
    await user.click(screen.getByRole('button', { name: 'Add note' }))
    expect(
      selectCommunication(store.getState(), 'mortgage')
        .conversations.find((c) => c.id === 'mtg_sms_01')
        ?.notes.at(-1)?.body,
    ).toBe('Call before noon')
  })

  it('opens the contact details with consent for each channel', async () => {
    const user = userEvent.setup()
    renderWithStore(<SmsInboxPage crm="mortgage" />)
    await open(user, 'Michael Turner')
    await user.click(screen.getByRole('button', { name: 'Details' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Consent by channel')).toBeInTheDocument()
    expect(within(sheet).getByText('Call recording')).toBeInTheDocument()
  })

  it('starts a new text, validating the form first', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SmsInboxPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New text' }))
    const dialog = await screen.findByRole('dialog', { name: 'New message' })
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }))
    expect((await within(dialog).findAllByText('Choose a contact')).length).toBeGreaterThan(0)
    expect(within(dialog).getByText('Write a message')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Contact' }))
    await user.click(await screen.findByRole('option', { name: /Sophie Lang/ }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Message' }), 'Hello Sophie')
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }))
    const data = selectCommunication(store.getState(), 'mortgage')
    expect(data.conversations.at(-1)).toMatchObject({ channel: 'SMS', contactId: 'mtg_ct_08' })
    expect(data.messages.at(-1)).toMatchObject({ status: 'SENT', simulated: true })
  })
})

describe('Email Inbox', () => {
  it('shows only email threads, with the subject as the preview', () => {
    renderWithStore(<EmailInboxPage crm="realtor" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Email Inbox' })).toBeInTheDocument()
    expect(within(list()).getByText('Showings for Saturday - Wash Park')).toBeInTheDocument()
    expect(within(list()).queryByText(/Voicemail/)).not.toBeInTheDocument()
  })

  it('needs a subject and a message, and blocks a suppressed address', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<EmailInboxPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search threads' }), 'pre-approval letter')
    await open(user, 'Grace Liu')
    expect(screen.getByText('Sending is blocked for this contact')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Subject' }))
    await user.type(screen.getByRole('textbox', { name: 'Email reply' }), 'Resending')
    await user.click(screen.getByRole('button', { name: 'Send email' }))
    expect(screen.getByText('Add a subject.')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Subject' }), 'Re: Your pre-approval letter')
    await user.click(screen.getByRole('button', { name: 'Send email' }))
    expect(selectCommunication(store.getState(), 'mortgage').messages.at(-1)).toMatchObject({
      status: 'BLOCKED',
      blockReason: 'EMAIL_SUPPRESSED',
    })
  })
})

describe('Team Inbox', () => {
  it('shows only shared-inbox conversations across channels, with voicemail', () => {
    renderWithStore(<TeamInboxPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Team Inbox' })).toBeInTheDocument()
    expect(within(list()).getByText('Robert Kowalski')).toBeInTheDocument()
    expect(within(list()).queryByText('Sophie Lang')).not.toBeInTheDocument()
  })

  it('cannot reply to a voicemail by message', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamInboxPage crm="mortgage" />)
    await open(user, 'Robert Kowalski')
    expect(screen.queryByRole('textbox', { name: 'Text reply' })).not.toBeInTheDocument()
    expect(screen.getByText(/cannot be answered by message/)).toBeInTheDocument()
  })

  it('keeps the two CRMs apart', () => {
    renderWithStore(<TeamInboxPage crm="realtor" />)
    expect(within(list()).getAllByText('Fiona Walsh').length).toBeGreaterThan(0)
    expect(screen.queryByText('Robert Kowalski')).not.toBeInTheDocument()
  })
})
