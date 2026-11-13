import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { UserProfilePage } from '@/features/team-admin/people/users/user-profile-page'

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
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const panel = () => document.querySelector('[data-slot="membership-panel"]') as HTMLElement
const header = () => document.querySelector('[data-slot="user-header"]') as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

const open = (userId: string, as = 'user_010') => {
  signIn(as)
  return renderWithStore(<UserProfilePage userId={userId} />)
}

describe('the header', () => {
  it('shows who the person is: name, role, status, email, phone and last sign-in', () => {
    open('user_012')
    expect(screen.getByRole('heading', { level: 1, name: 'Sofia Martinez' })).toBeInTheDocument()
    expect(within(header()).getByText('Loan Officer')).toBeInTheDocument()
    expect(within(header()).getByText('Active')).toBeInTheDocument()
    expect(within(header()).getByText('sofia.martinez@bluepeak.example.com')).toBeInTheDocument()
    expect(within(header()).getByText(/^\+1-303-555-/)).toBeInTheDocument()
    expect(within(header()).getByText(/Last sign-in: .+ ago/)).toBeInTheDocument()
  })

  it('has breadcrumbs back to the Users list in the same CRM', () => {
    open('user_012')
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/team-admin/mortgage/users')
    expect(screen.getByRole('link', { name: 'Team Admin' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/dashboard',
    )
  })

  it('says "Never" for someone who has not signed in', () => {
    open('user_016')
    expect(within(header()).getByText('Last sign-in: Never')).toBeInTheDocument()
    expect(within(header()).getByText('Invited')).toBeInTheDocument()
  })

  it('has the four tabs of the design, Overview first', () => {
    open('user_012')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Overview & KPIs',
      'Activity Logs',
      'Pipeline Leads',
      'Roles & Permissions',
    ])
    expect(screen.getByRole('tab', { name: 'Overview & KPIs' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('Overview & KPIs', () => {
  it('shows the four headline numbers from the person’s own records', () => {
    open('user_012')
    expect(card('Active assigned leads')).toHaveTextContent('4')
    expect(card('Closed deals in 2026')).toHaveTextContent('1')
    expect(card('Closed deals in 2026')).toHaveTextContent('$308K funded')
    expect(card('Pipeline value')).toHaveTextContent('$1.1M')
    expect(card('Avg first response time')).toHaveTextContent('4h 5m')
  })

  it('shows how a number moved against the last 30 days, in words as well as an arrow', () => {
    open('user_012')
    const trend = within(card('Active assigned leads')).getByText('300%').closest('[data-slot="trend"]')
    expect(trend).toHaveTextContent('Up 300%')
    expect(trend).toHaveTextContent('vs last 30 days')
    expect(trend?.querySelector('.text-success')).not.toBeNull()
  })

  it('lists the recent lead assignments with value and source', () => {
    open('user_012')
    const table = screen.getByRole('table', { name: 'Recent lead assignments' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.length).toBeLessThanOrEqual(8)
    expect(within(rows[0]).getAllByRole('cell')[2]).toHaveTextContent(/^\$[\d,]+$/)
  })

  it('shows the workload', () => {
    open('user_012')
    const workload = screen.getByText('Workload').closest('[data-slot="card"]') as HTMLElement
    expect(workload).toHaveTextContent('Open tasks')
    expect(workload).toHaveTextContent('1 overdue')
    expect(workload).toHaveTextContent('7 of 7')
  })

  it('shows zeroes for the person’s own numbers when they own no leads, and still lists the leads they work with', () => {
    open('user_014')
    expect(card('Active assigned leads')).toHaveTextContent('0')
    expect(card('Avg first response time')).toHaveTextContent('No data')
    expect(screen.queryByText('No lead assignments yet')).not.toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Recent lead assignments' })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.getByText(/No lead was routed to this person/)).toBeInTheDocument()
    expect(within(table).getAllByText('On a lead they support').length).toBeGreaterThan(0)
  })

  it('lists the leads routed to a person who has some, without the extra columns', () => {
    open('user_012')
    const table = screen.getByRole('table', { name: 'Recent lead assignments' })
    expect(screen.getByText(/The newest leads routed to this person/)).toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: 'Why listed' })).not.toBeInTheDocument()
  })

  it('shows assignments for every user of the organization, whatever their role', () => {
    for (const id of ['user_011', 'user_014', 'user_015', 'user_016']) {
      const { unmount } = open(id)
      const table = screen.getByRole('table', { name: 'Recent lead assignments' })
      expect(within(table).getAllByRole('row').length, id).toBeGreaterThan(1)
      unmount()
    }
  })

  it('shows an agent’s sales in the Realtor CRM', () => {
    pathHolder.current = '/team-admin/realtor/users/user_022'
    open('user_022', 'user_020')
    expect(card('Closed deals in 2026')).toHaveTextContent('$372K in sales')
  })
})

describe('Membership metadata', () => {
  it('names the team chain, the reporting manager, the licence, MFA and the join date', () => {
    open('user_012')
    const p = panel()
    expect(within(p).getByRole('heading', { name: 'Membership metadata' })).toBeInTheDocument()
    expect(p).toHaveTextContent('BluePeak HQ / Lending Team East')
    expect(p).toHaveTextContent('Jordan Ellis (Branch Manager)')
    expect(p).toHaveTextContent('Mortgage CRM')
    expect(p).toHaveTextContent('Holds a seat')
    expect(p).toHaveTextContent('MFA is on')
    expect(p).toHaveTextContent(/Joined on/)
  })

  it('shows the other teams the person is in', () => {
    open('user_015')
    expect(panel()).toHaveTextContent('Also in Processing Desk')
  })

  it('says there is no manager for the account owner', () => {
    open('user_010')
    expect(panel()).toHaveTextContent('No manager')
  })

  it('says the seat was released for a deactivated user', () => {
    pathHolder.current = '/team-admin/realtor/users/user_024'
    open('user_024', 'user_020')
    expect(panel()).toHaveTextContent('Seat released')
  })
})

describe('Quick actions', () => {
  const actionNames = () =>
    within(panel())
      .getAllByRole('button')
      .map((b) => b.textContent)

  it('offers suspend, reset MFA and deactivate for an active user', () => {
    open('user_012')
    expect(actionNames()).toEqual(['Suspend user', 'Reset MFA token', 'Deactivate user account'])
  })

  it('offers to resend the invitation, not MFA or suspend, for someone who has not joined', () => {
    open('user_016')
    expect(actionNames()).toEqual(['Resend invitation', 'Deactivate user account'])
  })

  it('offers to reactivate a deactivated user', () => {
    pathHolder.current = '/team-admin/realtor/users/user_024'
    open('user_024', 'user_020')
    expect(actionNames()).toEqual(['Reactivate user'])
  })

  it('suspends after asking, then offers to reactivate', async () => {
    const user = userEvent.setup()
    const { store } = open('user_013')
    await user.click(within(panel()).getByRole('button', { name: 'Suspend user' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')?.status).toBe('ACTIVE')
    await user.click(within(confirm).getByRole('button', { name: 'Suspend' }))
    await waitFor(() => expect(within(header()).getByText('Suspended')).toBeInTheDocument())
    expect(within(panel()).getByRole('button', { name: 'Reactivate user' })).toBeInTheDocument()
    await user.click(within(panel()).getByRole('button', { name: 'Reactivate user' }))
    await waitFor(() => expect(within(header()).getByText('Active')).toBeInTheDocument())
  })

  it('deactivates after asking and frees the seat', async () => {
    const user = userEvent.setup()
    const { store } = open('user_013')
    await user.click(within(panel()).getByRole('button', { name: 'Deactivate user account' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    )
    await waitFor(() => expect(within(header()).getByText('Deactivated')).toBeInTheDocument())
    expect(panel()).toHaveTextContent('Seat released')
    expect(
      store.getState().teamAdminPeople.seats.find((s) => s.id === 'seat_alloc_001')?.assignedUserIds,
    ).not.toContain('user_013')
  })

  it('does nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    const { store } = open('user_013')
    await user.click(within(panel()).getByRole('button', { name: 'Deactivate user account' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')?.status).toBe('ACTIVE')
  })

  it('resets MFA after asking, then says MFA is not set up', async () => {
    const user = userEvent.setup()
    const { store } = open('user_013')
    await user.click(within(panel()).getByRole('button', { name: 'Reset MFA token' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText(/asked to set it up again/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Reset MFA' }))
    await waitFor(() =>
      expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_013')?.mfaEnabled).toBe(false),
    )
    expect(panel()).toHaveTextContent('MFA is off')
    expect(within(panel()).getByRole('button', { name: 'MFA is not set up' })).toBeDisabled()
  })

  it('resends an invitation', async () => {
    const user = userEvent.setup()
    const { store } = open('user_016')
    await user.click(within(panel()).getByRole('button', { name: 'Resend invitation' }))
    expect(
      store.getState().teamAdminPeople.invitations.find((i) => i.userId === 'user_016')?.expiresAt,
    ).not.toBeNull()
  })

  it('will not let you suspend or deactivate yourself', async () => {
    const user = userEvent.setup()
    const { store } = open('user_010')
    await user.click(within(panel()).getByRole('button', { name: 'Suspend user' }))
    await user.click(within(panel()).getByRole('button', { name: 'Deactivate user account' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(store.getState().teamAdminPeople.users.find((u) => u.id === 'user_010')?.status).toBe('ACTIVE')
  })

  it('offers nothing to a role without the permissions, and hides Edit member', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<UserProfilePage userId="user_012" />)
    expect(within(panel()).queryAllByRole('button')).toHaveLength(0)
    expect(within(panel()).getByText('Your role has no actions for this account.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit member' })).not.toBeInTheDocument()
  })
})

describe('Edit member', () => {
  it('changes the contact details, which show in the header', async () => {
    const user = userEvent.setup()
    open('user_012')
    await user.click(screen.getByRole('button', { name: 'Edit member' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' })
    const phone = within(dialog).getByLabelText('Phone')
    await user.clear(phone)
    await user.type(phone, '+1-303-555-9999')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(header()).getByText('+1-303-555-9999')).toBeInTheDocument()
  })

  it('changes the role, which shows in the header and the tab', async () => {
    const user = userEvent.setup()
    open('user_013')
    await user.click(screen.getByRole('button', { name: 'Edit member' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Role' }), 'Loan Processor')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(within(header()).getByText('Loan Processor')).toBeInTheDocument())
  })
})

describe('Activity Logs', () => {
  async function openTab(name: string) {
    const user = userEvent.setup()
    open('user_012')
    await user.click(screen.getByRole('tab', { name }))
    return user
  }

  it('lists sign-ins, changes and lead work, ten at a time, newest first', async () => {
    const user = await openTab('Activity Logs')
    const list = await screen.findByRole('list', { name: 'Activity log' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(10)
    expect(list).toHaveTextContent(/Signed in on/)
    await user.click(screen.getByRole('button', { name: /Show more/ }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(20)
  })

  it('filters by type, and says when a type has nothing', async () => {
    const user = await openTab('Activity Logs')
    await pick(user, await screen.findByRole('combobox', { name: 'Activity type' }), 'Sign-ins')
    const list = screen.getByRole('list', { name: 'Activity log' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .every((li) => li.textContent?.includes('Signed in on')),
    ).toBe(true)
    expect(screen.queryByRole('button', { name: /Show more/ })).not.toBeInTheDocument()
  })

  it('has an empty state for someone with no recorded activity', async () => {
    const user = userEvent.setup()
    // Olivia was invited and has never signed in or done anything.
    open('user_016')
    await user.click(screen.getByRole('tab', { name: 'Activity Logs' }))
    expect(await screen.findByText('No activity')).toBeInTheDocument()
  })
})

describe('Pipeline Leads', () => {
  async function openTab(userId = 'user_012') {
    const user = userEvent.setup()
    open(userId)
    await user.click(screen.getByRole('tab', { name: 'Pipeline Leads' }))
    return user
  }

  it('lists the person’s leads, the largest first, with status counts', async () => {
    await openTab()
    const table = await screen.findByRole('table', { name: 'Pipeline leads' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(8)
    const values = rows.map((r) =>
      Number(within(r).getAllByRole('cell')[4].textContent?.replace(/[^\d]/g, '')),
    )
    expect(values).toEqual([...values].sort((a, b) => b - a))
    expect(screen.getByRole('list', { name: 'Leads by status' })).toBeInTheDocument()
  })

  it('searches and filters by status', async () => {
    const user = await openTab()
    await screen.findByRole('table', { name: 'Pipeline leads' })
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'zzzz')
    expect(screen.getByText('No leads match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Lead status' }), 'Converted')
    const table = screen.getByRole('table', { name: 'Pipeline leads' })
    expect(within(table).getAllByRole('row').slice(1).length).toBeGreaterThan(0)
    expect(within(table).queryByText('Contacted')).not.toBeInTheDocument()
  })

  it('lists the leads a person with none of their own works on, and says why', async () => {
    await openTab('user_014')
    const table = await screen.findByRole('table', { name: 'Pipeline leads' })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.getByText(/They own none/)).toBeInTheDocument()
    expect(within(table).getAllByText('Collaborator').length).toBeGreaterThan(0)
  })

  it('lists the leads of the team for a manager who owns none', async () => {
    await openTab('user_011')
    const table = await screen.findByRole('table', { name: 'Pipeline leads' })
    expect(within(table).getAllByText('Their team’s lead').length).toBeGreaterThan(0)
    expect(screen.getByText(/of the teams this person belongs to/)).toBeInTheDocument()
  })

  it('shows who owns each lead when they are not the person’s own', async () => {
    await openTab('user_011')
    const table = await screen.findByRole('table', { name: 'Pipeline leads' })
    expect(within(table).getByRole('columnheader', { name: 'Owner' })).toBeInTheDocument()
    expect(within(table).getAllByText('Why listed', { selector: 'th' }).length).toBeGreaterThan(0)
  })

  it('does not add the extra columns for a person who owns the leads', async () => {
    await openTab('user_012')
    const table = await screen.findByRole('table', { name: 'Pipeline leads' })
    expect(within(table).queryByRole('columnheader', { name: 'Owner' })).not.toBeInTheDocument()
  })

  it('lists the organization’s leads for someone with no team and no part in any lead', async () => {
    await openTab('user_016')
    const table = await screen.findByRole('table', { name: 'Pipeline leads' })
    expect(within(table).getAllByText('Organization lead').length).toBeGreaterThan(0)
  })
})

describe('Roles & Permissions', () => {
  async function openTab(userId = 'user_012') {
    const user = userEvent.setup()
    open(userId)
    await user.click(screen.getByRole('tab', { name: 'Roles & Permissions' }))
    return user
  }

  it('describes the role: preset or custom, counts, reach and what it can do', async () => {
    await openTab()
    const role = (await screen.findByText('Allowed', { selector: '[data-slot="stat-card"] p' })).closest(
      '[data-slot="card"]',
    ) as HTMLElement
    expect(within(role).getByText('Preset')).toBeInTheDocument()
    expect(card('Allowed')).toHaveTextContent('38')
    expect(screen.getByRole('heading', { level: 3, name: 'Leads' })).toBeInTheDocument()
  })

  it('shows the custom role example with its restrictions', async () => {
    await openTab('user_015')
    expect(await screen.findByText('Custom')).toBeInTheDocument()
    expect(card('Restricted')).toHaveTextContent('2')
    expect(screen.getAllByText(/View \(restricted\)/).length).toBeGreaterThan(0)
  })

  it('links to the Roles & Permissions page, and changes the role by editing the member', async () => {
    const user = await openTab()
    expect(await screen.findByRole('link', { name: /Open Roles & Permissions/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/roles-permissions?role=role_loan_officer',
    )
    await user.click(screen.getByRole('button', { name: 'Change role' }))
    expect(await screen.findByRole('dialog', { name: 'Edit user' })).toBeInTheDocument()
  })
})

describe('editing what a role can do from the user page', () => {
  async function openTab(userId = 'user_012', as = 'user_010') {
    const user = userEvent.setup()
    open(userId, as)
    await user.click(screen.getByRole('tab', { name: /Roles & Permissions/ }))
    return user
  }

  it('offers an Edit permissions button that opens the role to change it', async () => {
    await openTab()
    expect(await screen.findByRole('link', { name: 'Edit permissions' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/roles-permissions?role=role_loan_officer',
    )
  })

  it('offers it for a role the organization made, too', async () => {
    await openTab('user_015')
    expect(await screen.findByRole('link', { name: 'Edit permissions' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/roles-permissions?role=role_assistant_lo',
    )
  })

  it('does not offer it to a person who may not change roles', async () => {
    const user = userEvent.setup()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<UserProfilePage userId="user_012" />)
    await user.click(screen.getByRole('tab', { name: /Roles & Permissions/ }))
    expect(screen.queryByRole('link', { name: 'Edit permissions' })).not.toBeInTheDocument()
  })
})

describe('a user that cannot be shown', () => {
  it('says a user who does not exist is not found, with a way back', () => {
    open('user_does_not_exist')
    expect(screen.getByText('User not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to users/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/users',
    )
  })

  it('does not show a user of another organization', () => {
    open('user_020')
    expect(screen.getByText('User not found')).toBeInTheDocument()
    expect(screen.queryByText('Rachel Donovan')).not.toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<UserProfilePage userId="user_012" />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('User not found')).not.toBeInTheDocument()
  })
})
