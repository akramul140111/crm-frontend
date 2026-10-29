import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PlansPage } from '@/features/super-admin/commercial/plans/plans-page'
import { summarizePlans } from '@/features/super-admin/commercial/plans/plans'
import { cardValue, renderWithStore } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { selectPlans } from '@/redux/commercial/commercial-slice'

const data = (crm: 'mortgage' | 'realtor') => initialCrmCommercialData(crm)

const planCards = () =>
  screen.getAllByRole('listitem').filter((li) => li.querySelector('[data-slot="plan-card"]'))
const cardOf = (name: string) =>
  screen.getByRole('button', { name }).closest('[data-slot="plan-card"]') as HTMLElement

async function actions(user: ReturnType<typeof userEvent.setup>, plan: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${plan}` }))
}

describe('PlansPage', () => {
  it('names the page and the CRM', () => {
    renderWithStore(<PlansPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Plans' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it('shows cards that match the plans and subscriptions', () => {
    renderWithStore(<PlansPage crm="mortgage" />)
    const d = data('mortgage')
    const s = summarizePlans(d.plans, d.subscriptions)
    expect(cardValue('Total plans')).toBe(String(s.total))
    expect(cardValue('Active plans')).toBe(String(s.active))
    expect(cardValue('Inactive plans')).toBe(String(s.inactive))
    expect(cardValue('Paid subscriptions')).toBe(String(s.paidSubscriptions))
    expect(cardValue('Trial subscriptions')).toBe(String(s.trialSubscriptions))
    expect(cardValue('Plans with subscribers')).toBe(String(s.plansWithSubscribers))
  })

  it('keeps each CRM’s plans and subscribers apart', () => {
    const { unmount } = renderWithStore(<PlansPage crm="mortgage" />)
    expect(cardOf('Platinum')).toHaveTextContent('mortgage_plan_platinum')
    expect(cardOf('Platinum')).toHaveTextContent('1 subscriber')
    unmount()
    renderWithStore(<PlansPage crm="realtor" />)
    expect(cardOf('Platinum')).toHaveTextContent('realtor_plan_platinum')
    expect(cardOf('Platinum')).toHaveTextContent('0 subscribers')
    expect(cardValue('Trial subscriptions')).toBe('1')
  })

  it('shows a plan’s price, interval, features, limits, subscribers and trial', () => {
    renderWithStore(<PlansPage crm="mortgage" />)
    const gold = cardOf('Gold')
    expect(gold).toHaveTextContent('$349.00')
    expect(gold).toHaveTextContent('$3,490.00 billed yearly')
    expect(gold).toHaveTextContent('Mortgage CRM')
    expect(gold).toHaveTextContent(/more/)
    expect(gold).toHaveTextContent(/users ·/)
    expect(gold).toHaveTextContent('14-day trial')
    expect(gold).toHaveTextContent('Active')
  })

  it('lists plans six to a page', () => {
    renderWithStore(<PlansPage crm="mortgage" />)
    expect(planCards()).toHaveLength(6)
    expect(screen.getByText('Showing 1 to 6 of 7 plans')).toBeInTheDocument()
  })

  it('filters by status, interval and trial, and searches', async () => {
    const user = userEvent.setup()
    renderWithStore(<PlansPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Plan status' }))
    await user.click(await screen.findByRole('option', { name: 'Inactive' }))
    expect(planCards()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Legacy Starter' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Trial' }))
    await user.click(await screen.findByRole('option', { name: 'No trial' }))
    expect(planCards()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search plans' }), 'direct lender')
    expect(planCards().length).toBeGreaterThan(0)
    await user.clear(screen.getByRole('searchbox', { name: 'Search plans' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search plans' }), 'zzz-nothing')
    expect(screen.getByText('No plans match')).toBeInTheDocument()
  })

  it('opens a plan with its subscribers, features and limits', async () => {
    const user = userEvent.setup()
    renderWithStore(<PlansPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Bronze' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('mortgage_plan_bronze')).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Included features' })).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Usage limits' })).toBeInTheDocument()
    const subscribers = within(sheet).getByRole('heading', { name: 'Subscribers' })
      .parentElement as HTMLElement
    expect(within(subscribers).getByText('Pinnacle Mortgage Advisors')).toBeInTheDocument()
    expect(within(subscribers).queryByText('Granite State Lending')).not.toBeInTheDocument() // suspended
  })

  describe('creating a plan', () => {
    async function openNew() {
      const user = userEvent.setup()
      const view = renderWithStore(<PlansPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New plan' }))
      return { user, dialog: await screen.findByRole('dialog'), ...view }
    }

    it('shows what is missing and creates nothing', async () => {
      const { user, dialog, store } = await openNew()
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      expect(await within(dialog).findByText('Enter a plan name')).toBeInTheDocument()
      expect(within(dialog).getByText('Describe the plan')).toBeInTheDocument()
      expect(within(dialog).getByText('Include at least one feature')).toBeInTheDocument()
      expect(selectPlans(store.getState(), 'mortgage')).toHaveLength(7)
    })

    it('rejects invalid prices and limits', async () => {
      const { user, dialog } = await openNew()
      await user.type(within(dialog).getByLabelText('Plan name'), 'Odd plan')
      await user.type(within(dialog).getByLabelText('Description'), 'Odd')
      await user.clear(within(dialog).getByLabelText('Monthly price'))
      await user.type(within(dialog).getByLabelText('Monthly price'), '-5')
      await user.clear(within(dialog).getByLabelText('Users'))
      await user.type(within(dialog).getByLabelText('Users'), '0')
      await user.clear(within(dialog).getByLabelText('Trial length (days)'))
      await user.type(within(dialog).getByLabelText('Trial length (days)'), '120')
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      expect(await within(dialog).findByText('The price cannot be negative')).toBeInTheDocument()
      expect(within(dialog).getByText('Allow at least 1 user')).toBeInTheDocument()
      expect(within(dialog).getByText('Use 90 days or fewer')).toBeInTheDocument()
    })

    it('refuses a name another plan of this CRM has', async () => {
      const { user, dialog } = await openNew()
      await user.type(within(dialog).getByLabelText('Plan name'), 'gold')
      await user.type(within(dialog).getByLabelText('Description'), 'Dup')
      await user.click(within(dialog).getByRole('checkbox', { name: 'Mortgage CRM' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      expect(
        await within(dialog).findByText('Another plan of this product already has this name'),
      ).toBeInTheDocument()
    })

    it('adds a plan to this CRM only, with an id of its own', async () => {
      const { user, dialog, store } = await openNew()
      await user.type(within(dialog).getByLabelText('Plan name'), 'Gold Plus')
      await user.type(within(dialog).getByLabelText('Description'), 'Gold with extras')
      await user.clear(within(dialog).getByLabelText('Monthly price'))
      await user.type(within(dialog).getByLabelText('Monthly price'), '449')
      await user.clear(within(dialog).getByLabelText('Annual price'))
      await user.type(within(dialog).getByLabelText('Annual price'), '4490')
      await user.click(within(dialog).getByRole('checkbox', { name: 'Mortgage CRM' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      await waitFor(() => expect(selectPlans(store.getState(), 'mortgage')).toHaveLength(8))
      expect(selectPlans(store.getState(), 'mortgage').at(-1)).toMatchObject({
        id: 'mortgage_plan_gold_plus',
        name: 'Gold Plus',
        priceMonthly: 449,
        priceAnnual: 4490,
        status: 'ACTIVE',
        features: ['Mortgage CRM'],
        crm: 'mortgage',
      })
      expect(selectPlans(store.getState(), 'realtor')).toHaveLength(7)
      expect(cardValue('Total plans')).toBe('8')
    })
  })

  it('edits a plan’s price', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PlansPage crm="mortgage" />)
    await actions(user, 'Gold')
    await user.click(await screen.findByRole('menuitem', { name: 'Edit plan' }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Monthly price'))
    await user.type(within(dialog).getByLabelText('Monthly price'), '379')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(
        selectPlans(store.getState(), 'mortgage').find((p) => p.id === 'mortgage_plan_gold')?.priceMonthly,
      ).toBe(379),
    )
    expect(
      selectPlans(store.getState(), 'realtor').find((p) => p.id === 'realtor_plan_gold')?.priceMonthly,
    ).toBe(349)
  })

  it('warns about subscribers before deactivating, and activates again straight away', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PlansPage crm="mortgage" />)
    await actions(user, 'Platinum')
    await user.click(await screen.findByRole('menuitem', { name: 'Deactivate plan' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText(/1 active subscription stays on it/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(
      selectPlans(store.getState(), 'mortgage').find((p) => p.id === 'mortgage_plan_platinum')?.status,
    ).toBe('ACTIVE')

    await actions(user, 'Platinum')
    await user.click(await screen.findByRole('menuitem', { name: 'Deactivate plan' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate plan' }),
    )
    await waitFor(() => expect(cardValue('Inactive plans')).toBe('2'))

    await actions(user, 'Platinum')
    await user.click(await screen.findByRole('menuitem', { name: 'Activate plan' }))
    await waitFor(() => expect(cardValue('Inactive plans')).toBe('1'))
  })

  it('says there are no subscribers for a plan with none', async () => {
    const user = userEvent.setup()
    renderWithStore(<PlansPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Legacy Starter' }))
    expect(await screen.findByText('No active or trial subscription is on this plan.')).toBeInTheDocument()
  })
})
