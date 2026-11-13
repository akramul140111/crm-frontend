import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { teamChatMessages } from '@/mocks/modules/hr-team-communication'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CallsScreen,
  EmailScreen,
  SmsScreen,
  TeamInboxScreen,
} from '@/features/team-admin/communications/channel-pages'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

const search = vi.hoisted(() => ({ current: '' }))
const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
  push.mockReset()
})

const mortgage = (page: string, query = '') => {
  pathHolder.current = `/team-admin/mortgage/${page}`
  search.current = query
  signIn('user_010')
}
const realtor = (page: string, query = '') => {
  pathHolder.current = `/team-admin/realtor/${page}`
  search.current = query
  signIn('user_020')
}
const asLoanOfficer = () => signIn('user_010', { roleId: 'role_loan_officer' })
const list = () => screen.getByRole('list', { name: 'List of conversations' })
const names = () =>
  within(list())
    .getAllByRole('listitem')
    .map((li) => li.querySelector('button span.truncate')?.textContent)
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

describe('Team Inbox: the team chat', () => {
  const chatNames = () =>
    screen
      .getAllByRole('list', { name: /^Chats / })
      .flatMap((l) => within(l).getAllByRole('listitem'))
      .map((li) => li.querySelector('button span.truncate')?.textContent)
  const chatButton = (title: string) =>
    screen
      .getAllByRole('listitem')
      .map((li) => li.querySelector('button'))
      .find((b) => b?.querySelector('span.truncate')?.textContent === title) as HTMLButtonElement
  const bubbles = () =>
    Array.from(screen.getByRole('list', { name: 'Messages' }).querySelectorAll('[data-slot="chat-bubble"]'))

  it('is the chat window only: no tabs, no header, no cards', () => {
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Team inbox views' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Shared inbox' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-slot="page-header"]')).toBeNull()
    expect(document.querySelector('[data-slot="stat-card"]')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Team chat' })).toBeInTheDocument()
    expect(document.querySelector('[data-slot="team-chat"]')).not.toBeNull()
  })

  it('lists the chats of the organization in this CRM, with the last message of each', () => {
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    expect(chatNames().sort()).toEqual(['announcements', 'lending', 'processing'])
    expect(chatButton('lending')).toHaveTextContent(/: /)
    expect(chatButton('lending')).toHaveTextContent(
      teamChatMessages
        .filter((m) => m.channelId === 'chat_channel_001')
        .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))[0].body,
    )
    expect(chatButton('announcements')).toHaveTextContent('No messages yet')
    expect(screen.queryByText('listings')).not.toBeInTheDocument()
  })

  it('puts the chats under a heading for the day of their last message', () => {
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .some((h) => /\d{4}$|Today|Yesterday/.test(h.textContent ?? '')),
    ).toBe(true)
  })

  it('opens the chat with the newest message first, with its messages as bubbles', () => {
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    const newest = ['chat_channel_001', 'chat_channel_002']
      .map((id) => ({
        id,
        last: Math.max(
          ...teamChatMessages.filter((m) => m.channelId === id).map((m) => Date.parse(m.sentAt)),
        ),
      }))
      .sort((x, y) => y.last - x.last)[0].id
    const name = newest === 'chat_channel_001' ? 'lending' : 'processing'
    const chat = screen.getByRole('region', { name: 'Chat ' + name })
    expect(within(chat).getByRole('heading', { level: 2, name })).toBeInTheDocument()
    expect(bubbles()).toHaveLength(teamChatMessages.filter((m) => m.channelId === newest).length)
  })

  it('shows the others’ messages on the left with their names, and mine on the right', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('lending'))
    expect(bubbles().some((b) => b.hasAttribute('data-mine'))).toBe(false)
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'On it')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    const mine = bubbles().filter((b) => b.hasAttribute('data-mine'))
    expect(mine).toHaveLength(1)
    expect(mine[0]).toHaveTextContent('On it')
    expect(mine[0]).toHaveTextContent('You ·')
    expect(bubbles().find((b) => !b.hasAttribute('data-mine'))).toHaveTextContent(/[A-Z][a-z]+ [A-Z][a-z]+/)
  })

  it('sends a message from the box, clears it, and keeps it in the store', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    const { store } = renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('lending'))
    const box = screen.getByRole('textbox', { name: 'Message' })
    await user.type(box, '  Who is covering the 3pm call?  ')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(box).toHaveValue('')
    const sent = store.getState().teamAdminTeamComms.chatMessages.at(-1)
    expect(sent).toMatchObject({
      channelId: 'chat_channel_001',
      tenantId: 'tenant_001',
      senderUserId: 'user_010',
      body: 'Who is covering the 3pm call?',
    })
    expect(bubbles()).toHaveLength(4)
  })

  it('sends with Enter, and keeps a new line with Shift+Enter', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    const { store } = renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('lending'))
    const box = screen.getByRole('textbox', { name: 'Message' })
    await user.type(box, 'first line{Shift>}{Enter}{/Shift}second line')
    expect(box).toHaveValue('first line\nsecond line')
    expect(
      store.getState().teamAdminTeamComms.chatMessages.filter((m) => m.senderUserId === 'user_010'),
    ).toHaveLength(0)
    await user.type(box, '{Enter}')
    expect(store.getState().teamAdminTeamComms.chatMessages.at(-1)?.body).toBe('first line\nsecond line')
    expect(box).toHaveValue('')
  })

  it('does not send an empty message or one of only spaces', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    const { store } = renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('lending'))
    const send = screen.getByRole('button', { name: 'Send message' })
    expect(send).toBeDisabled()
    const box = screen.getByRole('textbox', { name: 'Message' })
    await user.type(box, '   ')
    expect(send).toBeDisabled()
    await user.type(box, '{Enter}')
    expect(
      store.getState().teamAdminTeamComms.chatMessages.filter((m) => m.senderUserId === 'user_010'),
    ).toHaveLength(0)
  })

  it('keeps the message in the chat it was written in when another chat is opened', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('lending'))
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Lending only')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    await user.click(chatButton('processing'))
    expect(screen.queryByText('Lending only')).not.toBeInTheDocument()
    await user.click(chatButton('lending'))
    expect(screen.getByText('Lending only')).toBeInTheDocument()
  })

  it('lets a person read a chat they are not a member of, but not write in it', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('processing'))
    expect(screen.getByRole('region', { name: 'Chat processing' })).toBeInTheDocument()
    expect(bubbles()).toHaveLength(2)
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('You are not a member of this chat')
  })

  it('takes no chat in the announcements channel, and says where to post one', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('announcements'))
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(
      'Announcements are one-way. Post one from Announcements & Meetings.',
    )
    expect(screen.getByText('Nothing has been announced here yet.')).toBeInTheDocument()
  })

  it('searches the chats and filters them by kind, and says when none match', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.type(screen.getByRole('searchbox', { name: 'Search chats' }), 'proc')
    expect(chatNames()).toEqual(['processing'])
    await user.clear(screen.getByRole('searchbox', { name: 'Search chats' }))
    expect(screen.queryByRole('combobox', { name: 'Kind of chat' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(screen.getByRole('combobox', { name: 'Kind of chat' }))
    await user.click(await screen.findByRole('option', { name: 'Announcements' }))
    expect(chatNames()).toEqual(['announcements'])
    await user.type(screen.getByRole('searchbox', { name: 'Search chats' }), 'zzzz')
    expect(screen.getByText('No chats match')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(chatNames().length).toBe(3)
  })

  it('shows who is in a chat from the Members button', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.click(chatButton('lending'))
    await user.click(screen.getByRole('button', { name: /^Members \(5\)/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(5)
    expect(within(dialog).getByText('Emily Carter')).toBeInTheDocument()
  })

  it('goes back to the list of chats on a small screen', async () => {
    const user = userEvent.setup()
    mortgage('team-inbox')
    renderWithStore(<TeamInboxScreen />)
    await user.click(screen.getByRole('button', { name: 'Back to the chats' }))
    expect(screen.getByText('Choose a chat')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own chat, and lets its Team Admin write in it', async () => {
    const user = userEvent.setup()
    realtor('team-inbox')
    const { store } = renderWithStore(<TeamInboxScreen />)
    expect(chatNames()).toEqual(['listings'])
    expect(screen.queryByText('lending')).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'New listing tomorrow')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(store.getState().teamAdminTeamComms.chatMessages.at(-1)).toMatchObject({
      channelId: 'chat_channel_004',
      tenantId: 'tenant_002',
      senderUserId: 'user_020',
    })
  })

  it('shows a skeleton while the session loads', () => {
    mortgage('team-inbox')
    sessionHolder.current = {}
    renderWithStore(<TeamInboxScreen />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})

describe('SMS', () => {
  it('lists the organization’s text conversations, with a way to start one', () => {
    mortgage('sms')
    renderWithStore(<SmsScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'SMS' })).toBeInTheDocument()
    expect(names().sort()).toEqual(['Daniel Brooks', 'Michael Turner', 'Priya Nair', 'Robert Kowalski'])
    expect(card('Unread')).toHaveTextContent('1')
  })

  it('shows what texts cost on the delivery view, and only texts', () => {
    mortgage('sms', 'view=delivery')
    renderWithStore(<SmsScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'SMS delivery & credits' })).toBeInTheDocument()
    expect(card('Credits used')).toHaveTextContent('6')
    expect(card('Texts sent')).toHaveTextContent('6')
    expect(card('Parts per text')).toHaveTextContent('1.0')
    expect(card('Not sent')).toHaveTextContent('2')
    expect(screen.queryByRole('tab', { name: 'Email' })).not.toBeInTheDocument()
    const how = screen.getByText('How texts are sent').closest('[data-slot="card"]') as HTMLElement
    expect(how).toHaveTextContent('Sender number')
    expect(how).toHaveTextContent('Stop words')
    expect(how).toHaveTextContent('Texts per contact each week')
    const table = screen.getByRole('table')
    expect(within(table).queryByText(/@/)).not.toBeInTheDocument()
  })

  it('shows the Realtor organization’s own texts', () => {
    realtor('sms')
    renderWithStore(<SmsScreen />)
    expect(names().sort()).toEqual([
      'Carl Jensen',
      'Chloe Martin',
      'Fiona Walsh',
      'Julian Reeves',
      'Nathan Cole',
    ])
    expect(screen.queryByText('Priya Nair')).not.toBeInTheDocument()
  })

  it('hides starting a text from the Team Admin, who oversees, and offers it to a loan officer', () => {
    mortgage('sms')
    const { unmount } = renderWithStore(<SmsScreen />)
    expect(screen.queryByRole('button', { name: 'New text' })).not.toBeInTheDocument()
    unmount()
    asLoanOfficer()
    renderWithStore(<SmsScreen />)
    expect(screen.getByRole('button', { name: 'New text' })).toBeInTheDocument()
  })
})

describe('Email', () => {
  const mailNames = () =>
    screen
      .getAllByRole('list', { name: /^Emails / })
      .flatMap((l) => within(l).getAllByRole('listitem'))
      .map((li) => li.querySelector('button span.truncate')?.textContent)
  const folder = (name: RegExp | string) =>
    within(screen.getByRole('navigation', { name: 'Email folders' })).getByRole('button', { name })
  const mailRow = (name: string) =>
    screen
      .getAllByRole('listitem')
      .find((li) => li.querySelector('button span.truncate')?.textContent === name) as HTMLElement

  it('lists the organization’s email threads as a mail client, under a heading for each day', () => {
    mortgage('email')
    renderWithStore(<EmailScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Email' })).toBeInTheDocument()
    expect(mailNames().sort()).toEqual(['Grace Liu', 'Michael Turner', 'Priya Nair'])
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Oct 18, 2026',
      'Oct 17, 2026',
      'Oct 16, 2026',
    ])
    expect(screen.queryByRole('button', { name: 'New Message' })).not.toBeInTheDocument()
    expect(screen.getByText('Select an email to read')).toBeInTheDocument()
  })

  it('has folders with how many emails each holds, starting on the inbox', () => {
    mortgage('email')
    renderWithStore(<EmailScreen />)
    const nav = screen.getByRole('navigation', { name: 'Email folders' })
    expect(
      within(nav)
        .getAllByRole('button')
        .map((b) => b.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Inbox3 emails', 'Starred0 emails', 'Sent items3 emails', 'Deleted items0 emails'])
    expect(folder(/^Inbox/)).toHaveAttribute('aria-current', 'true')
  })

  it('says a folder is empty', async () => {
    const user = userEvent.setup()
    mortgage('email')
    renderWithStore(<EmailScreen />)
    await user.click(folder(/^Starred/))
    expect(folder(/^Starred/)).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText('Star an email to find it here.')).toBeInTheDocument()
    await user.click(folder(/^Deleted items/))
    expect(screen.getByText('Nothing has been deleted.')).toBeInTheDocument()
  })

  it('stars an email from the list, finds it in Starred, and takes the star off', async () => {
    const user = userEvent.setup()
    mortgage('email')
    const { store } = renderWithStore(<EmailScreen />)
    await user.click(screen.getByRole('button', { name: 'Star Priya Nair' }))
    expect(
      store.getState().communication.byCrm.mortgage.conversations.find((c) => c.id === 'mtg_em_02')?.starred,
    ).toBe(true)
    expect(folder(/^Starred/)).toHaveTextContent('1')
    await user.click(folder(/^Starred/))
    expect(mailNames()).toEqual(['Priya Nair'])
    await user.click(screen.getByRole('button', { name: 'Remove the star from Priya Nair' }))
    expect(screen.getByText('Star an email to find it here.')).toBeInTheDocument()
  })

  it('opens a thread: the subject as a heading, every email of it, and who it is from and to', async () => {
    const user = userEvent.setup()
    mortgage('email')
    renderWithStore(<EmailScreen />)
    await user.click(within(mailRow('Michael Turner')).getAllByRole('button')[0])
    const reader = document.querySelector('[data-slot="email-reader"]') as HTMLElement
    expect(
      within(reader).getByRole('heading', { level: 2, name: 'Appraisal scheduled for 218 Maple St' }),
    ).toBeInTheDocument()
    const messages = within(reader).getByRole('list', { name: 'Messages' })
    expect(within(messages).getAllByRole('listitem')).toHaveLength(2)
    expect(messages.querySelector('article[data-direction="INBOUND"]')).not.toBeNull()
    expect(messages.querySelector('article[data-direction="OUTBOUND"]')).not.toBeNull()
    expect(reader).toHaveTextContent('To:')
    expect(within(reader).getByRole('toolbar', { name: 'Email actions' })).toBeInTheDocument()
  })

  it('opens an unread email and marks it read, and can mark it unread again', async () => {
    const user = userEvent.setup()
    mortgage('email')
    const { store } = renderWithStore(<EmailScreen />)
    // the unread one belongs to another inbox contact of the organization: find an email that is unread, if any
    const unread = () =>
      store.getState().communication.byCrm.mortgage.conversations.find((c) => c.id === 'mtg_em_01')?.unread
    await user.click(within(mailRow('Michael Turner')).getAllByRole('button')[0])
    expect(unread()).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Mark unread' }))
    expect(unread()).toBe(true)
  })

  it('deletes a thread into the deleted items, and restores it', async () => {
    const user = userEvent.setup()
    mortgage('email')
    const { store } = renderWithStore(<EmailScreen />)
    await user.click(within(mailRow('Grace Liu')).getAllByRole('button')[0])
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const status = () =>
      store.getState().communication.byCrm.mortgage.conversations.find((c) => c.id === 'mtg_em_04')?.status
    expect(status()).toBe('ARCHIVED')
    expect(folder(/^Inbox/)).toHaveTextContent('2')
    expect(folder(/^Deleted items/)).toHaveTextContent('1')
    await user.click(folder(/^Deleted items/))
    expect(mailNames()).toEqual(['Grace Liu'])
    await user.click(within(mailRow('Grace Liu')).getAllByRole('button')[0])
    await user.click(await screen.findByRole('button', { name: 'Restore' }))
    expect(status()).toBe('OPEN')
    expect(folder(/^Inbox/)).toHaveTextContent('3')
  })

  it('assigns, resolves and notes a thread, but gives a Team Admin no reply box', async () => {
    const user = userEvent.setup()
    mortgage('email')
    const { store } = renderWithStore(<EmailScreen />)
    await user.click(within(mailRow('Michael Turner')).getAllByRole('button')[0])
    expect(await screen.findByRole('combobox', { name: 'Assigned to' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(
      store.getState().communication.byCrm.mortgage.conversations.find((c) => c.id === 'mtg_em_01')?.status,
    ).toBe('RESOLVED')
    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Internal note' }), 'Check the appraisal date')
    await user.click(screen.getByRole('button', { name: 'Add note' }))
    expect(
      within(screen.getByRole('list', { name: 'Internal notes' })).getByText('Check the appraisal date'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reply' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Email reply' })).not.toBeInTheDocument()
  })

  it('lets a loan officer write a message, and reply to a thread, simulated', async () => {
    const user = userEvent.setup()
    mortgage('email')
    asLoanOfficer()
    const { store } = renderWithStore(<EmailScreen />)
    expect(screen.getAllByRole('button', { name: 'New Message' }).length).toBeGreaterThan(0)
    await user.click(within(mailRow('Michael Turner')).getAllByRole('button')[0])
    await user.click(screen.getAllByRole('button', { name: 'Reply' })[0])
    const reply = await screen.findByRole('textbox', { name: 'Email reply' })
    await user.click(screen.getByRole('button', { name: 'Send email' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.type(reply, 'Thank you, see you then')
    const before = store.getState().communication.byCrm.mortgage.messages.length
    await user.click(screen.getByRole('button', { name: 'Send email' }))
    expect(store.getState().communication.byCrm.mortgage.messages.length).toBe(before + 1)
    expect(screen.getAllByText('Thank you, see you then').length).toBeGreaterThan(0)
  })

  it('searches the emails and filters them behind the Filter button', async () => {
    const user = userEvent.setup()
    mortgage('email')
    renderWithStore(<EmailScreen />)
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    for (const name of ['Status', 'Assignee', 'Read state', 'Sort by']) {
      expect(screen.getByRole('combobox', { name })).toBeInTheDocument()
    }
    await user.type(screen.getByRole('searchbox', { name: 'Search emails' }), 'rate lock')
    expect(mailNames()).toEqual(['Priya Nair'])
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(mailNames().length).toBe(3)
  })

  it('says when nothing matches the search', async () => {
    const user = userEvent.setup()
    mortgage('email')
    renderWithStore(<EmailScreen />)
    await user.type(screen.getByRole('searchbox', { name: 'Search emails' }), 'zzzz-nothing')
    expect(screen.getByText('No emails match')).toBeInTheDocument()
  })

  it('goes back to the list from a thread on a small screen', async () => {
    const user = userEvent.setup()
    mortgage('email')
    renderWithStore(<EmailScreen />)
    await user.click(within(mailRow('Priya Nair')).getAllByRole('button')[0])
    await user.click(await screen.findByRole('button', { name: 'Back to the list' }))
    expect(screen.getByText('Select an email to read')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own emails', () => {
    realtor('email')
    renderWithStore(<EmailScreen />)
    expect(screen.getByRole('navigation', { name: 'Email folders' })).toBeInTheDocument()
    expect(screen.queryByText('Priya Nair')).not.toBeInTheDocument()
  })

  it('shows opens, clicks and bounces, and how email is sent, on the delivery view', () => {
    mortgage('email', 'view=delivery')
    renderWithStore(<EmailScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Email delivery & engagement' })).toBeInTheDocument()
    expect(card('Opened')).toHaveTextContent('1')
    expect(card('Opened')).toHaveTextContent('50%')
    expect(card('Clicked')).toHaveTextContent('1')
    expect(card('Hard bounces')).toHaveTextContent('2')
    expect(card('Soft bounces')).toHaveTextContent('0')
    const how = screen.getByText('How email is sent').closest('[data-slot="card"]') as HTMLElement
    expect(how).toHaveTextContent('From address')
    expect(how).toHaveTextContent('Reply-to address')
    expect(how).toHaveTextContent('Unsubscribe footer')
    expect(how).toHaveTextContent('Provider')
  })

  it('lists the suppressed addresses with the contact and the reason', () => {
    mortgage('email', 'view=delivery')
    renderWithStore(<EmailScreen />)
    const suppressed = screen.getByRole('table', { name: 'Suppressed addresses' })
    expect(within(suppressed).getAllByRole('row')).toHaveLength(2)
    expect(suppressed).toHaveTextContent('Suppressed')
  })

  it('shows the Realtor organization’s own emails and rates', () => {
    realtor('email', 'view=delivery')
    renderWithStore(<EmailScreen />)
    expect(card('Opened')).toHaveTextContent('4')
    expect(card('Opened')).toHaveTextContent('57%')
    expect(card('Clicked')).toHaveTextContent('2')
  })
})

describe('Calls', () => {
  const tabs = () => within(screen.getByRole('tablist', { name: 'Call views' })).getAllByRole('tab')
  const session = (id: string) => mortgage('calls', 'session=' + id)

  describe('the tabs and the dialer list', () => {
    it('has the Dialer, Settings and Reports tabs, starting on the dialer', () => {
      mortgage('calls')
      renderWithStore(<CallsScreen />)
      expect(tabs().map((t) => t.textContent)).toEqual(['Dialer', 'Settings', 'Reports'])
      expect(screen.getByRole('tab', { name: 'Dialer' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('heading', { level: 1, name: 'Calls' })).toBeInTheDocument()
    })

    it('goes to a tab by its address', async () => {
      const user = userEvent.setup()
      mortgage('calls')
      renderWithStore(<CallsScreen />)
      await user.click(screen.getByRole('tab', { name: 'Reports' }))
      expect(push).toHaveBeenCalledWith('/team-admin/mortgage/calls?view=reports')
      await user.click(screen.getByRole('tab', { name: 'Settings' }))
      expect(push).toHaveBeenCalledWith('/team-admin/mortgage/calls?view=settings')
    })

    it('lists the contacts of the organization to call, with how the last call went', () => {
      mortgage('calls')
      renderWithStore(<CallsScreen />)
      const table = screen.getByRole('table', { name: 'Contacts to call' })
      const rows = within(table).getAllByRole('row').slice(1)
      expect(rows).toHaveLength(5)
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Dial list', 'Name', 'Email', 'Phone', 'Assign to', 'Status', 'Milestone', 'Action'])
      const turner = rows.find((r) => r.textContent?.includes('Michael Turner')) as HTMLElement
      expect(turner).toHaveTextContent('+1-303-555-0146')
      expect(turner).toHaveTextContent('Sofia Martinez')
      expect(turner).toHaveTextContent('No answer')
      expect(turner).toHaveTextContent('Purchase loan')
      const brooks = rows.find((r) => r.textContent?.includes('Daniel Brooks')) as HTMLElement
      expect(brooks).toHaveTextContent('No call yet')
      expect(screen.queryByText('Chloe Martin')).not.toBeInTheDocument()
    })

    it('links each contact to a dialing session, from the words and from the phone', () => {
      mortgage('calls')
      renderWithStore(<CallsScreen />)
      const rows = within(screen.getByRole('table', { name: 'Contacts to call' }))
        .getAllByRole('row')
        .slice(1)
      expect(within(rows[0]).getByRole('link', { name: 'Start Dialing Session →' })).toHaveAttribute(
        'href',
        '/team-admin/mortgage/calls?session=mtg_ct_01',
      )
      expect(
        within(rows[0]).getByRole('link', { name: 'Open a dialing session with Michael Turner' }),
      ).toHaveAttribute('href', '/team-admin/mortgage/calls?session=mtg_ct_01')
    })

    it('searches the contacts, filters them by how the last call went, and says when none match', async () => {
      const user = userEvent.setup()
      mortgage('calls')
      renderWithStore(<CallsScreen />)
      const rowsOf = () =>
        within(screen.getByRole('table', { name: 'Contacts to call' }))
          .getAllByRole('row')
          .slice(1)
      await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'priya')
      expect(rowsOf()).toHaveLength(1)
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      await user.click(screen.getByRole('combobox', { name: 'Status' }))
      await user.click(await screen.findByRole('option', { name: 'No call yet' }))
      expect(rowsOf()).toHaveLength(1)
      expect(rowsOf()[0]).toHaveTextContent('Daniel Brooks')
      await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'zzzz')
      expect(screen.getByText('No contacts match')).toBeInTheDocument()
    })

    it('shows the Realtor organization’s own contacts', () => {
      realtor('calls')
      renderWithStore(<CallsScreen />)
      const rows = within(screen.getByRole('table', { name: 'Contacts to call' }))
        .getAllByRole('row')
        .slice(1)
      expect(rows).toHaveLength(7)
      expect(screen.getByText('Chloe Martin')).toBeInTheDocument()
      expect(screen.queryByText('Michael Turner')).not.toBeInTheDocument()
    })
  })

  describe('the dialing session', () => {
    it('opens the console of a contact: the number, the call settings and the position in the list', () => {
      session('mtg_ct_01')
      renderWithStore(<CallsScreen />)
      const console = document.querySelector('[data-slot="dial-session"]') as HTMLElement
      expect(within(console).getByRole('heading', { level: 2, name: 'Dial Session' })).toBeInTheDocument()
      expect(within(console).getByTestId('dial-display')).toHaveTextContent('+1-303-555-0146')
      expect(console).toHaveTextContent('Contacts: 1 of 5')
      expect(console).toHaveTextContent('Calls: 0')
      expect(console).toHaveTextContent('Practice')
      expect(within(console).getByText('Call consent')).toBeInTheDocument()
      expect(within(console).getByText('Call window')).toBeInTheDocument()
      expect(screen.queryByRole('table', { name: 'Contacts to call' })).not.toBeInTheDocument()
    })

    it('is read only for a Team Admin, who oversees and does not place calls', () => {
      session('mtg_ct_01')
      renderWithStore(<CallsScreen />)
      expect(screen.getByText('Your role can read calls but not place them.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Call (practice)' })).toBeDisabled()
      expect(screen.getByRole('textbox', { name: 'Call note' })).toBeDisabled()
    })

    it('has a close button and End Dialing Session that go back to the list', () => {
      session('mtg_ct_01')
      renderWithStore(<CallsScreen />)
      expect(screen.getByRole('link', { name: 'Close the dialing session' })).toHaveAttribute(
        'href',
        '/team-admin/mortgage/calls',
      )
      expect(screen.getByRole('link', { name: 'End Dialing Session' })).toHaveAttribute(
        'href',
        '/team-admin/mortgage/calls',
      )
    })

    it('moves to the contact before and after, and disables the ends of the list', () => {
      session('mtg_ct_01')
      const { unmount } = renderWithStore(<CallsScreen />)
      expect(screen.getByRole('button', { name: 'Previous contact' })).toBeDisabled()
      expect(screen.getByRole('link', { name: 'Next contact' })).toHaveAttribute(
        'href',
        '/team-admin/mortgage/calls?session=mtg_ct_02',
      )
      unmount()
      session('mtg_ct_10')
      renderWithStore(<CallsScreen />)
      expect(screen.getByRole('link', { name: 'Previous contact' })).toHaveAttribute(
        'href',
        '/team-admin/mortgage/calls?session=mtg_ct_09',
      )
      expect(screen.getByRole('button', { name: 'Next contact' })).toBeDisabled()
    })

    it('shows the contact on the Interaction tab and what happened on the Activities tab', async () => {
      const user = userEvent.setup()
      session('mtg_ct_01')
      renderWithStore(<CallsScreen />)
      expect(screen.getByRole('heading', { level: 3, name: 'Michael Turner' })).toBeInTheDocument()
      expect(screen.getByText('michael.turner@example.com')).toBeInTheDocument()
      await user.click(screen.getByRole('tab', { name: 'Activities' }))
      expect(
        within(screen.getByRole('list', { name: 'Activities' })).getAllByRole('listitem').length,
      ).toBeGreaterThan(0)
    })

    it('lists the calls with the contact on the right', () => {
      session('mtg_ct_01')
      renderWithStore(<CallsScreen />)
      const calls = within(screen.getByRole('list', { name: 'Calls with this contact' })).getAllByRole(
        'listitem',
      )
      expect(calls.length).toBeGreaterThan(0)
    })

    it('says a contact that is not in this CRM is not found', () => {
      session('rlt_ct_01')
      renderWithStore(<CallsScreen />)
      expect(screen.getByText('Contact not found')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Back to the list' })).toBeInTheDocument()
    })

    it('has a dial pad with letters under the keys, and shows the keys pressed during a call', () => {
      session('mtg_ct_01')
      asLoanOfficer()
      renderWithStore(<CallsScreen />)
      const pad = screen.getByRole('group', { name: 'Dial pad' })
      expect(within(pad).getAllByRole('button')).toHaveLength(12)
      expect(within(pad).getByRole('button', { name: 'Digit 2' })).toHaveTextContent('ABC')
    })
  })

  describe('a practice call, for a role that may place calls', () => {
    const start = async (user: ReturnType<typeof userEvent.setup>) => {
      session('mtg_ct_01')
      asLoanOfficer()
      const view = renderWithStore(<CallsScreen />)
      await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
      return view
    }

    it('starts a call with a timer, and only then offers hold, mute and hang up', async () => {
      const user = userEvent.setup()
      session('mtg_ct_01')
      asLoanOfficer()
      renderWithStore(<CallsScreen />)
      expect(screen.getByRole('button', { name: 'Hold' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Hang up the call' })).toBeDisabled()
      await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
      expect(screen.getByRole('button', { name: 'Hang up the call' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Hold' })).toBeEnabled()
      expect(screen.getByRole('timer', { name: 'Call length' })).toHaveTextContent('0:00')
      expect(screen.getByRole('button', { name: 'Call (practice)' })).toBeDisabled()
    })

    it('holds and mutes the call with switches', async () => {
      const user = userEvent.setup()
      await start(user)
      await user.click(screen.getByRole('button', { name: 'Hold' }))
      await user.click(screen.getByRole('button', { name: 'Mute' }))
      expect(screen.getByRole('button', { name: 'Hold' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByText(/On hold\./)).toBeInTheDocument()
    })

    it('shows the keys pressed on the dial pad during the call', async () => {
      const user = userEvent.setup()
      await start(user)
      await user.click(screen.getByRole('button', { name: 'Digit 4' }))
      await user.click(screen.getByRole('button', { name: 'Digit 2' }))
      expect(screen.getByLabelText('Keys pressed')).toHaveTextContent('42')
    })

    it('skips a minute of the practice call', async () => {
      const user = userEvent.setup()
      await start(user)
      await user.click(screen.getByRole('button', { name: 'Skip 1 minute (practice)' }))
      expect(screen.getByRole('timer', { name: 'Call length' })).toHaveTextContent('1:00')
    })

    it('hangs up, picks the outcome and a note, and saves a call log marked simulated', async () => {
      const user = userEvent.setup()
      const { store } = await start(user)
      await user.click(screen.getByRole('button', { name: 'Skip 1 minute (practice)' }))
      await user.click(screen.getByRole('button', { name: 'Hang up the call' }))
      expect(screen.getByRole('button', { name: 'Save call log' })).toBeEnabled()
      await user.click(screen.getByRole('button', { name: 'Left a voicemail' }))
      expect(screen.getByRole('button', { name: 'Left a voicemail' })).toHaveAttribute('aria-pressed', 'true')
      await user.type(
        screen.getByRole('textbox', { name: 'Call note' }),
        'Left a message about the appraisal',
      )
      const before = store.getState().communication.byCrm.mortgage.calls.length
      await user.click(screen.getByRole('button', { name: 'Save call log' }))
      const calls = store.getState().communication.byCrm.mortgage.calls
      expect(calls.length).toBe(before + 1)
      expect(calls[0]).toMatchObject({
        contactId: 'mtg_ct_01',
        disposition: 'VOICEMAIL',
        simulated: true,
        summary: 'Left a message about the appraisal',
      })
      expect(document.querySelector('[data-slot="dial-session"]')).toHaveTextContent('Calls: 1')
      expect(screen.getByRole('button', { name: 'Call (practice)' })).toBeEnabled()
    })

    it('counts the seconds of a connected call in the call log', async () => {
      const user = userEvent.setup()
      const { store } = await start(user)
      await user.click(screen.getByRole('button', { name: 'Skip 1 minute (practice)' }))
      await user.click(screen.getByRole('button', { name: 'Hang up the call' }))
      await user.click(screen.getByRole('button', { name: 'Save call log' }))
      expect(store.getState().communication.byCrm.mortgage.calls[0]).toMatchObject({
        disposition: 'CONNECTED',
        durationSeconds: 60,
      })
    })

    it('stops a call to a contact who is on the do-not-call list and logs it as not placed', async () => {
      const user = userEvent.setup()
      session('mtg_ct_09')
      asLoanOfficer()
      const { store } = renderWithStore(<CallsScreen />)
      expect(screen.getByText('This call would be stopped')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Call (practice)' }))
      expect(store.getState().communication.byCrm.mortgage.calls[0]).toMatchObject({
        contactId: 'mtg_ct_09',
        disposition: 'NOT_PLACED',
      })
      expect(screen.getByRole('button', { name: 'Hang up the call' })).toBeDisabled()
    })
  })

  describe('the settings tab', () => {
    it('shows the call window and the frequency limits of the organization', () => {
      mortgage('calls', 'view=settings')
      renderWithStore(<CallsScreen />)
      expect(screen.getByRole('heading', { level: 1, name: 'Call settings' })).toBeInTheDocument()
      const window = screen.getByLabelText('Call window')
      expect(window).toHaveTextContent('From')
      expect(window).toHaveTextContent('Until')
      expect(window).toHaveTextContent('Weekends')
      const limits = screen.getByLabelText('Frequency limits')
      expect(limits).toHaveTextContent('Texts a week')
      expect(limits).toHaveTextContent('Emails a week')
      expect(screen.getByText(/Last changed by/)).toBeInTheDocument()
    })

    it('links to where the windows are changed, only for a role that may change them', () => {
      mortgage('calls', 'view=settings')
      const { unmount } = renderWithStore(<CallsScreen />)
      expect(screen.getByRole('link', { name: 'Change call windows' })).toHaveAttribute(
        'href',
        '/team-admin/mortgage/communication-settings?view=windows',
      )
      unmount()
      signIn('user_010', { roleId: 'role_without_any_permission' })
      renderWithStore(<CallsScreen />)
      expect(screen.queryByRole('link', { name: 'Change call windows' })).not.toBeInTheDocument()
      expect(screen.getByText(/Your role can read these settings but not change them/)).toBeInTheDocument()
    })
  })

  describe('the reports tab', () => {
    it('shows the organization’s calls with what they used', () => {
      mortgage('calls', 'view=reports')
      renderWithStore(<CallsScreen />)
      expect(screen.getByRole('heading', { level: 1, name: 'Call Logs & Recordings' })).toBeInTheDocument()
      expect(card('Billed minutes')).toHaveTextContent('15')
      expect(card('Recorded calls')).toHaveTextContent('1')
      expect(card('Notice played')).toHaveTextContent('1 of 1')
      expect(card('Connected, not recorded')).toHaveTextContent('1')
      const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
      expect(rows).toHaveLength(7)
      expect(screen.queryByText('Chloe Martin')).not.toBeInTheDocument()
    })

    it('shows the Realtor organization’s own calls', () => {
      realtor('calls', 'view=reports')
      renderWithStore(<CallsScreen />)
      expect(card('Billed minutes')).toHaveTextContent('30')
      expect(within(screen.getByRole('table')).getAllByRole('row').slice(1)).toHaveLength(8)
    })

    it('lets the Team Admin read the calls but not edit a call note', async () => {
      const user = userEvent.setup()
      mortgage('calls', 'view=reports')
      renderWithStore(<CallsScreen />)
      const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
      await user.click(within(rows[0]).getByRole('button', { name: /^Actions for/ }))
      expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Edit note' })).not.toBeInTheDocument()
    })
  })
})
