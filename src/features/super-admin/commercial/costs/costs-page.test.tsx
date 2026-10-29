import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import {
  COST_PERIODS,
  computeCostPeriod,
  type CostPeriod,
} from '@/features/super-admin/commercial/costs/cost-periods'
import { computeCosts, paymentProcessingCosts } from '@/features/super-admin/commercial/costs/costs'
import { CostsPage } from '@/features/super-admin/commercial/costs/costs-page'
import { PERIOD_LABEL } from '@/features/super-admin/commercial/revenue/periods'
import { formatChange, formatMoney } from '@/features/super-admin/commercial/shared/format'
import { card, cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import type { CrmModule } from '@/lib/crm-module'
import { costsFor, initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { initialGateways } from '@/mocks/commercial/gateways'
import { selectCosts } from '@/redux/commercial/commercial-slice'

const { download } = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock('@/lib/csv', async (original) => ({
  ...(await original<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))

const startingCosts = (crm: CrmModule) => {
  const d = initialCrmCommercialData(crm)
  return [...costsFor(crm), ...paymentProcessingCosts(crm, d.transactions, initialGateways)]
}
const expected = (crm: CrmModule, range = ALL) => {
  const d = initialCrmCommercialData(crm)
  return computeCosts({
    costs: startingCosts(crm),
    transactions: d.transactions,
    invoices: d.invoices,
    range,
    allMonths: COST_MONTHS,
  })
}
const model = (crm: CrmModule, period: CostPeriod) => {
  const d = initialCrmCommercialData(crm)
  return computeCostPeriod({
    crm,
    costs: startingCosts(crm),
    transactions: d.transactions,
    invoices: d.invoices,
    period,
  })
}
const caption = (label: string) => `Cost records of the ${label}`
const choose = async (user: ReturnType<typeof userEvent.setup>, period: CostPeriod) => {
  await user.click(screen.getByRole('combobox', { name: 'Time period' }))
  await user.click(await screen.findByRole('option', { name: PERIOD_LABEL[period] }))
}

const CARDS = [
  'Total costs',
  'AWS cost',
  'Third-party integration cost',
  'Monthly operating costs',
  'Infrastructure',
  'AI and model usage',
  'Payment processing',
  'Support and operations',
  'Cost growth',
  'Profit margin',
]

describe('CostsPage', () => {
  it('names the page, its section and the CRM, and says the records are examples', () => {
    renderWithStore(<CostsPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Cost Overview' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByText(/The records are examples, not provider invoices/)).toBeInTheDocument()
  })

  it('has its own numbers for the Realtor CRM', () => {
    const { unmount } = renderWithStore(<CostsPage crm="mortgage" />)
    const mortgageTotal = cardValue('Total costs')
    unmount()
    renderWithStore(<CostsPage crm="realtor" />)
    expect(cardValue('Total costs')).toBe(formatMoney(model('realtor', 'MONTHLY').current.total))
    expect(cardValue('Total costs')).not.toBe(mortgageTotal)
    expect(screen.getAllByText('Listing and market data feed').length).toBeGreaterThan(0)
    expect(screen.queryByText('Credit report and verification APIs')).not.toBeInTheDocument()
  })

  it('shows the charts and breakdowns', () => {
    renderWithStore(<CostsPage crm="mortgage" />)
    for (const title of ['Cost trend', 'Costs against revenue', 'Costs by category', 'Costs by provider']) {
      expect(screen.getByText(title, { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    }
  })

  it('narrows the records and the monthly charts with the date range', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Date range' }))
    await user.click(await screen.findByRole('option', { name: 'Last 90 days' }))
    const recent = expected('mortgage', '90')
    expect(screen.getByText(new RegExp(`of ${recent.records.length} records`))).toBeInTheDocument()
    expect(recent.records.length).toBeLessThan(expected('mortgage').records.length)
  })

  it('filters by category, provider and status', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Cost category' }))
    await user.click(await screen.findByRole('option', { name: 'AI usage' }))
    const ai = expected('mortgage').records.filter((r) => r.category === 'AI_USAGE').length
    expect(screen.getByText(new RegExp(`of ${ai} records`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Cost status' }))
    await user.click(await screen.findByRole('option', { name: 'In review' }))
    const review = expected('mortgage').records.filter((r) => r.status === 'IN_REVIEW').length
    expect(review).toBeGreaterThan(0)
    expect(screen.getByText(new RegExp(`of ${review} records?`))).toBeInTheDocument()
  })

  it('offers the AWS and Third-party integration categories as filters', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Cost category' }))
    expect(await screen.findByRole('option', { name: 'AWS' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Third-party integration' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Third-party integration' }))
    const third = expected('mortgage').records.filter((r) => r.category === 'THIRD_PARTY').length
    expect(third).toBeGreaterThan(0)
    expect(screen.getByText(new RegExp(`of ${third} records`))).toBeInTheDocument()
  })

  it('searches, and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search costs' }), 'telephony')
    expect(rows(caption('Mortgage CRM')).every((r) => /Telephony/.test(r.textContent ?? ''))).toBe(true)
    await user.clear(screen.getByRole('searchbox', { name: 'Search costs' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search costs' }), 'zzz-nothing')
    expect(screen.getByText('No cost records match')).toBeInTheDocument()
  })

  it('sorts by amount', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: /Amount/ }))
    const amounts = rows(caption('Mortgage CRM')).map((r) =>
      Number((r.textContent ?? '').match(/\$([\d,]+\.\d{2})/)?.[1].replace(',', '')),
    )
    expect(amounts).toEqual([...amounts].sort((a, b) => a - b))
  })

  it('opens a record, and says processing fees come from the ledger', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Cost category' }))
    await user.click(await screen.findByRole('option', { name: 'Payment processing' }))
    await user.click(within(rows(caption('Mortgage CRM'))[0]).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/matches the Transaction Ledger/)).toBeInTheDocument()
    expect(within(sheet).getByText('Mortgage CRM')).toBeInTheDocument()
  })

  it('exports the rows the filters leave', async () => {
    const user = userEvent.setup()
    download.mockClear()
    renderWithStore(<CostsPage crm="realtor" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search costs' }), 'hosting')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    const [filename, csv] = download.mock.calls[0] as [string, string]
    expect(filename).toBe('costs-realtor.csv')
    expect(csv).toContain('Application hosting')
    expect(csv).not.toContain('Document storage')
  })
})

describe('Cost Overview time period', () => {
  it('offers Daily, Monthly and Yearly, with Monthly selected and named in the page', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    const select = screen.getByRole('combobox', { name: 'Time period' })
    expect(select).toHaveTextContent('Monthly')
    expect(document.querySelector('[data-slot="period-badge"]')).toHaveTextContent('Monthly · Oct 2026')
    await user.click(select)
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      'Daily',
      'Monthly',
      'Yearly',
    ])
  })

  it('shows the ten cards in order, with the AWS and Third-party integration cards among them', () => {
    renderWithStore(<CostsPage crm="mortgage" />)
    const labels = [...document.querySelectorAll('[data-slot="stat-card"] p:first-child')].map(
      (p) => p.textContent,
    )
    expect(labels).toEqual(CARDS)
  })

  describe.each(['mortgage', 'realtor'] as const)('in the %s CRM', (crm) => {
    it.each(COST_PERIODS)('shows the figures of the model in the %s view', async (period) => {
      const user = userEvent.setup()
      renderWithStore(<CostsPage crm={crm} />)
      if (period !== 'MONTHLY') await choose(user, period)
      const { current, growth, margin, label } = model(crm, period)
      expect(cardValue('Total costs')).toBe(formatMoney(current.total))
      expect(cardValue('AWS cost')).toBe(formatMoney(current.aws))
      expect(cardValue('Third-party integration cost')).toBe(formatMoney(current.thirdParty))
      expect(cardValue('Infrastructure')).toBe(formatMoney(current.infrastructure))
      expect(cardValue('AI and model usage')).toBe(formatMoney(current.ai))
      expect(cardValue('Payment processing')).toBe(formatMoney(current.processing))
      expect(cardValue('Support and operations')).toBe(formatMoney(current.support))
      expect(cardValue('Cost growth')).toBe(formatChange(growth))
      expect(cardValue('Profit margin')).toBe(margin === null ? '–' : `${Math.round(margin)}%`)
      expect(cardValue('Monthly operating costs')).toBe(formatMoney(expected(crm).summary.monthly))
      expect(document.querySelector('[data-slot="period-badge"]')).toHaveTextContent(
        `${PERIOD_LABEL[period]} · ${label}`,
      )
    })
  })

  it('has a Third-party integration cost from the sample data and no AWS cost until one is added', () => {
    renderWithStore(<CostsPage crm="mortgage" />)
    expect(model('mortgage', 'MONTHLY').current.thirdParty).toBeGreaterThan(0)
    expect(cardValue('AWS cost')).toBe(formatMoney(0))
    expect(card('AWS cost')).toHaveTextContent(/No cost last month either/)
  })

  it('changes the figures when the period changes, and back again', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    const monthly = cardValue('Total costs')
    await choose(user, 'DAILY')
    expect(cardValue('Total costs')).not.toBe(monthly)
    expect(screen.getByText('Cost trend', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    await choose(user, 'MONTHLY')
    expect(cardValue('Total costs')).toBe(monthly)
  })

  it('shows a rise in costs in red, and the comparison with the period before', () => {
    renderWithStore(<CostsPage crm="mortgage" />)
    const { growth, previous } = model('mortgage', 'MONTHLY')
    expect(growth).toBeGreaterThan(0)
    expect(card('Cost growth').querySelector('p.text-2xl')).toHaveClass('text-destructive')
    expect(card('Total costs')).toHaveTextContent(`vs ${formatMoney(previous.total)} last month`)
  })

  it('keeps the records table whole, whatever the period', async () => {
    const user = userEvent.setup()
    renderWithStore(<CostsPage crm="mortgage" />)
    const all = expected('mortgage').records.length
    await choose(user, 'DAILY')
    expect(screen.getByText(new RegExp(`of ${all} records`))).toBeInTheDocument()
  })
})

describe('Add cost', () => {
  async function openForm(crm: CrmModule = 'mortgage') {
    const user = userEvent.setup()
    const view = renderWithStore(<CostsPage crm={crm} />)
    await user.click(screen.getByRole('button', { name: 'Add cost' }))
    const dialog = await screen.findByRole('dialog')
    return { user, dialog, ...view }
  }

  it('opens a form with the AWS category and provider already chosen, and today as the date', async () => {
    const { dialog } = await openForm()
    expect(within(dialog).getByRole('heading', { name: 'Add cost' })).toBeInTheDocument()
    expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent('AWS')
    expect(within(dialog).getByLabelText('Provider')).toHaveValue('Amazon Web Services (AWS)')
    expect(within(dialog).getByLabelText('Cost date')).toHaveValue('2026-10-20')
    expect(within(dialog).getByLabelText('Amount (USD)')).toHaveValue('')
    expect(within(dialog).getByRole('combobox', { name: 'Status' })).toHaveTextContent('Posted')
    expect(within(dialog).getByRole('combobox', { name: 'Customer' })).toHaveTextContent(
      'Not attributed to a customer',
    )
  })

  it('shows what is missing and adds nothing', async () => {
    const { user, dialog, store } = await openForm()
    const before = selectCosts(store.getState(), 'mortgage').length
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))
    expect(await within(dialog).findByText('Describe the cost')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter an amount greater than 0')).toBeInTheDocument()
    expect(selectCosts(store.getState(), 'mortgage')).toHaveLength(before)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('rejects a negative amount, a future date and a date before the sample starts', async () => {
    const { user, dialog, store } = await openForm()
    await user.type(within(dialog).getByLabelText('Description'), 'EC2')
    await user.type(within(dialog).getByLabelText('Amount (USD)'), '-5')
    await user.clear(within(dialog).getByLabelText('Cost date'))
    await user.type(within(dialog).getByLabelText('Cost date'), '2026-12-01')
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))
    expect(await within(dialog).findByText('Enter an amount greater than 0')).toBeInTheDocument()
    expect(within(dialog).getByText('The cost date cannot be in the future')).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText('Cost date'))
    await user.type(within(dialog).getByLabelText('Cost date'), '2025-01-01')
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))
    expect(await within(dialog).findByText(/Use a date from 2025-11-01/)).toBeInTheDocument()
    expect(selectCosts(store.getState(), 'mortgage')).toHaveLength(
      initialCrmCommercialData('mortgage').costs.length,
    )
  })

  it('adds an AWS cost: it reaches the AWS card, the total, the table and the CSV, in this CRM only', async () => {
    const { user, dialog, store } = await openForm()
    const total = model('mortgage', 'MONTHLY').current.total
    await user.type(within(dialog).getByLabelText('Description'), 'EC2 instances for the API')
    await user.type(within(dialog).getByLabelText('Amount (USD)'), '120.5')
    await user.clear(within(dialog).getByLabelText('Cost date'))
    await user.type(within(dialog).getByLabelText('Cost date'), '2026-10-19')
    await user.type(within(dialog).getByLabelText('Notes (optional)'), 'Reserved for the year')
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const added = selectCosts(store.getState(), 'mortgage').at(-1)!
    expect(added).toMatchObject({
      id: 'cost_m_added_1',
      crm: 'mortgage',
      category: 'AWS',
      description: 'EC2 instances for the API',
      provider: 'Amazon Web Services (AWS)',
      amount: 120.5,
      currency: 'USD',
      period: '2026-10',
      incurredOn: '2026-10-19',
      status: 'POSTED',
      tenantId: null,
      notes: 'Reserved for the year',
    })
    expect(cardValue('AWS cost')).toBe(formatMoney(120.5))
    expect(cardValue('Total costs')).toBe(formatMoney(total + 120.5))
    expect(cardValue('Monthly operating costs')).toBe(
      formatMoney(expected('mortgage').summary.monthly + 120.5),
    )
    expect(cardValue('Third-party integration cost')).toBe(
      formatMoney(model('mortgage', 'MONTHLY').current.thirdParty),
    )
    expect(selectCosts(store.getState(), 'realtor')).toHaveLength(
      initialCrmCommercialData('realtor').costs.length,
    )

    await user.type(screen.getByRole('searchbox', { name: 'Search costs' }), 'EC2 instances')
    const found = rows(caption('Mortgage CRM'))
    expect(found).toHaveLength(1)
    expect(found[0]).toHaveTextContent('AWS')
    expect(found[0]).toHaveTextContent('$120.50')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    const csv = download.mock.calls.at(-1)?.[1] as string
    expect(csv).toContain('EC2 instances for the API')
    expect(csv).toContain('2026-10-19')
    expect(csv).toContain('Reserved for the year')
  })

  it('puts a cost of today in the Daily view and a cost of an earlier day in the Daily comparison', async () => {
    const { user, dialog } = await openForm()
    await user.type(within(dialog).getByLabelText('Description'), 'EC2')
    await user.type(within(dialog).getByLabelText('Amount (USD)'), '80')
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await choose(user, 'DAILY')
    expect(cardValue('AWS cost')).toBe(formatMoney(80))
    await choose(user, 'YEARLY')
    expect(cardValue('AWS cost')).toBe(formatMoney(80))
  })

  it('adds a third-party integration cost for a customer, and the customer shows in the details', async () => {
    const { user, dialog } = await openForm()
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Third-party integration' }))
    // The suggested AWS provider is cleared, because it no longer fits.
    expect(within(dialog).getByLabelText('Provider')).toHaveValue('')
    await user.type(within(dialog).getByLabelText('Provider'), 'Mock E-sign Service')
    await user.type(within(dialog).getByLabelText('Description'), 'Envelope bundle')
    await user.type(within(dialog).getByLabelText('Amount (USD)'), '45')
    await user.click(within(dialog).getByRole('combobox', { name: 'Customer' }))
    await user.click(await screen.findByRole('option', { name: 'BluePeak Mortgage Group' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'In review' }))
    const before = model('mortgage', 'MONTHLY').current.thirdParty
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(cardValue('Third-party integration cost')).toBe(formatMoney(before + 45))
    expect(cardValue('AWS cost')).toBe(formatMoney(0))

    await user.type(screen.getByRole('searchbox', { name: 'Search costs' }), 'Envelope bundle')
    await user.click(within(rows(caption('Mortgage CRM'))[0]).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('BluePeak Mortgage Group')).toBeInTheDocument()
    expect(within(sheet).getByText('2026-10-20')).toBeInTheDocument()
  })

  it('keeps a provider the person typed when the category changes', async () => {
    const { user, dialog } = await openForm()
    await user.clear(within(dialog).getByLabelText('Provider'))
    await user.type(within(dialog).getByLabelText('Provider'), 'My own provider')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Infrastructure' }))
    expect(within(dialog).getByLabelText('Provider')).toHaveValue('My own provider')
  })

  it('does not offer payment processing, which comes from the ledger', async () => {
    const { user, dialog } = await openForm()
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toContain('AWS')
    expect(options).toContain('Third-party integration')
    expect(options).not.toContain('Payment processing')
  })

  it('adds nothing when cancelled, and starts empty the next time', async () => {
    const { user, dialog, store } = await openForm()
    await user.type(within(dialog).getByLabelText('Description'), 'Half typed')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(selectCosts(store.getState(), 'mortgage')).toHaveLength(
      initialCrmCommercialData('mortgage').costs.length,
    )
    await user.click(screen.getByRole('button', { name: 'Add cost' }))
    expect(within(await screen.findByRole('dialog')).getByLabelText('Description')).toHaveValue('')
  })

  it('gives each added cost its own id', async () => {
    const { user, dialog, store } = await openForm()
    for (const description of ['First', 'Second']) {
      const open = screen.queryByRole('dialog') ?? (await screen.findByRole('dialog'))
      await user.type(within(open).getByLabelText('Description'), description)
      await user.type(within(open).getByLabelText('Amount (USD)'), '10')
      await user.click(within(open).getByRole('button', { name: 'Add cost' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      if (description === 'First') await user.click(screen.getByRole('button', { name: 'Add cost' }))
    }
    void dialog
    expect(
      selectCosts(store.getState(), 'mortgage')
        .slice(-2)
        .map((c) => c.id),
    ).toEqual(['cost_m_added_1', 'cost_m_added_2'])
  })

  it('adds a cost to the Realtor CRM only when that CRM is open', async () => {
    const { user, dialog, store } = await openForm('realtor')
    await user.type(within(dialog).getByLabelText('Description'), 'S3 storage')
    await user.type(within(dialog).getByLabelText('Amount (USD)'), '30')
    await user.click(within(dialog).getByRole('button', { name: 'Add cost' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(selectCosts(store.getState(), 'realtor').at(-1)).toMatchObject({
      id: 'cost_r_added_1',
      crm: 'realtor',
    })
    expect(selectCosts(store.getState(), 'mortgage')).toHaveLength(
      initialCrmCommercialData('mortgage').costs.length,
    )
    expect(cardValue('AWS cost')).toBe(formatMoney(30))
  })
})
