import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BillingOverviewPage } from '@/features/team-admin/billing/billing-overview-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { selectBillingState } from '@/redux/team-admin/billing-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(''),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage') => {
  pathHolder.current = `/team-admin/${crm}/billing`
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

describe('Billing Overview', () => {
  it('shows the Platinum subscription of the Mortgage CRM with what is due and the next invoice', () => {
    as('user_010')
    renderWithStore(<BillingOverviewPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Billing Overview' })).toBeInTheDocument()
    expect(card('Plan')).toHaveTextContent('Platinum')
    expect(card('Amount due')).toHaveTextContent('$0.00')
    expect(card('Amount due')).toHaveTextContent('Nothing is owed')
    expect(card('Next invoice')).toHaveTextContent('$748.00')
    expect(card('Credit alerts')).toHaveTextContent('1')
    expect(screen.getByText('Mortgage CRM')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pay \$/ })).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own plan, billed through the partner, with its add-ons in the next invoice', () => {
    as('user_020', 'realtor')
    renderWithStore(<BillingOverviewPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Plan')).toHaveTextContent('Summit Gold Plus')
    expect(card('Next invoice')).toHaveTextContent('$566.00')
    expect(screen.getByText(/Billed by .* on their own gateway/)).toBeInTheDocument()
  })

  it('shows the same account in both CRMs of an organization that has both', () => {
    as('user_040', 'mortgage')
    const { unmount } = renderWithStore(<BillingOverviewPage />)
    expect(card('Plan')).toHaveTextContent('Gold')
    expect(card('Amount due')).toHaveTextContent('$349.00')
    unmount()
    as('user_040', 'realtor')
    renderWithStore(<BillingOverviewPage />)
    expect(card('Plan')).toHaveTextContent('Gold')
    expect(card('Amount due')).toHaveTextContent('$349.00')
  })

  it('lists the latest invoices and payments', () => {
    as('user_010')
    renderWithStore(<BillingOverviewPage />)
    expect(within(screen.getByRole('table', { name: 'Latest invoices' })).getAllByRole('row')).toHaveLength(6)
    expect(
      within(screen.getByRole('table', { name: 'Latest payments' })).getAllByRole('row').length,
    ).toBeGreaterThan(1)
    expect(screen.getByText('Billing issues found')).toBeInTheDocument()
  })

  it('opens an invoice from the list as a document', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<BillingOverviewPage />)
    await user.click(within(screen.getByRole('table', { name: 'Latest invoices' })).getAllByRole('button')[0])
    const dialog = await screen.findByRole('dialog', { name: /^Invoice INV-/ })
    expect(within(dialog).getByRole('table', { name: 'Invoice items' })).toBeInTheDocument()
    expect(within(dialog).getByText('Amount due')).toBeInTheDocument()
  })

  it('pays what is due with the saved method, and the amount due goes to nothing', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<BillingOverviewPage />)
    await user.click(screen.getByRole('button', { name: 'Pay $349.00' }))
    const dialog = await screen.findByRole('dialog', { name: /^Pay invoice INV-2026-1016/ })
    await user.click(within(dialog).getByRole('button', { name: 'Pay $349.00' }))
    const state = selectBillingState(store.getState())
    expect(state.invoices.find((i) => i.id === 'invoice_016')).toMatchObject({ status: 'PAID', amountDue: 0 })
    expect(card('Amount due')).toHaveTextContent('$0.00')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'INVOICE_PAID',
      category: 'FINANCIAL',
      entityId: 'invoice_016',
    })
  })

  it('says a partial payment is allowed but not more than is due', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<BillingOverviewPage />)
    await user.click(screen.getByRole('button', { name: 'Pay $349.00' }))
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByLabelText('Amount ($)')
    await user.clear(amount)
    await user.type(amount, '400')
    await user.click(within(dialog).getByRole('button', { name: /^Pay / }))
    expect(within(dialog).getByText('Enter an amount above zero, up to $349.00.')).toBeInTheDocument()
    await user.clear(amount)
    await user.type(amount, '100')
    await user.click(within(dialog).getByRole('button', { name: 'Pay $100.00' }))
    expect(selectBillingState(store.getState()).invoices.find((i) => i.id === 'invoice_016')).toMatchObject({
      amountPaid: 100,
      amountDue: 249,
    })
    expect(card('Amount due')).toHaveTextContent('$249.00')
  })

  it('shows a trial with its end date and no way to pay yet', () => {
    as('user_050', 'realtor')
    renderWithStore(<BillingOverviewPage />)
    expect(screen.getAllByText(/^Trial ends/).length).toBeGreaterThan(0)
    expect(card('Next invoice')).toHaveTextContent('$129.00')
    expect(screen.getByText(/payment request is waiting/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pay \$/ })).not.toBeInTheDocument()
  })

  it('turns auto-renew off and writes it in the audit log', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<BillingOverviewPage />)
    const toggle = screen.getByRole('switch', { name: /Auto-renew/ })
    expect(toggle).toBeChecked()
    await user.click(toggle)
    expect(
      selectBillingState(store.getState()).subscriptions.find((s) => s.id === 'subscription_001')!.autoRenew,
    ).toBe(false)
    expect(screen.getByRole('switch', { name: /Auto-renew/ })).not.toBeChecked()
    expect(screen.getByText(/auto-renew is off/)).toBeInTheDocument()
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'AUTO_RENEW_CHANGED',
      changes: [{ field: 'autoRenew', oldValue: true, newValue: false }],
    })
  })

  it('switches to yearly billing from the next renewal, after asking, and can keep monthly instead', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<BillingOverviewPage />)
    await user.click(screen.getByRole('button', { name: 'Switch to annual billing' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Switch to annual billing?' })
    expect(within(confirm).getByText(/saves? 17%|save 17%/i)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Switch billing' }))
    expect(
      selectBillingState(store.getState()).subscriptions.find((s) => s.id === 'subscription_001'),
    ).toMatchObject({
      billingCycle: 'MONTHLY',
      pendingBillingCycle: 'ANNUAL',
    })
    expect(card('Next invoice')).toHaveTextContent('$7,578.00')
    await user.click(screen.getByRole('button', { name: 'Keep monthly billing' }))
    expect(
      selectBillingState(store.getState()).subscriptions.find((s) => s.id === 'subscription_001')!
        .pendingBillingCycle,
    ).toBeNull()
  })

  it('cancelling the question changes nothing', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<BillingOverviewPage />)
    await user.click(screen.getByRole('button', { name: 'Switch to annual billing' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(
      selectBillingState(store.getState()).subscriptions.find((s) => s.id === 'subscription_001')!
        .pendingBillingCycle,
    ).toBeNull()
  })

  it('hides every change from a person without the permissions, but still shows the account', () => {
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<BillingOverviewPage />)
    expect(screen.getByRole('switch', { name: /Auto-renew/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('button', { name: /Switch to/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pay \$/ })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<BillingOverviewPage />)
    expect(screen.queryByRole('heading', { name: 'Billing Overview' })).not.toBeInTheDocument()
  })
})
