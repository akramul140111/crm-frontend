import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { SupportMessagesPage } from '@/features/team-admin/support/support-messages-page'
import { selectSupportState } from '@/redux/team-admin/support-slice'

const search = vi.hoisted(() => ({ current: '' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
})

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage', query = '') => {
  pathHolder.current = `/team-admin/${crm}/support-messages`
  search.current = query
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const list = () => screen.getByRole('list', { name: 'Conversation list' })
const items = () => within(list()).getAllByRole('button')
const pane = () => screen.getByRole('region', { name: 'Conversation' })
const state = (store: ReturnType<typeof renderWithStore>['store']) => selectSupportState(store.getState())

describe('Support Message', () => {
  it('lists a conversation for each ticket, the newest first, with what is unread', () => {
    as('user_040', 'mortgage', 'ticket=support_ticket_013')
    renderWithStore(<SupportMessagesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Support Message' })).toBeInTheDocument()
    expect(card('Conversations')).toHaveTextContent('3')
    expect(card('Unread replies')).toHaveTextContent('2')
    expect(card('Waiting on you')).toHaveTextContent('0')
    const names = items().map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual([
      'Showing scheduler double-booked two buyers, 1 unread',
      'Invoice shows two seats we removed',
      'Custom portal domain stuck in pending DNS, 1 unread',
    ])
  })

  it('opens the newest conversation to start with, and marks it read', () => {
    as('user_040')
    renderWithStore(<SupportMessagesPage />)
    expect(
      within(pane()).getByRole('heading', { level: 2, name: 'Showing scheduler double-booked two buyers' }),
    ).toBeInTheDocument()
    expect(card('Unread replies')).toHaveTextContent('1')
    expect(items()[0]).toHaveAttribute('aria-current', 'true')
  })

  it('opens a conversation from a link to a ticket', () => {
    as('user_040', 'mortgage', 'ticket=support_ticket_002')
    renderWithStore(<SupportMessagesPage />)
    expect(
      within(pane()).getByRole('heading', { level: 2, name: 'Custom portal domain stuck in pending DNS' }),
    ).toBeInTheDocument()
    expect(within(pane()).getByRole('list', { name: /^Messages on/ })).toBeInTheDocument()
  })

  it('shows who wrote what: the organization’s people as "You" or by name, and support as support', () => {
    as('user_040', 'mortgage', 'ticket=support_ticket_002')
    renderWithStore(<SupportMessagesPage />)
    const messages = within(pane()).getByRole('list', { name: /^Messages on/ })
    expect(within(messages).getByText('You')).toBeInTheDocument()
    expect(within(messages).getByText('Priya Raman')).toBeInTheDocument()
    expect(within(messages).getByText(/· support/)).toBeInTheDocument()
  })

  it('reads one conversation after another, and the unread count goes down', async () => {
    const user = userEvent.setup()
    as('user_040', 'mortgage', 'ticket=support_ticket_013')
    const { store } = renderWithStore(<SupportMessagesPage />)
    await user.click(items()[2])
    expect(
      within(pane()).getByRole('heading', { level: 2, name: 'Custom portal domain stuck in pending DNS' }),
    ).toBeInTheDocument()
    expect(card('Unread replies')).toHaveTextContent('1')
    expect(
      state(store)
        .messages.filter((m) => m.ticketId === 'support_ticket_002')
        .every((m) => m.customerRead),
    ).toBe(true)
    await user.click(items()[0])
    expect(card('Unread replies')).toHaveTextContent('0')
  })

  it('never shows a note the support team keep for themselves, in the list or in the conversation', () => {
    as('user_040', 'mortgage', 'ticket=support_ticket_013')
    renderWithStore(<SupportMessagesPage />)
    expect(within(list()).queryByText(/proration/)).not.toBeInTheDocument()
    expect(within(pane()).queryByText(/proration/)).not.toBeInTheDocument()
    expect(
      within(pane())
        .getByRole('list', { name: /^Messages on/ })
        .querySelectorAll('li:not([aria-hidden])'),
    ).toHaveLength(1)
  })

  it('says who wrote the last message in each line', () => {
    as('user_040', 'mortgage', 'ticket=support_ticket_013')
    renderWithStore(<SupportMessagesPage />)
    expect(items()[0]).toHaveTextContent('Support: Thanks - we are looking into it.')
    expect(items()[1]).toHaveTextContent('You: Our invoice still bills two seats we removed last month.')
  })

  it('filters by what is unread, waiting on you and still open, and searches the messages', async () => {
    const user = userEvent.setup()
    as('user_040', 'mortgage', 'ticket=support_ticket_013')
    renderWithStore(<SupportMessagesPage />)
    await user.click(screen.getByRole('combobox', { name: 'Show' }))
    await user.click(await screen.findByRole('option', { name: 'Unread replies' }))
    expect(items()).toHaveLength(2)
    await user.click(screen.getByRole('combobox', { name: 'Show' }))
    await user.click(await screen.findByRole('option', { name: 'Waiting on you' }))
    expect(screen.getByText('No conversation matches.')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Show' }))
    await user.click(await screen.findByRole('option', { name: 'All conversations' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search messages' }), 'seats we removed')
    expect(items()).toHaveLength(1)
    expect(items()[0]).toHaveAttribute('aria-label', 'Invoice shows two seats we removed')
  })

  it('replies in a conversation, and the reply shows at once and in the list', async () => {
    const user = userEvent.setup()
    as('user_040', 'mortgage', 'ticket=support_ticket_002')
    const { store } = renderWithStore(<SupportMessagesPage />)
    await user.type(
      within(pane()).getByRole('textbox', { name: 'Reply' }),
      'DNS records were added at 10:00.',
    )
    await user.click(within(pane()).getByRole('button', { name: 'Send reply' }))
    expect(state(store).messages.at(-1)).toMatchObject({
      ticketId: 'support_ticket_002',
      authorUserId: 'user_040',
      body: 'DNS records were added at 10:00.',
    })
    expect(within(pane()).getByText('DNS records were added at 10:00.')).toBeInTheDocument()
    expect(items()[0]).toHaveAttribute('aria-label', 'Custom portal domain stuck in pending DNS')
    expect(items()[0]).toHaveTextContent('You: DNS records were added at 10:00.')
  })

  it('answers a question support asked, which puts the ticket back in the queue', async () => {
    const user = userEvent.setup()
    as('user_050', 'realtor', 'ticket=support_ticket_011')
    const { store } = renderWithStore(<SupportMessagesPage />)
    expect(card('Waiting on you')).toHaveTextContent('1')
    await user.type(within(pane()).getByRole('textbox', { name: 'Reply' }), 'The file is open-house-oct.csv.')
    await user.click(within(pane()).getByRole('button', { name: 'Send reply' }))
    expect(state(store).tickets.find((t) => t.id === 'support_ticket_011')!.status).toBe('IN_PROGRESS')
    expect(card('Waiting on you')).toHaveTextContent('0')
  })

  it('starts a new conversation with a new message, and opens it', async () => {
    const user = userEvent.setup()
    as('user_040', 'mortgage', 'ticket=support_ticket_013')
    const { store } = renderWithStore(<SupportMessagesPage />)
    await user.click(screen.getByRole('button', { name: 'New message' }))
    const dialog = await screen.findByRole('dialog', { name: 'Open a support ticket' })
    await user.type(within(dialog).getByLabelText('Subject'), 'Can we get a second domain?')
    await user.selectOptions(within(dialog).getByLabelText('What is it about?'), 'CONFIGURATION')
    await user.type(
      within(dialog).getByLabelText('What happened?'),
      'We would like a domain for the realtor side.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Open ticket' }))
    expect(state(store).tickets.at(-1)).toMatchObject({
      subject: 'Can we get a second domain?',
      tenantId: 'tenant_004',
    })
    expect(card('Conversations')).toHaveTextContent('4')
    expect(
      within(pane()).getByRole('heading', { level: 2, name: 'Can we get a second domain?' }),
    ).toBeInTheDocument()
  })

  it('goes back from a conversation to the list, as on a phone', async () => {
    const user = userEvent.setup()
    as('user_040', 'mortgage', 'ticket=support_ticket_002')
    renderWithStore(<SupportMessagesPage />)
    await user.click(screen.getByRole('button', { name: 'Back to the conversations' }))
    expect(screen.getByText('Pick a conversation to read it.')).toBeInTheDocument()
  })

  it('takes no reply on a closed conversation', () => {
    as('user_060', 'mortgage', 'ticket=support_ticket_005')
    renderWithStore(<SupportMessagesPage />)
    expect(within(pane()).getByText(/This ticket is closed/)).toBeInTheDocument()
    expect(within(pane()).queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own conversations', () => {
    as('user_020', 'realtor')
    renderWithStore(<SupportMessagesPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Conversations')).toHaveTextContent('2')
    expect(within(list()).queryByText(/Facebook Ads/)).not.toBeInTheDocument()
  })

  it('ignores a link to a ticket of another organization', () => {
    as('user_010', 'mortgage', 'ticket=support_ticket_003')
    renderWithStore(<SupportMessagesPage />)
    expect(screen.getByText('Pick a conversation to read it.')).toBeInTheDocument()
    expect(screen.queryByText(/Seller portal/)).not.toBeInTheDocument()
  })

  it('shows the conversations but not the means to write without the permission', () => {
    as('user_040', 'mortgage', 'ticket=support_ticket_002')
    signIn('user_040', { roleId: 'role_without_any_permission' })
    renderWithStore(<SupportMessagesPage />)
    expect(screen.queryByRole('button', { name: 'New message' })).not.toBeInTheDocument()
    expect(
      within(pane()).getByText('You can read this conversation but not reply to it.'),
    ).toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_040')
    resetSession()
    renderWithStore(<SupportMessagesPage />)
    expect(screen.queryByRole('heading', { name: 'Support Message' })).not.toBeInTheDocument()
  })
})
