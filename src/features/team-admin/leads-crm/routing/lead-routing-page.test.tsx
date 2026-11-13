import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeadRoutingPage } from '@/features/team-admin/leads-crm/routing/lead-routing-page'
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
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const ruleCards = () =>
  Array.from(document.querySelectorAll('ol[aria-label="Routing rules in order"] > li')) as HTMLElement[]
const titles = () => ruleCards().map((li) => li.querySelector('h3')?.textContent)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('LeadRoutingPage for a Mortgage Team Admin', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the headline numbers', () => {
    renderWithStore(<LeadRoutingPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Lead Routing' })).toBeInTheDocument()
    expect(card('Active rules')).toHaveTextContent('4')
    expect(card('Leads routed by rules')).toHaveTextContent('16')
    expect(card('Waiting for an owner')).toHaveTextContent('0')
    expect(card('Avg first response')).not.toHaveTextContent('No data')
  })

  it('lists the rules in the order they are tried, numbered', () => {
    renderWithStore(<LeadRoutingPage />)
    expect(titles()).toEqual([
      'Speed-to-lead: API leads call within 5 min',
      'Partner leads to fixed LO',
      'Mortgage round robin - Lending Team East',
      'Overflow to Branch Manager when LO at capacity',
    ])
    expect(ruleCards().map((li) => li.querySelector('[aria-hidden]')?.textContent)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ])
  })

  it('says each rule’s method, what it applies to, when, and who is on it', () => {
    renderWithStore(<LeadRoutingPage />)
    const speed = ruleCards()[0]
    expect(speed).toHaveTextContent('Speed to lead')
    expect(speed).toHaveTextContent('Lending Team East')
    expect(speed).toHaveTextContent('Call within 5 min')
    expect(within(speed).getByRole('list', { name: /People on/ })).toHaveTextContent('Sofia Martinez')
    expect(ruleCards()[1]).toHaveTextContent('No one is set to receive leads.')
    expect(ruleCards()[1]).toHaveTextContent('Whole organization')
  })

  it('shows how each rule has performed', () => {
    renderWithStore(<LeadRoutingPage />)
    const speed = ruleCards()[0]
    expect(speed).toHaveTextContent('Leads routed')
    expect(speed).toHaveTextContent('7')
    expect(speed).toHaveTextContent('Converted')
    expect(speed).toHaveTextContent('Avg first response')
  })

  it('explains the four routing methods and how many active rules use each', () => {
    renderWithStore(<LeadRoutingPage />)
    const methods = screen.getByText('Routing methods').closest('[data-slot="card"]') as HTMLElement
    expect(within(methods).getAllByRole('listitem')).toHaveLength(4)
    expect(methods).toHaveTextContent('Round robin')
    expect(methods).toHaveTextContent('Performance based')
    // No rule here is performance based.
    expect(
      within(within(methods).getByText('Performance based').closest('li') as HTMLElement).getByText(
        '0 active',
      ),
    ).toBeInTheDocument()
  })

  it('links each rule to its own page, from the name and from Details', () => {
    renderWithStore(<LeadRoutingPage />)
    const first = ruleCards()[0]
    expect(
      within(first).getByRole('link', { name: 'Speed-to-lead: API leads call within 5 min' }),
    ).toHaveAttribute('href', '/team-admin/mortgage/lead-routing/routing_rule_002')
    expect(
      within(first).getByRole('link', { name: 'Open details of Speed-to-lead: API leads call within 5 min' }),
    ).toHaveAttribute('href', '/team-admin/mortgage/lead-routing/routing_rule_002')
    expect(ruleCards().every((li) => within(li).getAllByRole('link').length === 2)).toBe(true)
  })

  it('moves a rule up and down, and disables the ends', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<LeadRoutingPage />)
    expect(screen.getByRole('button', { name: /Move Speed-to-lead.* up/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Move Overflow.* down/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Move Mortgage round robin - Lending Team East up' }))
    expect(titles()[1]).toBe('Mortgage round robin - Lending Team East')
    expect(store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_001')?.priority).toBe(2)
    await user.click(
      screen.getByRole('button', { name: 'Move Mortgage round robin - Lending Team East down' }),
    )
    expect(titles()[2]).toBe('Mortgage round robin - Lending Team East')
  })

  it('turns a rule off and on, and says it is off', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<LeadRoutingPage />)
    await user.click(screen.getByRole('switch', { name: 'Partner leads to fixed LO is on' }))
    expect(store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_004')?.isActive).toBe(
      false,
    )
    expect(card('Active rules')).toHaveTextContent('3')
    expect(ruleCards()[1]).toHaveTextContent('Off')
    await user.click(screen.getByRole('switch', { name: 'Partner leads to fixed LO is on' }))
    expect(card('Active rules')).toHaveTextContent('4')
  })
})

describe('adding and editing a rule', () => {
  beforeEach(() => signIn('user_010'))

  async function openAdd() {
    const user = userEvent.setup()
    const view = renderWithStore(<LeadRoutingPage />)
    await user.click(screen.getByRole('button', { name: 'Add rule' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a routing rule' })
    return { user, dialog, ...view }
  }

  it('asks for a name and at least one person', async () => {
    const { user, dialog } = await openAdd()
    await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose at least one person')).toBeInTheDocument()
  })

  it('does not accept a name another rule has', async () => {
    const { user, dialog } = await openAdd()
    await user.type(within(dialog).getByLabelText('Rule name'), 'partner leads to fixed lo')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Sofia Martinez' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
    expect(await within(dialog).findByText('Another rule already has this name')).toBeInTheDocument()
  })

  it('asks for the minutes of a speed-to-lead rule and checks them', async () => {
    const { user, dialog } = await openAdd()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Method' }), 'Speed to lead')
    const minutes = within(dialog).getByLabelText('Call within (minutes)')
    expect(minutes).toHaveValue('5')
    await user.clear(minutes)
    await user.type(minutes, 'soon')
    await user.type(within(dialog).getByLabelText('Rule name'), 'Fast calls')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Sofia Martinez' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
    expect(await within(dialog).findByText('Enter a whole number of minutes')).toBeInTheDocument()
  })

  it('adds a rule last in the order, on and with its setting', async () => {
    const { user, dialog, store } = await openAdd()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Method' }), 'Overflow')
    expect(within(dialog).queryByLabelText('Call within (minutes)')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Rule name'), 'Spill to Grace')
    const cap = within(dialog).getByLabelText('Overflow above (open leads each)')
    await user.clear(cap)
    await user.type(cap, '25')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Grace Kim' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const added = store.getState().teamAdminLeads.rules.find((r) => r.name === 'Spill to Grace')
    expect(added).toMatchObject({
      tenantId: 'tenant_001',
      method: 'OVERFLOW',
      memberUserIds: ['user_014'],
      priority: 5,
      isActive: true,
      conditions: { maxOpenLeadsPerUser: 25 },
    })
    expect(titles().at(-1)).toBe('Spill to Grace')
    expect(card('Active rules')).toHaveTextContent('5')
  })

  it('edits a rule: its name, method and people, replacing the old setting', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<LeadRoutingPage />)
    const speed = ruleCards()[0]
    await user.click(within(speed).getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit routing rule' })
    expect(within(dialog).getByLabelText('Call within (minutes)')).toHaveValue('5')
    const name = within(dialog).getByLabelText('Rule name')
    await user.clear(name)
    await user.type(name, 'Fast calls')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Method' }), 'Round robin')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const rule = store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_002')
    expect(rule).toMatchObject({ name: 'Fast calls', method: 'ROUND_ROBIN' })
    expect(rule?.conditions).not.toHaveProperty('callWithinMinutes')
    // The source categories of the original condition are kept.
    expect(rule?.conditions).toHaveProperty('sourceCategories')
  })
})

describe('LeadRoutingPage for a Realtor Team Admin', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/lead-routing'
    signIn('user_020')
  })

  it('shows the Realtor rules and none of another organization’s', () => {
    renderWithStore(<LeadRoutingPage />)
    expect(titles()).toEqual([
      'Partner leads to fixed agent',
      'Buyer leads performance-based',
      'Seller leads to listing team',
    ])
    expect(card('Leads routed by rules')).toHaveTextContent('14')
    expect(screen.queryByText('Partner leads to fixed LO')).not.toBeInTheDocument()
  })

  it('shows a rule for the Mortgage CRM of an organization that has both only in its own CRM', () => {
    pathHolder.current = '/team-admin/mortgage/lead-routing'
    signIn('user_040')
    renderWithStore(<LeadRoutingPage />)
    // Lakeshore has one round-robin rule that applies to the whole organization.
    expect(ruleCards()).toHaveLength(1)
    expect(ruleCards()[0]).toHaveTextContent('Whole organization')
  })
})

describe('permissions and loading', () => {
  it('offers no add, edit, reorder or switch to a role without the permissions', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<LeadRoutingPage />)
    expect(screen.queryByRole('button', { name: 'Add rule' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Move .* up/ })).not.toBeInTheDocument()
    expect(titles()).toHaveLength(4)
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<LeadRoutingPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Lead Routing' })).not.toBeInTheDocument()
  })
})
