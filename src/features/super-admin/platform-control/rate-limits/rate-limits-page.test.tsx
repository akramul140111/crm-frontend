import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RateLimitsPage } from '@/features/super-admin/platform-control/rate-limits/rate-limits-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageRateLimitPolicies, realtorRateLimitPolicies } from '@/mocks/platform-control/rate-limits'
import { selectRateLimitPolicies } from '@/redux/platform-control/rate-limits-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const table = () => screen.getByRole('table', { name: /rate-limit policies/ })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)

describe('RateLimitsPage', () => {
  it('names the CRM it is for, in the title area and in the table', () => {
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Rate Limits' })).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByRole('table', { name: 'Mortgage CRM rate-limit policies' })).toBeInTheDocument()
  })

  it('shows summary cards worked out from the CRM’s policies', () => {
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    const cards = screen.getAllByText(/Total policies|Active policies|Requests processed|Limit violations/)
    expect(cards).toHaveLength(4)
    const total = screen.getByText('Total policies').parentElement
    expect(total).toHaveTextContent(String(mortgageRateLimitPolicies.length))
    const active = mortgageRateLimitPolicies.filter((p) => p.status === 'ACTIVE').length
    expect(total).toHaveTextContent(`${active} active`)
  })

  it('shows the first page of the CRM’s policies with a page count', () => {
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    expect(bodyRows()).toHaveLength(6)
    expect(
      screen.getByText(`Showing 1 to 6 of ${mortgageRateLimitPolicies.length} policies`),
    ).toBeInTheDocument()
  })

  it('shows only the policies of the CRM it is for', () => {
    const { unmount } = renderWithStore(<RateLimitsPage crm="realtor" />)
    const names = realtorRateLimitPolicies.map((p) => p.name)
    expect(names).toContain('Property search')
    expect(screen.queryByText('Loan file search')).not.toBeInTheDocument()
    unmount()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    expect(screen.queryByText('Property search')).not.toBeInTheDocument()
  })

  it('goes to the next page', async () => {
    const user = userEvent.setup()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(bodyRows()).toHaveLength(mortgageRateLimitPolicies.length - 6)
    expect(screen.getByText(/Showing 7 to 10 of 10 policies/)).toBeInTheDocument()
  })

  it('searches by name or resource, and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    const box = screen.getByRole('searchbox', { name: 'Search policies' })
    await user.type(box, 'credit')
    expect(bodyRows()).toHaveLength(1)
    expect(within(table()).getByText('Credit report pulls')).toBeInTheDocument()
    await user.clear(box)
    await user.type(box, 'POST /api/v1/auth')
    expect(bodyRows()).toHaveLength(2)
    await user.clear(box)
    await user.type(box, 'zzzz')
    expect(screen.getByText('No policies match')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: /rate-limit policies/ })).not.toBeInTheDocument()
  })

  it('resets the search and goes back to all policies', async () => {
    const user = userEvent.setup()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search policies' }), 'zzzz')
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(screen.getByRole('searchbox', { name: 'Search policies' })).toHaveValue('')
    expect(bodyRows()).toHaveLength(6)
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Disabled' }))
    expect(bodyRows()).toHaveLength(1)
    expect(within(table()).getByText('Bulk lead import')).toBeInTheDocument()
    expect(within(table()).getByText('Not enforced')).toBeInTheDocument()
  })

  it('filters by how full the policies are', async () => {
    const user = userEvent.setup()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Utilization' }))
    await user.click(await screen.findByRole('option', { name: 'Critical (95% and over)' }))
    expect(screen.getByText('No policies match')).toBeInTheDocument()
  })

  it('sorts by a column when its header is clicked', async () => {
    const user = userEvent.setup()
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    const names = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent ?? '')
    const first = names()
    await user.click(within(table()).getByRole('button', { name: 'Policy' })) // was ascending, so this is descending
    expect(names()[0]).not.toBe(first[0])
    expect(within(table()).getByRole('columnheader', { name: 'Policy' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  it('shows each policy’s utilization as a labelled bar', () => {
    renderWithStore(<RateLimitsPage crm="mortgage" />)
    expect(screen.getAllByRole('progressbar').length).toBeGreaterThan(0)
    expect(screen.getByRole('progressbar', { name: 'AI draft generation utilization' })).toHaveAttribute(
      'aria-valuenow',
      '92',
    )
  })

  it('shows the recent events of the CRM', () => {
    renderWithStore(<RateLimitsPage crm="realtor" />)
    expect(screen.getByRole('table', { name: 'Recent rate-limit events' })).toBeInTheDocument()
    expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0)
  })

  describe('creating a policy', () => {
    async function openCreate() {
      const user = userEvent.setup()
      const view = renderWithStore(<RateLimitsPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New policy' }))
      const dialog = await screen.findByRole('dialog')
      return { user, dialog, ...view }
    }

    it('asks for the details, naming the CRM the policy goes to', async () => {
      const { dialog } = await openCreate()
      expect(within(dialog).getByText('New rate-limit policy')).toBeInTheDocument()
      expect(within(dialog).getByText(/added to the Mortgage CRM only/)).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Policy name')).toHaveValue('')
    })

    it('shows what is missing and does not create the policy', async () => {
      const { user, dialog, store } = await openCreate()
      await user.click(within(dialog).getByRole('button', { name: 'Create policy' }))
      expect(await within(dialog).findByText('Enter a name of at least 3 characters')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter the resource this policy covers')).toBeInTheDocument()
      expect(selectRateLimitPolicies(store.getState(), 'mortgage')).toHaveLength(10)
    })

    it('checks the limit is a whole number above zero', async () => {
      const { user, dialog } = await openCreate()
      await user.type(within(dialog).getByLabelText('Policy name'), 'My policy')
      await user.type(within(dialog).getByLabelText('Resource'), 'GET /x')
      await user.clear(within(dialog).getByLabelText('Limit'))
      await user.type(within(dialog).getByLabelText('Limit'), '0')
      await user.click(within(dialog).getByRole('button', { name: 'Create policy' }))
      expect(await within(dialog).findByText('The limit must be at least 1')).toBeInTheDocument()
    })

    it('refuses a name the CRM already uses', async () => {
      const { user, dialog, store } = await openCreate()
      await user.type(within(dialog).getByLabelText('Policy name'), 'sign-in attempts')
      await user.type(within(dialog).getByLabelText('Resource'), 'GET /x')
      await user.click(within(dialog).getByRole('button', { name: 'Create policy' }))
      expect(
        await within(dialog).findByText('Another policy in this CRM already has this name'),
      ).toBeInTheDocument()
      expect(selectRateLimitPolicies(store.getState(), 'mortgage')).toHaveLength(10)
    })

    it('adds the policy to the CRM, closes, and updates the cards', async () => {
      const { user, dialog, store } = await openCreate()
      await user.type(within(dialog).getByLabelText('Policy name'), 'Brand new policy')
      await user.type(within(dialog).getByLabelText('Resource'), 'GET /api/v1/brand-new')
      await user.click(within(dialog).getByRole('button', { name: 'Create policy' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const policies = selectRateLimitPolicies(store.getState(), 'mortgage')
      expect(policies).toHaveLength(11)
      expect(policies[10]).toMatchObject({
        id: 'rl_mtg_011',
        crm: 'mortgage',
        name: 'Brand new policy',
        limit: 100,
        status: 'ACTIVE',
      })
      expect(screen.getByText('Total policies').parentElement).toHaveTextContent('11')
      expect(screen.getByText(/Showing 1 to 6 of 11 policies/)).toBeInTheDocument()
    })

    it('does not add it to the other CRM', async () => {
      const { user, dialog, store } = await openCreate()
      await user.type(within(dialog).getByLabelText('Policy name'), 'Mortgage only policy')
      await user.type(within(dialog).getByLabelText('Resource'), 'GET /x')
      await user.click(within(dialog).getByRole('button', { name: 'Create policy' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const realtor = selectRateLimitPolicies(store.getState(), 'realtor')
      expect(realtor).toHaveLength(10)
      expect(realtor.some((p) => p.name === 'Mortgage only policy')).toBe(false)
    })

    it('closes without creating anything on cancel', async () => {
      const { user, dialog, store } = await openCreate()
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectRateLimitPolicies(store.getState(), 'mortgage')).toHaveLength(10)
    })
  })

  describe('changing a policy', () => {
    const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement

    it('edits a policy of the CRM, with its values filled in', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<RateLimitsPage crm="mortgage" />)
      await user.click(
        within(rowOf('Lender matching')).getByRole('button', { name: 'Actions for Lender matching' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Edit policy' }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit rate-limit policy')).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Policy name')).toHaveValue('Lender matching')
      expect(within(dialog).getByLabelText('Limit')).toHaveValue('60')
      await user.clear(within(dialog).getByLabelText('Limit'))
      await user.type(within(dialog).getByLabelText('Limit'), '90')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const updated = selectRateLimitPolicies(store.getState(), 'mortgage').find(
        (p) => p.name === 'Lender matching',
      )
      expect(updated).toMatchObject({ limit: 90, updatedByUserId: 'user_001' })
      expect(within(table()).getByText('90 per minute')).toBeInTheDocument()
    })

    it('lets a policy keep its own name when saved', async () => {
      const user = userEvent.setup()
      renderWithStore(<RateLimitsPage crm="mortgage" />)
      await user.click(
        within(rowOf('Lender matching')).getByRole('button', { name: 'Actions for Lender matching' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Edit policy' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('asks before disabling, and disables only after it is confirmed', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<RateLimitsPage crm="mortgage" />)
      await user.click(
        within(rowOf('Lender matching')).getByRole('button', { name: 'Actions for Lender matching' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Disable policy' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText('Disable this policy?')).toBeInTheDocument()
      expect(
        selectRateLimitPolicies(store.getState(), 'mortgage').find((p) => p.name === 'Lender matching')
          ?.status,
      ).toBe('ACTIVE')
      await user.click(within(confirm).getByRole('button', { name: 'Disable policy' }))
      await waitFor(() =>
        expect(
          selectRateLimitPolicies(store.getState(), 'mortgage').find((p) => p.name === 'Lender matching')
            ?.status,
        ).toBe('DISABLED'),
      )
      expect(within(rowOf('Lender matching')).getByText('Disabled')).toBeInTheDocument()
      expect(screen.getByText('Active policies').parentElement).toHaveTextContent('8')
    })

    it('does not disable when cancelled', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<RateLimitsPage crm="mortgage" />)
      await user.click(
        within(rowOf('Lender matching')).getByRole('button', { name: 'Actions for Lender matching' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Disable policy' }))
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
      expect(
        selectRateLimitPolicies(store.getState(), 'mortgage').find((p) => p.name === 'Lender matching')
          ?.status,
      ).toBe('ACTIVE')
    })

    it('enables a disabled policy straight away, without asking', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<RateLimitsPage crm="mortgage" />)
      await user.click(
        within(rowOf('Bulk lead import')).getByRole('button', { name: 'Actions for Bulk lead import' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Enable policy' }))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(
        selectRateLimitPolicies(store.getState(), 'mortgage').find((p) => p.name === 'Bulk lead import')
          ?.status,
      ).toBe('ACTIVE')
    })

    it('does not change the other CRM when a policy is disabled here', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<RateLimitsPage crm="mortgage" />)
      const before = JSON.stringify(selectRateLimitPolicies(store.getState(), 'realtor'))
      await user.click(
        within(rowOf('Lender matching')).getByRole('button', { name: 'Actions for Lender matching' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Disable policy' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Disable policy' }),
      )
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(JSON.stringify(selectRateLimitPolicies(store.getState(), 'realtor'))).toBe(before)
    })
  })
})
