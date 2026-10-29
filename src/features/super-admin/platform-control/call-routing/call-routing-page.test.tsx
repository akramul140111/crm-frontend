import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CallRoutingPage } from '@/features/super-admin/platform-control/call-routing/call-routing-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageRoutingRules, realtorRoutingRules } from '@/mocks/platform-control/call-routing'
import { selectRoutingRules } from '@/redux/platform-control/call-routing-slice'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}))
beforeEach(() => push.mockClear())

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const table = () => screen.getByRole('table', { name: /call routing rules/ })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const namesShown = () =>
  bodyRows().map((row) => within(row).getAllByRole('cell')[1].querySelector('a')?.textContent ?? '')
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement

describe('CallRoutingPage', () => {
  it('names its CRM, and says no phone system is connected', () => {
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Call Routing' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Mortgage CRM call routing rules' })).toBeInTheDocument()
    expect(screen.getByText('No phone system is connected')).toBeInTheDocument()
    expect(screen.getByText(/Nothing places, routes or records a real call/)).toBeInTheDocument()
  })

  it('lists the rules in priority order, five to a page', () => {
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    expect(namesShown()).toEqual([
      'BluePeak lending line',
      'BluePeak processing desk',
      'Riverbend underwriting calls',
      'Lakeshore new borrower inquiries',
      'Pinnacle lending queue',
    ])
    expect(screen.getByText('Showing 1 to 5 of 8 rules')).toBeInTheDocument()
  })

  it('shows only the rules of its own CRM', () => {
    const { unmount } = renderWithStore(<CallRoutingPage crm="realtor" />)
    expect(namesShown()).toContain('Keystone buyer inquiries')
    expect(screen.queryByText('BluePeak lending line')).not.toBeInTheDocument()
    unmount()
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    expect(screen.queryByText('Keystone buyer inquiries')).not.toBeInTheDocument()
  })

  it('shows cards that match the rules', () => {
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    expect(card('Routing rules')).toHaveTextContent('8')
    expect(card('Active rules')).toHaveTextContent('7')
    expect(card('Assigned destinations')).toHaveTextContent('6')
    expect(card('Calls routed')).toHaveTextContent('12')
  })

  it('says how each rule routes: conditions, strategy, destination', () => {
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    const row = within(table()).getByText('BluePeak processing desk').closest('tr') as HTMLElement
    expect(within(row).getByText('Caller type is Borrower with an open loan file')).toBeInTheDocument()
    expect(within(row).getByText('Fixed assignee')).toBeInTheDocument()
    expect(within(row).getByText('Grace Kim')).toBeInTheDocument()
  })

  it('shows recent routing activity of the CRM', () => {
    renderWithStore(<CallRoutingPage crm="realtor" />)
    const activity = screen.getByRole('table', { name: 'Recent call routing activity' })
    expect(within(activity).getAllByText('Answered').length).toBeGreaterThan(0)
    expect(within(activity).getAllByText(/\+1-303-555-01\d\d/).length).toBeGreaterThan(0)
  })

  it('searches by rule, condition or destination', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    const box = screen.getByRole('searchbox', { name: 'Search rules' })
    await user.type(box, 'spanish')
    expect(namesShown()).toEqual(['Spanish-language borrowers'])
    await user.clear(box)
    await user.type(box, 'grace kim')
    expect(namesShown()).toEqual(['BluePeak processing desk'])
    await user.clear(box)
    await user.type(box, 'zzzz')
    expect(screen.getByText('No rules match')).toBeInTheDocument()
  })

  it('filters by status, strategy and destination type', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Inactive' }))
    expect(namesShown()).toEqual(['Granite lending queue'])
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await user.click(screen.getByRole('combobox', { name: 'Strategy' }))
    await user.click(await screen.findByRole('option', { name: 'Skill based' }))
    expect(namesShown()).toEqual(['Riverbend underwriting calls', 'Spanish-language borrowers'])
    await user.click(screen.getByRole('combobox', { name: 'Destination type' }))
    await user.click(await screen.findByRole('option', { name: 'People' }))
    expect(screen.getByText('No rules match')).toBeInTheDocument()
  })

  it('sorts by a column', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    await user.click(within(table()).getByRole('button', { name: 'Priority' })) // ascending to descending
    expect(namesShown()[0]).toBe('Mortgage default inbound queue')
  })

  it('goes to the next page', async () => {
    const user = userEvent.setup()
    renderWithStore(<CallRoutingPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(bodyRows()).toHaveLength(3)
  })

  describe('a rule’s details page', () => {
    it('links the rule name to its own page, not to a side panel', async () => {
      const user = userEvent.setup()
      renderWithStore(<CallRoutingPage crm="mortgage" />)
      const link = within(table()).getByRole('link', { name: 'BluePeak lending line' })
      expect(link).toHaveAttribute('href', '/super-admin/mortgage/call-routing/rt_mtg_001')
      await user.click(link)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('opens the details page of the row from the menu, in the CRM of the page', async () => {
      const user = userEvent.setup()
      renderWithStore(<CallRoutingPage crm="realtor" />)
      await user.click(screen.getByRole('button', { name: 'Actions for Keystone buyer inquiries' }))
      await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
      expect(push).toHaveBeenCalledWith('/super-admin/realtor/call-routing/rt_rlt_001')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('creating a rule', () => {
    async function openCreate(crm: 'mortgage' | 'realtor' = 'mortgage') {
      const user = userEvent.setup()
      const view = renderWithStore(<CallRoutingPage crm={crm} />)
      await user.click(screen.getByRole('button', { name: 'New rule' }))
      const dialog = await screen.findByRole('dialog')
      return { user, dialog, ...view }
    }

    async function choose(
      user: ReturnType<typeof userEvent.setup>,
      dialog: HTMLElement,
      label: string,
      option: string,
    ) {
      await user.click(within(dialog).getByRole('combobox', { name: label }))
      await user.click(await screen.findByRole('option', { name: option }))
    }

    it('starts with the next free priority and says which CRM it is for', async () => {
      const { dialog } = await openCreate()
      expect(within(dialog).getByText('New routing rule')).toBeInTheDocument()
      expect(within(dialog).getByText(/added to the Mortgage CRM only/)).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Priority')).toHaveValue('10')
    })

    it('shows what is missing, and creates nothing', async () => {
      const { user, dialog, store } = await openCreate()
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }))
      expect(await within(dialog).findByText('Enter a name of at least 3 characters')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose where the calls go')).toBeInTheDocument()
      expect(selectRoutingRules(store.getState(), 'mortgage')).toHaveLength(8)
    })

    it('offers only the destinations of its own CRM', async () => {
      const { user, dialog } = await openCreate('realtor')
      await user.click(within(dialog).getByRole('combobox', { name: 'Destination' }))
      expect(await screen.findByRole('option', { name: 'Team: Keystone Buyers Team' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: 'Queue: Default realtor queue' })).toBeInTheDocument()
      expect(screen.queryByRole('option', { name: /BluePeak|Lending Team East/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('option', { name: 'Queue: Default mortgage queue' })).not.toBeInTheDocument()
    })

    it('refuses a priority another rule already has', async () => {
      const { user, dialog, store } = await openCreate()
      await user.type(within(dialog).getByLabelText('Rule name'), 'Clashing rule')
      await user.clear(within(dialog).getByLabelText('Priority'))
      await user.type(within(dialog).getByLabelText('Priority'), '1')
      await choose(user, dialog, 'Destination', 'Team: Lending Team East')
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }))
      expect(
        await within(dialog).findByText('Priority 1 is already used by "BluePeak lending line"'),
      ).toBeInTheDocument()
      expect(selectRoutingRules(store.getState(), 'mortgage')).toHaveLength(8)
    })

    it('checks the end time is after the start time', async () => {
      const { user, dialog } = await openCreate()
      await user.type(within(dialog).getByLabelText('Rule name'), 'Odd hours')
      await choose(user, dialog, 'Destination', 'Team: Lending Team East')
      await user.clear(within(dialog).getByLabelText('From'))
      await user.type(within(dialog).getByLabelText('From'), '18:00')
      await user.clear(within(dialog).getByLabelText('To'))
      await user.type(within(dialog).getByLabelText('To'), '09:00')
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }))
      expect(await within(dialog).findByText('The end time must be after the start time')).toBeInTheDocument()
    })

    it('adds and removes conditions, up to three', async () => {
      const { user, dialog } = await openCreate()
      const add = within(dialog).getByRole('button', { name: 'Add condition' })
      await user.click(add)
      await user.click(add)
      await user.click(add)
      expect(within(dialog).getAllByLabelText('Value')).toHaveLength(3)
      expect(add).toBeDisabled()
      await user.click(within(dialog).getByRole('button', { name: 'Remove condition 2' }))
      expect(within(dialog).getAllByLabelText('Value')).toHaveLength(2)
      expect(add).toBeEnabled()
    })

    it('needs a value for a condition that was added', async () => {
      const { user, dialog } = await openCreate()
      await user.type(within(dialog).getByLabelText('Rule name'), 'With condition')
      await choose(user, dialog, 'Destination', 'Team: Lending Team East')
      await user.click(within(dialog).getByRole('button', { name: 'Add condition' }))
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }))
      expect(await within(dialog).findByText('Enter a value')).toBeInTheDocument()
    })

    it('creates the rule in its CRM only, and updates the cards', async () => {
      const { user, dialog, store } = await openCreate()
      await user.type(within(dialog).getByLabelText('Rule name'), 'Brand new rule')
      await choose(user, dialog, 'Destination', 'Team: Lending Team East')
      await user.click(within(dialog).getByRole('button', { name: 'Add condition' }))
      await user.type(within(dialog).getByLabelText('Value'), 'Refinance')
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const mortgage = selectRoutingRules(store.getState(), 'mortgage')
      expect(mortgage).toHaveLength(9)
      expect(mortgage[8]).toMatchObject({
        id: 'rt_mtg_009',
        crm: 'mortgage',
        name: 'Brand new rule',
        priority: 10,
        strategy: 'ROUND_ROBIN',
        destination: { kind: 'TEAM', id: 'team_002', label: 'Lending Team East' },
        conditions: [{ field: 'CALLER_TYPE', operator: 'IS', value: 'Refinance' }],
        status: 'ACTIVE',
        updatedByUserId: 'user_001',
      })
      expect(selectRoutingRules(store.getState(), 'realtor')).toHaveLength(realtorRoutingRules.length)
      expect(card('Routing rules')).toHaveTextContent('9')
    })

    it('needs a fixed assignee rule to go to a person', async () => {
      const { user, dialog } = await openCreate()
      await user.type(within(dialog).getByLabelText('Rule name'), 'Fixed rule')
      await choose(
        user,
        dialog,
        'Routing strategy',
        'Fixed assignee: The call always goes to one named person.',
      )
      await choose(user, dialog, 'Destination', 'Team: Lending Team East')
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }))
      expect(
        await within(dialog).findByText('A fixed assignee rule sends calls to one person'),
      ).toBeInTheDocument()
    })
  })

  describe('changing a rule', () => {
    const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement

    it('edits a rule, keeping its own priority', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<CallRoutingPage crm="mortgage" />)
      await user.click(
        within(rowOf('BluePeak lending line')).getByRole('button', {
          name: 'Actions for BluePeak lending line',
        }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Edit rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Rule name'))
      await user.type(within(dialog).getByLabelText('Rule name'), 'BluePeak main line')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectRoutingRules(store.getState(), 'mortgage')[0]).toMatchObject({
        name: 'BluePeak main line',
        priority: 1,
      })
      expect(namesShown()[0]).toBe('BluePeak main line')
    })

    it('does not let an edit take another rule’s priority', async () => {
      const user = userEvent.setup()
      renderWithStore(<CallRoutingPage crm="mortgage" />)
      await user.click(
        within(rowOf('BluePeak lending line')).getByRole('button', {
          name: 'Actions for BluePeak lending line',
        }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Edit rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Priority'))
      await user.type(within(dialog).getByLabelText('Priority'), '2')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(await within(dialog).findByText(/Priority 2 is already used by/)).toBeInTheDocument()
    })

    it('asks before deactivating, and deactivates after it is confirmed', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<CallRoutingPage crm="mortgage" />)
      await user.click(
        within(rowOf('BluePeak lending line')).getByRole('button', {
          name: 'Actions for BluePeak lending line',
        }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Deactivate rule' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(selectRoutingRules(store.getState(), 'mortgage')[0].status).toBe('ACTIVE')
      await user.click(within(confirm).getByRole('button', { name: 'Deactivate rule' }))
      await waitFor(() => expect(selectRoutingRules(store.getState(), 'mortgage')[0].status).toBe('INACTIVE'))
      expect(card('Active rules')).toHaveTextContent('6')
    })

    it('does nothing when the deactivation is cancelled', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<CallRoutingPage crm="mortgage" />)
      await user.click(
        within(rowOf('BluePeak lending line')).getByRole('button', {
          name: 'Actions for BluePeak lending line',
        }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Deactivate rule' }))
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
      expect(selectRoutingRules(store.getState(), 'mortgage')[0].status).toBe('ACTIVE')
    })

    it('activates an inactive rule straight away', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<CallRoutingPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'Next page' }))
      await user.click(
        within(rowOf('Granite lending queue')).getByRole('button', {
          name: 'Actions for Granite lending queue',
        }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Activate rule' }))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(
        selectRoutingRules(store.getState(), 'mortgage').find((r) => r.name === 'Granite lending queue')
          ?.status,
      ).toBe('ACTIVE')
    })

    it('does not touch the other CRM’s rules', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<CallRoutingPage crm="mortgage" />)
      const before = JSON.stringify(selectRoutingRules(store.getState(), 'realtor'))
      await user.click(
        within(rowOf('BluePeak lending line')).getByRole('button', {
          name: 'Actions for BluePeak lending line',
        }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Deactivate rule' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate rule' }),
      )
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(JSON.stringify(selectRoutingRules(store.getState(), 'realtor'))).toBe(before)
      expect(mortgageRoutingRules[0].status).toBe('ACTIVE')
    })
  })
})
