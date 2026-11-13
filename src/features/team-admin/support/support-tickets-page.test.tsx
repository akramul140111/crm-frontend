import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { SupportTicketsPage } from '@/features/team-admin/support/support-tickets-page'
import { selectSupportState } from '@/redux/team-admin/support-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(''),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage') => {
  pathHolder.current = `/team-admin/${crm}/support-tickets`
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: 'Support tickets' })
const rowsOf = () => within(table()).getAllByRole('row').slice(1)
const state = (store: ReturnType<typeof renderWithStore>['store']) => selectSupportState(store.getState())

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Support Tickets', () => {
  it('shows the organization’s tickets and how support is doing', () => {
    as('user_010')
    renderWithStore(<SupportTicketsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Support Tickets' })).toBeInTheDocument()
    expect(card('Open tickets')).toHaveTextContent('1')
    expect(card('Open tickets')).toHaveTextContent('2 in all')
    expect(card('Waiting on you')).toHaveTextContent('0')
    expect(card('Past their time')).toHaveTextContent('1')
    expect(card('First answer')).toHaveTextContent('25 min')
  })

  it('lists the tickets that are still open first, and every ticket on request', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<SupportTicketsPage />)
    expect(rowsOf()).toHaveLength(1)
    expect(rowsOf()[0]).toHaveTextContent('Facebook Ads connection shows an expired token')
    expect(rowsOf()[0]).toHaveTextContent('Overdue by')
    await pick(user, 'Status', 'Every status')
    expect(rowsOf()).toHaveLength(2)
    expect(within(table()).getByText('Resolved 18 h late')).toBeInTheDocument()
  })

  it('shows another organization’s tickets to its own Team Admin only', () => {
    as('user_020', 'realtor')
    renderWithStore(<SupportTicketsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(rowsOf()).toHaveLength(2)
    expect(
      within(table()).getByText('Seller portal offer comparison shows wrong contingencies'),
    ).toBeInTheDocument()
    expect(
      within(table()).queryByText('Facebook Ads connection shows an expired token'),
    ).not.toBeInTheDocument()
  })

  it('names who is handling a ticket: the platform, or the partner for a partner’s account', () => {
    as('user_040')
    renderWithStore(<SupportTicketsPage />)
    expect(within(table()).getAllByText('Platform support').length).toBeGreaterThan(0)
    expect(within(table()).getAllByText(/Priya Raman/).length).toBeGreaterThan(0)
  })

  it('filters by status, priority and subject, and resets', async () => {
    const user = userEvent.setup()
    as('user_040')
    renderWithStore(<SupportTicketsPage />)
    const all = rowsOf().length
    expect(all).toBeGreaterThan(1)
    await pick(user, 'Priority', 'Urgent')
    expect(rowsOf()).toHaveLength(1)
    expect(rowsOf()[0]).toHaveTextContent('Showing scheduler double-booked two buyers')
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(rowsOf()).toHaveLength(all)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'invoice')
    expect(rowsOf()).toHaveLength(1)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), ' zzz')
    expect(screen.getByText('No ticket matches.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await pick(user, 'About', 'Billing')
    expect(rowsOf()).toHaveLength(1)
  })

  it('marks a ticket with a reply nobody has read', () => {
    as('user_040')
    renderWithStore(<SupportTicketsPage />)
    expect(within(table()).getAllByRole('img', { name: 'New reply' }).length).toBe(2)
  })

  it('opens a ticket to read the conversation, and marks it read', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_002' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Custom portal domain stuck in pending DNS')).toBeInTheDocument()
    const messages = within(sheet).getByRole('list', { name: /^Messages on/ })
    expect(
      within(messages)
        .getAllByRole('listitem')
        .filter((li) => li.textContent).length,
    ).toBe(2)
    expect(within(messages).getByText(/Thanks - we are looking into it/)).toBeInTheDocument()
    expect(
      state(store)
        .messages.filter((m) => m.ticketId === 'support_ticket_002')
        .every((m) => m.customerRead),
    ).toBe(true)
  })

  it('never shows a note the support team keep for themselves', async () => {
    const user = userEvent.setup()
    as('user_020', 'realtor')
    renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_003' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByText(/Escalating to platform engineering/)).not.toBeInTheDocument()
    expect(
      within(sheet).getAllByText(/Seller portal offer comparison shows wrong contingencies/).length,
    ).toBeGreaterThan(0)
  })

  it('shows the files that came with a message', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_010' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('list', { name: 'Files with this message' })).toHaveTextContent(
      'ads-connection-error.png',
    )
    expect(within(sheet).getByRole('list', { name: 'Files with this message' })).toHaveTextContent('96 KB')
  })

  it('sends a reply with a file, which the organization sees at once', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_010' }))
    const sheet = await screen.findByRole('dialog')
    await user.type(
      within(sheet).getByRole('textbox', { name: 'Reply' }),
      'The token was renewed on our side.',
    )
    await user.upload(
      within(sheet).getByLabelText('Choose files'),
      new File(['x'.repeat(2048)], 'renewed.png', { type: 'image/png' }),
    )
    expect(within(sheet).getByRole('list', { name: 'Attached files' })).toHaveTextContent('renewed.png')
    await user.click(within(sheet).getByRole('button', { name: 'Send reply' }))
    const sent = state(store).messages.at(-1)!
    expect(sent).toMatchObject({
      ticketId: 'support_ticket_010',
      authorUserId: 'user_010',
      body: 'The token was renewed on our side.',
      attachments: [{ name: 'renewed.png', sizeKb: 2 }],
    })
    expect(within(sheet).getByText('The token was renewed on our side.')).toBeInTheDocument()
    expect(within(sheet).getByRole('textbox', { name: 'Reply' })).toHaveValue('')
    expect(within(sheet).queryByRole('list', { name: 'Attached files' })).not.toBeInTheDocument()
  })

  it('asks for a message before it sends', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<SupportTicketsPage />)
    const before = state(store).messages.length
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_010' }))
    const sheet = await screen.findByRole('dialog')
    await user.click(within(sheet).getByRole('button', { name: 'Send reply' }))
    expect(within(sheet).getByText('Write a message.')).toBeInTheDocument()
    expect(state(store).messages).toHaveLength(before)
  })

  it('refuses a fourth file and a file over 25 MB, and lets one be removed', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_010' }))
    const sheet = await screen.findByRole('dialog')
    const input = within(sheet).getByLabelText('Choose files')
    await user.upload(input, [
      new File(['a'], 'a.txt'),
      new File(['b'], 'b.txt'),
      new File(['c'], 'c.txt'),
      new File(['d'], 'd.txt'),
    ])
    expect(within(sheet).getByRole('list', { name: 'Attached files' }).querySelectorAll('li')).toHaveLength(3)
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Only 3 files can be attached.')
    await user.click(within(sheet).getByRole('button', { name: 'Remove a.txt' }))
    expect(within(sheet).getByRole('list', { name: 'Attached files' }).querySelectorAll('li')).toHaveLength(2)
    const big = new File(['x'], 'big.mov')
    Object.defineProperty(big, 'size', { value: 30 * 1024 * 1024 })
    await user.upload(input, big)
    expect(within(sheet).getByRole('alert')).toHaveTextContent('big.mov is bigger than 25 MB.')
    expect(within(sheet).getByRole('list', { name: 'Attached files' }).querySelectorAll('li')).toHaveLength(2)
  })

  it('reopens a resolved ticket with a reply', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Resolved' }))
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_001' }))
    const sheet = await screen.findByRole('dialog')
    await user.type(within(sheet).getByLabelText('Reply to reopen this ticket'), 'It is happening again.')
    await user.click(within(sheet).getByRole('button', { name: 'Reopen with reply' }))
    expect(state(store).tickets.find((t) => t.id === 'support_ticket_001')).toMatchObject({
      status: 'IN_PROGRESS',
      resolvedAt: null,
    })
  })

  it('takes no reply on a closed ticket', async () => {
    const user = userEvent.setup()
    as('user_060')
    renderWithStore(<SupportTicketsPage />)
    await pick(user, 'Status', 'Closed')
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_005' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/This ticket is closed/)).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /reply/i })).not.toBeInTheDocument()
  })

  it('opens a ticket, with the time the priority gives support to answer, and then shows it', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open a ticket' }))
    const dialog = await screen.findByRole('dialog', { name: 'Open a support ticket' })
    await user.type(within(dialog).getByLabelText('Subject'), 'Pipeline page is slow')
    await user.selectOptions(within(dialog).getByLabelText('What is it about?'), 'BUG')
    await user.selectOptions(within(dialog).getByLabelText('How urgent?'), 'URGENT')
    expect(within(dialog).getByText(/Work has stopped\. Answer within 4 hours\./)).toBeInTheDocument()
    await user.type(
      within(dialog).getByLabelText('What happened?'),
      'The Purchase pipeline takes ten seconds to load.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Open ticket' }))
    const made = state(store).tickets.at(-1)!
    expect(made).toMatchObject({
      id: 'support_ticket_015',
      subject: 'Pipeline page is slow',
      priority: 'URGENT',
      category: 'BUG',
      status: 'OPEN',
      tenantId: 'tenant_001',
      openedByUserId: 'user_010',
    })
    expect(Date.parse(made.slaDueAt) - Date.parse(made.openedAt)).toBe(4 * 3_600_000)
    const sheet = await screen.findByRole('dialog', { name: undefined })
    expect(within(sheet).getByText('Pipeline page is slow')).toBeInTheDocument()
    expect(card('Open tickets')).toHaveTextContent('2')
  })

  it('explains what is missing and opens nothing', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open a ticket' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Open ticket' }))
    for (const text of [
      'Give the ticket a subject of at least 5 characters.',
      'Choose what it is about.',
      'Describe the problem in at least 10 characters.',
    ]) {
      expect(within(dialog).getByText(text)).toBeInTheDocument()
    }
    expect(state(store).tickets).toHaveLength(14)
  })

  it('does not open a ticket with the subject of one that is still open', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open a ticket' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(
      within(dialog).getByLabelText('Subject'),
      'facebook ads connection shows an expired token',
    )
    await user.selectOptions(within(dialog).getByLabelText('What is it about?'), 'INTEGRATION')
    await user.type(within(dialog).getByLabelText('What happened?'), 'Still the same problem as before.')
    await user.click(within(dialog).getByRole('button', { name: 'Open ticket' }))
    expect(within(dialog).getByText(/still open\. Reply on it instead/)).toBeInTheDocument()
    expect(state(store).tickets).toHaveLength(14)
  })

  it('sends a partner’s account to the partner first', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<SupportTicketsPage />)
    await user.click(screen.getByRole('button', { name: 'Open a ticket' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Subject'), 'Add a seat for a new loan officer')
    await user.selectOptions(within(dialog).getByLabelText('What is it about?'), 'BILLING')
    await user.type(
      within(dialog).getByLabelText('What happened?'),
      'We hired someone and need one more seat.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Open ticket' }))
    expect(state(store).tickets.at(-1)).toMatchObject({
      escalationLevel: 'RESELLER',
      resellerId: 'reseller_001',
    })
  })

  it('lets a person read tickets but not open or answer them without the permission', async () => {
    const user = userEvent.setup()
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<SupportTicketsPage />)
    expect(screen.queryByRole('button', { name: 'Open a ticket' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open ticket support_ticket_010' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('You can read this conversation but not reply to it.')).toBeInTheDocument()
    expect(within(sheet).queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<SupportTicketsPage />)
    expect(screen.queryByRole('heading', { name: 'Support Tickets' })).not.toBeInTheDocument()
  })
})
