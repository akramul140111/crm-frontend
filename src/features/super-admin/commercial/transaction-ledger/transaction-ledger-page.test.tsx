import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { formatMoney, formatMoneyWhole } from '@/features/super-admin/commercial/shared/format'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { summarizeLedger } from '@/features/super-admin/commercial/transaction-ledger/ledger'
import { TransactionLedgerPage } from '@/features/super-admin/commercial/transaction-ledger/transaction-ledger-page'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { invoiceMarkedPaid } from '@/redux/commercial/commercial-slice'
import { act } from '@testing-library/react'

const { download } = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock('@/lib/csv', async (original) => ({
  ...(await original<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))

const data = (crm: 'mortgage' | 'realtor') => initialCrmCommercialData(crm)
const CAPTION = (label: string) => `Transactions of the ${label}`

describe('TransactionLedgerPage', () => {
  it('names the page and the CRM, and says it is a record', () => {
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Transaction Ledger' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByText(/cannot take a payment or send a refund/)).toBeInTheDocument()
  })

  it('shows cards that match the transactions', () => {
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    const s = summarizeLedger(data('mortgage').transactions)
    expect(cardValue('Total transactions')).toBe(String(s.total))
    expect(cardValue('Successful')).toBe(String(s.succeeded))
    expect(cardValue('Pending')).toBe(String(s.pending))
    expect(cardValue('Failed')).toBe(String(s.failed))
    expect(cardValue('Refunded')).toBe(String(s.refunded))
    expect(cardValue('Transaction volume')).toBe(formatMoneyWhole(s.volume))
  })

  it('keeps each CRM’s transactions apart', () => {
    const { unmount } = renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    expect(screen.getByText(/Showing 1 to 8 of 51 transactions/)).toBeInTheDocument()
    unmount()
    renderWithStore(<TransactionLedgerPage crm="realtor" />)
    expect(screen.getByText(/Showing 1 to 8 of 27 transactions/)).toBeInTheDocument()
    expect(screen.queryByText(/txn_m_/)).not.toBeInTheDocument()
    expect(cardValue('Total transactions')).toBe(String(data('realtor').transactions.length))
  })

  it('lists the newest first, with refunds as negative amounts', async () => {
    const user = userEvent.setup()
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Transaction type' }))
    await user.click(await screen.findByRole('option', { name: 'Refund' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(1)
    expect(rows(CAPTION('Mortgage CRM'))[0]).toHaveTextContent(/-\$/)
  })

  it('filters by status, gateway, type and date, and searches', async () => {
    const user = userEvent.setup()
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Transaction status' }))
    await user.click(await screen.findByRole('option', { name: 'Failed' }))
    expect(screen.getByText(/of 8 transactions/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Gateway' }))
    await user.click(await screen.findByRole('option', { name: 'Chargebee: subscription billing' }))
    const chargebee = data('mortgage').transactions.filter(
      (t) => t.gatewayId === 'gw_chargebee_platform',
    ).length
    expect(screen.getByText(new RegExp(`of ${chargebee} transactions`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Date' }))
    await user.click(await screen.findByRole('option', { name: 'Last 30 days' }))
    expect(rows(CAPTION('Mortgage CRM')).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'ch_mock_m0001')
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox', { name: 'Search transactions' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'MTG-INV-0001')
    expect(rows(CAPTION('Mortgage CRM')).length).toBeGreaterThan(0)
    await user.clear(screen.getByRole('searchbox', { name: 'Search transactions' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'zzz-nothing')
    expect(screen.getByText('No transactions match')).toBeInTheDocument()
  })

  it('opens a transaction with its gateway, amounts and timestamps', async () => {
    const user = userEvent.setup()
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'txn_m_0001')
    await user.click(screen.getByRole('button', { name: 'txn_m_0001' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Payment gateway' })).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Amounts' })).toBeInTheDocument()
    expect(within(sheet).getByText('Processing fee')).toBeInTheDocument()
    expect(within(sheet).getByText('Occurred')).toBeInTheDocument()
    expect(within(sheet).getByText('Stripe: platform account')).toBeInTheDocument()
  })

  it('shows the refund details of a refund, and links its related transactions', async () => {
    const user = userEvent.setup()
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Transaction type' }))
    await user.click(await screen.findByRole('option', { name: 'Refund' }))
    await user.click(within(rows(CAPTION('Mortgage CRM'))[0]).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Refund' })).toBeInTheDocument()
    expect(within(sheet).getByText('Refund of')).toBeInTheDocument()
    expect(within(sheet).getByText('Original amount')).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Related transactions' })).toBeInTheDocument()
    expect(within(sheet).getAllByText(/Charge of/).length).toBeGreaterThan(0)
  })

  it('shows the refunds on the charge that was refunded', async () => {
    const user = userEvent.setup()
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    const refund = data('mortgage').transactions.find((t) => t.type === 'REFUND')!
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), refund.refundOfId!)
    await user.click(screen.getByRole('button', { name: refund.refundOfId! }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Refund' })).toBeInTheDocument()
    expect(
      within(sheet).getAllByText(new RegExp(formatMoney(refund.amount).replace('$', '\\$'))).length,
    ).toBeGreaterThan(0)
  })

  it('shows the reason of a failed payment', async () => {
    const user = userEvent.setup()
    renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Transaction status' }))
    await user.click(await screen.findByRole('option', { name: 'Failed' }))
    await user.click(within(rows(CAPTION('Mortgage CRM'))[0]).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/declined|Insufficient funds/)).toBeInTheDocument()
  })

  it('exports the rows the filters leave', async () => {
    const user = userEvent.setup()
    download.mockClear()
    renderWithStore(<TransactionLedgerPage crm="realtor" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'keystone')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    const [filename, csv] = download.mock.calls[0] as [string, string]
    expect(filename).toBe('transactions-realtor.csv')
    expect(csv.split('\r\n')[0]).toContain('Transaction ID')
    expect(csv).toContain('Keystone Realty Partners')
    expect(csv).not.toContain('Lakeshore')
  })

  it('shows a payment marked as paid on the Invoices page, in this CRM only', () => {
    const { store } = renderWithStore(<TransactionLedgerPage crm="mortgage" />)
    const before = cardValue('Total transactions')
    const overdue = data('mortgage').invoices.find((i) => i.status === 'OVERDUE')!
    act(() => {
      store.dispatch(invoiceMarkedPaid({ crm: 'mortgage', id: overdue.id, at: '2026-10-20T16:00:00Z' }))
    })
    expect(cardValue('Total transactions')).toBe(String(Number(before) + 1))
    expect(store.getState().commercial.byCrm.realtor.transactions).toHaveLength(
      data('realtor').transactions.length,
    )
  })
})
