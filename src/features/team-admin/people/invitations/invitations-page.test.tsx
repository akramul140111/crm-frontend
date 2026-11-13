import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InvitationsPage } from '@/features/team-admin/people/invitations/invitations-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement
const table = () => screen.getByRole('table', { name: 'Invitations' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('InvitationsPage for a Mortgage Team Admin', () => {
  beforeEach(() => signIn('user_010'))

  it('counts the invitations by status', () => {
    renderWithStore(<InvitationsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Invitations' })).toBeInTheDocument()
    expect(card('Pending')).toHaveTextContent('1') // Olivia Grant has not joined yet
    expect(card('Accepted')).toHaveTextContent('9')
    expect(card('Expired')).toHaveTextContent('0')
    expect(card('Revoked')).toHaveTextContent('1')
  })

  it('pages through the invitations of this organization only', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvitationsPage />)
    expect(bodyRows()).toHaveLength(10)
    expect(screen.getByText('Showing 1 to 10 of 11 invitations')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(bodyRows()).toHaveLength(1) // the oldest one, Olivia Grant’s
    expect(within(table()).getByText('Olivia Grant')).toBeInTheDocument()
  })

  it('tells a colleague’s invitation from a customer’s, and names the role or access', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvitationsPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invitations' }), 'olivia')
    const row = bodyRows()[0]
    expect(row).toHaveTextContent('Team member')
    expect(row).toHaveTextContent('Loan Processor')
    expect(row).toHaveTextContent('Pending')
    expect(row).toHaveTextContent('Emily Carter') // who sent it
    expect(row).toHaveTextContent('No end date')
  })

  it('filters by type and by status', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvitationsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Team member')
    expect(bodyRows()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Revoked')
    expect(bodyRows()).toHaveLength(1)
    expect(bodyRows()[0]).toHaveTextContent('Customer portal')
  })

  it('says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvitationsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Expired')
    expect(screen.getByText('No invitations match')).toBeInTheDocument()
  })

  it('offers nothing to do with an accepted or revoked invitation', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvitationsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Accepted')
    expect(
      bodyRows().every((row) => within(row).queryByRole('button', { name: /^Actions for/ }) === null),
    ).toBe(true)
    expect(within(bodyRows()[0]).getByText('None')).toBeInTheDocument()
  })

  it('resends a pending invitation with a fresh end date', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InvitationsPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invitations' }), 'olivia')
    await user.click(screen.getByRole('button', { name: 'Actions for Olivia Grant' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Resend' }))
    const invitation = store.getState().teamAdminPeople.invitations.find((i) => i.userId === 'user_016')
    expect(invitation?.status).toBe('SENT')
    expect(invitation?.expiresAt).not.toBeNull()
    await waitFor(() => expect(bodyRows()[0]).toHaveTextContent('Pending'))
  })

  it('revokes a colleague’s invitation after confirming, removing their account and freeing the seat', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InvitationsPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invitations' }), 'olivia')
    await user.click(screen.getByRole('button', { name: 'Actions for Olivia Grant' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Revoke' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(
      within(confirm).getByText(/account is removed, and the seat they held is freed/),
    ).toBeInTheDocument()
    expect(store.getState().teamAdminPeople.users.some((u) => u.id === 'user_016')).toBe(true)
    await user.click(within(confirm).getByRole('button', { name: 'Revoke invitation' }))
    await waitFor(() =>
      expect(store.getState().teamAdminPeople.users.some((u) => u.id === 'user_016')).toBe(false),
    )
    expect(bodyRows()[0]).toHaveTextContent('Revoked')
    expect(card('Pending')).toHaveTextContent('0')
    expect(card('Revoked')).toHaveTextContent('2')
  })

  it('does nothing when the revoke is cancelled', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InvitationsPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invitations' }), 'olivia')
    await user.click(screen.getByRole('button', { name: 'Actions for Olivia Grant' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Revoke' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(store.getState().teamAdminPeople.invitations.find((i) => i.userId === 'user_016')?.status).toBe(
      'SENT',
    )
  })

  it('invites a new colleague, who then shows as pending with the role', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InvitationsPage />)
    await user.click(screen.getByRole('button', { name: 'Invite user' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('First name'), 'Nina')
    await user.type(within(dialog).getByLabelText('Last name'), 'Park')
    await user.type(within(dialog).getByLabelText('Work email'), 'nina.park@bluepeak.example.com')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Role' }), 'Underwriter')
    await user.click(within(dialog).getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(card('Pending')).toHaveTextContent('2')
    expect(store.getState().teamAdminPeople.invitations[0]).toMatchObject({
      email: 'nina.park@bluepeak.example.com',
      status: 'SENT',
      roleId: 'role_underwriter',
      invitedByUserId: 'user_010',
    })
    // The newest invitation leads the list.
    expect(bodyRows()[0]).toHaveTextContent('Nina Park')
  })

  it('offers no invite or revoke to a role without the permissions', async () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    const user = userEvent.setup()
    renderWithStore(<InvitationsPage />)
    expect(screen.queryByRole('button', { name: 'Invite user' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search invitations' }), 'olivia')
    expect(within(bodyRows()[0]).getByText('None')).toBeInTheDocument()
  })
})

describe('InvitationsPage for a Realtor Team Admin', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/invitations'
    signIn('user_020')
  })

  it('reads an open invitation past its end date as expired, whatever was stored', () => {
    renderWithStore(<InvitationsPage />)
    expect(card('Pending')).toHaveTextContent('0')
    expect(card('Expired')).toHaveTextContent('1')
    expect(card('Accepted')).toHaveTextContent('14')
    expect(screen.queryByText('Olivia Grant')).not.toBeInTheDocument()
  })

  it('can resend an expired invitation, which makes it pending again', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InvitationsPage />)
    const expired = bodyRows().find((row) => row.textContent?.includes('Expired')) as HTMLElement
    expect(expired).toBeDefined()
    await user.click(within(expired).getByRole('button', { name: /^Actions for/ }))
    expect(screen.queryByRole('menuitem', { name: 'Revoke' })).not.toBeInTheDocument() // already past its end date
    await user.click(await screen.findByRole('menuitem', { name: 'Resend' }))
    await waitFor(() => expect(card('Pending')).toHaveTextContent('1'))
    expect(card('Expired')).toHaveTextContent('0')
    const resent = store.getState().teamAdminPeople.invitations.find((i) => i.id === 'portal_invite_033')
    expect(Date.parse(resent?.expiresAt ?? '') - Date.parse(resent?.sentAt ?? '')).toBe(7 * 86_400_000)
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<InvitationsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Invitations' })).not.toBeInTheDocument()
  })
})
