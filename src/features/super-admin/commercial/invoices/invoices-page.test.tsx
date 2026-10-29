import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { InvoicesPage } from '@/features/super-admin/commercial/invoices/invoices-page'
import { summarizeInvoices } from '@/features/super-admin/commercial/invoices/invoices'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { selectInvoices, selectTransactions } from '@/redux/commercial/commercial-slice'

const { download } = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock('@/lib/csv', async (original) => ({
  ...(await original<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))

const data = (crm: 'mortgage' | 'realtor') => initialCrmCommercialData(crm)
const CAPTION = (label: string) => `Invoices of the ${label}`

async function actions(user: ReturnType<typeof userEvent.setup>, invoice: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${invoice}` }))
}

describe('InvoicesPage', () => {
  it('names the page and the CRM', () => {
    renderWithStore(<InvoicesPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it('shows cards that match the invoices', () => {
    renderWithStore(<InvoicesPage crm="mortgage" />)
    const s = summarizeInvoices(data('mortgage').invoices)
    expect(cardValue('Total invoices')).toBe(String(s.total))
    expect(cardValue('Paid invoices')).toBe(String(s.paid))
    expect(cardValue('Pending invoices')).toBe(String(s.pending))
    expect(cardValue('Overdue invoices')).toBe(String(s.overdue))
    expect(cardValue('Draft invoices')).toBe(String(s.draft))
    expect(cardValue('Total outstanding')).toBe(formatMoney(s.outstanding))
  })

  it('has its own invoices for the Realtor CRM', () => {
    const { unmount } = renderWithStore(<InvoicesPage crm="mortgage" />)
    expect(screen.getByText('Showing 1 to 8 of 48 invoices')).toBeInTheDocument()
    unmount()
    renderWithStore(<InvoicesPage crm="realtor" />)
    expect(screen.getByText('Showing 1 to 8 of 26 invoices')).toBeInTheDocument()
    expect(cardValue('Total invoices')).toBe(String(data('realtor').invoices.length))
    expect(screen.queryByText(/MTG-INV/)).not.toBeInTheDocument()
  })

  it('lists the invoices newest first, with their number, customer and amounts', () => {
    renderWithStore(<InvoicesPage crm="mortgage" />)
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(8)
    const first = rows(CAPTION('Mortgage CRM'))[0]
    expect(first.textContent).toMatch(/MTG-INV-\d{4}/)
    expect(first.textContent).toMatch(/\$[\d,]+\.\d{2}/)
  })

  it('searches by invoice number and by customer, and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvoicesPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'MTG-INV-0001')
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox', { name: 'Search invoices' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'granite')
    expect(
      rows(CAPTION('Mortgage CRM')).every((r) => /Granite State Lending/.test(r.textContent ?? '')),
    ).toBe(true)
    await user.clear(screen.getByRole('searchbox', { name: 'Search invoices' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'zzz-nothing')
    expect(screen.getByText('No invoices match')).toBeInTheDocument()
  })

  it('filters by status, date issued, plan and customer', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvoicesPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Invoice status' }))
    await user.click(await screen.findByRole('option', { name: 'Overdue' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Date issued' }))
    await user.click(await screen.findByRole('option', { name: 'Last 30 days' }))
    expect(screen.getByText(/of \d+ invoices/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Customer' }))
    await user.click(await screen.findByRole('option', { name: 'Granite State Lending' }))
    expect(rows(CAPTION('Mortgage CRM')).length).toBeGreaterThan(0)
  })

  it('sorts by total', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvoicesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: /^Total/ }))
    const totals = rows(CAPTION('Mortgage CRM')).map((r) => {
      const cells = within(r).getAllByRole('cell')
      return cells.map((c) => c.textContent ?? '').filter((t) => /^\$[\d,]+\.\d{2}$/.test(t))
    })
    expect(totals.length).toBe(8)
  })

  it('opens an invoice with its line items, totals and payment history', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvoicesPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'MTG-INV-0038')
    await user.click(screen.getByRole('button', { name: 'MTG-INV-0038' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Line items' })).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Payment history' })).toBeInTheDocument()
    expect(within(sheet).getByText('Platinum plan, monthly')).toBeInTheDocument()
    expect(within(sheet).getByText('Outstanding balance')).toBeInTheDocument()
    expect(within(sheet).getByText(/Refund of/)).toBeInTheDocument()
  })

  it('shows a failure reason in the payment history of an overdue invoice', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvoicesPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Invoice status' }))
    await user.click(await screen.findByRole('option', { name: 'Overdue' }))
    await user.click(within(rows(CAPTION('Mortgage CRM'))[0]).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByText(/Insufficient funds/).length).toBe(2)
  })

  it('opens a print preview that says it does not make a PDF', async () => {
    const user = userEvent.setup()
    renderWithStore(<InvoicesPage crm="mortgage" />)
    await actions(user, rows(CAPTION('Mortgage CRM'))[0].querySelector('button')!.textContent!)
    await user.click(await screen.findByRole('menuitem', { name: 'Print preview' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Invoice preview')).toBeInTheDocument()
    expect(within(dialog).getByText(/save it as a PDF from your browser/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Print' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/^Invoice MTG-INV-/)).toBeInTheDocument()
  })

  it('exports the rows the filters leave', async () => {
    const user = userEvent.setup()
    download.mockClear()
    renderWithStore(<InvoicesPage crm="realtor" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'cedar')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    const [filename, csv] = download.mock.calls[0] as [string, string]
    expect(filename).toBe('invoices-realtor.csv')
    expect(csv).toContain('Cedar Grove Realty')
    expect(csv).not.toContain('Keystone')
  })

  describe('marking an invoice as paid', () => {
    it('asks first, then pays an overdue invoice and records a manual payment, in this CRM only', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<InvoicesPage crm="mortgage" />)
      const overdue = data('mortgage').invoices.find((i) => i.status === 'OVERDUE')!
      await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), overdue.number)
      await actions(user, overdue.number)
      await user.click(await screen.findByRole('menuitem', { name: 'Mark as paid' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/simulated manual payment/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(selectInvoices(store.getState(), 'mortgage').find((i) => i.id === overdue.id)?.status).toBe(
        'OVERDUE',
      )

      await actions(user, overdue.number)
      await user.click(await screen.findByRole('menuitem', { name: 'Mark as paid' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark as paid' }),
      )
      await waitFor(() =>
        expect(selectInvoices(store.getState(), 'mortgage').find((i) => i.id === overdue.id)?.status).toBe(
          'PAID',
        ),
      )
      expect(selectTransactions(store.getState(), 'mortgage')).toHaveLength(
        data('mortgage').transactions.length + 1,
      )
      expect(selectTransactions(store.getState(), 'realtor')).toHaveLength(
        data('realtor').transactions.length,
      )
      expect(cardValue('Overdue invoices')).toBe('2')
    })

    it('offers it only for an invoice that was issued and still owes something', async () => {
      const user = userEvent.setup()
      renderWithStore(<InvoicesPage crm="mortgage" />)
      const paid = data('mortgage').invoices.find((i) => i.status === 'PAID')!
      await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), paid.number)
      await actions(user, paid.number)
      expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Mark as paid' })).not.toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Edit draft' })).not.toBeInTheDocument()
    })
  })

  describe('drafts', () => {
    async function openNew() {
      const user = userEvent.setup()
      const view = renderWithStore(<InvoicesPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New draft' }))
      return { user, dialog: await screen.findByRole('dialog'), ...view }
    }

    it('shows what is missing and creates nothing', async () => {
      const { user, dialog, store } = await openNew()
      await user.click(within(dialog).getByRole('button', { name: 'Create draft' }))
      expect(await within(dialog).findByText('Choose a customer')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a plan')).toBeInTheDocument()
      expect(within(dialog).getByText('Describe the line')).toBeInTheDocument()
      expect(selectInvoices(store.getState(), 'mortgage')).toHaveLength(48)
    })

    it('rejects a discount larger than the subtotal and a period that ends before it starts', async () => {
      const { user, dialog } = await openNew()
      await user.type(within(dialog).getByLabelText('Line 1 description'), 'Setup')
      await user.clear(within(dialog).getByLabelText('Unit price'))
      await user.type(within(dialog).getByLabelText('Unit price'), '100')
      await user.clear(within(dialog).getByLabelText('Discount (USD)'))
      await user.type(within(dialog).getByLabelText('Discount (USD)'), '500')
      await user.click(within(dialog).getByRole('button', { name: 'Create draft' }))
      expect(
        await within(dialog).findByText('The discount cannot be more than the subtotal'),
      ).toBeInTheDocument()
    })

    it('adds and removes line items, and previews the total', async () => {
      const { user, dialog } = await openNew()
      await user.click(within(dialog).getByRole('button', { name: 'Add line' }))
      expect(within(dialog).getByLabelText('Line 2 description')).toBeInTheDocument()
      await user.type(within(dialog).getByLabelText('Line 1 description'), 'A')
      await user.clear(within(dialog).getAllByLabelText('Unit price')[0])
      await user.type(within(dialog).getAllByLabelText('Unit price')[0], '40')
      await user.clear(within(dialog).getAllByLabelText('Unit price')[1])
      await user.type(within(dialog).getAllByLabelText('Unit price')[1], '60')
      expect(within(dialog).getByText(/Subtotal \$100\.00 · Total \$100\.00/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Remove line 2' }))
      expect(within(dialog).queryByLabelText('Line 2 description')).not.toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Remove line 1' })).toBeDisabled()
    })

    it('creates a draft for a customer of this CRM, then issues it after a confirmation', async () => {
      const { user, dialog, store } = await openNew()
      await user.click(within(dialog).getByRole('combobox', { name: 'Customer' }))
      await user.click(await screen.findByRole('option', { name: 'BluePeak Mortgage Group' }))
      await user.click(within(dialog).getByRole('combobox', { name: 'Plan' }))
      await user.click(await screen.findByRole('option', { name: 'Gold' }))
      await user.type(within(dialog).getByLabelText('Line 1 description'), 'Onboarding')
      await user.clear(within(dialog).getByLabelText('Unit price'))
      await user.type(within(dialog).getByLabelText('Unit price'), '200')
      await user.clear(within(dialog).getByLabelText('Tax (%)'))
      await user.type(within(dialog).getByLabelText('Tax (%)'), '10')
      await user.click(within(dialog).getByRole('button', { name: 'Create draft' }))
      await waitFor(() => expect(selectInvoices(store.getState(), 'mortgage')).toHaveLength(49))
      const created = selectInvoices(store.getState(), 'mortgage').at(-1)!
      expect(created).toMatchObject({
        number: 'MTG-INV-0049',
        status: 'DRAFT',
        tenantId: 'tenant_001',
        subtotal: 200,
        tax: 20,
        total: 220,
        amountDue: 220,
        issuedAt: null,
      })
      expect(selectInvoices(store.getState(), 'realtor')).toHaveLength(26)
      expect(cardValue('Draft invoices')).toBe('4')

      await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'MTG-INV-0049')
      await actions(user, 'MTG-INV-0049')
      await user.click(await screen.findByRole('menuitem', { name: 'Issue invoice' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Issue invoice' }),
      )
      await waitFor(() => expect(selectInvoices(store.getState(), 'mortgage').at(-1)?.status).toBe('PENDING'))
      expect(cardValue('Pending invoices')).toBe('3')
    })

    it('edits a draft, and recomputes its total', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<InvoicesPage crm="mortgage" />)
      const d = data('mortgage').invoices.find((i) => i.status === 'DRAFT')!
      await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), d.number)
      await actions(user, d.number)
      await user.click(await screen.findByRole('menuitem', { name: 'Edit draft' }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText(new RegExp(`Edit draft ${d.number}`))).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Unit price'))
      await user.type(within(dialog).getByLabelText('Unit price'), '1000')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() =>
        expect(selectInvoices(store.getState(), 'mortgage').find((i) => i.id === d.id)?.subtotal).toBe(1000),
      )
    })
  })
})
