import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  pathHolder,
  pushMock,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { UsersPage } from '@/features/team-admin/people/users/users-page'
import { makeStore } from '@/redux/store'
import { userInvited, userStatusChanged } from '@/redux/team-admin/people-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current, useRouter: () => ({ push: pushMock }) }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement
const pageHeader = () => within(document.querySelector('[data-slot="page-header"]') as HTMLElement)
const table = () => screen.getByRole('table', { name: 'Users' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('UsersPage for a Mortgage Team Admin', () => {
  it('shows only the users of the signed-in organization', () => {
    signIn('user_010')
    renderWithStore(<UsersPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Users' })).toBeInTheDocument()
    expect(pageHeader().getByText('Mortgage CRM')).toBeInTheDocument()
    expect(bodyRows()).toHaveLength(7)
    expect(within(table()).getByText('Emily Carter')).toBeInTheDocument()
    // Keystone Realty's people never appear here.
    expect(screen.queryByText('Rachel Donovan')).not.toBeInTheDocument()
  })

  it('counts the users by status', () => {
    signIn('user_010')
    renderWithStore(<UsersPage />)
    expect(card('Total users')).toHaveTextContent('7')
    expect(card('Active')).toHaveTextContent('6')
    expect(card('Invited')).toHaveTextContent('1')
    expect(card('Suspended or deactivated')).toHaveTextContent('0')
  })

  it('shows the seats used against the seats bought', () => {
    signIn('user_010')
    renderWithStore(<UsersPage />)
    const seats = screen.getByRole('region', { name: 'Seats' })
    expect(seats).toHaveTextContent('7 of 16 seats used')
    expect(within(seats).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '44')
    expect(seats).toHaveTextContent('9 seats available')
  })

  it('puts the seats in the header of the page, with a tile for each CRM', () => {
    signIn('user_040')
    renderWithStore(<UsersPage />)
    const header = document.querySelector('[data-slot="page-header"]') as HTMLElement
    const seats = within(header).getByRole('region', { name: 'Seats' })
    expect(within(seats).getByText('Mortgage CRM seats')).toBeInTheDocument()
    expect(within(seats).getByText('Realtor CRM seats')).toBeInTheDocument()
    expect(within(seats).getAllByRole('progressbar')).toHaveLength(2)
    expect(document.querySelectorAll('[data-slot="seat-card"]')).toHaveLength(2)
  })

  it('does not show the seats a second time under the numbers', () => {
    signIn('user_010')
    renderWithStore(<UsersPage />)
    expect(screen.getAllByRole('region', { name: 'Seats' })).toHaveLength(1)
  })

  it('names each user’s role, team and status', () => {
    signIn('user_010')
    renderWithStore(<UsersPage />)
    const row = rowOf('Sofia Martinez')
    expect(row).toHaveTextContent('Loan Officer')
    expect(row).toHaveTextContent('Lending Team East')
    expect(row).toHaveTextContent('Active')
    expect(rowOf('Olivia Grant')).toHaveTextContent('Invited')
  })

  it('searches by name, email and role', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    const search = screen.getByRole('searchbox', { name: 'Search users' })
    await user.type(search, 'okafor')
    expect(bodyRows()).toHaveLength(1)
    await user.clear(search)
    await user.type(search, 'loan processor')
    expect(bodyRows()).toHaveLength(2)
  })

  it('filters by role and resets', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Role' }), 'Loan Officer')
    expect(bodyRows()).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(bodyRows()).toHaveLength(7)
  })

  it('says nothing matches, and offers to reset', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search users' }), 'zzzz')
    expect(screen.getByText('No users match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(bodyRows()).toHaveLength(7)
  })

  it('hides the CRM access filter for an organization with one CRM', () => {
    signIn('user_010')
    renderWithStore(<UsersPage />)
    expect(screen.queryByRole('combobox', { name: 'CRM access' })).not.toBeInTheDocument()
  })

  it('sorts by name in both directions', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    expect(within(bodyRows()[0]).getByText('Emily Carter')).toBeInTheDocument()
    await user.click(within(table()).getByRole('button', { name: /^User/ }))
    expect(within(bodyRows()[0]).getByText('Sofia Martinez')).toBeInTheDocument()
  })

  it('links each user to their own page instead of opening a panel', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    const link = screen.getByRole('link', { name: 'View Noah Patel' })
    expect(link).toHaveAttribute('href', '/team-admin/mortgage/users/user_015')
    await user.click(link)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the profile from the row menu', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Liam Okafor' }))
    await user.click(await screen.findByRole('menuitem', { name: 'View profile' }))
    expect(pushMock).toHaveBeenCalledWith('/team-admin/mortgage/users/user_013')
  })

  it('keeps the CRM in the profile link', () => {
    pathHolder.current = '/team-admin/realtor/users'
    signIn('user_020')
    renderWithStore(<UsersPage />)
    expect(screen.getByRole('link', { name: 'View Mia Thompson' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/users/user_022',
    )
  })
})

describe('UsersPage for a Realtor Team Admin', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/users'
    signIn('user_020')
  })

  it('shows the Realtor organization’s users, deactivated ones included, and its own seats', () => {
    renderWithStore(<UsersPage />)
    expect(pageHeader().getByText('Realtor CRM')).toBeInTheDocument()
    expect(bodyRows()).toHaveLength(5)
    expect(rowOf('Chloe Bennett')).toHaveTextContent('Deactivated')
    expect(screen.queryByText('Emily Carter')).not.toBeInTheDocument()
    expect(card('Suspended or deactivated')).toHaveTextContent('1')
    expect(screen.getByRole('region', { name: 'Seats' })).toHaveTextContent('4 of 10 seats used')
    expect(screen.queryByText('Mortgage CRM seats')).not.toBeInTheDocument()
  })

  it('offers only the roles that fit the Realtor CRM when adding a user', async () => {
    const user = userEvent.setup()
    renderWithStore(<UsersPage />)
    await user.click(screen.getByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('combobox', { name: 'Role' }))
    expect(await screen.findByRole('option', { name: 'Realtor / Real Estate Agent' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Loan Officer' })).not.toBeInTheDocument()
  })
})

describe('adding a user', () => {
  async function openInvite() {
    const user = userEvent.setup()
    signIn('user_010')
    const view = renderWithStore(<UsersPage />)
    await user.click(screen.getByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog')
    return { user, dialog, ...view }
  }

  it('is an "Add a user" dialog, not an invitation form', async () => {
    const { dialog } = await openInvite()
    expect(within(dialog).getByRole('heading', { name: 'Add a user' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Send invitation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Invite user' })).not.toBeInTheDocument()
  })

  it('asks for the missing details', async () => {
    const { user, dialog } = await openInvite()
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Enter a first name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter a last name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter an email address')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Choose a role')).toHaveLength(2) // the placeholder and the error
  })

  it('rejects an email that is not an email', async () => {
    const { user, dialog } = await openInvite()
    await user.type(within(dialog).getByLabelText('Work email'), 'not-an-email')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
  })

  it('rejects an email that already has an account, in any case', async () => {
    const { user, dialog, store } = await openInvite()
    await user.type(within(dialog).getByLabelText('First name'), 'Eve')
    await user.type(within(dialog).getByLabelText('Last name'), 'Carter')
    await user.type(within(dialog).getByLabelText('Work email'), 'EMILY.CARTER@bluepeak.example.com')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Role' }), 'Loan Officer')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(
      await within(dialog).findByText(/already has an account or an open invitation/),
    ).toBeInTheDocument()
    expect(store.getState().teamAdminPeople.users.some((u) => u.firstName === 'Eve')).toBe(false)
  })

  it('adds the person: an invited user, a pending invitation and a seat taken', async () => {
    const { user, dialog, store } = await openInvite()
    await user.type(within(dialog).getByLabelText('First name'), 'Nina')
    await user.type(within(dialog).getByLabelText('Last name'), 'Park')
    await user.type(within(dialog).getByLabelText('Work email'), 'nina.park@bluepeak.example.com')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Role' }), 'Loan Officer')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Team' }), 'Lending Team East')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const state = store.getState().teamAdminPeople
    const added = state.users.find((u) => u.email === 'nina.park@bluepeak.example.com')
    expect(added).toMatchObject({
      status: 'INVITED',
      tenantId: 'tenant_001',
      roleId: 'role_loan_officer',
      primaryTeamId: 'team_002',
      licenseType: 'MORTGAGE',
    })
    expect(state.invitations[0]).toMatchObject({
      email: 'nina.park@bluepeak.example.com',
      status: 'SENT',
      userId: added?.id,
    })
    expect(card('Total users')).toHaveTextContent('8')
    expect(card('Invited')).toHaveTextContent('2')
    expect(screen.getByRole('region', { name: 'Seats' })).toHaveTextContent('8 of 16 seats used')
    expect(rowOf('Nina Park')).toHaveTextContent('Invited')
  })

  it('cannot add a user when every seat is taken', async () => {
    const user = userEvent.setup()
    signIn('user_050')
    renderWithStore(<UsersPage />)
    expect(screen.getByRole('region', { name: 'Seats' })).toHaveTextContent('No seats left')
    await user.click(screen.getByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/No seat is free for Realtor CRM/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Add user' })).toBeDisabled()
  })
})

describe('changing a user', () => {
  async function openActions(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  }

  it('edits the title and role', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    const { store } = renderWithStore(<UsersPage />)
    await openActions(user, 'Liam Okafor')
    await user.click(await screen.findByRole('menuitem', { name: 'Edit user' }))
    const dialog = await screen.findByRole('dialog')
    const title = within(dialog).getByLabelText('Job title')
    await user.clear(title)
    await user.type(title, 'Senior Loan Officer')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Role' }), 'Loan Processor')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')).toMatchObject({
      title: 'Senior Loan Officer',
      roleId: 'role_loan_processor',
    })
    expect(rowOf('Liam Okafor')).toHaveTextContent('Loan Processor')
  })

  it('cannot change your own role', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    await openActions(user, 'Emily Carter')
    await user.click(await screen.findByRole('menuitem', { name: 'Edit user' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toBeDisabled()
    expect(within(dialog).getByText('You cannot change your own role.')).toBeInTheDocument()
  })

  it('asks before suspending, and suspends only after it is confirmed', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    const { store } = renderWithStore(<UsersPage />)
    await openActions(user, 'Liam Okafor')
    await user.click(await screen.findByRole('menuitem', { name: 'Suspend' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')?.status).toBe('ACTIVE')
    await user.click(within(confirm).getByRole('button', { name: 'Suspend' }))
    await waitFor(() =>
      expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')?.status).toBe(
        'SUSPENDED',
      ),
    )
    expect(rowOf('Liam Okafor')).toHaveTextContent('Suspended')
    expect(card('Suspended or deactivated')).toHaveTextContent('1')
  })

  it('does nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    const { store } = renderWithStore(<UsersPage />)
    await openActions(user, 'Liam Okafor')
    await user.click(await screen.findByRole('menuitem', { name: 'Deactivate' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')?.status).toBe('ACTIVE')
  })

  it('deactivating frees a seat, and reactivating takes it back', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<UsersPage />)
    await openActions(user, 'Liam Okafor')
    await user.click(await screen.findByRole('menuitem', { name: 'Deactivate' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    )
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Seats' })).toHaveTextContent('6 of 16 seats used'),
    )
    await openActions(user, 'Liam Okafor')
    await user.click(await screen.findByRole('menuitem', { name: 'Reactivate' }))
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Seats' })).toHaveTextContent('7 of 16 seats used'),
    )
    expect(rowOf('Liam Okafor')).toHaveTextContent('Active')
  })

  it('does not suspend or deactivate yourself', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    const { store } = renderWithStore(<UsersPage />)
    await openActions(user, 'Emily Carter')
    await user.click(await screen.findByRole('menuitem', { name: 'Suspend' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_010')?.status).toBe('ACTIVE')
  })

  it('brings a deactivated user back into a free seat', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/realtor/users'
    signIn('user_020')
    renderWithStore(<UsersPage />)
    await openActions(user, 'Chloe Bennett')
    await user.click(await screen.findByRole('menuitem', { name: 'Reactivate' }))
    await waitFor(() => expect(rowOf('Chloe Bennett')).toHaveTextContent('Active'))
    expect(screen.getByRole('region', { name: 'Seats' })).toHaveTextContent('5 of 10 seats used')
  })

  it('does not bring a deactivated user back when every seat has been taken since', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/realtor/users'
    signIn('user_050')
    const store = makeStore()
    // Cedar Grove has 2 seats. Owen leaves, and a new colleague takes his seat.
    store.dispatch(userStatusChanged({ id: 'user_051', status: 'DEACTIVATED' }))
    const newcomer = {
      ...store.getState().teamAdminPeople.users.find((u) => u.id === 'user_051')!,
      id: 'user_901',
      email: 'new.hire@cedargrove.example.com',
      firstName: 'Nia',
      lastName: 'Hire',
      status: 'INVITED' as const,
      primaryTeamId: null,
    }
    store.dispatch(
      userInvited({
        user: newcomer,
        invitation: {
          id: 'invitation_001',
          tenantId: newcomer.tenantId,
          kind: 'TEAM_MEMBER',
          email: newcomer.email,
          name: 'Nia Hire',
          roleId: newcomer.roleId,
          portalType: null,
          userId: newcomer.id,
          invitedByUserId: 'user_050',
          sentAt: '2026-10-20T00:00:00Z',
          expiresAt: null,
          acceptedAt: null,
          status: 'SENT',
        },
      }),
    )
    renderWithStore(<UsersPage />, store)
    await openActions(user, 'Owen Fletcher')
    await user.click(await screen.findByRole('menuitem', { name: 'Reactivate' }))
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_051')?.status).toBe(
      'DEACTIVATED',
    )
    expect(rowOf('Owen Fletcher')).toHaveTextContent('Deactivated')
  })

  it('resends an invitation from the row', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    const { store } = renderWithStore(<UsersPage />)
    await openActions(user, 'Olivia Grant')
    await user.click(await screen.findByRole('menuitem', { name: 'Resend invitation' }))
    const invitation = store.getState().teamAdminPeople.invitations.find((i) => i.userId === 'user_016')
    expect(invitation?.expiresAt).not.toBeNull()
  })

  it('offers no add, edit or status change to a role without the permissions', async () => {
    const user = userEvent.setup()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<UsersPage />)
    expect(screen.queryByRole('button', { name: 'Add user' })).not.toBeInTheDocument()
    await openActions(user, 'Liam Okafor')
    expect(await screen.findByRole('menuitem', { name: 'View profile' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit user' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Suspend' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Deactivate' })).not.toBeInTheDocument()
  })
})

describe('while the session loads', () => {
  it('shows a loading skeleton, not a page for nobody', () => {
    sessionHolder.current = {}
    renderWithStore(<UsersPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Users' })).not.toBeInTheDocument()
  })

  it('shows no page when there is no session', () => {
    sessionHolder.current = { isError: true }
    renderWithStore(<UsersPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Users' })).not.toBeInTheDocument()
  })
})
