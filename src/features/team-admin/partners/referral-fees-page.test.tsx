import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ReferralFeesPage } from '@/features/team-admin/partners/referral-fees-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { makeStore } from '@/redux/store'
import { feeAgreementSaved, feeCancelled, selectPartnersState } from '@/redux/team-admin/partners-slice'

const search = vi.hoisted(() => ({ current: '' }))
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
})

const mortgage = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/referral-fees'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/referral-fees'
  search.current = query
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const state = (store: ReturnType<typeof makeStore>) => selectPartnersState(store.getState())
const fees = () => screen.getByRole('table', { name: 'Referral fees' })

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}

describe('Referral Fees', () => {
  it('lists the organization’s fees, with what is owed and what was paid', () => {
    mortgage()
    renderWithStore(<ReferralFeesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Referral Fees' })).toBeInTheDocument()
    expect(card('Owed')).toHaveTextContent('$0.00')
    expect(card('Paid')).toHaveTextContent('$770.00')
    expect(card('Ready for a fee')).toHaveTextContent('0')
    expect(card('Fee agreements')).toHaveTextContent('2')
    const rows = within(fees()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('Owen Blake')
    expect(rows[0]).toHaveTextContent('BP-2026-0005')
    expect(rows[0]).toHaveTextContent('0.25% of $308,000.00')
    expect(rows[0]).toHaveTextContent('Paid')
    expect(rows[0]).toHaveTextContent('MOCK-ACH-7700')
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own fees, one waiting to be paid', () => {
    realtor()
    renderWithStore(<ReferralFeesPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Owed')).toHaveTextContent('$500.00')
    expect(card('Paid')).toHaveTextContent('$3,200.00')
    expect(within(fees()).getAllByRole('row')).toHaveLength(3)
    expect(within(fees()).queryByText('Owen Blake')).not.toBeInTheDocument()
  })

  it('filters by status and partner, finds a fee by searching, and says when none match', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<ReferralFeesPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Pending')
    expect(within(fees()).getAllByRole('row')).toHaveLength(2)
    expect(within(fees()).getByText('Lena Fischer')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Partner' }), 'Victor Santos')
    expect(within(fees()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search fees' }), 'zzzz')
    expect(screen.getByText('No fees match')).toBeInTheDocument()
  })

  it('marks a pending fee paid, asking for the reference first', async () => {
    const user = userEvent.setup()
    realtor()
    const { store } = renderWithStore(<ReferralFeesPage />)
    await openMenu(user, 'fee of Lena Fischer', 'Mark paid')
    const dialog = await screen.findByRole('dialog', { name: 'Mark this fee paid' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark paid' }))
    expect(await within(dialog).findByText('Enter the payment reference')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Payment reference' }), 'ACH-9001')
    await user.click(within(dialog).getByRole('button', { name: 'Mark paid' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Mark this fee paid' })).not.toBeInTheDocument(),
    )
    expect(state(store).fees.find((f) => f.id === 'referral_fee_003')).toMatchObject({
      status: 'PAID',
      paymentReference: 'ACH-9001',
    })
    expect(card('Owed')).toHaveTextContent('$0.00')
    expect(card('Paid')).toHaveTextContent('$3,700.00')
    expect(within(fees()).getByText(/ACH-9001/)).toBeInTheDocument()
  })

  it('cancels a pending fee after confirming, and a paid fee can only be viewed', async () => {
    const user = userEvent.setup()
    realtor()
    const { store } = renderWithStore(<ReferralFeesPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for fee of Victor Santos' }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Mark paid' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Cancel fee' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await openMenu(user, 'fee of Lena Fischer', 'Cancel fee')
    const confirm = await screen.findByRole('alertdialog', { name: 'Cancel this fee?' })
    await user.click(within(confirm).getByRole('button', { name: 'Cancel fee' }))
    await waitFor(() =>
      expect(state(store).fees.find((f) => f.id === 'referral_fee_003')?.status).toBe('CANCELLED'),
    )
    expect(card('Owed')).toHaveTextContent('$0.00')
    expect(card('Ready for a fee')).toHaveTextContent('1')
  })

  it('lets someone who may not change fees view a fee, and nothing more', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/realtor/referral-fees'
    signIn('user_020', { roleId: 'role_without_any_permission' })
    renderWithStore(<ReferralFeesPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for fee of Lena Fischer' }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Mark paid' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Cancel fee' })).not.toBeInTheDocument()
  })
})

describe('Deals', () => {
  it('lists nothing while every closed deal that earns a fee has its fee', () => {
    mortgage('view=deals')
    renderWithStore(<ReferralFeesPage />)
    expect(screen.getByText('Every closed deal that earns a fee already has one.')).toBeInTheDocument()
    expect(screen.getByText('No open deal from a paid partner.')).toBeInTheDocument()
  })

  it('lists a closed deal whose fee was cancelled, with what it earns, and makes the fee after confirming', async () => {
    const user = userEvent.setup()
    realtor('view=deals')
    const store = makeStore()
    store.dispatch(feeCancelled({ id: 'referral_fee_003', tenantId: 'tenant_002' }))
    renderWithStore(<ReferralFeesPage />, store)
    const ready = screen.getByRole('table', { name: 'Deals ready for a fee' })
    const row = within(ready).getAllByRole('row')[1]
    expect(row).toHaveTextContent('transaction_003')
    expect(row).toHaveTextContent('Lena Fischer')
    expect(row).toHaveTextContent('$500.00 per closing')
    await user.click(within(row).getByRole('button', { name: 'Make the fee for transaction_003' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Make this fee?' })
    expect(confirm).toHaveTextContent('Lena Fischer earns $500.00 on transaction_003')
    await user.click(within(confirm).getByRole('button', { name: 'Make fee' }))
    await waitFor(() =>
      expect(state(store).fees.at(-1)).toMatchObject({
        transactionId: 'transaction_003',
        amount: 500,
        status: 'PENDING',
      }),
    )
    expect(screen.getByText('Every closed deal that earns a fee already has one.')).toBeInTheDocument()
    expect(card('Owed')).toHaveTextContent('$500.00')
  })

  it('lists an open deal of a partner who has just been given an agreement, with what it would earn', () => {
    mortgage('view=deals')
    const store = makeStore()
    store.dispatch(
      feeAgreementSaved({
        partnerId: 'partner_001',
        tenantId: 'tenant_001',
        crm: 'mortgage',
        enabled: true,
        type: 'PERCENTAGE',
        value: 1,
        byUserId: 'user_010',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    renderWithStore(<ReferralFeesPage />, store)
    const coming = screen.getByRole('table', { name: 'Deals that will earn a fee' })
    const row = within(coming).getAllByRole('row')[1]
    expect(row).toHaveTextContent('Nadia Kerr')
    expect(row).toHaveTextContent('Clear to close')
    expect(row).toHaveTextContent('$2,895.00')
  })

  it('offers no way to make a fee without the right', () => {
    pathHolder.current = '/team-admin/realtor/referral-fees'
    search.current = 'view=deals'
    signIn('user_020', { roleId: 'role_without_any_permission' })
    const store = makeStore()
    store.dispatch(feeCancelled({ id: 'referral_fee_003', tenantId: 'tenant_002' }))
    renderWithStore(<ReferralFeesPage />, store)
    expect(screen.queryByRole('button', { name: /Make the fee for/ })).not.toBeInTheDocument()
  })
})

describe('Agreements', () => {
  it('lists every partner with their agreement and what they are owed and paid', () => {
    mortgage('view=agreements')
    renderWithStore(<ReferralFeesPage />)
    const table = screen.getByRole('table', { name: 'Fee agreements' })
    expect(within(table).getAllByRole('row')).toHaveLength(5)
    const owen = within(table).getByText('Owen Blake').closest('tr') as HTMLElement
    expect(owen).toHaveTextContent('0.25% of the loan amount')
    expect(owen).toHaveTextContent('$770.00')
    expect(within(table).getByText('Nadia Kerr').closest('tr')).toHaveTextContent('No fee')
  })

  it('changes an agreement, which the partners page and the deals follow', async () => {
    const user = userEvent.setup()
    mortgage('view=agreements')
    const { store } = renderWithStore(<ReferralFeesPage />)
    await user.click(screen.getByRole('button', { name: 'Change the agreement of Tessa Monroe' }))
    const dialog = await screen.findByRole('dialog', { name: 'Fee agreement' })
    const amount = within(dialog).getByRole('textbox', { name: 'Amount ($)' })
    expect(amount).toHaveValue('250')
    await user.clear(amount)
    await user.type(amount, '300')
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }))
    await waitFor(() =>
      expect(state(store).partners.find((p) => p.id === 'partner_003')?.referralFeeValue).toBe(300),
    )
    expect(
      within(screen.getByRole('table', { name: 'Fee agreements' }))
        .getByText('Tessa Monroe')
        .closest('tr'),
    ).toHaveTextContent('$300.00 per closing')
    expect(state(store).fees).toHaveLength(4)
  })

  it('has no change button without the right', () => {
    pathHolder.current = '/team-admin/mortgage/referral-fees'
    search.current = 'view=agreements'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<ReferralFeesPage />)
    expect(screen.queryByRole('button', { name: /Change the agreement of/ })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/referral-fees'
    renderWithStore(<ReferralFeesPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Referral Fees' })).not.toBeInTheDocument()
  })
})

describe('View details', () => {
  it('has View details in the action column of every fee, paid, pending or cancelled', () => {
    realtor()
    renderWithStore(<ReferralFeesPage />)
    const rows = within(fees()).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(1)
    for (const row of rows)
      expect(within(row).getByRole('button', { name: /^Actions for/ })).toBeInTheDocument()
  })

  it('opens a paid fee in full, with the deal, the agreement and the payment', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<ReferralFeesPage />)
    await openMenu(user, 'fee of Victor Santos', 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Fee of Victor Santos/ })
    expect(dialog).toHaveTextContent('Paid')
    expect(dialog).toHaveTextContent('Worked out as')
    expect(dialog).toHaveTextContent('Payment reference')
    expect(dialog).toHaveTextContent('The deal')
    expect(dialog).toHaveTextContent('Transaction')
    expect(dialog).toHaveTextContent('Nothing was paid from here')
    expect(within(dialog).getByRole('link', { name: 'Victor Santos' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/team-admin\/realtor\/referral-partners\/.+/),
    )
    expect(within(dialog).queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Cancel fee' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: /^Fee of/ })).not.toBeInTheDocument()
  })

  it('links the deal of a fee to its own page, in the CRM it is in', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<ReferralFeesPage />)
    await openMenu(user, 'fee of Victor Santos', 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Fee of Victor Santos/ })
    expect(within(dialog).getByRole('link', { name: /^transaction_/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/team-admin\/realtor\/listings-transactions\/transactions\/transaction_/),
    )
  })

  it('opens a pending fee with Mark paid and Cancel fee for a person who may, which lead to the same dialogs', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<ReferralFeesPage />)
    await openMenu(user, 'fee of Lena Fischer', 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Fee of Lena Fischer/ })
    expect(dialog).toHaveTextContent('Pending')
    expect(dialog).toHaveTextContent('Not paid yet')
    await user.click(within(dialog).getByRole('button', { name: 'Mark paid' }))
    expect(await screen.findByRole('dialog', { name: 'Mark this fee paid' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /^Fee of Lena Fischer/ })).not.toBeInTheDocument()
  })

  it('does not offer a person who may not change fees a way to pay or cancel one', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/realtor/referral-fees'
    signIn('user_020', { roleId: 'role_without_any_permission' })
    renderWithStore(<ReferralFeesPage />)
    await openMenu(user, 'fee of Lena Fischer', 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Fee of Lena Fischer/ })
    expect(within(dialog).queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Cancel fee' })).not.toBeInTheDocument()
  })

  it('shows a cancelled fee as cancelled and never paid', async () => {
    const user = userEvent.setup()
    realtor()
    const { store } = renderWithStore(<ReferralFeesPage />)
    await openMenu(user, 'fee of Lena Fischer', 'Cancel fee')
    await user.click(
      within(await screen.findByRole('alertdialog', { name: 'Cancel this fee?' })).getByRole('button', {
        name: 'Cancel fee',
      }),
    )
    await waitFor(() =>
      expect(state(store).fees.find((f) => f.id === 'referral_fee_003')?.status).toBe('CANCELLED'),
    )
    await openMenu(user, 'fee of Lena Fischer', 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Fee of Lena Fischer/ })
    expect(dialog).toHaveTextContent('Cancelled')
    expect(dialog).toHaveTextContent('Cancelled, never paid')
    expect(within(dialog).queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument()
  })

  it('works in the Mortgage CRM, where a deal is a loan file', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReferralFeesPage />)
    const first = within(fees()).getAllByRole('row').slice(1)[0]
    await user.click(within(first).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    const dialog = await screen.findByRole('dialog', { name: /^Fee of/ })
    expect(dialog).toHaveTextContent('Loan file')
    expect(within(dialog).getByRole('link', { name: /^BP-/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/team-admin\/mortgage\/loan-files\/loan_/),
    )
    expect(dialog).not.toHaveTextContent(/undefined|null|NaN/)
  })

  it('opens a deal that will earn a fee, from the Deals view', async () => {
    const user = userEvent.setup()
    mortgage('view=deals')
    const store = makeStore()
    store.dispatch(
      feeAgreementSaved({
        partnerId: 'partner_001',
        tenantId: 'tenant_001',
        crm: 'mortgage',
        enabled: true,
        type: 'PERCENTAGE',
        value: 1,
        byUserId: 'user_010',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    renderWithStore(<ReferralFeesPage />, store)
    const coming = screen.getByRole('table', { name: 'Deals that will earn a fee' })
    const first = within(coming).getAllByRole('row').slice(1)[0]
    await user.click(within(first).getByRole('button', { name: /^View details of / }))
    const dialog = await screen.findByRole('dialog', { name: /^Loan file/ })
    expect(dialog).toHaveTextContent('Nadia Kerr')
    expect(dialog).toHaveTextContent('Fee it would earn')
    expect(dialog).toHaveTextContent('$2,895.00')
    expect(dialog).toHaveTextContent('A fee can be made once the deal closes.')
    expect(within(dialog).queryByRole('button', { name: 'Make fee' })).not.toBeInTheDocument()
  })

  it('opens a closed deal with no fee, with Make fee in it, which asks before it makes one', async () => {
    const user = userEvent.setup()
    realtor('view=deals')
    const store = makeStore()
    store.dispatch(feeCancelled({ id: 'referral_fee_003', tenantId: 'tenant_002' }))
    renderWithStore(<ReferralFeesPage />, store)
    const fewBefore = state(store).fees.length
    const ready = screen.getByRole('table', { name: 'Deals ready for a fee' })
    const row = within(ready).getAllByRole('row')[1]
    await user.click(within(row).getByRole('button', { name: 'View details of transaction_003' }))
    const dialog = await screen.findByRole('dialog', { name: /^Transaction transaction_003/ })
    expect(dialog).toHaveTextContent('Lena Fischer')
    expect(dialog).toHaveTextContent('Fee it earns')
    expect(dialog).toHaveTextContent('$500.00')
    expect(dialog).toHaveTextContent('Cancelled')
    await user.click(within(dialog).getByRole('button', { name: 'Make fee' }))
    expect(await screen.findByRole('alertdialog', { name: 'Make this fee?' })).toBeInTheDocument()
    expect(state(store).fees.find((x) => x.id === 'referral_fee_003')?.status).toBe('CANCELLED')
    expect(state(store).fees).toHaveLength(fewBefore)
  })

  it('does not offer a role without the right a way to make a fee from a deal', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/realtor/referral-fees'
    search.current = 'view=deals'
    signIn('user_020', { roleId: 'role_without_any_permission' })
    const store = makeStore()
    store.dispatch(feeCancelled({ id: 'referral_fee_003', tenantId: 'tenant_002' }))
    renderWithStore(<ReferralFeesPage />, store)
    await user.click(screen.getByRole('button', { name: 'View details of transaction_003' }))
    const dialog = await screen.findByRole('dialog', { name: /^Transaction transaction_003/ })
    expect(within(dialog).queryByRole('button', { name: 'Make fee' })).not.toBeInTheDocument()
  })

  it('links each agreement to its partner’s own page', () => {
    realtor('view=agreements')
    renderWithStore(<ReferralFeesPage />)
    const table = screen.getByRole('table', { name: 'Fee agreements' })
    const first = within(table).getAllByRole('row').slice(1)[0]
    expect(within(first).getByRole('link', { name: /^View details of / })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/team-admin\/realtor\/referral-partners\/.+/),
    )
  })
})
