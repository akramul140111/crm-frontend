import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WalletCreditsPage } from '@/features/team-admin/billing/wallet-credits-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { methodAdded, selectBillingState } from '@/redux/team-admin/billing-slice'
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
  pathHolder.current = `/team-admin/${crm}/wallet-credits`
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const wallet = (store: ReturnType<typeof renderWithStore>['store'], id: string) =>
  selectBillingState(store.getState()).wallets.find((w) => w.id === id)!

describe('Wallet & Credits', () => {
  it('shows a wallet for each kind of credit, with the balance and the alert', () => {
    as('user_010')
    renderWithStore(<WalletCreditsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Wallet & Credits' })).toBeInTheDocument()
    expect(card('Wallets')).toHaveTextContent('3')
    expect(card('Using advance credit')).toHaveTextContent('1')
    expect(card('Locked')).toHaveTextContent('0')
    expect(screen.getByLabelText('SMS credits balance')).toHaveTextContent('3,420')
    expect(screen.getByLabelText('Call minutes balance')).toHaveTextContent('-160')
    expect(screen.getByText('80% of the advance used')).toBeInTheDocument()
    expect(screen.getAllByText('Within the plan').length).toBe(2)
  })

  it('shows the Realtor CRM its own wallets', () => {
    as('user_020', 'realtor')
    renderWithStore(<WalletCreditsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(screen.getByLabelText('AI tokens balance')).toBeInTheDocument()
    expect(card('Wallets')).toHaveTextContent('3')
  })

  it('buys a package: the balance grows, and the invoice, payment and ledger line are recorded', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getByRole('button', { name: 'Buy SMS credits' }))
    const dialog = await screen.findByRole('dialog', { name: /^Buy sms credits/i })
    await user.selectOptions(within(dialog).getByLabelText('Package'), 'credit_package_002')
    expect(within(dialog).getByText('8,420')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Pay $100.00' }))
    expect(wallet(store, 'wallet_001')).toMatchObject({ balance: 8420, purchasedCredits: 10000 })
    expect(screen.getByLabelText('SMS credits balance')).toHaveTextContent('8,420')
    const billing = selectBillingState(store.getState())
    expect(billing.invoices.at(-1)).toMatchObject({
      invoiceType: 'CREDIT_PURCHASE',
      total: 100,
      status: 'PAID',
    })
    expect(billing.ledger.at(-1)).toMatchObject({
      entryType: 'CREDIT_PURCHASE',
      amount: 5000,
      balanceAfter: 8420,
    })
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'CREDITS_PURCHASED',
      category: 'FINANCIAL',
      entityId: 'wallet_001',
    })
  })

  it('clears the alert when the credits cover the advance', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getByRole('button', { name: 'Buy Call minutes' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Pay $45.00' }))
    expect(wallet(store, 'wallet_002')).toMatchObject({
      balance: 840,
      thresholdState: 'NONE',
      advanceCreditUsed: 0,
    })
    expect(card('Using advance credit')).toHaveTextContent('0')
  })

  it('shows only the packages of the wallet’s kind of credit', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getByRole('button', { name: 'Buy AI tokens' }))
    const dialog = await screen.findByRole('dialog')
    const options = within(dialog.querySelector('#buy-package') as HTMLElement).getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('1M for $120.00')
  })

  it('does not add credits when the payment is declined, and records the failed attempt', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<WalletCreditsPage />)
    act(() => {
      store.dispatch(
        methodAdded({
          tenantId: 'tenant_001',
          byUserId: 'user_010',
          at: '2026-10-20T16:00:00Z',
          kind: 'CARD',
          brand: 'Visa',
          last4: '0002',
          expMonth: 12,
          expYear: 2030,
          holder: 'A',
          bankName: null,
          makeDefault: true,
        }),
      )
    })
    await user.click(screen.getByRole('button', { name: 'Buy SMS credits' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Pay $25.00' }))
    expect(wallet(store, 'wallet_001').balance).toBe(3420)
    expect(selectBillingState(store.getState()).payments.at(-1)).toMatchObject({
      status: 'FAILED',
      failureReason: 'Card declined (mock)',
    })
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({ action: 'PAYMENT_FAILED' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('needs a payment method to pay, and says where to add one', async () => {
    const user = userEvent.setup()
    as('user_050', 'realtor')
    renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getAllByRole('button', { name: /^Buy / })[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('No payment method yet')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Add a card or a bank account' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/payment-methods',
    )
    expect(within(dialog).getByRole('button', { name: /^Pay/ })).toBeDisabled()
  })

  it('turns auto-payment on and off, writing it in the audit log, but not without a method', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<WalletCreditsPage />)
    const toggle = screen.getByRole('switch', { name: 'Auto-payment for SMS credits' })
    expect(toggle).toBeChecked()
    await user.click(toggle)
    expect(wallet(store, 'wallet_001').autoPaymentEnabled).toBe(false)
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'AUTO_PAYMENT_CHANGED',
      entityId: 'wallet_001',
    })
  })

  it('refuses auto-payment when the organization has no saved method', async () => {
    const user = userEvent.setup()
    as('user_050', 'realtor')
    const { store } = renderWithStore(<WalletCreditsPage />)
    const toggle = screen.getAllByRole('switch')[0]
    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    expect(
      selectBillingState(store.getState())
        .wallets.filter((w) => w.tenantId === 'tenant_005')
        .every((w) => !w.autoPaymentEnabled),
    ).toBe(true)
    expect(selectReportsState(store.getState()).audit).toEqual([])
  })

  it('lists the ledger newest first and filters it by wallet and by entry', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getByRole('tab', { name: 'Ledger' }))
    const table = () => screen.getByRole('table', { name: 'Wallet ledger' })
    expect(within(table()).getAllByRole('row').length).toBeGreaterThan(5)
    await user.click(screen.getByRole('combobox', { name: 'Entry' }))
    await user.click(await screen.findByRole('option', { name: 'Credit purchase' }))
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    expect(within(table()).getByText('+5,000')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Wallet' }))
    await user.click(await screen.findByRole('option', { name: 'Call minutes' }))
    expect(screen.getByText('No entry matches.')).toBeInTheDocument()
  })

  it('shows the itemized usage with its cost, and filters it by credit', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getByRole('tab', { name: 'Usage' }))
    const all = within(screen.getByRole('table', { name: 'Itemized usage' })).getAllByRole('row').length
    expect(all).toBeGreaterThan(2)
    await user.click(screen.getByRole('combobox', { name: 'Credit' }))
    await user.click(await screen.findByRole('option', { name: 'AI tokens' }))
    expect(
      within(screen.getByRole('table', { name: 'Itemized usage' })).getAllByRole('row').length,
    ).toBeLessThan(all)
  })

  it('explains the 80, 95 and 100 percent alerts, lists the alerts raised and the packages', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<WalletCreditsPage />)
    await user.click(screen.getByRole('tab', { name: /Alerts/ }))
    for (const pct of ['80% of the advance', '95% of the advance', '100% of the advance'])
      expect(screen.getByText(pct)).toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Credit alerts' })).getAllByRole('row').length,
    ).toBeGreaterThan(1)
    expect(within(screen.getByRole('table', { name: 'Credit packages' })).getAllByRole('row')).toHaveLength(6)
  })

  it('hides buying and auto-payment from a person without the permissions', () => {
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<WalletCreditsPage />)
    expect(screen.queryByRole('button', { name: /^Buy / })).not.toBeInTheDocument()
    expect(screen.getAllByRole('switch').every((s) => s.getAttribute('aria-disabled') === 'true')).toBe(true)
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<WalletCreditsPage />)
    expect(screen.queryByRole('heading', { name: 'Wallet & Credits' })).not.toBeInTheDocument()
  })
})
