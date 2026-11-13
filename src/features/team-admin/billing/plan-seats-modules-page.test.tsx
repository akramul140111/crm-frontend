import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlanSeatsModulesPage } from '@/features/team-admin/billing/plan-seats-modules-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { selectBillingState } from '@/redux/team-admin/billing-slice'
import { selectPeople } from '@/redux/team-admin/people-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

const searchHolder = vi.hoisted(() => ({ current: '' }))

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(searchHolder.current),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  searchHolder.current = ''
})

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage') => {
  pathHolder.current = `/team-admin/${crm}/plan-seats-modules`
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const seatsOf = (store: ReturnType<typeof renderWithStore>['store'], tenantId: string, license: string) =>
  selectPeople(store.getState()).seats.find((p) => p.tenantId === tenantId && p.licenseType === license)!
    .purchased

describe('Plan, Seats & Modules', () => {
  it('shows the plan, the seats in use and the modules that are on', () => {
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan, Seats & Modules' })).toBeInTheDocument()
    expect(card('Plan')).toHaveTextContent('Platinum')
    expect(card('Seats in use')).toHaveTextContent('7 of 16')
    expect(card('Requests waiting')).toHaveTextContent('0')
    expect(screen.getByText(/15 included, up to 30 users/)).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own plan and seats', () => {
    as('user_020', 'realtor')
    renderWithStore(<PlanSeatsModulesPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Plan')).toHaveTextContent('Summit Gold Plus')
    expect(card('Seats in use')).toHaveTextContent('4 of 10')
  })

  it('compares the plans offered, leaving out other partners’ packages', () => {
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    const table = screen.getByRole('table', { name: 'Plans' })
    for (const name of ['Bronze', 'Gold', 'Platinum', 'Enterprise'])
      expect(within(table).getByText(name)).toBeInTheDocument()
    expect(within(table).queryByText(/custom package|Summit|HarborView/)).not.toBeInTheDocument()
    expect(within(table).getByText('Current plan')).toBeInTheDocument()
  })

  it('offers a partner its own package', () => {
    as('user_020', 'realtor')
    renderWithStore(<PlanSeatsModulesPage />)
    expect(
      within(screen.getByRole('table', { name: 'Plans' })).getByText('Summit Gold Plus'),
    ).toBeInTheDocument()
  })

  it('says why a plan does not fit and sends nothing', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('button', { name: 'Request Gold' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request the Gold plan' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('It allows 15 users and a CRM has 16 seats')
    expect(within(dialog).getByRole('button', { name: 'Send request' })).toBeDisabled()
    expect(selectBillingState(store.getState()).changes).toEqual([])
  })

  it('requests a plan, shows it as requested, and writes it in the audit log', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('button', { name: 'Request Enterprise' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request the Enterprise plan' })
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'More seats for spring')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    const [change] = selectBillingState(store.getState()).changes
    expect(change).toMatchObject({
      kind: 'PLAN',
      targetId: 'plan_enterprise',
      note: 'More seats for spring',
      status: 'PENDING',
    })
    expect(card('Requests waiting')).toHaveTextContent('1')
    expect(within(screen.getByRole('table', { name: 'Plans' })).getByText('Requested')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request Enterprise' })).not.toBeInTheDocument()
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'BILLING_CHANGE_REQUESTED',
      category: 'FINANCIAL',
      entityId: 'plan_enterprise',
    })
  })

  it('withdraws a request from the requests tab', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('button', { name: 'Request Enterprise' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send request' }))
    await user.click(screen.getByRole('tab', { name: /Requests/ }))
    const table = screen.getByRole('table', { name: 'Plan and module requests' })
    expect(within(table).getByText('Plan change')).toBeInTheDocument()
    expect(within(table).getByText('Enterprise')).toBeInTheDocument()
    await user.click(within(table).getByRole('button', { name: /^Withdraw request/ }))
    expect(selectBillingState(store.getState()).changes[0].status).toBe('CANCELLED')
    expect(within(table).getByText('Withdrawn')).toBeInTheDocument()
    expect(card('Requests waiting')).toHaveTextContent('0')
  })

  it('shows the seats of each CRM, and both for an organization that has both', async () => {
    const user = userEvent.setup()
    as('user_040')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    expect(screen.getByText('Mortgage CRM', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    expect(screen.getByText('Realtor CRM', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Request seats' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Change seats' })).not.toBeInTheDocument()
  })

  it('requests only the extra seats: 2 more on top of 16, and the seats stay as they are', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    await user.click(screen.getByRole('button', { name: 'Request seats' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request Mortgage CRM seats' })
    expect(within(dialog).getByText(/You have 16 seats and 7 are in use/)).toBeInTheDocument()
    expect(within(dialog).getByText('Up to 14 more seats fit the Platinum plan.')).toBeInTheDocument()
    const input = within(dialog).getByLabelText('Extra seats')
    await user.clear(input)
    await user.type(input, '2')
    expect(
      within(dialog).getByText(/16 seats now, 18 once it is confirmed\. The 2 seats add \$78\.00 a month/),
    ).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'Two new processors')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    // the request holds the 2 extra seats, not 18, and nothing is bought
    const [change] = selectBillingState(store.getState()).changes
    expect(change).toMatchObject({
      kind: 'SEATS',
      targetId: 'MORTGAGE',
      quantity: 2,
      note: 'Two new processors',
      status: 'PENDING',
    })
    expect(seatsOf(store, 'tenant_001', 'MORTGAGE')).toBe(16)
    expect(card('Seats in use')).toHaveTextContent('7 of 16')
    expect(card('Requests waiting')).toHaveTextContent('1')
    expect(screen.getByText('2 extra seats requested')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request seats' })).not.toBeInTheDocument()
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'BILLING_CHANGE_REQUESTED',
      category: 'FINANCIAL',
      entityType: 'SEAT_ALLOCATION',
      entityId: 'MORTGAGE',
      changes: [{ field: 'request', newValue: 'Extra seats: Mortgage CRM +2' }],
    })
    expect(selectReportsState(store.getState()).audit.some((a) => a.action === 'SEATS_CHANGED')).toBe(false)
  })

  it('asks for one seat by default, and says "seat" in the singular', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    await user.click(screen.getByRole('button', { name: 'Request seats' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Extra seats')).toHaveValue('1')
    expect(
      within(dialog).getByText(/16 seats now, 17 once it is confirmed\. The seat adds \$39\.00/),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    expect(selectBillingState(store.getState()).changes[0].quantity).toBe(1)
    expect(screen.getByText('1 extra seat requested')).toBeInTheDocument()
  })

  it('refuses zero, a fraction, text, and more seats than the plan allows users', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    await user.click(screen.getByRole('button', { name: 'Request seats' }))
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByLabelText('Extra seats')
    const send = () => user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    await user.clear(input)
    await user.type(input, '0')
    await send()
    expect(within(dialog).getByText('Ask for at least 1 extra seat.')).toBeInTheDocument()
    await user.clear(input)
    await user.type(input, '1.5')
    await send()
    expect(within(dialog).getByText('Enter a whole number of extra seats.')).toBeInTheDocument()
    await user.clear(input)
    await user.type(input, 'abc')
    await send()
    expect(within(dialog).getByText('Enter a whole number of extra seats.')).toBeInTheDocument()
    await user.clear(input)
    await send()
    expect(within(dialog).getByText('Enter a whole number of extra seats.')).toBeInTheDocument()
    // 16 seats and 30 users allowed: 15 more is one too many
    await user.clear(input)
    await user.type(input, '15')
    await send()
    expect(within(dialog).getByText(/at most 14 more seats/)).toBeInTheDocument()
    expect(selectBillingState(store.getState()).changes).toEqual([])
    await user.clear(input)
    await user.type(input, '14')
    await send()
    expect(selectBillingState(store.getState()).changes[0].quantity).toBe(14)
  })

  it('withdraws a seats request, and then seats can be requested again', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    await user.click(screen.getByRole('button', { name: 'Request seats' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send request' }))
    await user.click(screen.getByRole('button', { name: 'Withdraw the seats request for Mortgage CRM' }))
    expect(selectBillingState(store.getState()).changes[0].status).toBe('CANCELLED')
    expect(card('Requests waiting')).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Request seats' })).toBeInTheDocument()
  })

  it('shows a seats request in the Requests list in words', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    await user.click(screen.getByRole('button', { name: 'Request seats' }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Extra seats'))
    await user.type(within(dialog).getByLabelText('Extra seats'), '2')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    await user.click(screen.getByRole('tab', { name: /^Requests/ }))
    const table = screen.getByRole('table', { name: 'Plan and module requests' })
    expect(within(table).getByText('Extra seats')).toBeInTheDocument()
    expect(within(table).getByText('Mortgage CRM: 2 extra seats')).toBeInTheDocument()
  })

  it('asks seats for each CRM on its own', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    await user.click(screen.getAllByRole('button', { name: 'Request seats' })[1])
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send request' }))
    expect(selectBillingState(store.getState()).changes.map((c) => c.targetId)).toEqual(['REALTOR'])
    expect(screen.getAllByRole('button', { name: 'Request seats' })).toHaveLength(1)
  })
})

describe('the details of a plan', () => {
  const plans = () => screen.getByRole('table', { name: 'Plans' })

  it('has a View details button on the current plan and on every plan in the list', () => {
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    expect(within(plans()).getByRole('columnheader', { name: 'Details' })).toBeInTheDocument()
    for (const name of ['Bronze', 'Gold', 'Platinum', 'Enterprise'])
      expect(within(plans()).getByRole('button', { name: `View details of ${name}` })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'View details of Platinum' })).toHaveLength(2)
  })

  it('shows the price, seats, credit, limits and every module of the plan', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(within(plans()).getByRole('button', { name: 'View details of Enterprise' }))
    const dialog = await screen.findByRole('dialog', { name: /Enterprise/ })
    expect(within(dialog).getByText('Price')).toBeInTheDocument()
    expect(within(dialog).getByText('Seats and limits')).toBeInTheDocument()
    expect(within(dialog).getByText('Credit every period')).toBeInTheDocument()
    expect(within(dialog).getByText('SMS credits')).toBeInTheDocument()
    expect(within(dialog).getByText('Modules included (10)')).toBeInTheDocument()
    const modules = within(dialog).getByRole('list', { name: 'Modules this plan includes' })
    expect(within(modules).getAllByRole('listitem')).toHaveLength(10)
    expect(within(modules).getByText('Outbound Dialing')).toBeInTheDocument()
    expect(within(dialog).getByText('Does it fit this organization?')).toBeInTheDocument()
  })

  it('links each module of the plan to the module’s own page', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(within(plans()).getByRole('button', { name: 'View details of Gold' }))
    const dialog = await screen.findByRole('dialog', { name: /Gold/ })
    expect(within(dialog).getByRole('link', { name: 'See details of E-Signature' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/plan-seats-modules/modules/module_esignature',
    )
  })

  it('says it is the plan in force, with nothing to request, for the current plan', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getAllByRole('button', { name: 'View details of Platinum' })[0])
    const dialog = await screen.findByRole('dialog', { name: /Platinum/ })
    expect(within(dialog).getAllByText('Current plan').length).toBeGreaterThan(0)
    expect(within(dialog).getByText('This is the plan in force.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Request/ })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('says why a plan does not fit, and still lets it be read', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(within(plans()).getByRole('button', { name: 'View details of Gold' }))
    const dialog = await screen.findByRole('dialog', { name: /Gold/ })
    expect(within(dialog).getByText(/It allows 15 users and a CRM has 16 seats/)).toBeInTheDocument()
  })

  it('requests the plan from its details, after reading them, and withdraws it from there', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(within(plans()).getByRole('button', { name: 'View details of Enterprise' }))
    const details = await screen.findByRole('dialog', { name: /Enterprise/ })
    await user.click(within(details).getByRole('button', { name: 'Request this plan' }))
    const ask = await screen.findByRole('dialog', { name: 'Request the Enterprise plan' })
    expect(selectBillingState(store.getState()).changes).toEqual([])
    await user.click(within(ask).getByRole('button', { name: 'Send request' }))
    expect(selectBillingState(store.getState()).changes[0]).toMatchObject({
      kind: 'PLAN',
      targetId: 'plan_enterprise',
    })
    // read again: it is marked as requested and can be withdrawn from here
    await user.click(within(plans()).getByRole('button', { name: 'View details of Enterprise' }))
    const again = await screen.findByRole('dialog', { name: /Enterprise/ })
    expect(within(again).getAllByText('Requested').length).toBeGreaterThan(0)
    await user.click(within(again).getByRole('button', { name: 'Withdraw request' }))
    expect(selectBillingState(store.getState()).changes[0].status).toBe('CANCELLED')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('cannot send a plan that does not fit from its details', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await user.click(within(plans()).getByRole('button', { name: 'View details of Gold' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: /Gold/ })).getByRole('button', {
        name: 'Request this plan',
      }),
    )
    const ask = await screen.findByRole('dialog', { name: 'Request the Gold plan' })
    expect(within(ask).getByRole('button', { name: 'Send request' })).toBeDisabled()
    expect(selectBillingState(store.getState()).changes).toEqual([])
  })

  it('offers no request in the details of a person who may only read', async () => {
    const user = userEvent.setup()
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(within(plans()).getByRole('button', { name: 'View details of Enterprise' }))
    const dialog = await screen.findByRole('dialog', { name: /Enterprise/ })
    expect(within(dialog).queryByRole('button', { name: /Request/ })).not.toBeInTheDocument()
  })

  it('shows a Realtor organization its partner’s package in the same way', async () => {
    const user = userEvent.setup()
    as('user_020', 'realtor')
    renderWithStore(<PlanSeatsModulesPage />)
    await user.click(screen.getAllByRole('button', { name: 'View details of Summit Gold Plus' })[0])
    const dialog = await screen.findByRole('dialog', { name: /Summit Gold Plus/ })
    expect(within(dialog).getAllByText('Partner package').length).toBeGreaterThan(0)
    expect(within(dialog).getByText('Modules included (5)')).toBeInTheDocument()
  })
})

describe('the modules in three lists', () => {
  const openModules = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('tab', { name: 'Modules' }))
  const list = (name: RegExp) => screen.getByRole('tab', { name })

  it('has In the plan, Requested and Request, each with its count', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    const tabs = within(screen.getByRole('tablist', { name: 'Module lists' })).getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0]).toHaveTextContent(/^In the plan\s*11$/)
    expect(tabs[1]).toHaveTextContent(/^Requested\s*0$/)
    expect(tabs[2]).toHaveTextContent(/^Request\s*5$/)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('lists what the organization has, with a See details link for every module', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    const table = screen.getByRole('table', { name: 'Modules in the plan' })
    expect(within(table).getByRole('columnheader', { name: 'See details' })).toBeInTheDocument()
    expect(within(table).getAllByRole('row')).toHaveLength(12)
    expect(within(table).getByText('Mortgage CRM')).toBeInTheDocument()
    expect(within(table).queryByText('Realtor CRM')).not.toBeInTheDocument()
    expect(within(table).queryByText('Marketing & Social Media')).not.toBeInTheDocument()
    expect(within(table).getAllByRole('link', { name: /^See details of / })).toHaveLength(11)
    expect(within(table).getByRole('link', { name: 'See details of E-Signature' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/plan-seats-modules/modules/module_esignature',
    )
  })

  it('lists the modules that can be requested, each with See details and a Request button', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    await user.click(list(/^Request\s*5$/))
    const table = screen.getByRole('table', { name: 'Modules to request' })
    expect(within(table).getAllByRole('row')).toHaveLength(6)
    for (const name of [
      'Marketing & Social Media',
      'Live Transfer',
      'Outbound Dialing',
      'Vendor & Service Marketplace',
    ]) {
      expect(within(table).getByRole('link', { name: `See details of ${name}` })).toBeInTheDocument()
      expect(within(table).getByRole('button', { name: `Request ${name}` })).toBeInTheDocument()
    }
    expect(within(table).queryByText('E-Signature')).not.toBeInTheDocument()
  })

  it('asks for a module, which then shows as requested in both lists', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    await user.click(list(/^Request\s*5$/))
    await user.click(screen.getByRole('button', { name: 'Request Marketing & Social Media' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Request Marketing & Social Media' })).getByRole(
        'button',
        { name: 'Send request' },
      ),
    )
    expect(selectBillingState(store.getState()).changes[0]).toMatchObject({
      kind: 'ADDON_ADD',
      targetId: 'module_marketing_tools',
    })
    // still on the Request list, marked as requested, with no second button
    const request = screen.getByRole('table', { name: 'Modules to request' })
    expect(within(request).getByText('Requested')).toBeInTheDocument()
    expect(
      within(request).queryByRole('button', { name: 'Request Marketing & Social Media' }),
    ).not.toBeInTheDocument()
    // and listed on the Requested list, with who asked, and a way to withdraw
    await user.click(list(/^Requested\s*1$/))
    const requested = screen.getByRole('table', { name: 'Requested modules' })
    expect(within(requested).getByText('Marketing & Social Media')).toBeInTheDocument()
    expect(
      within(requested).getByRole('link', { name: 'See details of Marketing & Social Media' }),
    ).toBeInTheDocument()
    expect(within(requested).getByText(/by Emily Carter/)).toBeInTheDocument()
    await user.click(
      within(requested).getByRole('button', { name: 'Withdraw request for Marketing & Social Media' }),
    )
    expect(selectBillingState(store.getState()).changes[0].status).toBe('CANCELLED')
    expect(screen.getByText('No module is waiting for the platform.')).toBeInTheDocument()
  })

  it('asks to remove an add-on, and keeps it in the plan until it is confirmed', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    await user.click(
      screen.getByRole('button', { name: 'Request removal of Customer Screen Sharing / Control' }),
    )
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send request' }))
    expect(selectBillingState(store.getState()).changes.map((c) => c.kind)).toEqual(['ADDON_REMOVE'])
    expect(screen.getByText('Removal requested')).toBeInTheDocument()
    expect(list(/^In the plan\s*11$/)).toBeInTheDocument()
    await user.click(list(/^Requested\s*1$/))
    const requested = screen.getByRole('table', { name: 'Requested modules' })
    expect(within(requested).getByText('Customer Screen Sharing / Control')).toBeInTheDocument()
    expect(within(requested).getByText('Removal requested')).toBeInTheDocument()
  })

  it('filters by kind, and by status in the plan list only', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    await user.click(screen.getByRole('combobox', { name: 'Kind' }))
    await user.click(await screen.findByRole('option', { name: 'Core' }))
    const table = screen.getByRole('table', { name: 'Modules in the plan' })
    expect(within(table).getAllByRole('row')).toHaveLength(5)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Trial' }))
    expect(screen.getByText('No module in the plan matches.')).toBeInTheDocument()
    await user.click(list(/^Request\s*5$/))
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument()
  })

  it('gives a core module no button, only See details', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    const row = screen.getByRole('row', { name: /Mortgage CRM/ })
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'See details of Mortgage CRM' })).toBeInTheDocument()
  })

  it('opens on the list named in the address', () => {
    searchHolder.current = 'tab=modules&group=request'
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    expect(screen.getByRole('tab', { name: 'Modules' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('table', { name: 'Modules to request' })).toBeInTheDocument()
  })

  it('ignores a tab or list it does not know', () => {
    searchHolder.current = 'tab=nope&group=nope'
    as('user_010')
    renderWithStore(<PlanSeatsModulesPage />)
    expect(screen.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the Realtor CRM its own three lists', async () => {
    const user = userEvent.setup()
    as('user_020', 'realtor')
    renderWithStore(<PlanSeatsModulesPage />)
    await openModules(user)
    const tabs = within(screen.getByRole('tablist', { name: 'Module lists' })).getAllByRole('tab')
    expect(tabs[0]).toHaveTextContent(/^In the plan\s*9$/)
    expect(tabs[2]).toHaveTextContent(/^Request\s*6$/)
    const table = screen.getByRole('table', { name: 'Modules in the plan' })
    expect(within(table).getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(table).queryByText('Mortgage CRM')).not.toBeInTheDocument()
  })
})

describe('permissions', () => {
  it('hides requests and seat requests from a person without the permissions', async () => {
    const user = userEvent.setup()
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<PlanSeatsModulesPage />)
    expect(screen.queryByRole('button', { name: /^Request / })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Seats' }))
    expect(screen.queryByRole('button', { name: 'Request seats' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Modules' }))
    await user.click(screen.getByRole('tab', { name: /^Request\s*5$/ }))
    expect(screen.queryByRole('button', { name: /^Request / })).not.toBeInTheDocument()
    // reading about a module is still possible
    expect(screen.getAllByRole('link', { name: /^See details of / }).length).toBeGreaterThan(0)
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<PlanSeatsModulesPage />)
    expect(screen.queryByRole('heading', { name: 'Plan, Seats & Modules' })).not.toBeInTheDocument()
  })
})
