import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TeamsPage } from '@/features/team-admin/people/teams/teams-page'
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
const chart = () => screen.getByRole('list', { name: 'Organization chart' })

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

async function openTeam(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(within(chart()).getByRole('button', { name: new RegExp(name) }))
  return screen.findByRole('dialog')
}

describe('TeamsPage for a Mortgage Team Admin', () => {
  beforeEach(() => signIn('user_010'))

  it('counts the teams, branches and people', () => {
    renderWithStore(<TeamsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Teams & Branches' })).toBeInTheDocument()
    expect(card('Teams and branches')).toHaveTextContent('3')
    expect(card('Branches')).toHaveTextContent('1')
    expect(card('People in teams')).toHaveTextContent('7')
    expect(card('Not in a team')).toHaveTextContent('0')
  })

  it('draws the hierarchy: the branch at the top with its department and sub-team under it', () => {
    renderWithStore(<TeamsPage />)
    const top = within(chart()).getAllByRole('listitem')[0]
    expect(top).toHaveTextContent('BluePeak HQ')
    expect(top).toHaveTextContent('Branch · Led by Emily Carter')
    const nested = within(top).getAllByRole('listitem')
    expect(nested).toHaveLength(2) // the department and the sub-team beneath the branch
    expect(within(top).getByText(/Lending Team East/)).toBeInTheDocument()
    expect(within(top).getByText(/Processing Desk/)).toBeInTheDocument()
    expect(within(top).getByText(/Sub-team · Led by Jordan Ellis/)).toBeInTheDocument()
  })

  it('shows each unit’s member count', () => {
    renderWithStore(<TeamsPage />)
    expect(within(chart()).getByRole('button', { name: /Lending Team East/ })).toHaveTextContent('5 members')
    expect(within(chart()).getByRole('button', { name: /BluePeak HQ/ })).toHaveTextContent('1 member')
  })

  it('shows no team of the other CRM or of another organization', () => {
    renderWithStore(<TeamsPage />)
    expect(screen.queryByText('Keystone Buyers Team')).not.toBeInTheDocument()
    expect(screen.queryByText('Riverbend Retail Lending')).not.toBeInTheDocument()
  })

  it('lists the teams in a table that can be searched and filtered', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('tab', { name: 'All teams' }))
    const table = await screen.findByRole('table', { name: 'Teams' })
    expect(within(table).getAllByRole('row')).toHaveLength(3) // the two units that are not branches
    await user.type(screen.getByRole('searchbox', { name: 'Search teams' }), 'jordan')
    expect(within(table).getAllByRole('row')).toHaveLength(2) // Jordan Ellis leads the Lending Team
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Department')
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(within(table).getByText('Processing Desk')).toBeInTheDocument()
  })

  it('opens a team with its manager and members', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Lending Team East')
    expect(within(sheet).getByText('Jordan Ellis', { selector: 'dd' })).toBeInTheDocument()
    const members = within(sheet).getByRole('heading', { name: 'Members' }).closest('section') as HTMLElement
    expect(within(members).getAllByRole('listitem')).toHaveLength(5)
    expect(within(members).getByText('Manager')).toBeInTheDocument()
  })

  it('does not let the manager be removed from their own team', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Lending Team East')
    expect(within(sheet).queryByRole('button', { name: /Remove Jordan Ellis/ })).not.toBeInTheDocument()
    expect(
      within(sheet).getByRole('button', { name: 'Remove Liam Okafor from Lending Team East' }),
    ).toBeInTheDocument()
  })

  it('removes a member', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Lending Team East')
    await user.click(within(sheet).getByRole('button', { name: 'Remove Liam Okafor from Lending Team East' }))
    expect(
      store
        .getState()
        .teamAdminPeople.memberships.some((m) => m.teamId === 'team_002' && m.userId === 'user_013'),
    ).toBe(false)
    expect(within(sheet).queryByRole('button', { name: /Remove Liam Okafor/ })).not.toBeInTheDocument()
  })

  it('adds a member who is not in the team yet', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Processing Desk')
    expect(within(sheet).getByRole('button', { name: 'Add' })).toBeDisabled()
    await pick(user, within(sheet).getByRole('combobox', { name: 'Add a member' }), 'Liam Okafor')
    await user.click(within(sheet).getByRole('button', { name: 'Add' }))
    expect(
      store
        .getState()
        .teamAdminPeople.memberships.some((m) => m.teamId === 'team_003' && m.userId === 'user_013'),
    ).toBe(true)
    expect(
      within(sheet).getByRole('button', { name: 'Remove Liam Okafor from Processing Desk' }),
    ).toBeInTheDocument()
  })

  it('does not offer people who are already in the team, or who are not active', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Processing Desk')
    await user.click(within(sheet).getByRole('combobox', { name: 'Add a member' }))
    expect(await screen.findByRole('option', { name: 'Liam Okafor' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Grace Kim' })).not.toBeInTheDocument() // already manager here
  })

  it('will not deactivate a unit that still has active units inside it', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'BluePeak HQ')
    expect(within(sheet).getByRole('button', { name: 'Deactivate' })).toBeDisabled()
    expect(within(sheet).getByText(/Deactivate the units under BluePeak HQ first/)).toBeInTheDocument()
  })

  it('deactivates and reactivates a unit with nothing inside it', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Processing Desk')
    await user.click(within(sheet).getByRole('button', { name: 'Deactivate' }))
    expect(store.getState().teamAdminPeople.teams.find((t) => t.id === 'team_003')?.status).toBe('INACTIVE')
    await user.click(within(sheet).getByRole('button', { name: 'Reactivate' }))
    expect(store.getState().teamAdminPeople.teams.find((t) => t.id === 'team_003')?.status).toBe('ACTIVE')
  })
})

describe('adding and editing a team', () => {
  beforeEach(() => signIn('user_010'))

  async function openAdd() {
    const user = userEvent.setup()
    const view = renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('button', { name: 'Add team' }))
    const dialog = await screen.findByRole('dialog')
    return { user, dialog, ...view }
  }

  it('asks for a name and a manager', async () => {
    const { user, dialog } = await openAdd()
    await user.click(within(dialog).getByRole('button', { name: 'Add team' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Choose a manager').length).toBeGreaterThan(1)
  })

  it('does not accept a name another team already has', async () => {
    const { user, dialog } = await openAdd()
    await user.type(within(dialog).getByLabelText('Name'), ' processing desk ')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Manager' }), 'Grace Kim')
    await user.click(within(dialog).getByRole('button', { name: 'Add team' }))
    expect(
      await within(dialog).findByText('Another team or branch already has this name'),
    ).toBeInTheDocument()
  })

  it('needs a parent for a sub-team', async () => {
    const { user, dialog } = await openAdd()
    await user.type(within(dialog).getByLabelText('Name'), 'Night Desk')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Manager' }), 'Grace Kim')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Type' }), 'Sub-team')
    await user.click(within(dialog).getByRole('button', { name: 'Add team' }))
    expect(await within(dialog).findByText('A sub-team needs a parent unit')).toBeInTheDocument()
  })

  it('does not offer Branch as a type for a team: branches have their own button', async () => {
    const { user, dialog } = await openAdd()
    await user.click(within(dialog).getByRole('combobox', { name: 'Type' }))
    expect(await screen.findByRole('option', { name: 'Department' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Team' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Sub-team' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Branch' })).not.toBeInTheDocument()
  })

  it('adds a team under a parent, with its manager as a member', async () => {
    const { user, dialog, store } = await openAdd()
    await user.type(within(dialog).getByLabelText('Name'), 'Closing Desk')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Type' }), 'Department')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Sits under' }), 'BluePeak HQ (Branch)')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Manager' }), 'Grace Kim')
    await user.click(within(dialog).getByRole('button', { name: 'Add team' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const created = store.getState().teamAdminPeople.teams.find((t) => t.name === 'Closing Desk')
    expect(created).toMatchObject({
      tenantId: 'tenant_001',
      crm: 'mortgage',
      teamType: 'DEPARTMENT',
      parentTeamId: 'team_001',
      managerUserId: 'user_014',
      status: 'ACTIVE',
    })
    expect(
      store
        .getState()
        .teamAdminPeople.memberships.find((m) => m.teamId === created?.id && m.userId === 'user_014')
        ?.roleInTeam,
    ).toBe('MANAGER')
    expect(card('Teams and branches')).toHaveTextContent('4')
    expect(within(chart()).getByRole('button', { name: /Closing Desk/ })).toBeInTheDocument()
  })

  it('starts a sub-unit under the chosen team from its details', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Processing Desk')
    await user.click(within(sheet).getByRole('button', { name: 'Add sub-unit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add team' })
    expect(within(dialog).getByRole('combobox', { name: 'Sits under' })).toHaveTextContent('Processing Desk')
    expect(within(dialog).getByRole('combobox', { name: 'Type' })).toHaveTextContent('Sub-team')
  })

  it('edits a team: renames it and changes its manager', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Processing Desk')
    await user.click(within(sheet).getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit team' })
    const name = within(dialog).getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Processing Hub')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Manager' }), 'Noah Patel')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(store.getState().teamAdminPeople.teams.find((t) => t.id === 'team_003')).toMatchObject({
      name: 'Processing Hub',
      managerUserId: 'user_015',
    })
  })

  it('does not offer a team or the units under it as its own parent', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    const sheet = await openTeam(user, 'Lending Team East')
    await user.click(within(sheet).getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit team' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Sits under' }))
    expect(await screen.findByRole('option', { name: 'Nothing (top level)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'BluePeak HQ (Branch)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Processing Desk (Department)' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Lending Team East/ })).not.toBeInTheDocument()
  })
})

describe('TeamsPage for other organizations', () => {
  it('shows a Realtor organization its own teams only', () => {
    pathHolder.current = '/team-admin/realtor/teams-branches'
    signIn('user_020')
    renderWithStore(<TeamsPage />)
    expect(within(chart()).getAllByRole('listitem')).toHaveLength(2)
    expect(within(chart()).getByRole('button', { name: /Keystone Buyers Team/ })).toBeInTheDocument()
    expect(screen.queryByText('BluePeak HQ')).not.toBeInTheDocument()
  })

  it('shows an organization with both CRMs the teams of the CRM it is in', () => {
    pathHolder.current = '/team-admin/realtor/teams-branches'
    signIn('user_040')
    const { unmount } = renderWithStore(<TeamsPage />)
    expect(within(chart()).getByRole('button', { name: /Lakeshore Realty/ })).toBeInTheDocument()
    expect(screen.queryByText('Lakeshore Mortgage')).not.toBeInTheDocument()
    unmount()

    pathHolder.current = '/team-admin/mortgage/teams-branches'
    renderWithStore(<TeamsPage />)
    expect(within(chart()).getByRole('button', { name: /Lakeshore Mortgage/ })).toBeInTheDocument()
    expect(screen.queryByText('Lakeshore Realty')).not.toBeInTheDocument()
  })

  it('offers no add or edit to a role without the permissions', async () => {
    const user = userEvent.setup()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<TeamsPage />)
    expect(screen.queryByRole('button', { name: 'Add team' })).not.toBeInTheDocument()
    const sheet = await openTeam(user, 'Processing Desk')
    expect(within(sheet).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('combobox', { name: 'Add a member' })).not.toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<TeamsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Teams & Branches' })).not.toBeInTheDocument()
  })
})

describe('branches', () => {
  beforeEach(() => signIn('user_010'))

  const branchesTable = () => screen.getByRole('table', { name: 'Branches' })

  async function openBranches() {
    const user = userEvent.setup()
    const view = renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('tab', { name: 'All Branches' }))
    await screen.findByRole('table', { name: 'Branches' })
    return { user, ...view }
  }

  it('has Add team and Add branch buttons in the header', () => {
    renderWithStore(<TeamsPage />)
    expect(screen.getByRole('button', { name: 'Add team' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add branch' })).toBeInTheDocument()
  })

  it('has the tabs Hierarchy, All teams and All Branches', () => {
    renderWithStore(<TeamsPage />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Hierarchy',
      'All teams',
      'All Branches',
    ])
  })

  it('lists only branches under All Branches, with the teams under each and the people in them', async () => {
    await openBranches()
    const rows = within(branchesTable()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('BluePeak HQ')
    expect(rows[0]).toHaveTextContent('Emily Carter')
    // The Lending Team and the Processing Desk sit under it, and seven people work in the branch and under it.
    const cells = within(rows[0]).getAllByRole('cell')
    expect(cells[2]).toHaveTextContent('2')
    expect(cells[3]).toHaveTextContent('7')
    expect(within(branchesTable()).queryByText('Processing Desk')).not.toBeInTheDocument()
  })

  it('keeps branches out of All teams', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('tab', { name: 'All teams' }))
    const table = await screen.findByRole('table', { name: 'Teams' })
    // The branch is not a row of its own; it only shows as what the teams sit under.
    expect(within(table).queryByRole('button', { name: 'BluePeak HQ' })).not.toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Lending Team East' })).toBeInTheDocument()
  })

  it('searches the branches', async () => {
    const { user } = await openBranches()
    await user.type(screen.getByRole('searchbox', { name: 'Search branches' }), 'zzzz')
    expect(screen.getByText('No branches match')).toBeInTheDocument()
  })

  it('asks only for a name and a manager when adding a branch', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('button', { name: 'Add branch' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add branch' })
    expect(within(dialog).getByLabelText('Name')).toBeInTheDocument()
    expect(within(dialog).getByRole('combobox', { name: 'Manager' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('combobox', { name: 'Type' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('combobox', { name: 'Sits under' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Add branch' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
  })

  it('does not accept the name of an existing team or branch', async () => {
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('button', { name: 'Add branch' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add branch' })
    await user.type(within(dialog).getByLabelText('Name'), 'bluepeak hq')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Manager' }), 'Jordan Ellis')
    await user.click(within(dialog).getByRole('button', { name: 'Add branch' }))
    expect(
      await within(dialog).findByText('Another team or branch already has this name'),
    ).toBeInTheDocument()
  })

  it('adds a top-level branch, with its manager as a member, and lists it', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TeamsPage />)
    await user.click(screen.getByRole('button', { name: 'Add branch' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add branch' })
    await user.type(within(dialog).getByLabelText('Name'), 'Denver Branch')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Manager' }), 'Jordan Ellis')
    await user.click(within(dialog).getByRole('button', { name: 'Add branch' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const created = store.getState().teamAdminPeople.teams.find((t) => t.name === 'Denver Branch')
    expect(created).toMatchObject({
      teamType: 'BRANCH',
      parentTeamId: null,
      tenantId: 'tenant_001',
      crm: 'mortgage',
      managerUserId: 'user_011',
    })
    expect(card('Branches')).toHaveTextContent('2')
    await user.click(screen.getByRole('tab', { name: 'All Branches' }))
    expect(
      within(await screen.findByRole('table', { name: 'Branches' })).getByText('Denver Branch'),
    ).toBeInTheDocument()
  })

  it('adds a team under a branch from its row, as a team', async () => {
    const { user } = await openBranches()
    await user.click(screen.getByRole('button', { name: 'Actions for BluePeak HQ' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Add team here' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add team' })
    expect(within(dialog).getByRole('combobox', { name: 'Sits under' })).toHaveTextContent('BluePeak HQ')
    expect(within(dialog).getByRole('combobox', { name: 'Type' })).toHaveTextContent('Team')
  })

  it('edits a branch with the branch form', async () => {
    const { user, store } = await openBranches()
    await user.click(screen.getByRole('button', { name: 'Actions for BluePeak HQ' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit branch' })
    expect(within(dialog).queryByRole('combobox', { name: 'Type' })).not.toBeInTheDocument()
    const name = within(dialog).getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'BluePeak Headquarters')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(store.getState().teamAdminPeople.teams.find((t) => t.id === 'team_001')).toMatchObject({
      name: 'BluePeak Headquarters',
      teamType: 'BRANCH',
      parentTeamId: null,
    })
  })

  it('says there are no branches yet in a CRM that has none, and offers to add one', async () => {
    pathHolder.current = '/team-admin/realtor/teams-branches'
    signIn('user_020')
    const user = userEvent.setup()
    renderWithStore(<TeamsPage />)
    expect(card('Branches')).toHaveTextContent('0')
    await user.click(screen.getByRole('tab', { name: 'All Branches' }))
    expect(await screen.findByText('No branches yet')).toBeInTheDocument()
    const empty = screen.getByText('No branches yet').closest('[data-slot="empty-results"]') as HTMLElement
    await user.click(within(empty).getByRole('button', { name: 'Add branch' }))
    expect(await screen.findByRole('dialog', { name: 'Add branch' })).toBeInTheDocument()
  })

  it('offers no Add branch to a role without the permission', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<TeamsPage />)
    expect(screen.queryByRole('button', { name: 'Add branch' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add team' })).not.toBeInTheDocument()
  })
})
