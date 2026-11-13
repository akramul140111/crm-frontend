import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RolesPage } from '@/features/team-admin/people/roles/roles-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { allowedKeys, effectiveGrants } from '@/features/team-admin/people/roles-model'

const search = vi.hoisted(() => ({ current: '' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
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

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement
const table = () => screen.getByRole('table', { name: 'Roles' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

async function openRole(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(within(table()).getByRole('button', { name: new RegExp(`^${name}`) }))
  await screen.findByRole('heading', { level: 1, name })
}

describe('RolesPage list', () => {
  it('counts the presets and the organization’s own roles', () => {
    signIn('user_010')
    renderWithStore(<RolesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Roles & Permissions' })).toBeInTheDocument()
    expect(card('Roles')).toHaveTextContent('8')
    expect(card('Preset roles')).toHaveTextContent('7')
    expect(card('Custom roles')).toHaveTextContent('1')
  })

  it('lists the roles of the CRM it is in first, with people and permissions counted', () => {
    signIn('user_010')
    renderWithStore(<RolesPage />)
    expect(bodyRows()).toHaveLength(7) // the Realtor-only role is not for the Mortgage CRM
    expect(within(table()).queryByText('Realtor / Real Estate Agent')).not.toBeInTheDocument()
    const loanOfficer = within(table()).getByText('Loan Officer').closest('tr') as HTMLElement
    expect(within(loanOfficer).getAllByRole('cell')[3]).toHaveTextContent('2') // Sofia and Liam
    expect(within(loanOfficer).getAllByRole('cell')[4]).toHaveTextContent('38')
  })

  it('shows every role when both CRMs are chosen', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<RolesPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Works in' }), 'Both CRMs')
    expect(bodyRows()).toHaveLength(8)
    expect(within(table()).getByText('Realtor / Real Estate Agent')).toBeInTheDocument()
  })

  it('filters by preset or custom, and searches', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    renderWithStore(<RolesPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Custom')
    expect(bodyRows()).toHaveLength(1)
    expect(within(table()).getByText('Assistant LO')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'underwriter')
    expect(bodyRows()).toHaveLength(1)
  })

  it('shows the Realtor CRM the Realtor roles, and not the mortgage-only ones', () => {
    pathHolder.current = '/team-admin/realtor/roles-permissions'
    signIn('user_020')
    renderWithStore(<RolesPage />)
    const names = bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)
    expect(names.some((n) => n?.startsWith('Realtor / Real Estate Agent'))).toBe(true)
    expect(names.some((n) => n?.startsWith('Loan Officer'))).toBe(false)
    // Another organization’s custom role is never listed.
    expect(names.some((n) => n?.startsWith('Assistant LO'))).toBe(false)
    expect(card('Custom roles')).toHaveTextContent('0')
  })

  it('offers no Create role to a role without the permission', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<RolesPage />)
    expect(screen.queryByRole('button', { name: 'Create role' })).not.toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<RolesPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Roles & Permissions' })).not.toBeInTheDocument()
  })
})

describe('a preset role', () => {
  async function open(name = 'Loan Officer') {
    const user = userEvent.setup()
    signIn('user_010')
    const view = renderWithStore(<RolesPage />)
    await openRole(user, name)
    return { user, ...view }
  }

  it('can be changed for the organization: it says so, and its cells can be clicked', async () => {
    await open()
    expect(screen.getByText(/is a preset role from the platform/)).toBeInTheDocument()
    expect(screen.getByText(/the original stays as it is for everyone else/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lead, View: Allowed' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset to the original' })).not.toBeInTheDocument()
  })

  it('changes a permission for the organization only, marks the role as changed, and writes it in the audit log', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('button', { name: 'Lead, View: Allowed' }))
    const state = store.getState()
    expect(state.teamAdminPeople.grants.filter((g) => g.tenantId === 'tenant_001')).toEqual([
      {
        roleId: 'role_loan_officer',
        permissionKey: 'lead:read',
        effect: 'DENY',
        dataScope: null,
        tenantId: 'tenant_001',
      },
    ])
    expect(
      allowedKeys(effectiveGrants(state.teamAdminPeople.grants, 'tenant_002'), 'role_loan_officer').has(
        'lead:read',
      ),
    ).toBe(true)
    expect(card('Allowed')).toHaveTextContent('37')
    expect(card('Restricted')).toHaveTextContent('6')
    expect(screen.getByText('Changed for your organization')).toBeInTheDocument()
    expect(state.teamAdminReports.audit[0]).toMatchObject({
      action: 'ROLE_PERMISSION_CHANGED',
      category: 'PERMISSION',
      entityType: 'ROLE',
      entityId: 'role_loan_officer',
      changes: [{ field: 'lead:read', oldValue: 'ALLOW', newValue: 'DENY' }],
    })
  })

  it('steps a preset’s cell through restricted and not allowed, back to allowed', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('button', { name: 'Lead, View: Allowed' }))
    await user.click(screen.getByRole('button', { name: 'Lead, View: Restricted' }))
    expect(
      allowedKeys(
        effectiveGrants(store.getState().teamAdminPeople.grants, 'tenant_001'),
        'role_loan_officer',
      ).has('lead:read'),
    ).toBe(false)
    expect(card('Allowed')).toHaveTextContent('37')
    expect(card('Restricted')).toHaveTextContent('5')
    await user.click(screen.getByRole('button', { name: 'Lead, View: Not allowed' }))
    expect(
      allowedKeys(
        effectiveGrants(store.getState().teamAdminPeople.grants, 'tenant_001'),
        'role_loan_officer',
      ).has('lead:read'),
    ).toBe(true)
  })

  it('changes how far a preset reaches for the organization', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('combobox', { name: 'How far this role reaches' }))
    await user.click(await screen.findByRole('option', { name: 'Their own' }))
    const mine = effectiveGrants(store.getState().teamAdminPeople.grants, 'tenant_001').filter(
      (g) => g.roleId === 'role_loan_officer' && g.effect === 'ALLOW',
    )
    expect(mine.every((g) => g.dataScope === 'OWN')).toBe(true)
    expect(store.getState().teamAdminReports.audit[0].changes[0]).toMatchObject({
      field: 'reach',
      newValue: 'OWN',
    })
  })

  it('resets the role to the original after asking, and keeps the changes when the person cancels', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('button', { name: 'Lead, View: Allowed' }))
    await user.click(screen.getByRole('button', { name: 'Reset to the original' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(store.getState().teamAdminPeople.grants.some((g) => g.tenantId === 'tenant_001')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Reset to the original' }))
    await user.click(await screen.findByRole('button', { name: 'Reset role' }))
    expect(store.getState().teamAdminPeople.grants.some((g) => g.tenantId === 'tenant_001')).toBe(false)
    expect(card('Allowed')).toHaveTextContent('38')
    expect(screen.queryByText('Changed for your organization')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset to the original' })).not.toBeInTheDocument()
    expect(store.getState().teamAdminReports.audit.at(-1)?.changes[0]).toMatchObject({ field: 'reset' })
  })

  it('shows a changed preset as changed in the list, and offers the same on its row', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Lead, View: Allowed' }))
    await user.click(screen.getByRole('button', { name: 'All roles' }))
    const row = within(await screen.findByRole('table', { name: 'Roles' })).getByRole('row', {
      name: /Loan Officer/,
    })
    expect(within(row).getByText('Changed')).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Actions for Loan Officer' }))
    expect(await screen.findByRole('menuitem', { name: 'Edit permissions' })).toBeInTheDocument()
  })

  it('clones the changed version, with what the organization gave it', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('button', { name: 'Lead, View: Allowed' }))
    await user.click(screen.getByRole('button', { name: 'Clone' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create a role' })
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    await screen.findByRole('heading', { level: 1, name: 'Loan Officer (copy)' })
    const state = store.getState().teamAdminPeople
    const created = state.roles.find((r) => r.name === 'Loan Officer (copy)')
    const keys = allowedKeys(effectiveGrants(state.grants, 'tenant_001'), created?.id ?? '')
    expect(keys.has('lead:read')).toBe(false)
  })

  it('opens from a link with the role in the address', () => {
    search.current = 'role=role_loan_officer'
    signIn('user_010')
    renderWithStore(<RolesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Loan Officer' })).toBeInTheDocument()
  })

  it('shows the list when the address names a role that does not exist', () => {
    search.current = 'role=role_nope'
    signIn('user_010')
    renderWithStore(<RolesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Roles & Permissions' })).toBeInTheDocument()
  })

  it('is read only to a person who may not change roles', async () => {
    const user = userEvent.setup()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<RolesPage />)
    await user.click(within(table()).getByRole('button', { name: /^Loan Officer/ }))
    expect(await screen.findByText(/you may not change it/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Lead, View: Allowed' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lead, View: Allowed' })).not.toBeInTheDocument()
  })

  it('counts what the role is allowed', async () => {
    await open()
    expect(card('Allowed')).toHaveTextContent('38')
    expect(card('People')).toHaveTextContent('2')
  })

  it('shows a lock where the Team Admin could not give a permission', async () => {
    await open()
    expect(screen.getAllByRole('img', { name: /not available to your account/ }).length).toBeGreaterThan(0)
  })

  it('goes back to the list', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'All roles' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Roles & Permissions' })).toBeInTheDocument()
  })

  it('clones into a custom role that keeps only the permissions the Team Admin holds', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('button', { name: 'Clone' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create a role' })
    expect(within(dialog).getByLabelText('Role name')).toHaveValue('Loan Officer (copy)')
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    await screen.findByRole('heading', { level: 1, name: 'Loan Officer (copy)' })

    const state = store.getState().teamAdminPeople
    const created = state.roles.find((r) => r.name === 'Loan Officer (copy)')
    expect(created).toMatchObject({
      isPreset: false,
      tenantId: 'tenant_001',
      clonedFromRoleId: 'role_loan_officer',
    })
    const own = allowedKeys(effectiveGrants(state.grants, 'tenant_001'), created?.id ?? '')
    const taKeys = allowedKeys(effectiveGrants(state.grants, 'tenant_001'), 'role_team_admin')
    expect(own.size).toBe(26)
    expect([...own].every((key) => taKeys.has(key))).toBe(true)
    // The copy can be changed.
    expect(screen.getByRole('button', { name: 'Lead, View: Allowed' })).toBeInTheDocument()
  })
})

describe('a custom role', () => {
  async function open() {
    const user = userEvent.setup()
    signIn('user_010')
    const view = renderWithStore(<RolesPage />)
    await openRole(user, 'Assistant LO')
    return { user, ...view }
  }

  it('shows the example from the features document: view lead allowed, credit report and full loan file restricted', async () => {
    await open()
    expect(screen.getByRole('button', { name: 'Lead, View: Allowed' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Credit report, View: Restricted' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mortgage loan, View: Restricted' })).toBeInTheDocument()
    expect(card('Restricted')).toHaveTextContent('2')
  })

  it('warns that people hold it, and will not delete it', async () => {
    await open()
    expect(screen.getByText(/1 person holds this role/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })

  it('steps a cell through allowed, restricted and not allowed', async () => {
    const { user, store } = await open()
    const keys = () =>
      allowedKeys(effectiveGrants(store.getState().teamAdminPeople.grants, 'tenant_001'), 'role_assistant_lo')
    expect(keys().has('lead:create')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Lead, Create: Not allowed' }))
    expect(keys().has('lead:create')).toBe(true)
    expect(card('Allowed')).toHaveTextContent('11')
    await user.click(screen.getByRole('button', { name: 'Lead, Create: Allowed' }))
    expect(keys().has('lead:create')).toBe(false)
    expect(card('Restricted')).toHaveTextContent('3')
    await user.click(screen.getByRole('button', { name: 'Lead, Create: Restricted' }))
    expect(screen.getByRole('button', { name: 'Lead, Create: Not allowed' })).toBeInTheDocument()
    expect(card('Restricted')).toHaveTextContent('2')
  })

  it('cannot give a permission the Team Admin does not hold', async () => {
    await open()
    // The Team Admin has no credit report permission, so its square is a locked, unclickable one.
    expect(screen.queryByRole('button', { name: /Credit report, View/ })).not.toBeInTheDocument()
  })

  it('changes how far the allowed permissions reach', async () => {
    const { user, store } = await open()
    await pick(
      user,
      screen.getByRole('combobox', { name: 'How far this role reaches' }),
      'Whole organization',
    )
    const grants = store.getState().teamAdminPeople.grants.filter((g) => g.roleId === 'role_assistant_lo')
    expect(grants.filter((g) => g.effect === 'ALLOW').every((g) => g.dataScope === 'TENANT')).toBe(true)
    expect(grants.filter((g) => g.effect === 'DENY').every((g) => g.dataScope === null)).toBe(true)
  })

  it('renames the role and keeps its description', async () => {
    const { user, store } = await open()
    await user.click(screen.getByRole('button', { name: 'Edit details' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit role details' })
    const name = within(dialog).getByLabelText('Role name')
    await user.clear(name)
    await user.type(name, 'LO Helper')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('heading', { level: 1, name: 'LO Helper' })
    expect(store.getState().teamAdminPeople.roles.find((r) => r.id === 'role_assistant_lo')).toMatchObject({
      name: 'LO Helper',
    })
  })

  it('searches the matrix, and says so when nothing matches', async () => {
    const { user } = await open()
    const search = screen.getByRole('searchbox', { name: 'Search permissions' })
    await user.type(search, 'zzzz')
    expect(screen.getByText('No permissions match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /Reset/ })[0])
    expect(screen.queryByText('No permissions match')).not.toBeInTheDocument()
  })

  it('narrows the matrix to one area', async () => {
    const { user } = await open()
    await pick(user, screen.getByRole('combobox', { name: 'Area' }), 'Leads')
    expect(screen.getByRole('heading', { level: 2, name: 'Leads' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'Tasks' })).not.toBeInTheDocument()
  })
})

describe('creating a role', () => {
  async function openCreate() {
    const user = userEvent.setup()
    signIn('user_010')
    const view = renderWithStore(<RolesPage />)
    await user.click(screen.getByRole('button', { name: 'Create role' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create a role' })
    return { user, dialog, ...view }
  }

  it('asks for a name', async () => {
    const { user, dialog } = await openCreate()
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    expect(await within(dialog).findByText('Enter a role name')).toBeInTheDocument()
  })

  it('does not accept the name of another role, in any case', async () => {
    const { user, dialog } = await openCreate()
    await user.type(within(dialog).getByLabelText('Role name'), 'loan officer')
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    expect(await within(dialog).findByText('Another role already has this name')).toBeInTheDocument()
  })

  it('makes an empty role and opens its matrix, where nothing is allowed yet', async () => {
    const { user, dialog, store } = await openCreate()
    await user.type(within(dialog).getByLabelText('Role name'), 'Closer')
    await user.type(within(dialog).getByLabelText('Description (optional)'), 'Closes loans')
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    await screen.findByRole('heading', { level: 1, name: 'Closer' })
    const created = store.getState().teamAdminPeople.roles.find((r) => r.name === 'Closer')
    expect(created).toMatchObject({ isPreset: false, tenantId: 'tenant_001', verticals: ['mortgage'] })
    expect(card('Allowed')).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled() // nobody holds it
  })

  it('deletes a role nobody holds, after confirming', async () => {
    const { user, dialog, store } = await openCreate()
    await user.type(within(dialog).getByLabelText('Role name'), 'Closer')
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    await screen.findByRole('heading', { level: 1, name: 'Closer' })
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Delete role' }))
    await waitFor(() =>
      expect(store.getState().teamAdminPeople.roles.some((r) => r.name === 'Closer')).toBe(false),
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Roles & Permissions' })).toBeInTheDocument()
  })

  it('starts as a copy of a role chosen in the dialog', async () => {
    const { user, dialog, store } = await openCreate()
    await user.type(within(dialog).getByLabelText('Role name'), 'Senior Processor')
    await pick(
      user,
      within(dialog).getByRole('combobox', { name: 'Start with the permissions of' }),
      'Loan Processor',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }))
    await screen.findByRole('heading', { level: 1, name: 'Senior Processor' })
    const created = store.getState().teamAdminPeople.roles.find((r) => r.name === 'Senior Processor')
    expect(created?.clonedFromRoleId).toBe('role_loan_processor')
    expect(
      allowedKeys(effectiveGrants(store.getState().teamAdminPeople.grants, 'tenant_001'), created?.id ?? '')
        .size,
    ).toBeGreaterThan(0)
  })
})
