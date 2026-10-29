import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RulesPermissionsPage } from '@/features/super-admin/platform-control/rules-permissions/rules-permissions-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { rbacRoles } from '@/mocks/platform-control/rbac-matrix'
import { scopeAt, summarizeRole } from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { selectMatrix, selectRoles } from '@/redux/platform-control/rules-permissions-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement
const table = (name: string) => screen.getByRole('table', { name })
const rows = (name: string) => within(table(name)).getAllByRole('row').slice(1)

const waiting = () => screen.getByText(/waiting for/).closest('p')

async function openTab(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('tab', { name }))
}

describe('RulesPermissionsPage', () => {
  it('is for both CRMs', () => {
    renderWithStore(<RulesPermissionsPage crm="realtor" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Global Role and Permissions' })).toBeInTheDocument()
    expect(screen.getByText(/Mortgage CRM and the Realtor CRM together/)).toBeInTheDocument()
  })

  it('shows cards for roles, permission groups, permissions and the denied ones', () => {
    renderWithStore(<RulesPermissionsPage crm="mortgage" />)
    expect(card('Roles')).toHaveTextContent('19')
    expect(card('Permission groups')).toHaveTextContent('25')
    expect(card('Permissions')).toHaveTextContent('234')
    expect(card('Denied to every role')).toHaveTextContent('4')
  })

  it('has the three tabs, Roles first', () => {
    renderWithStore(<RulesPermissionsPage crm="mortgage" />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Roles',
      'Permission Groups',
      'Permission Matrix',
    ])
    expect(screen.getByRole('tab', { name: 'Roles' })).toHaveAttribute('aria-selected', 'true')
  })

  it('has no Global Rules tab or rule cards', () => {
    renderWithStore(<RulesPermissionsPage crm="mortgage" />)
    expect(screen.queryByRole('tab', { name: 'Global Rules' })).not.toBeInTheDocument()
    expect(screen.queryByText('Global rules')).not.toBeInTheDocument()
    expect(screen.queryByText('Active rules')).not.toBeInTheDocument()
  })

  describe('Roles', () => {
    it('lists the roles with the number of users and permissions', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Roles')
      expect(rows('Roles')).toHaveLength(10)
      expect(screen.getByText('Showing 1 to 10 of 19 roles')).toBeInTheDocument()
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'loan officer')
      const row = within(table('Roles')).getByText('Loan Officer').closest('tr') as HTMLElement
      expect(within(row).getAllByRole('cell')[3]).toHaveTextContent('6') // six users have this role
    })

    it('shows a role with no users as zero', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Roles')
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'credit officer')
      const row = within(table('Roles')).getByText('Credit Officer').closest('tr') as HTMLElement
      expect(within(row).getAllByRole('cell')[3]).toHaveTextContent('0')
    })

    it('filters by role type', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Roles')
      await user.click(screen.getByRole('combobox', { name: 'Role type' }))
      await user.click(await screen.findByRole('option', { name: 'Customer' }))
      expect(rows('Roles')).toHaveLength(3)
      await user.click(screen.getByRole('combobox', { name: 'Role type' }))
      await user.click(await screen.findByRole('option', { name: 'External partner' }))
      expect(rows('Roles')).toHaveLength(1)
    })

    it('opens a role’s details with its permissions by scope and by group', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Roles')
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'underwriter')
      await user.click(within(table('Roles')).getByRole('button', { name: 'Underwriter' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('Permissions by scope')).toBeInTheDocument()
      expect(within(sheet).getByText('Permissions by group')).toBeInTheDocument()
      expect(within(sheet).getByText('Conditions')).toBeInTheDocument()
    })

    it('says what the PDF says about the Compliance Officer and about external roles', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Roles')
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'compliance')
      await user.click(within(table('Roles')).getByRole('button', { name: 'Compliance Officer' }))
      expect(await screen.findByText(/A proposed role/)).toBeInTheDocument()
    })
  })

  describe('Permission Groups', () => {
    it('lists the groups and marks shared and CRM-specific ones', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Permission Groups')
      expect(screen.getByText('Showing 1 to 8 of 25 groups')).toBeInTheDocument()
      await user.type(screen.getByRole('searchbox', { name: 'Search permission groups' }), 'realtor')
      expect(within(table('Permission groups')).getByText('Realtor CRM')).toBeInTheDocument()
    })

    it('filters to shared groups, then to one CRM', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Permission Groups')
      await user.click(screen.getByRole('combobox', { name: 'Applies to' }))
      await user.click(await screen.findByRole('option', { name: 'Shared by both CRMs' }))
      expect(screen.getByText(/of 21 groups/)).toBeInTheDocument()
      await user.click(screen.getByRole('combobox', { name: 'Applies to' }))
      await user.click(await screen.findByRole('option', { name: 'Mortgage CRM only' }))
      expect(screen.getByText(/of 3 groups/)).toBeInTheDocument()
      await user.click(screen.getByRole('combobox', { name: 'Applies to' }))
      await user.click(await screen.findByRole('option', { name: 'Realtor CRM only' }))
      expect(screen.getByText(/of 1 group/)).toBeInTheDocument()
    })

    it('opens a group to list its permission keys', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Permission Groups')
      await user.type(screen.getByRole('searchbox', { name: 'Search permission groups' }), 'leads')
      const button = within(table('Permission groups')).getByRole('button', { name: 'Leads' })
      expect(button).toHaveAttribute('aria-expanded', 'false')
      await user.click(button)
      expect(button).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText('lead.collaborator.add')).toBeInTheDocument()
    })

    it('counts the groups’ denied permissions', async () => {
      const user = userEvent.setup()
      renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await openTab(user, 'Permission Groups')
      await user.type(screen.getByRole('searchbox', { name: 'Search permission groups' }), 'consent')
      const row = within(table('Permission groups')).getByText('Consent').closest('tr') as HTMLElement
      expect(within(row).getAllByRole('cell')[4]).toHaveTextContent('1') // consent.override
    })
  })

  describe('Permission Matrix', () => {
    async function openMatrix(crm: 'mortgage' | 'realtor' = 'mortgage') {
      const user = userEvent.setup()
      const view = renderWithStore(<RulesPermissionsPage crm={crm} />)
      await openTab(user, 'Permission Matrix')
      return { user, ...view }
    }
    const cell = (description: string, role: string) =>
      screen.getByRole('button', {
        name: new RegExp(`^${description.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} for ${role}:`),
      })
    const TENANT = 'Create/suspend tenant accounts'

    async function choose(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
      await user.click(trigger)
      await user.click(await screen.findByRole('menuitemradio', { name: option }))
      await waitFor(() => expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument())
    }

    it('says it is sample data, not real enforcement', async () => {
      await openMatrix()
      expect(screen.getByText('Sample data, not real enforcement')).toBeInTheDocument()
    })

    it('shows the roles as columns and the group’s permissions as rows, with a legend of the six scopes', async () => {
      await openMatrix()
      const headers = within(
        table('Permissions of the Platform group by role, with the scope each role holds'),
      ).getAllByRole('columnheader')
      expect(headers).toHaveLength(20) // the permission column and 19 roles
      expect(rows('Permissions of the Platform group by role, with the scope each role holds')).toHaveLength(
        11,
      )
      expect(
        within(screen.getByRole('list', { name: 'Scope legend' })).getAllByRole('listitem'),
      ).toHaveLength(6)
    })

    it('shows the scope each role holds', async () => {
      await openMatrix()
      expect(cell(TENANT, 'Super Admin')).toHaveAccessibleName(/All tenants scope/)
      expect(cell(TENANT, 'White Label Admin')).toHaveAccessibleName(/Tenant scope/)
      expect(cell(TENANT, 'Team Admin')).toHaveAccessibleName(/no access/)
    })

    it('has nothing waiting at first, and the buttons are off', async () => {
      await openMatrix()
      expect(screen.getByText(/No changes waiting/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Apply changes' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled()
    })

    it('stages a change when a scope is chosen, without applying it', async () => {
      const { user, store } = await openMatrix()
      const before = { ...selectMatrix(store.getState()) }
      await choose(user, cell(TENANT, 'Team Admin'), 'T · Tenant')
      expect(waiting()).toHaveTextContent('1 change waiting for 1 role')
      expect(cell(TENANT, 'Team Admin')).toHaveAccessibleName(/Tenant scope/)
      expect(selectMatrix(store.getState())).toEqual(before)
    })

    it('choosing the current scope again takes the change back, so nothing is waiting', async () => {
      const { user } = await openMatrix()
      await choose(user, cell(TENANT, 'Team Admin'), 'T · Tenant')
      await choose(user, cell(TENANT, 'Team Admin'), 'No access')
      expect(screen.getByText(/No changes waiting/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Apply changes' })).toBeDisabled()
    })

    it('counts the roles changed, not only the changes', async () => {
      const { user } = await openMatrix()
      await choose(user, cell(TENANT, 'Team Admin'), 'T · Tenant')
      await choose(
        user,
        cell('Provision and suspend white-label partners', 'Team Admin'),
        'B · Branch or team',
      )
      await choose(user, cell(TENANT, 'White Label Admin'), 'No access')
      expect(waiting()).toHaveTextContent('3 changes waiting for 2 roles')
    })

    it('discards staged changes', async () => {
      const { user } = await openMatrix()
      await choose(user, cell(TENANT, 'Team Admin'), 'T · Tenant')
      await user.click(screen.getByRole('button', { name: 'Discard' }))
      expect(screen.getByText(/No changes waiting/)).toBeInTheDocument()
      expect(cell(TENANT, 'Team Admin')).toHaveAccessibleName(/no access/)
    })

    it('asks before applying, and applies only after it is confirmed', async () => {
      const { user, store } = await openMatrix()
      await choose(user, cell(TENANT, 'Team Admin'), 'T · Tenant')
      await user.click(screen.getByRole('button', { name: 'Apply changes' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/Real permissions are not changed/)).toBeInTheDocument()
      expect(scopeAt(selectMatrix(store.getState()), 'platform.tenant.provision', 'TA', rbacRoles)).toBeNull()
      await user.click(within(confirm).getByRole('button', { name: 'Apply changes' }))
      await waitFor(() =>
        expect(scopeAt(selectMatrix(store.getState()), 'platform.tenant.provision', 'TA', rbacRoles)).toBe(
          'T',
        ),
      )
      expect(screen.getByText(/No changes waiting/)).toBeInTheDocument()
      expect(cell(TENANT, 'Team Admin')).toHaveAccessibleName(/Tenant scope/)
    })

    it('does not apply when the confirmation is cancelled, and keeps the staged change', async () => {
      const { user, store } = await openMatrix()
      await choose(user, cell(TENANT, 'Team Admin'), 'T · Tenant')
      await user.click(screen.getByRole('button', { name: 'Apply changes' }))
      const confirm = await screen.findByRole('alertdialog')
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(scopeAt(selectMatrix(store.getState()), 'platform.tenant.provision', 'TA', rbacRoles)).toBeNull()
      expect(waiting()).toHaveTextContent('1 change waiting')
    })

    it('shows an applied change in the Roles tab’s permission count', async () => {
      const { user, store } = await openMatrix()
      const count = () => summarizeRole('WLA', selectMatrix(store.getState()), rbacRoles).total
      const before = count()
      await choose(user, cell(TENANT, 'White Label Admin'), 'No access')
      await user.click(screen.getByRole('button', { name: 'Apply changes' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Apply changes' }),
      )
      await openTab(user, 'Roles')
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'white label')
      const row = within(table('Roles')).getByText('White Label Admin').closest('tr') as HTMLElement
      expect(count()).toBe(before - 1)
      expect(within(row).getAllByRole('cell')[4]).toHaveTextContent(String(before - 1))
    })

    it('switches the permission group and the type of role', async () => {
      const { user } = await openMatrix()
      await user.click(screen.getByRole('combobox', { name: 'Permission group' }))
      await user.click(await screen.findByRole('option', { name: 'Leads' }))
      expect(screen.getByText('lead.collaborator.add')).toBeInTheDocument()
      await user.click(screen.getByRole('combobox', { name: 'Role type' }))
      await user.click(await screen.findByRole('option', { name: 'External partner' }))
      const name = 'Permissions of the Leads group by role, with the scope each role holds'
      expect(within(table(name)).getAllByRole('columnheader')).toHaveLength(2)
      expect(cell('Create a lead manually', 'Referral Partner')).toHaveAccessibleName(/Linked scope/)
    })

    it('keeps Mortgage-only and Realtor-only groups apart', async () => {
      const { user } = await openMatrix('mortgage')
      await user.click(screen.getByRole('combobox', { name: 'Permission group' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toContain('Loans')
      expect(options).not.toContain('Realtor')
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('combobox', { name: 'CRM view' }))
      await user.click(await screen.findByRole('option', { name: 'Realtor CRM groups' }))
      await user.click(screen.getByRole('combobox', { name: 'Permission group' }))
      const realtor = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(realtor).toContain('Realtor')
      expect(realtor).not.toContain('Loans')
    })

    it('starts in the CRM the page is opened from', async () => {
      await openMatrix('realtor')
      expect(screen.getByRole('combobox', { name: 'CRM view' })).toHaveTextContent('Realtor CRM groups')
    })

    it('offers only the scopes a role may hold', async () => {
      const { user } = await openMatrix()
      await user.click(screen.getByRole('combobox', { name: 'Permission group' }))
      await user.click(await screen.findByRole('option', { name: 'Tasks' }))
      const names = async (role: string) => {
        await user.click(cell('View tasks', role))
        const items = (await screen.findAllByRole('menuitemradio')).map((item) => item.textContent)
        await user.keyboard('{Escape}')
        return items
      }
      expect(await names('Super Admin')).toEqual(['No access', 'A · All tenants'])
      expect(await names('Borrower')).toEqual(['No access', 'L · Linked', 'S · Self'])
      const teamAdmin = await names('Team Admin')
      expect(teamAdmin).not.toContain('A · All tenants')
      expect(teamAdmin).toContain('B · Branch or team')
    })

    it('cannot change a permission that is denied to every role', async () => {
      const { user } = await openMatrix()
      await user.click(screen.getByRole('combobox', { name: 'Permission group' }))
      await user.click(await screen.findByRole('option', { name: 'Audit' }))
      const denied = screen.getAllByRole('img', {
        name: /Edit or delete audit records for .*denied to every role/,
      })
      expect(denied).toHaveLength(19)
      expect(
        screen.queryByRole('button', { name: /Edit or delete audit records for/ }),
      ).not.toBeInTheDocument()
    })
  })

  describe('Adding a role', () => {
    async function openAdd() {
      const user = userEvent.setup()
      const view = renderWithStore(<RulesPermissionsPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'Add role' }))
      const dialog = await screen.findByRole('dialog')
      return { user, dialog, ...view }
    }

    async function addRole(
      user: ReturnType<typeof userEvent.setup>,
      dialog: HTMLElement,
      name: string,
      copyFrom?: string,
    ) {
      await user.type(within(dialog).getByLabelText('Role name'), name)
      if (copyFrom) {
        await user.click(within(dialog).getByRole('combobox', { name: 'Start with the permissions of' }))
        await user.click(await screen.findByRole('option', { name: copyFrom }))
      }
      await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
    }

    it('opens a form from the Roles tab', async () => {
      const { dialog } = await openAdd()
      expect(within(dialog).getByLabelText('Role name')).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Code')).toBeInTheDocument()
      expect(within(dialog).getByRole('combobox', { name: 'Role type' })).toHaveTextContent('Internal')
    })

    it('suggests a code from the name until the code is typed', async () => {
      const { user, dialog } = await openAdd()
      await user.type(within(dialog).getByLabelText('Role name'), 'Senior Underwriter')
      expect(within(dialog).getByLabelText('Code')).toHaveValue('SU')
      await user.clear(within(dialog).getByLabelText('Code'))
      await user.type(within(dialog).getByLabelText('Code'), 'SRUW')
      await user.type(within(dialog).getByLabelText('Role name'), ' II')
      expect(within(dialog).getByLabelText('Code')).toHaveValue('SRUW')
    })

    it('shows what is missing and adds nothing', async () => {
      const { user, dialog, store } = await openAdd()
      await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
      expect(await within(dialog).findByText('Enter a role name')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter a short code')).toBeInTheDocument()
      expect(selectRoles(store.getState())).toHaveLength(19)
    })

    it('refuses a name or a code another role has', async () => {
      const { user, dialog, store } = await openAdd()
      await user.type(within(dialog).getByLabelText('Role name'), 'loan officer')
      await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
      expect(await within(dialog).findByText('Another role already has this name')).toBeInTheDocument()
      expect(within(dialog).getByText('Another role already has this code')).toBeInTheDocument() // LO
      expect(selectRoles(store.getState())).toHaveLength(19)
    })

    it('rejects a code that is not letters and numbers', async () => {
      const { user, dialog } = await openAdd()
      await user.type(within(dialog).getByLabelText('Role name'), 'Valid name')
      await user.clear(within(dialog).getByLabelText('Code'))
      await user.type(within(dialog).getByLabelText('Code'), '9 bad')
      await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
      expect(
        await within(dialog).findByText('Use letters and numbers, starting with a letter'),
      ).toBeInTheDocument()
    })

    it('adds a role with no permissions, as a custom role in the list and the count', async () => {
      const { user, dialog, store } = await openAdd()
      await addRole(user, dialog, 'Senior Underwriter')
      await waitFor(() => expect(selectRoles(store.getState())).toHaveLength(20))
      expect(selectRoles(store.getState()).at(-1)).toMatchObject({
        code: 'SU',
        name: 'Senior Underwriter',
        roleClass: 'Internal',
        custom: true,
      })
      expect(card('Roles')).toHaveTextContent('20')
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'senior')
      const row = within(table('Roles')).getByText('Senior Underwriter').closest('tr') as HTMLElement
      expect(within(row).getAllByRole('cell')[3]).toHaveTextContent('0') // no users
      expect(within(row).getAllByRole('cell')[4]).toHaveTextContent('0') // no permissions
    })

    it('can start with the permissions of another role', async () => {
      const { user, dialog, store } = await openAdd()
      await addRole(user, dialog, 'Senior Underwriter', 'Underwriter (UW)')
      await waitFor(() => expect(selectRoles(store.getState())).toHaveLength(20))
      const roles = selectRoles(store.getState())
      const matrix = selectMatrix(store.getState())
      expect(scopeAt(matrix, 'loan.decision.issue', 'SU', roles)).toBe('T')
      expect(scopeAt(matrix, 'loan.decision.issue', 'UW', roles)).toBe('T')
      expect(summarizeRole('SU', matrix, roles).total).toBe(summarizeRole('UW', matrix, roles).total)
    })

    it('shows the new role in the Permission Matrix, where its scopes can be changed', async () => {
      const { user, dialog } = await openAdd()
      await addRole(user, dialog, 'Senior Underwriter', 'Underwriter (UW)')
      await openTab(user, 'Permission Matrix')
      await user.click(screen.getByRole('combobox', { name: 'Permission group' }))
      await user.click(await screen.findByRole('option', { name: 'Loans' }))
      const name = 'Permissions of the Loans group by role, with the scope each role holds'
      expect(within(table(name)).getAllByRole('columnheader')).toHaveLength(21) // permission + 20 roles
      const decide = screen.getByRole('button', {
        name: /^Issue conditional approval \/ suspend \/ deny for Senior Underwriter:/,
      })
      expect(decide).toHaveAccessibleName(/Tenant scope/)
      await user.click(decide)
      await user.click(await screen.findByRole('menuitemradio', { name: 'No access' }))
      expect(waiting()).toHaveTextContent('1 change waiting for 1 role')
    })

    it('limits an external role to the Linked and Self scopes when copying from an internal role', async () => {
      const { user, dialog, store } = await openAdd()
      await user.type(within(dialog).getByLabelText('Role name'), 'Co-Applicant')
      await user.click(within(dialog).getByRole('combobox', { name: 'Role type' }))
      await user.click(await screen.findByRole('option', { name: 'Customer' }))
      await user.click(within(dialog).getByRole('combobox', { name: 'Start with the permissions of' }))
      await user.click(await screen.findByRole('option', { name: 'Borrower (BORR)' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add role' }))
      await waitFor(() => expect(selectRoles(store.getState())).toHaveLength(20))
      const roles = selectRoles(store.getState())
      const matrix = selectMatrix(store.getState())
      for (const permissionKey of Object.keys(matrix)) {
        expect(['L', 'S', null], permissionKey).toContain(scopeAt(matrix, permissionKey, 'CA', roles))
      }
      expect(scopeAt(matrix, 'portal.borrower.access', 'CA', roles)).toBe('S')
    })

    it('deletes a custom role after a confirmation, and a preset role has no delete', async () => {
      const { user, dialog, store } = await openAdd()
      await addRole(user, dialog, 'Senior Underwriter')
      await waitFor(() => expect(selectRoles(store.getState())).toHaveLength(20))
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'senior')
      await user.click(screen.getByRole('button', { name: 'Actions for Senior Underwriter' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete role' }))
      const confirm = await screen.findByRole('alertdialog')
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(selectRoles(store.getState())).toHaveLength(20)
      await user.click(screen.getByRole('button', { name: 'Actions for Senior Underwriter' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete role' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete role' }),
      )
      await waitFor(() => expect(selectRoles(store.getState())).toHaveLength(19))
      expect(card('Roles')).toHaveTextContent('19')

      await user.clear(screen.getByRole('searchbox', { name: 'Search roles' }))
      await user.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'loan officer')
      await user.click(screen.getByRole('button', { name: 'Actions for Loan Officer' }))
      expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Delete role' })).not.toBeInTheDocument()
    })
  })
})
