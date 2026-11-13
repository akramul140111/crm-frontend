import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InvoicesPage } from '@/features/team-admin/billing/invoices-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { methodAdded, selectBillingState } from '@/redux/team-admin/billing-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

const download = vi.hoisted(() => vi.fn())
vi.mock('@/lib/csv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))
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

beforeEach(() => {
  resetSession()
  download.mockReset()
})

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage') => {
  pathHolder.current = `/team-admin/${crm}/invoices`
  signIn(userId)
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: 'Invoices' })

describe('Invoices', () => {
  it('lists the organization’s invoices, newest first, and none of another organization', () => {
    as('user_010')
    renderWithStore(<InvoicesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument()
    expect(card('Invoices')).toHaveTextContent('5')
    expect(card('Outstanding')).toHaveTextContent('$0.00')
    const rows = within(table()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(5)
    expect(rows[0]).toHaveTextContent('INV-2026-1005')
    expect(within(table()).queryByText('INV-2026-1010')).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own invoices', () => {
    as('user_020', 'realtor')
    renderWithStore(<InvoicesPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(table()).getByText('INV-2026-1010')).toBeInTheDocument()
    expect(within(table()).queryByText('INV-2026-1005')).not.toBeInTheDocument()
  })

  it('shows what is outstanding and has no pay button on a paid invoice', () => {
    as('user_040')
    renderWithStore(<InvoicesPage />)
    expect(card('Outstanding')).toHaveTextContent('$349.00')
    expect(screen.getByRole('button', { name: 'Pay invoice INV-2026-1016' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Pay invoice/ })).toHaveLength(1)
  })

  it('searches, filters by status and type, and resets', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<InvoicesPage />)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), '1005')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(within(table()).getAllByRole('row')).toHaveLength(6)
    await user.click(screen.getByRole('combobox', { name: 'Type' }))
    await user.click(await screen.findByRole('option', { name: 'Credit purchase' }))
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Open' }))
    expect(screen.getByText('No invoice matches.')).toBeInTheDocument()
  })

  it('filters by the day an invoice was issued, and refuses a range that runs backward', () => {
    as('user_010')
    renderWithStore(<InvoicesPage />)
    fireEvent.change(screen.getByLabelText('Issued from'), { target: { value: '2026-09-01' } })
    expect(within(table()).getAllByRole('row').length).toBeLessThan(6)
    fireEvent.change(screen.getByLabelText('Issued to'), { target: { value: '2026-08-01' } })
    expect(screen.getByRole('alert')).toHaveTextContent('The last day is before the first')
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  it('opens an invoice as a document, with its items, totals and payments', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<InvoicesPage />)
    await user.click(screen.getByRole('button', { name: 'Open invoice INV-2026-1001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Invoice INV-2026-1001' })
    const items = within(dialog).getByRole('table', { name: 'Invoice items' })
    expect(within(items).getByText('Platinum plan')).toBeInTheDocument()
    expect(within(items).getByText('Screen sharing add-on')).toBeInTheDocument()
    expect(within(dialog).getAllByText('$678.10', { selector: 'dd' }).length).toBeGreaterThan(0)
    const payments = within(dialog).getByRole('table', { name: 'Payments and adjustments' })
    expect(within(payments).getByText('Loyalty discount 10% on plan (July)')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /^Pay / })).not.toBeInTheDocument()
  })

  it('downloads the items of an invoice and prints it', async () => {
    const user = userEvent.setup()
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    as('user_010')
    renderWithStore(<InvoicesPage />)
    await user.click(screen.getByRole('button', { name: 'Open invoice INV-2026-1001' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Download CSV' }))
    expect(download).toHaveBeenCalledWith('INV-2026-1001.csv', expect.stringContaining('Platinum plan'))
    await user.click(within(dialog).getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalledTimes(1)
    print.mockRestore()
  })

  it('pays an unpaid invoice from the list', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<InvoicesPage />)
    await user.click(screen.getByRole('button', { name: 'Pay invoice INV-2026-1016' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pay invoice INV-2026-1016' })
    expect(within(dialog).getByLabelText('Pay with')).toHaveValue(
      selectBillingState(store.getState()).methods.find((m) => m.tenantId === 'tenant_004')!.id,
    )
    await user.click(within(dialog).getByRole('button', { name: 'Pay $349.00' }))
    expect(selectBillingState(store.getState()).invoices.find((i) => i.id === 'invoice_016')!.status).toBe(
      'PAID',
    )
    expect(card('Outstanding')).toHaveTextContent('$0.00')
    expect(screen.queryByRole('button', { name: 'Pay invoice INV-2026-1016' })).not.toBeInTheDocument()
  })

  it('pays from the invoice document', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<InvoicesPage />)
    await user.click(screen.getByRole('button', { name: 'Open invoice INV-2026-1016' }))
    await user.click(await screen.findByRole('button', { name: 'Pay $349.00' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pay invoice INV-2026-1016' })
    await user.click(within(dialog).getByRole('button', { name: 'Pay $349.00' }))
    expect(selectBillingState(store.getState()).invoices.find((i) => i.id === 'invoice_016')!.amountDue).toBe(
      0,
    )
  })

  it('keeps the invoice unpaid and says so when the payment is declined', async () => {
    const user = userEvent.setup()
    as('user_040')
    const { store } = renderWithStore(<InvoicesPage />)
    act(() => {
      store.dispatch(
        methodAdded({
          tenantId: 'tenant_004',
          byUserId: 'user_040',
          at: '2026-10-20T16:00:00Z',
          kind: 'CARD',
          brand: 'Visa',
          last4: '9995',
          expMonth: 12,
          expYear: 2030,
          holder: 'A',
          bankName: null,
          makeDefault: true,
        }),
      )
    })
    await user.click(screen.getByRole('button', { name: 'Pay invoice INV-2026-1016' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Pay $349.00' }))
    const billing = selectBillingState(store.getState())
    expect(billing.invoices.find((i) => i.id === 'invoice_016')).toMatchObject({
      status: 'OPEN',
      amountDue: 349,
    })
    expect(billing.payments.at(-1)).toMatchObject({
      status: 'FAILED',
      failureReason: 'Insufficient funds (mock)',
    })
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'PAYMENT_FAILED',
      entityId: 'invoice_016',
    })
    expect(screen.getByRole('dialog', { name: 'Pay invoice INV-2026-1016' })).toBeInTheDocument()
  })

  it('asks for a method before paying when there is none to choose', async () => {
    const user = userEvent.setup()
    as('user_040')
    renderWithStore(<InvoicesPage />)
    await user.click(screen.getByRole('button', { name: 'Pay invoice INV-2026-1016' }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Pay with'), '')
    await user.click(within(dialog).getByRole('button', { name: 'Pay $349.00' }))
    expect(within(dialog).getByText('Choose how to pay.')).toBeInTheDocument()
  })

  it('exports the invoices shown and writes the export in the audit log', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<InvoicesPage />)
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(download).toHaveBeenCalledTimes(1)
    expect(download.mock.calls[0][1]).toContain('INV-2026-1005')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'BULK_EXPORT',
      category: 'DATA_EXPORT',
    })
  })

  it('hides paying and exporting from a person without the permissions', () => {
    as('user_040')
    signIn('user_040', { roleId: 'role_without_any_permission' })
    renderWithStore(<InvoicesPage />)
    expect(screen.queryByRole('button', { name: /^Pay invoice/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open invoice INV-2026-1016' })).toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<InvoicesPage />)
    expect(screen.queryByRole('heading', { name: 'Invoices' })).not.toBeInTheDocument()
  })
})
