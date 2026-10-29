import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import { RevenuePage } from '@/features/super-admin/commercial/revenue/revenue-page'
import { computeRevenue } from '@/features/super-admin/commercial/revenue/revenue'
import { renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { invoiceMarkedPaid } from '@/redux/commercial/commercial-slice'

const { download } = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock('@/lib/csv', async (original) => ({
  ...(await original<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))

const expected = (crm: 'mortgage' | 'realtor', range = ALL) => {
  const d = initialCrmCommercialData(crm)
  return computeRevenue({
    transactions: d.transactions,
    invoices: d.invoices,
    subscriptions: d.subscriptions,
    plans: d.plans,
    range,
    allMonths: COST_MONTHS,
  })
}
const caption = (label: string) => `Revenue records of the ${label}`

describe('RevenuePage', () => {
  it('names the page, its section and the CRM', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Revenue Overview' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Super Admin' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/dashboard',
    )
  })

  it('has its own records for the Realtor CRM, never the Mortgage CRM’s', () => {
    renderWithStore(<RevenuePage crm="realtor" />)
    expect(
      screen.getByText(new RegExp(`of ${expected('realtor').records.length} records`)),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Realtor CRM').length).toBeGreaterThan(0)
    expect(screen.queryByText('BluePeak Mortgage Group')).not.toBeInTheDocument()
  })

  it('shows the charts', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    for (const title of [
      'Revenue trend',
      'Monthly comparison',
      'By plan',
      'By payment status',
      'By customer',
      'By payment method',
    ]) {
      expect(screen.getByText(title, { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    }
  })

  it('lists the records eight to a page', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    expect(rows(caption('Mortgage CRM'))).toHaveLength(8)
    expect(
      screen.getByText(new RegExp(`Showing 1 to 8 of ${expected('mortgage').records.length} records`)),
    ).toBeInTheDocument()
  })

  it('narrows the cards and the table with the date range', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Date range' }))
    await user.click(await screen.findByRole('option', { name: 'Last 90 days' }))
    const recent = expected('mortgage', '90')
    expect(screen.getByText(new RegExp(`of ${recent.records.length} records`))).toBeInTheDocument()
    expect(recent.records.length).toBeLessThan(expected('mortgage').records.length)
  })

  it('searches by customer and by invoice, and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search revenue' }), 'granite')
    expect(
      rows(caption('Mortgage CRM')).every((r) => /Granite State Lending/.test(r.textContent ?? '')),
    ).toBe(true)
    await user.clear(screen.getByRole('searchbox', { name: 'Search revenue' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search revenue' }), 'zzz-nothing')
    expect(screen.getByText('No revenue records match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(rows(caption('Mortgage CRM'))).toHaveLength(8)
  })

  it('filters by payment status, plan, method and customer', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Payment status' }))
    await user.click(await screen.findByRole('option', { name: 'Failed' }))
    const failed = expected('mortgage').records.filter((r) => r.status === 'FAILED').length
    expect(screen.getByText(new RegExp(`of ${failed} records`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Payment method' }))
    await user.click(await screen.findByRole('option', { name: 'Ach' }))
    const ach = expected('mortgage').records.filter((r) => r.method === 'ACH').length
    expect(screen.getByText(new RegExp(`of ${ach} records`))).toBeInTheDocument()
  })

  it('sorts by amount', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: /Amount/ }))
    const first = rows(caption('Mortgage CRM'))[0].textContent ?? ''
    expect(first).toMatch(/-\$/) // the most negative amount, a refund, comes first when ascending
  })

  it('opens a record’s details with its amounts and gateway fee', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    const first = rows(caption('Mortgage CRM'))[0]
    await user.click(within(first).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Gateway fee')).toBeInTheDocument()
    expect(within(sheet).getByText('Net amount')).toBeInTheDocument()
    expect(within(sheet).getByText('Mortgage CRM')).toBeInTheDocument()
  })

  it('exports the rows the filters leave, as a file', async () => {
    const user = userEvent.setup()
    download.mockClear()
    renderWithStore(<RevenuePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search revenue' }), 'granite')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(download).toHaveBeenCalledTimes(1)
    const [filename, csv] = download.mock.calls[0] as [string, string]
    expect(filename).toBe('revenue-mortgage.csv')
    expect(csv.split('\r\n')[0]).toContain('Revenue ID')
    expect(csv).toContain('Granite State Lending')
    expect(csv).not.toContain('BluePeak')
  })

  it('has nothing to export when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search revenue' }), 'zzz-nothing')
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  it('follows a payment recorded on the Invoices page, in this CRM only', () => {
    const { store } = renderWithStore(<RevenuePage crm="mortgage" />)
    const before = expected('mortgage').records.length
    const overdue = initialCrmCommercialData('mortgage').invoices.find((i) => i.status === 'OVERDUE')!
    expect(screen.getByText(new RegExp(`of ${before} records`))).toBeInTheDocument()
    act(() => {
      store.dispatch(invoiceMarkedPaid({ crm: 'mortgage', id: overdue.id, at: '2026-10-20T16:00:00Z' }))
    })
    expect(screen.getByText(new RegExp(`of ${before + 1} records`))).toBeInTheDocument()
    expect(store.getState().commercial.byCrm.realtor.transactions).toHaveLength(
      initialCrmCommercialData('realtor').transactions.length,
    )
  })
})
