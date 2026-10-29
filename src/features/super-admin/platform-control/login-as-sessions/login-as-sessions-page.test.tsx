import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LoginAsSessionsPage } from '@/features/super-admin/platform-control/login-as-sessions/login-as-sessions-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { selectLoginAsSessions } from '@/redux/platform-control/login-as-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_002' } } }),
}))

const table = () => screen.getByRole('table', { name: /Login As sessions/ })
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const idsShown = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)

describe('LoginAsSessionsPage', () => {
  it('names its CRM and says it is a record, not a way in', () => {
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Login As Sessions' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Realtor CRM Login As sessions' })).toBeInTheDocument()
    expect(screen.getByText('A record, not a way in')).toBeInTheDocument()
    expect(screen.getByText(/cannot start a session or sign anyone in/)).toBeInTheDocument()
  })

  it('has no way to start a session or sign in as anyone', () => {
    renderWithStore(<LoginAsSessionsPage crm="mortgage" />)
    expect(
      screen.queryByRole('button', {
        name: /start (a )?session|begin session|new session|impersonate|sign in as/i,
      }),
    ).not.toBeInTheDocument()
  })

  it('shows only the sessions of its own CRM', () => {
    const { store, unmount } = renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    const realtorIds = selectLoginAsSessions(store.getState(), 'realtor').map((s) => s.id)
    const mortgageIds = selectLoginAsSessions(store.getState(), 'mortgage').map((s) => s.id)
    const shown = idsShown()
    expect(shown.every((id) => realtorIds.includes(id ?? ''))).toBe(true)
    expect(shown.some((id) => mortgageIds.includes(id ?? ''))).toBe(false)
    unmount()
    renderWithStore(<LoginAsSessionsPage crm="mortgage" />, store)
    expect(idsShown().every((id) => mortgageIds.includes(id ?? ''))).toBe(true)
  })

  it('shows the newest session first and a page count', () => {
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    expect(idsShown()[0]).toBe('impersonation_005')
    expect(screen.getByText('Showing 1 to 6 of 7 sessions')).toBeInTheDocument()
  })

  it('shows summary cards that match the sessions', () => {
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    expect(card('Active sessions')).toHaveTextContent('1')
    expect(card('Completed')).toHaveTextContent('5')
    expect(card('Expired')).toHaveTextContent('1')
    expect(card('Needs attention')).toHaveTextContent('2')
  })

  it('marks a session that needs attention', () => {
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    expect(screen.getAllByText('Needs attention').length).toBeGreaterThan(1)
  })

  it('searches by administrator, target user or session', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    const box = screen.getByRole('searchbox', { name: 'Search sessions' })
    await user.type(box, 'kenji')
    expect(bodyRows().length).toBeGreaterThan(0)
    expect(bodyRows().every((row) => row.textContent?.includes('Kenji Morales'))).toBe(true)
    await user.clear(box)
    await user.type(box, 'henry adams')
    expect(bodyRows().every((row) => row.textContent?.includes('Henry Adams'))).toBe(true)
    await user.clear(box)
    await user.type(box, 'impersonation_ext_007')
    expect(bodyRows()).toHaveLength(1)
  })

  it('says when nothing matches, and resets', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search sessions' }), 'zzzzz')
    expect(screen.getByText('No sessions match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(bodyRows()).toHaveLength(6)
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Expired' }))
    expect(bodyRows()).toHaveLength(1)
    expect(idsShown()[0]).toBe('impersonation_ext_008')
  })

  it('filters by administrator and by target user', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    await user.click(screen.getByRole('combobox', { name: 'Administrator' }))
    await user.click(await screen.findByRole('option', { name: 'Marcus Osei' }))
    expect(bodyRows().every((row) => row.textContent?.includes('Marcus Osei'))).toBe(true)
    await user.click(screen.getByRole('combobox', { name: 'Target user' }))
    await user.click(await screen.findByRole('option', { name: 'Mia Thompson' }))
    expect(bodyRows()).toHaveLength(1)
    expect(idsShown()[0]).toBe('impersonation_002')
  })

  it('filters by date', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    await user.click(screen.getByRole('combobox', { name: 'Started' }))
    await user.click(await screen.findByRole('option', { name: 'Last 7 days' }))
    // The 7 days up to Oct 20, 16:00 UTC start on Oct 13, 16:00: the Oct 13, 19:00 session is in.
    expect(idsShown()).toEqual([
      'impersonation_005',
      'impersonation_ext_006',
      'impersonation_002',
      'impersonation_ext_009',
      'impersonation_ext_010',
      'impersonation_ext_007',
    ])
  })

  it('goes to the next page', async () => {
    const user = userEvent.setup()
    renderWithStore(<LoginAsSessionsPage crm="realtor" />)
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(bodyRows()).toHaveLength(1)
    expect(screen.getByText('Showing 7 to 7 of 7 sessions')).toBeInTheDocument()
  })

  describe('a session’s details', () => {
    async function open(id: string) {
      const user = userEvent.setup()
      const view = renderWithStore(<LoginAsSessionsPage crm="realtor" />)
      await user.type(screen.getByRole('searchbox', { name: 'Search sessions' }), id)
      await user.click(within(table()).getByRole('button', { name: id }))
      const sheet = await screen.findByRole('dialog')
      return { user, sheet, ...view }
    }

    it('shows who, when, why and how it went, in this CRM', async () => {
      const { sheet } = await open('impersonation_ext_006')
      expect(within(sheet).getByText('impersonation_ext_006')).toBeInTheDocument()
      expect(within(sheet).getByText('Kenji Morales')).toBeInTheDocument()
      expect(within(sheet).getAllByText(/Ethan Calloway/).length).toBeGreaterThan(0)
      // The reason is under Session and again as the first step of the timeline.
      expect(within(sheet).getAllByText('Listing photos are not syncing to the listing page')).toHaveLength(2)
      expect(within(sheet).getByText('support_ticket_003')).toBeInTheDocument()
      expect(within(sheet).getByText('Realtor CRM')).toBeInTheDocument()
      expect(within(sheet).getByText('23 min')).toBeInTheDocument()
    })

    it('shows what happened as a timeline', async () => {
      const { sheet } = await open('impersonation_ext_006')
      expect(within(sheet).getByText('Login As started')).toBeInTheDocument()
      expect(within(sheet).getByText('Login As ended')).toBeInTheDocument()
    })

    it('says why a session needs attention', async () => {
      const { sheet } = await open('impersonation_ext_009')
      expect(within(sheet).getByText('Needs attention')).toBeInTheDocument()
      expect(within(sheet).getByText('No support ticket is linked')).toBeInTheDocument()
      expect(within(sheet).getByText('Ended early by an administrator')).toBeInTheDocument()
      expect(within(sheet).getByText('Marcus Osei')).toBeInTheDocument() // who ended it
    })

    it('has no End session button for a session that is over', async () => {
      const { sheet } = await open('impersonation_ext_006')
      expect(within(sheet).queryByRole('button', { name: 'End session' })).not.toBeInTheDocument()
    })

    it('has an End session button for a session that is still active', async () => {
      const { sheet } = await open('impersonation_005')
      expect(within(sheet).getByRole('button', { name: 'End session' })).toBeInTheDocument()
      expect(within(sheet).getByText('Still active')).toBeInTheDocument()
    })
  })

  describe('ending a session', () => {
    async function startEnding() {
      const user = userEvent.setup()
      const view = renderWithStore(<LoginAsSessionsPage crm="realtor" />)
      await user.click(screen.getByRole('button', { name: 'Actions for impersonation_005' }))
      await user.click(await screen.findByRole('menuitem', { name: 'End session' }))
      const confirm = await screen.findByRole('alertdialog')
      return { user, confirm, ...view }
    }

    it('is offered for an active session only', async () => {
      const user = userEvent.setup()
      renderWithStore(<LoginAsSessionsPage crm="realtor" />)
      await user.click(screen.getByRole('button', { name: 'Actions for impersonation_ext_006' }))
      expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'End session' })).not.toBeInTheDocument()
    })

    it('asks first and says no real session is affected', async () => {
      const { confirm, store } = await startEnding()
      expect(within(confirm).getByText('End this session?')).toBeInTheDocument()
      expect(within(confirm).getByText(/no real session exists/)).toBeInTheDocument()
      expect(
        selectLoginAsSessions(store.getState(), 'realtor').find((s) => s.id === 'impersonation_005')?.status,
      ).toBe('ACTIVE')
    })

    it('does nothing when cancelled', async () => {
      const { user, confirm, store } = await startEnding()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(
        selectLoginAsSessions(store.getState(), 'realtor').find((s) => s.id === 'impersonation_005')?.status,
      ).toBe('ACTIVE')
    })

    it('marks the session as ended by the signed-in admin, and updates the cards', async () => {
      const { user, confirm, store } = await startEnding()
      await user.click(within(confirm).getByRole('button', { name: 'End session' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      const ended = selectLoginAsSessions(store.getState(), 'realtor').find(
        (s) => s.id === 'impersonation_005',
      )
      expect(ended).toMatchObject({ status: 'TERMINATED', endedByUserId: 'user_002' })
      expect(ended?.endedAt).toBeTruthy()
      expect(card('Active sessions')).toHaveTextContent('0')
      expect(card('Completed')).toHaveTextContent('6')
      expect(within(table()).getAllByText('Ended by admin').length).toBeGreaterThan(0)
    })

    it('does not change the other CRM’s sessions', async () => {
      const { user, confirm, store } = await startEnding()
      const before = JSON.stringify(selectLoginAsSessions(store.getState(), 'mortgage'))
      await user.click(within(confirm).getByRole('button', { name: 'End session' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(JSON.stringify(selectLoginAsSessions(store.getState(), 'mortgage'))).toBe(before)
    })

    it('can be done from the details panel too', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<LoginAsSessionsPage crm="realtor" />)
      await user.click(within(table()).getByRole('button', { name: 'impersonation_005' }))
      const sheet = await screen.findByRole('dialog')
      await user.click(within(sheet).getByRole('button', { name: 'End session' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'End session' }),
      )
      await waitFor(() =>
        expect(
          selectLoginAsSessions(store.getState(), 'realtor').find((s) => s.id === 'impersonation_005')
            ?.status,
        ).toBe('TERMINATED'),
      )
    })
  })
})
