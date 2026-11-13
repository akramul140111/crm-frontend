import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PaymentMethodsPage } from '@/features/team-admin/billing/payment-methods-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { methodAdded, selectBillingState } from '@/redux/team-admin/billing-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

const search = vi.hoisted(() => ({ current: '' }))
const download = vi.hoisted(() => vi.fn())
vi.mock('@/lib/csv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
  download.mockReset()
})

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage', query = '') => {
  pathHolder.current = `/team-admin/${crm}/payment-methods`
  search.current = query
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const methodsOf = (store: ReturnType<typeof renderWithStore>['store'], tenantId: string) =>
  selectBillingState(store.getState()).methods.filter((m) => m.tenantId === tenantId)

async function openAdd(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Add payment method' }))
  return screen.findByRole('dialog', { name: 'Add a payment method' })
}
async function fillCard(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  v: { name?: string; number?: string; month?: string; year?: string; cvc?: string },
) {
  if (v.name) await user.type(within(dialog).getByLabelText('Name on card'), v.name)
  if (v.number) await user.type(within(dialog).getByLabelText('Card number'), v.number)
  if (v.month) await user.selectOptions(within(dialog).getByLabelText('Month'), v.month)
  if (v.year) await user.type(within(dialog).getByLabelText('Year'), v.year)
  if (v.cvc) await user.type(within(dialog).getByLabelText('Security code'), v.cvc)
}

describe('Payment Methods', () => {
  it('lists the saved method recognised from the payments, as the default', () => {
    as('user_010')
    renderWithStore(<PaymentMethodsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Payment Methods' })).toBeInTheDocument()
    expect(card('Saved methods')).toHaveTextContent('1')
    expect(card('Default')).toHaveTextContent('Card 0000')
    expect(screen.getByText('Card ending 0000')).toBeInTheDocument()
    expect(screen.getByText('Default', { selector: '[data-slot="badge"]' })).toBeInTheDocument()
    expect(screen.getByText(/Recognised from the payments already made/)).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own methods, and a bank account for an organization that pays by transfer', () => {
    as('user_020', 'realtor')
    const { unmount } = renderWithStore(<PaymentMethodsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    unmount()
    as('user_030')
    renderWithStore(<PaymentMethodsPage />)
    expect(screen.getByText('Bank account ending 0000')).toBeInTheDocument()
    expect(screen.getByText('Bank transfer (ACH)')).toBeInTheDocument()
  })

  it('says there is none, for an organization on trial that has not paid yet', () => {
    as('user_050', 'realtor')
    renderWithStore(<PaymentMethodsPage />)
    expect(screen.getByText('No payment method yet')).toBeInTheDocument()
    expect(card('Default')).toHaveTextContent('None')
  })

  it('adds a card, keeps only its brand, last four and expiry, and writes it in the audit log', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    const dialog = await openAdd(user)
    await fillCard(user, dialog, {
      name: 'Emily Carter',
      number: '4242 4242 4242 4242',
      month: '12',
      year: '2030',
      cvc: '123',
    })
    expect(within(dialog).getByText('Visa')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    const added = methodsOf(store, 'tenant_001').find((m) => m.last4 === '4242')!
    expect(added).toMatchObject({
      kind: 'CARD',
      brand: 'Visa',
      expMonth: 12,
      expYear: 2030,
      holder: 'Emily Carter',
      isDefault: false,
      source: 'ADDED',
    })
    const everything = JSON.stringify(store.getState())
    expect(everything).not.toContain('4242424242424242')
    expect(everything).not.toContain('4242 4242 4242 4242')
    expect(screen.getByText('Visa ending 4242')).toBeInTheDocument()
    expect(card('Saved methods')).toHaveTextContent('2')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'PAYMENT_METHOD_ADDED',
      category: 'FINANCIAL',
    })
  })

  it('makes the new card the default when asked', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    const dialog = await openAdd(user)
    await fillCard(user, dialog, {
      name: 'Emily Carter',
      number: '5555555555554444',
      month: '1',
      year: '2031',
      cvc: '1234',
    })
    await user.click(within(dialog).getByRole('switch', { name: 'Use it to pay by default' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    expect(
      methodsOf(store, 'tenant_001')
        .filter((m) => m.isDefault)
        .map((m) => m.brand),
    ).toEqual(['Mastercard'])
    expect(card('Default')).toHaveTextContent('Mastercard 4444')
  })

  it('explains every problem with a card and saves nothing', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    const dialog = await openAdd(user)
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    for (const text of [
      'Enter the name on the card.',
      'Enter a valid card number.',
      'Choose the expiry month.',
      'Enter the 3 or 4 digit security code.',
    ]) {
      expect(within(dialog).getByText(text)).toBeInTheDocument()
    }
    expect(methodsOf(store, 'tenant_001')).toHaveLength(1)
  })

  it('refuses a number that fails the check, a card that has expired and one already saved', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    const dialog = await openAdd(user)
    await fillCard(user, dialog, {
      name: 'A B',
      number: '4242 4242 4242 4241',
      month: '1',
      year: '2020',
      cvc: '123',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    expect(within(dialog).getByText('Enter a valid card number.')).toBeInTheDocument()
    expect(within(dialog).getByText('This card has expired.')).toBeInTheDocument()
    const number = within(dialog).getByLabelText('Card number')
    await user.clear(number)
    await user.type(number, '4242424242424242')
    const year = within(dialog).getByLabelText('Year')
    await user.clear(year)
    await user.type(year, '2030')
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    expect(methodsOf(store, 'tenant_001')).toHaveLength(2)
    const again = await openAdd(user)
    await fillCard(user, again, {
      name: 'A B',
      number: '4242424242424242',
      month: '1',
      year: '2030',
      cvc: '123',
    })
    await user.click(within(again).getByRole('button', { name: 'Add method' }))
    expect(within(again).getByText('This is already saved.')).toBeInTheDocument()
    expect(methodsOf(store, 'tenant_001')).toHaveLength(2)
  })

  it('adds a bank account, keeping only the last four digits of the account', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    const dialog = await openAdd(user)
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'BANK')
    await user.type(within(dialog).getByLabelText('Account holder'), 'BluePeak Mortgage Group')
    await user.type(within(dialog).getByLabelText('Bank name'), 'First Mesa Bank')
    await user.type(within(dialog).getByLabelText('Routing number'), '123456')
    await user.type(within(dialog).getByLabelText('Account number'), '12')
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    expect(within(dialog).getByText('A routing number has 9 digits.')).toBeInTheDocument()
    expect(within(dialog).getByText('An account number has 4 to 17 digits.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Routing number'), '789')
    await user.type(within(dialog).getByLabelText('Account number'), '3456789')
    await user.click(within(dialog).getByRole('button', { name: 'Add method' }))
    expect(methodsOf(store, 'tenant_001').find((m) => m.kind === 'BANK')).toMatchObject({
      last4: '6789',
      bankName: 'First Mesa Bank',
    })
    expect(JSON.stringify(store.getState())).not.toContain('123456789')
    expect(screen.getByText('First Mesa Bank ending 6789')).toBeInTheDocument()
  })

  it('stops at five methods', () => {
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    act(() => {
      for (const n of ['1001', '1002', '1003', '1004'])
        store.dispatch(
          methodAdded({
            tenantId: 'tenant_001',
            byUserId: 'user_010',
            at: '2026-10-20T16:00:00Z',
            kind: 'CARD',
            brand: 'Visa',
            last4: n,
            expMonth: 12,
            expYear: 2030,
            holder: 'A',
            bankName: null,
            makeDefault: false,
          }),
        )
    })
    expect(screen.getByRole('button', { name: 'Add payment method' })).toBeDisabled()
  })

  it('changes the default method', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    act(() => {
      store.dispatch(
        methodAdded({
          tenantId: 'tenant_001',
          byUserId: 'user_010',
          at: '2026-10-20T16:00:00Z',
          kind: 'CARD',
          brand: 'Visa',
          last4: '4242',
          expMonth: 12,
          expYear: 2030,
          holder: 'A',
          bankName: null,
          makeDefault: false,
        }),
      )
    })
    await user.click(screen.getByRole('button', { name: 'Make Visa ending 4242 the default' }))
    expect(card('Default')).toHaveTextContent('Visa 4242')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'DEFAULT_PAYMENT_METHOD_CHANGED',
    })
  })

  it('removes a method after asking, and keeps it when the person cancels', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    act(() => {
      store.dispatch(
        methodAdded({
          tenantId: 'tenant_001',
          byUserId: 'user_010',
          at: '2026-10-20T16:00:00Z',
          kind: 'CARD',
          brand: 'Visa',
          last4: '4242',
          expMonth: 12,
          expYear: 2030,
          holder: 'A',
          bankName: null,
          makeDefault: false,
        }),
      )
    })
    await user.click(screen.getByRole('button', { name: 'Remove Visa ending 4242' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(methodsOf(store, 'tenant_001')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Remove Visa ending 4242' }))
    await user.click(await screen.findByRole('button', { name: 'Remove method' }))
    expect(methodsOf(store, 'tenant_001')).toHaveLength(1)
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({ action: 'PAYMENT_METHOD_REMOVED' })
  })

  it('keeps the only method while auto-renew or auto-payment needs it', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    expect(screen.getByText(/only method, and auto-renew or auto-payment needs one/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Card ending 0000' }))
    await user.click(await screen.findByRole('button', { name: 'Remove method' }))
    expect(methodsOf(store, 'tenant_001')).toHaveLength(1)
    expect(screen.getByText('Card ending 0000')).toBeInTheDocument()
  })

  it('shows the payment history and filters it by result and by kind', async () => {
    const user = userEvent.setup()
    as('user_010', 'mortgage', 'view=payments')
    renderWithStore(<PaymentMethodsPage />)
    const table = () => screen.getByRole('table', { name: 'Payments' })
    expect(within(table()).getAllByRole('row')).toHaveLength(8)
    await user.click(screen.getByRole('combobox', { name: 'Result' }))
    await user.click(await screen.findByRole('option', { name: 'Failed' }))
    expect(screen.getByText('No payment matches.')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Result' }))
    await user.click(await screen.findByRole('option', { name: 'All results' }))
    await user.click(screen.getByRole('combobox', { name: 'Kind' }))
    await user.click(await screen.findByRole('option', { name: 'Refund' }))
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
  })

  it('records a declined payment on a request, which stays waiting, and counts the failed attempt', async () => {
    const user = userEvent.setup()
    as('user_050', 'realtor', 'view=requests')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    act(() => {
      store.dispatch(
        methodAdded({
          tenantId: 'tenant_005',
          byUserId: 'user_050',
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
    await user.click(screen.getByRole('button', { name: 'Pay request payment_request_003' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Pay $129.00' }))
    expect(
      selectBillingState(store.getState()).requests.find((r) => r.id === 'payment_request_003')!.status,
    ).toBe('SENT')
    expect(card('Paid')).toHaveTextContent('1 failed attempt')
    expect(selectBillingState(store.getState()).payments.at(-1)).toMatchObject({
      status: 'FAILED',
      failureReason: 'Card declined (mock)',
    })
  })

  it('lists refunds in the history of an account that had one', () => {
    as('user_010', 'mortgage', 'view=payments')
    renderWithStore(<PaymentMethodsPage />)
    expect(within(screen.getByRole('table', { name: 'Payments' })).getByText('Refund')).toBeInTheDocument()
  })

  it('exports the payments and writes the export in the audit log', async () => {
    const user = userEvent.setup()
    as('user_010', 'mortgage', 'view=payments')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(download.mock.calls[0][1]).toContain('Reference')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({ action: 'BULK_EXPORT' })
  })

  it('lists the payment requests, and pays one that has no invoice once a method is saved', async () => {
    const user = userEvent.setup()
    as('user_050', 'realtor', 'view=requests')
    const { store } = renderWithStore(<PaymentMethodsPage />)
    const table = () => screen.getByRole('table', { name: 'Payment requests' })
    expect(within(table()).getByText('Waiting for payment')).toBeInTheDocument()
    expect(within(table()).getByText('Trial-to-paid conversion for November')).toBeInTheDocument()
    act(() => {
      store.dispatch(
        methodAdded({
          tenantId: 'tenant_005',
          byUserId: 'user_050',
          at: '2026-10-20T16:00:00Z',
          kind: 'CARD',
          brand: 'Visa',
          last4: '4242',
          expMonth: 12,
          expYear: 2030,
          holder: 'A',
          bankName: null,
          makeDefault: true,
        }),
      )
    })
    await user.click(screen.getByRole('button', { name: 'Pay request payment_request_003' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pay this payment request' })
    await user.click(within(dialog).getByRole('button', { name: 'Pay $129.00' }))
    expect(
      selectBillingState(store.getState()).requests.find((r) => r.id === 'payment_request_003')!.status,
    ).toBe('PAID')
    expect(within(table()).getByText('Paid')).toBeInTheDocument()
    expect(card('Requests waiting')).toHaveTextContent('0')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({ action: 'PAYMENT_REQUEST_PAID' })
  })

  it('says there is no request to pay for an account that was sent none', () => {
    as('user_010', 'mortgage', 'view=requests')
    renderWithStore(<PaymentMethodsPage />)
    expect(screen.getByText('No payment request has been sent.')).toBeInTheDocument()
  })

  it('switches between the views by link', () => {
    as('user_010')
    renderWithStore(<PaymentMethodsPage />)
    const nav = screen.getByRole('navigation', { name: 'Payment views' })
    expect(within(nav).getByRole('link', { name: 'Payments' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/payment-methods?view=payments',
    )
    expect(within(nav).getByRole('link', { name: 'Payment requests' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/payment-methods?view=requests',
    )
  })

  it('hides adding, removing and paying from a person without the permissions', () => {
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<PaymentMethodsPage />)
    expect(screen.queryByRole('button', { name: 'Add payment method' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<PaymentMethodsPage />)
    expect(screen.queryByRole('heading', { name: 'Payment Methods' })).not.toBeInTheDocument()
  })
})
