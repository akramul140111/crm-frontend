import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { InternalStaffPage } from '@/features/super-admin/internal-staff/internal-staff-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import type { makeStore } from '@/redux/store'

const session = vi.hoisted(() => ({ userId: 'user_001' }))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: session.userId } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

type User = ReturnType<typeof userEvent.setup>
type Store = ReturnType<typeof makeStore>
const value = (label: string) =>
  (screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement)
    .querySelector('[data-slot="stat-value"]')
    ?.textContent?.trim()
const search = async (user: User, label: string, text: string) => {
  await user.clear(screen.getByRole('searchbox', { name: label }))
  if (text) await user.type(screen.getByRole('searchbox', { name: label }), text)
}
const menu = async (user: User, row: string, item: string | RegExp) => {
  await user.click(screen.getByRole('button', { name: `Actions for ${row}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const patches = (store: Store, collection: string) => store.getState().adminOps.patches[collection] ?? {}
const added = (store: Store, collection: string) => store.getState().adminOps.added[collection] ?? []
const choose = async (user: User, dialog: HTMLElement, name: string, option: string) => {
  await user.click(within(dialog).getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Users and Team Management (internal staff)', () => {
  it('says it is the internal organisation, for either CRM, and shows the counts', () => {
    for (const crm of ['mortgage', 'realtor'] as const) {
      const { unmount } = renderWithStore(<InternalStaffPage crm={crm} />)
      expect(screen.getByRole('heading', { level: 1, name: 'Users and Team Management' })).toBeInTheDocument()
      expect(screen.getByText(/not managed here/)).toBeInTheDocument()
      expect(value('Internal users')).toBe('17')
      expect(value('Active')).toBe('14')
      expect(value('Invited or suspended')).toBe('2')
      expect(value('Teams')).toBe('6 of 7')
      unmount()
    }
  })

  it('lists the same staff in both CRMs and marks the signed-in user', () => {
    const { unmount } = renderWithStore(<InternalStaffPage crm="mortgage" />)
    expect(screen.getByRole('button', { name: 'Avery Lindqvist (you)' })).toBeInTheDocument()
    unmount()
    renderWithStore(<InternalStaffPage crm="realtor" />)
    expect(screen.getByRole('button', { name: 'Avery Lindqvist (you)' })).toBeInTheDocument()
  })

  it('searches and filters users by status', async () => {
    const user = userEvent.setup()
    renderWithStore(<InternalStaffPage crm="mortgage" />)
    await search(user, 'Search users', 'Rahman')
    expect(screen.getByRole('button', { name: 'Aisha Rahman' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Jordan Reyes' })).not.toBeInTheDocument()
    await search(user, 'Search users', 'no such person')
    expect(screen.queryByRole('button', { name: 'Aisha Rahman' })).not.toBeInTheDocument()
    await search(user, 'Search users', '')
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Suspended' }))
    expect(screen.getByRole('button', { name: 'Isla Brooks' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aisha Rahman' })).not.toBeInTheDocument()
  })

  it('shows what a role does in the details of a user', async () => {
    const user = userEvent.setup()
    renderWithStore(<InternalStaffPage crm="mortgage" />)
    await search(user, 'Search users', 'Jordan')
    await user.click(screen.getByRole('button', { name: 'Jordan Reyes' }))
    const sheet = await screen.findByRole('dialog')
    expect(
      within(sheet).getByText('Owns the sales plan, pricing conversations and the sales team.'),
    ).toBeInTheDocument()
    expect(within(sheet).getByText('Head of Sales')).toBeInTheDocument()
  })

  it('validates the add-user form, refuses a taken email and a role from another department, then invites', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InternalStaffPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add user' })
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Enter first name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter work email')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter team')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter role')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('First name'), 'Rosa')
    await user.type(within(dialog).getByLabelText('Last name'), 'Diaz')
    await user.type(within(dialog).getByLabelText('Work email'), 'not-an-email')
    await user.type(within(dialog).getByLabelText('Job title'), 'Bookkeeper')
    await choose(user, dialog, 'Team', 'Accounting Team (Accounting)')
    await choose(user, dialog, 'Role', 'Sales Executive (Sales)')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
    expect(
      within(dialog).getByText(/Sales Executive works in Sales, not in Accounting Team/),
    ).toBeInTheDocument()

    const email = within(dialog).getByLabelText('Work email')
    await user.clear(email)
    await user.type(email, 'Dana.Whitfield@crm-platform.example.com')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Another person already has this email')).toBeInTheDocument()

    await user.clear(email)
    await user.type(email, 'Rosa.Diaz@CRM-platform.example.com')
    await choose(user, dialog, 'Role', 'Accountant (Accounting)')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(added(store, 'staff-users')[0]).toMatchObject({
      firstName: 'Rosa',
      lastName: 'Diaz',
      email: 'rosa.diaz@crm-platform.example.com',
      teamId: 'staff_team_accounting',
      roleId: 'staff_role_accountant',
      status: 'INVITED',
      lastLoginAt: null,
    })
  })

  it('does not offer an inactive team when adding a user', async () => {
    const user = userEvent.setup()
    renderWithStore(<InternalStaffPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Add user' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add user' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Team' }))
    expect(await screen.findByRole('option', { name: 'Sales Team (Sales)' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Partnerships Sales Team/ })).not.toBeInTheDocument()
  })

  it('moves a user to another team with a matching role, and un-heads the old team when its head moves', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InternalStaffPage crm="mortgage" />)
    await search(user, 'Search users', 'Jordan')
    await menu(user, 'Jordan Reyes', /Edit, change team or role/)
    const dialog = await screen.findByRole('dialog', { name: 'Edit Jordan Reyes' })
    await choose(user, dialog, 'Team', 'Marketing Team (Marketing)')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(
      await within(dialog).findByText(/Sales Manager works in Sales, not in Marketing Team/),
    ).toBeInTheDocument()
    await choose(user, dialog, 'Role', 'Marketing Executive (Marketing)')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(patches(store, 'staff-users').staff_user_sales_manager).toMatchObject({
      teamId: 'staff_team_marketing',
      roleId: 'staff_role_marketing_executive',
    })
    expect(patches(store, 'staff-teams').staff_team_sales).toEqual({ headUserId: null })
  })

  it('suspends after a confirmation, reactivates, and never suspends yourself', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InternalStaffPage crm="mortgage" />)
    await search(user, 'Search users', 'Marcus')
    await menu(user, 'Marcus Osei', 'Suspend')
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Suspend' }))
    expect(patches(store, 'staff-users').user_002).toEqual({ status: 'SUSPENDED' })

    await menu(user, 'Marcus Osei', 'Reactivate')
    expect(patches(store, 'staff-users').user_002).toEqual({ status: 'ACTIVE' })

    await search(user, 'Search users', 'Avery')
    await menu(user, 'Avery Lindqvist', 'Suspend')
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Suspend' }))
    expect(patches(store, 'staff-users').user_001).toBeUndefined()
  })

  it('does not change anything when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<InternalStaffPage crm="mortgage" />)
    await search(user, 'Search users', 'Lucas')
    await menu(user, 'Lucas Reyes', 'Deactivate')
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(patches(store, 'staff-users')).toEqual({})
  })

  it('offers no account actions that make no sense for the status', async () => {
    const user = userEvent.setup()
    renderWithStore(<InternalStaffPage crm="mortgage" />)
    await search(user, 'Search users', 'Maya')
    await user.click(screen.getByRole('button', { name: 'Actions for Maya Chen' }))
    expect(await screen.findByRole('menuitem', { name: /Resend invitation/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Suspend' })).not.toBeInTheDocument()
  })

  describe('Teams', () => {
    const openTeams = async (user: User) => {
      const view = renderWithStore(<InternalStaffPage crm="realtor" />)
      await user.click(screen.getByRole('tab', { name: 'Teams' }))
      return view
    }

    it('lists the internal teams and no CRM team', async () => {
      const user = userEvent.setup()
      await openTeams(user)
      for (const name of ['Sales Team', 'Marketing Team', 'Accounting Team', 'Development Team'])
        expect(screen.getByRole('button', { name })).toBeInTheDocument()
    })

    it('creates a team, refusing a name that is taken', async () => {
      const user = userEvent.setup()
      const { store } = await openTeams(user)
      await user.click(screen.getByRole('button', { name: 'Create team' }))
      const dialog = await screen.findByRole('dialog', { name: 'Create team' })
      await user.click(within(dialog).getByRole('button', { name: 'Create team' }))
      expect(await within(dialog).findByText('Enter team name')).toBeInTheDocument()
      await user.type(within(dialog).getByLabelText('Team name'), 'marketing team')
      await user.type(within(dialog).getByLabelText('What the team does'), 'A copy')
      await choose(user, dialog, 'Department', 'Marketing')
      await user.click(within(dialog).getByRole('button', { name: 'Create team' }))
      expect(await within(dialog).findByText('A team with this name already exists')).toBeInTheDocument()
      const name = within(dialog).getByLabelText('Team name')
      await user.clear(name)
      await user.type(name, 'Legal Team')
      await choose(user, dialog, 'Department', 'Executive')
      await user.click(within(dialog).getByRole('button', { name: 'Create team' }))
      expect(added(store, 'staff-teams')[0]).toMatchObject({
        name: 'Legal Team',
        department: 'EXECUTIVE',
        status: 'ACTIVE',
        headUserId: null,
      })
    })

    it('refuses to deactivate a team that still has people, and deactivates an empty one', async () => {
      const user = userEvent.setup()
      const { store } = await openTeams(user)
      await menu(user, 'Sales Team', 'Deactivate team')
      expect(patches(store, 'staff-teams').staff_team_sales).toBeUndefined()
      await menu(user, 'Partnerships Sales Team', 'Activate team')
      expect(patches(store, 'staff-teams').staff_team_partnerships).toEqual({ status: 'ACTIVE' })
      await menu(user, 'Partnerships Sales Team', 'Deactivate team')
      expect(patches(store, 'staff-teams').staff_team_partnerships).toEqual({ status: 'INACTIVE' })
    })

    it('cannot change the department of a team that has members', async () => {
      const user = userEvent.setup()
      const { store } = await openTeams(user)
      await menu(user, 'Development Team', 'Edit team')
      const dialog = await screen.findByRole('dialog', { name: 'Edit Development Team' })
      await choose(user, dialog, 'Department', 'Support')
      await user.click(within(dialog).getByRole('button', { name: 'Save team' }))
      expect(
        await within(dialog).findByText(/has members, so its department cannot change/),
      ).toBeInTheDocument()
      expect(patches(store, 'staff-teams').staff_team_development).toBeUndefined()
    })

    it('shows the members of a team and the roles that fit it', async () => {
      const user = userEvent.setup()
      await openTeams(user)
      await user.click(screen.getByRole('button', { name: 'Accounting Team' }))
      const sheet = await screen.findByRole('dialog')
      const members = within(sheet).getByRole('list', { name: 'Team members' })
      expect(within(members).getAllByRole('listitem')).toHaveLength(3)
      expect(within(sheet).getByText('Accounting Manager, Accountant')).toBeInTheDocument()
    })
  })

  describe('Roles', () => {
    it('lists the internal job roles with live user counts, and no CRM roles', async () => {
      const user = userEvent.setup()
      renderWithStore(<InternalStaffPage crm="mortgage" />)
      await user.click(screen.getByRole('tab', { name: 'Roles' }))
      const table = screen.getByRole('table', { name: 'Internal job roles' })
      expect(within(table).getAllByRole('row')).toHaveLength(12)
      const sales = within(table).getByText('Sales Executive').closest('tr') as HTMLElement
      expect(within(sales).getByText('2')).toBeInTheDocument()
      for (const crmRole of [/Loan Officer/, /Realtor/, /Team Admin/, /White Label/])
        expect(within(table).queryByText(crmRole)).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Actions for Super Admin' }))
      expect(await screen.findByRole('menuitem', { name: 'View permissions' })).toBeInTheDocument()
    })

    it('creates a role, refusing a taken name and a CRM role, and offers it for users', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<InternalStaffPage crm="mortgage" />)
      await user.click(screen.getByRole('tab', { name: 'Roles' }))
      await user.click(screen.getByRole('button', { name: 'Create role' }))
      const dialog = await screen.findByRole('dialog', { name: 'Create role' })
      await user.click(within(dialog).getByRole('button', { name: 'Next: set permissions' }))
      expect(await within(dialog).findByText('Enter role name')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter department')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter level')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter job responsibilities')).toBeInTheDocument()

      const name = within(dialog).getByLabelText('Role name')
      await user.type(name, 'sales manager')
      await user.type(within(dialog).getByLabelText('Job responsibilities'), 'Duplicate')
      await choose(user, dialog, 'Department', 'Sales')
      await choose(user, dialog, 'Level', 'Manager')
      await user.click(within(dialog).getByRole('button', { name: 'Next: set permissions' }))
      expect(await within(dialog).findByText('A role with this name already exists')).toBeInTheDocument()

      await user.clear(name)
      await user.type(name, 'Loan Officer')
      await user.click(within(dialog).getByRole('button', { name: 'Next: set permissions' }))
      expect(await within(dialog).findByText(/This is a CRM role/)).toBeInTheDocument()

      await user.clear(name)
      await user.type(name, 'Sales Operations Analyst')
      await user.click(within(dialog).getByRole('button', { name: 'Next: set permissions' }))
      expect(added(store, 'staff-roles')).toHaveLength(0)
      const setup = await screen.findByRole('dialog', {
        name: 'Set up permissions for Sales Operations Analyst',
      })
      expect(within(setup).getByTestId('permission-summary')).toHaveTextContent(
        /Full access to \d+ pages, read only on \d+, partial on \d+, no access to \d+/,
      )
      const platform = setup.querySelector('[data-section="platform"]') as HTMLElement
      await user.click(within(platform).getByRole('button', { name: /Show \d+ sub-categories/ }))
      await user.click(within(platform).getByRole('switch', { name: 'Read Users and Team Management' }))
      await user.click(within(platform).getByRole('switch', { name: 'Edit Users and Team Management' }))
      await user.click(within(setup).getByRole('button', { name: 'Create role' }))
      const newRoleId = (added(store, 'staff-roles')[0] as { id: string }).id
      expect(added(store, 'staff-permissions')[0]).toMatchObject({ id: newRoleId })
      expect(
        (added(store, 'staff-permissions')[0] as { access: Record<string, string[]> }).access,
      ).toMatchObject({
        '/super-admin/users': ['READ', 'EDIT'],
      })
      expect(added(store, 'staff-roles')[0]).toMatchObject({
        name: 'Sales Operations Analyst',
        department: 'SALES',
        level: 'MANAGER',
        responsibilities: 'Duplicate',
      })
      const table = screen.getByRole('table', { name: 'Internal job roles' })
      expect(within(table).getByText('Sales Operations Analyst')).toBeInTheDocument()
      expect(within(table).getAllByRole('row')).toHaveLength(13)

      await user.click(screen.getByRole('tab', { name: 'Users' }))
      await user.click(screen.getByRole('button', { name: 'Add user' }))
      const form = await screen.findByRole('dialog', { name: 'Add user' })
      await user.click(within(form).getByRole('combobox', { name: 'Role' }))
      expect(
        await screen.findByRole('option', { name: 'Sales Operations Analyst (Sales)' }),
      ).toBeInTheDocument()
    })
  })

  describe('Permissions', () => {
    const openPermissions = async (user: User, role?: string) => {
      const view = renderWithStore(<InternalStaffPage crm="realtor" />)
      await user.click(screen.getByRole('tab', { name: 'Permissions' }))
      if (role) await user.selectOptions(screen.getByLabelText('Role'), role)
      return view
    }
    const rowOf = (feature: string) =>
      within(screen.getByRole('table', { name: 'Permission matrix' }))
        .getByText(feature, { exact: true })
        .closest('tr') as HTMLElement
    const storedAccess = (store: Store, roleId: string) =>
      (patches(store, 'staff-permissions')[roleId] as { access: Record<string, string[]> } | undefined)
        ?.access
    const cell = (role: string, feature: string, level: string) =>
      screen.getByRole('button', { name: `${role}, ${feature}: ${level}. Change` })
    const sectionRow = (id: string) => document.querySelector(`[data-section="${id}"]`) as HTMLElement
    const expand = async (user: User, id: string) =>
      user.click(within(sectionRow(id)).getByRole('button', { name: /sub-categor/ }))
    const stateOf = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked')

    it('shows a row for every feature and a column for every role, with who can open it', async () => {
      const user = userEvent.setup()
      await openPermissions(user)
      const table = screen.getByRole('table', { name: 'Permission matrix' })
      expect(
        within(table).getByRole('button', { name: 'Open permissions of Super Admin' }),
      ).toBeInTheDocument()
      expect(
        within(table).getByRole('button', { name: 'Open permissions of Sales Manager' }),
      ).toBeInTheDocument()
      expect(within(rowOf('Users and Team Management')).getByText('1 of 11 roles')).toBeInTheDocument()
      expect(within(rowOf('Overview')).getByText('11 of 11 roles')).toBeInTheDocument()
    })

    it('searches the features and filters by section', async () => {
      const user = userEvent.setup()
      await openPermissions(user)
      await user.type(screen.getByRole('searchbox', { name: 'Search features' }), 'no such feature')
      expect(screen.getByText('No feature matches this search.')).toBeInTheDocument()
      await user.clear(screen.getByRole('searchbox', { name: 'Search features' }))
      await user.type(screen.getByRole('searchbox', { name: 'Search features' }), 'call routing')
      expect(rowOf('Call Routing')).toBeInTheDocument()
      expect(screen.queryByText('Overview', { selector: 'td' })).not.toBeInTheDocument()
      await user.clear(screen.getByRole('searchbox', { name: 'Search features' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Section' }), 'support')
      expect(screen.queryByText('Call Routing')).not.toBeInTheDocument()
    })

    it('changes a matrix cell by clicking it: none, read only, full, none', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user)
      const feature = 'Users and Team Management'
      await user.click(cell('Sales Manager', feature, 'No access'))
      expect(storedAccess(store, 'staff_role_sales_manager')?.['/super-admin/users']).toEqual(['READ'])
      await user.click(cell('Sales Manager', feature, 'Read only'))
      expect(storedAccess(store, 'staff_role_sales_manager')?.['/super-admin/users']).toEqual([
        'READ',
        'WRITE',
        'EDIT',
      ])
      expect(within(rowOf(feature)).getByText('2 of 11 roles')).toBeInTheDocument()
      await user.click(cell('Sales Manager', feature, 'Full access'))
      expect(storedAccess(store, 'staff_role_sales_manager')?.['/super-admin/users']).toBeUndefined()
      expect(within(rowOf(feature)).getByText('1 of 11 roles')).toBeInTheDocument()
    })

    it('never lets the Super Admin column be changed', async () => {
      const user = userEvent.setup()
      await openPermissions(user)
      expect(screen.queryByRole('button', { name: /^Super Admin, .* Change$/ })).not.toBeInTheDocument()
      expect(within(rowOf('Overview')).getAllByText('Full').length).toBeGreaterThan(0)
    })

    it('lays one role out as sections with a checkbox, a count of pages and Read, Write and Edit switches', async () => {
      const user = userEvent.setup()
      await openPermissions(user, 'staff_role_sales_executive')
      expect(screen.queryByRole('table', { name: 'Permission matrix' })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: /Sales Executive/ })).toBeInTheDocument()
      expect(screen.getByText('2 people')).toBeInTheDocument()
      expect(screen.getByTestId('permission-summary')).toHaveTextContent(
        /Full access to \d+ pages, read only on \d+, partial on \d+, no access to \d+/,
      )
      const rows = within(screen.getByRole('list', { name: 'Permissions by section' }))
      expect(rows.getAllByRole('checkbox')).toHaveLength(11)
      expect(rows.getByRole('switch', { name: 'Read all of Support' })).toBeInTheDocument()
      expect(rows.getByRole('switch', { name: 'Write all of Support' })).toBeInTheDocument()
      expect(rows.getByRole('switch', { name: 'Edit all of Support' })).toBeInTheDocument()
      expect(within(sectionRow('support')).getByText(/Show \d+ sub-categor/)).toBeInTheDocument()
      await user.selectOptions(screen.getByLabelText('Role'), 'ALL')
      expect(screen.getByRole('table', { name: 'Permission matrix' })).toBeInTheDocument()
    })

    it('opens a role from its column header, and from the Roles tab', async () => {
      const user = userEvent.setup()
      await openPermissions(user)
      await user.click(screen.getByRole('button', { name: 'Open permissions of Accountant' }))
      expect(screen.getByRole('heading', { name: /Accountant/ })).toBeInTheDocument()
      await user.click(screen.getByRole('tab', { name: 'Roles' }))
      await menu(user, 'Marketing Manager', 'Edit permissions')
      expect(screen.getByRole('tab', { name: 'Permissions' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('heading', { name: /Marketing Manager/ })).toBeInTheDocument()
    })

    it('shows and hides the pages of a section', async () => {
      const user = userEvent.setup()
      await openPermissions(user, 'staff_role_sales_manager')
      const support = sectionRow('support')
      expect(within(support).queryByRole('list', { name: 'Pages of Support' })).not.toBeInTheDocument()
      await user.click(within(support).getByRole('button', { name: /Show \d+ sub-categor/ }))
      expect(within(support).getByRole('list', { name: 'Pages of Support' })).toBeInTheDocument()
      await user.click(within(support).getByRole('button', { name: /Hide \d+ sub-categor/ }))
      expect(within(support).queryByRole('list', { name: 'Pages of Support' })).not.toBeInTheDocument()
    })

    it('turns a switch on for a whole section, and Write turns Read on with it', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user, 'staff_role_marketing_executive')
      await user.click(screen.getByRole('switch', { name: 'Write all of Support' }))
      const access = storedAccess(store, 'staff_role_marketing_executive') ?? {}
      const support = Object.entries(access).filter(
        ([id]) => id.startsWith('/super-admin/support') || id.includes('escalations'),
      )
      expect(support.length).toBeGreaterThan(0)
      for (const [, caps] of support) expect(caps).toEqual(['READ', 'WRITE'])
      expect(stateOf('Write all of Support')).toBe('true')
      expect(stateOf('Read all of Support')).toBe('true')
      expect(stateOf('Edit all of Support')).toBe('false')
    })

    it('turning Read off for a section turns Write and Edit off with it', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user, 'staff_role_sales_manager')
      await user.click(screen.getByRole('switch', { name: 'Edit all of Commercial Management' }))
      await user.click(screen.getByRole('switch', { name: 'Read all of Commercial Management' }))
      const access = storedAccess(store, 'staff_role_sales_manager') ?? {}
      expect(access['/super-admin/revenue']).toBeUndefined()
      expect(access['/super-admin/costs']).toBeUndefined()
      expect(stateOf('Edit all of Commercial Management')).toBe('false')
    })

    it('sets one page with its own switches, and Read off removes it', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user, 'staff_role_sales_manager')
      await expand(user, 'platform')
      await user.click(screen.getByRole('switch', { name: 'Edit Global Role and Permissions' }))
      expect(storedAccess(store, 'staff_role_sales_manager')?.['/super-admin/roles']).toEqual([
        'READ',
        'EDIT',
      ])
      expect(stateOf('Write Global Role and Permissions')).toBe('false')
      await user.click(screen.getByRole('switch', { name: 'Write Global Role and Permissions' }))
      expect(storedAccess(store, 'staff_role_sales_manager')?.['/super-admin/roles']).toEqual([
        'READ',
        'WRITE',
        'EDIT',
      ])
      await user.click(screen.getByRole('switch', { name: 'Read Global Role and Permissions' }))
      expect(storedAccess(store, 'staff_role_sales_manager')?.['/super-admin/roles']).toBeUndefined()
      expect(stateOf('Edit Global Role and Permissions')).toBe('false')
    })

    it('switches a whole section on or off with its checkbox', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user, 'staff_role_accountant')
      await user.click(screen.getByRole('checkbox', { name: 'Allow Support' }))
      expect(screen.getByRole('checkbox', { name: 'Allow Support' })).toBeChecked()
      expect(stateOf('Read all of Support')).toBe('true')
      await user.click(screen.getByRole('checkbox', { name: 'Allow Support' }))
      const access = storedAccess(store, 'staff_role_sales_manager') ?? {}
      expect(Object.keys(access).some((id) => id.includes('support') || id.includes('escalations'))).toBe(
        false,
      )
      expect(screen.getByRole('checkbox', { name: 'Allow Support' })).not.toBeChecked()
    })

    it('opens the sections by itself while searching, and filters by what a page allows', async () => {
      const user = userEvent.setup()
      await openPermissions(user, 'staff_role_accountant')
      await user.type(screen.getByRole('searchbox', { name: 'Search features' }), 'cost overview')
      expect(screen.getByRole('switch', { name: 'Read Cost Overview' })).toBeInTheDocument()
      expect(screen.queryByRole('switch', { name: 'Read Call Routing' })).not.toBeInTheDocument()
      await user.clear(screen.getByRole('searchbox', { name: 'Search features' }))
      await user.type(screen.getByRole('searchbox', { name: 'Search features' }), 'zzz')
      expect(screen.getByText('No page matches.')).toBeInTheDocument()
      await user.clear(screen.getByRole('searchbox', { name: 'Search features' }))
      await user.selectOptions(screen.getByLabelText('Show'), 'MANAGE')
      expect(screen.getByRole('switch', { name: 'Read Cost Overview' })).toBeInTheDocument()
      await user.selectOptions(screen.getByLabelText('Show'), 'NONE')
      expect(screen.getByRole('switch', { name: 'Read Call Routing' })).toBeInTheDocument()
      expect(screen.queryByRole('switch', { name: 'Read Cost Overview' })).not.toBeInTheDocument()
    })

    it('resets a role to the suggested access after a confirmation, and not when cancelled', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user, 'staff_role_accountant')
      await user.click(screen.getByRole('switch', { name: 'Read all of Commercial Management' }))
      const changed = storedAccess(store, 'staff_role_accountant')
      await user.click(screen.getByRole('button', { name: 'Reset to suggested' }))
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
      expect(storedAccess(store, 'staff_role_accountant')).toEqual(changed)
      await user.click(screen.getByRole('button', { name: 'Reset to suggested' }))
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reset' }))
      expect(storedAccess(store, 'staff_role_accountant')?.['/super-admin/revenue']).toEqual([
        'READ',
        'WRITE',
        'EDIT',
      ])
    })

    it('shows the Super Admin role with every switch on and none to change', async () => {
      const user = userEvent.setup()
      const { store } = await openPermissions(user, 'staff_role_super_admin')
      expect(screen.getByText(/always has full access/)).toBeInTheDocument()
      const switches = screen.getAllByRole('switch')
      expect(switches.length).toBe(33)
      for (const sw of switches) {
        expect(sw).toHaveAttribute('aria-checked', 'true')
        expect(sw).toHaveAttribute('aria-disabled', 'true')
      }
      expect(screen.queryByRole('button', { name: 'Reset to suggested' })).not.toBeInTheDocument()
      expect(patches(store, 'staff-permissions')).toEqual({})
    })

    it('is read only for a signed-in user who is not a Super Admin', async () => {
      session.userId = 'staff_user_sales_manager'
      try {
        const user = userEvent.setup()
        const { store } = await openPermissions(user)
        expect(screen.getByText(/Only a Super Admin can change permissions/)).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Change$/ })).not.toBeInTheDocument()
        await user.selectOptions(screen.getByLabelText('Role'), 'staff_role_sales_manager')
        for (const sw of screen.getAllByRole('switch')) expect(sw).toHaveAttribute('aria-disabled', 'true')
        for (const box of screen.getAllByRole('checkbox'))
          expect(box).toHaveAttribute('aria-disabled', 'true')
        expect(patches(store, 'staff-permissions')).toEqual({})
      } finally {
        session.userId = 'user_001'
      }
    })

    it('shows what a user can open in the details of the user', async () => {
      const user = userEvent.setup()
      renderWithStore(<InternalStaffPage crm="mortgage" />)
      await search(user, 'Search users', 'Jordan')
      await user.click(screen.getByRole('button', { name: 'Jordan Reyes' }))
      const sheet = await screen.findByRole('dialog')
      expect(
        within(sheet).getByText(
          /Full access to \d+ pages, read only on \d+, partial on \d+, no access to \d+/,
        ),
      ).toBeInTheDocument()
    })
  })
})
