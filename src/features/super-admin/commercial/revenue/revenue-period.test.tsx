import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { computePeriodRevenue } from '@/features/super-admin/commercial/revenue/period-revenue'
import {
  PERIOD_LABEL,
  REVENUE_PERIODS,
  type RevenuePeriod,
} from '@/features/super-admin/commercial/revenue/periods'
import { RevenuePage } from '@/features/super-admin/commercial/revenue/revenue-page'
import { formatChange, formatMoney } from '@/features/super-admin/commercial/shared/format'
import { card, cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { invoiceMarkedPaid } from '@/redux/commercial/commercial-slice'

const model = (crm: CrmModule, period: RevenuePeriod) => {
  const d = initialCrmCommercialData(crm)
  return computePeriodRevenue({
    crm,
    transactions: d.transactions,
    invoices: d.invoices,
    subscriptions: d.subscriptions,
    period,
  })
}

const choose = async (user: ReturnType<typeof userEvent.setup>, period: RevenuePeriod) => {
  await user.click(screen.getByRole('combobox', { name: 'Time period' }))
  await user.click(await screen.findByRole('option', { name: PERIOD_LABEL[period] }))
}

const periodBadge = () => document.querySelector('[data-slot="period-badge"]')

const PERIOD_CARDS = [
  'Total Revenue',
  'Tenant Revenue',
  'White Label Partner Revenue',
  'Add-ons Revenue',
  'Optional Modules Revenue',
  'Mortgage CRM Revenue',
  'Realtor CRM Revenue',
  'AI Credit Revenue',
  'Revenue Growth',
  'Failed Payments',
]
const THIS_PAGE = PERIOD_CARDS.filter((label) => !label.includes('CRM'))
const valuesOf = (labels: string[]) => labels.map((label) => cardValue(label))

describe('Revenue Overview time period', () => {
  it('offers Daily, Weekly, Monthly and Yearly, with Monthly selected and named in the page', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    const select = screen.getByRole('combobox', { name: 'Time period' })
    expect(select).toHaveTextContent('Monthly')
    expect(periodBadge()).toHaveTextContent('Monthly · Oct 2026')
    await user.click(select)
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      'Daily',
      'Weekly',
      'Monthly',
      'Yearly',
    ])
  })

  it('shows only the ten period cards, in the order of the brief', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    const labels = [...document.querySelectorAll('[data-slot="stat-label"]')].map((p) => p.textContent)
    expect(labels).toEqual(PERIOD_CARDS)
    expect(screen.getByRole('region', { name: 'Revenue by period' })).toBeInTheDocument()
  })

  describe.each(['mortgage', 'realtor'] as const)('in the %s CRM', (crm) => {
    it.each(REVENUE_PERIODS)('shows the figures of the model in the %s view', async (period) => {
      const user = userEvent.setup()
      renderWithStore(<RevenuePage crm={crm} />)
      if (period !== 'MONTHLY') await choose(user, period)
      const { current, previous, growth, label } = model(crm, period)
      expect(cardValue('Total Revenue')).toBe(formatMoney(current.total))
      expect(cardValue('Tenant Revenue')).toBe(formatMoney(current.tenant))
      expect(cardValue('White Label Partner Revenue')).toBe(formatMoney(current.wlp))
      expect(cardValue('Add-ons Revenue')).toBe(formatMoney(current.addOn))
      expect(cardValue('Optional Modules Revenue')).toBe(formatMoney(current.optional))
      expect(cardValue('AI Credit Revenue')).toBe(formatMoney(current.aiCredit))
      expect(cardValue('Revenue Growth')).toBe(formatChange(growth))
      expect(cardValue('Failed Payments')).toBe(String(current.failedCount))
      expect(card('Failed Payments')).toHaveTextContent(formatMoney(current.failedAmount))
      expect(card('Failed Payments')).toHaveTextContent(`${previous.failedCount} failed`)
      expect(periodBadge()).toHaveTextContent(`${PERIOD_LABEL[period]} · ${label}`)
      expect(
        screen.getByText(`${PERIOD_LABEL[period]} comparison`, { selector: '[data-slot="card-title"]' }),
      ).toBeInTheDocument()
    })
  })

  it('changes the figures when the period changes, and back again', async () => {
    const user = userEvent.setup()
    renderWithStore(<RevenuePage crm="mortgage" />)
    const monthly = valuesOf(THIS_PAGE)
    await choose(user, 'DAILY')
    expect(valuesOf(THIS_PAGE)).not.toEqual(monthly)
    expect(cardValue('Total Revenue')).not.toBe(monthly[0])
    await choose(user, 'MONTHLY')
    expect(valuesOf(THIS_PAGE)).toEqual(monthly)
  })

  it('names each CRM on its own card, and says which one is not in this page’s totals', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    expect(cardValue('Mortgage CRM Revenue')).toBe(cardValue('Total Revenue'))
    expect(card('Mortgage CRM Revenue')).toHaveTextContent('This page’s CRM')
    expect(card('Realtor CRM Revenue')).toHaveTextContent('For comparison only')
    expect(cardValue('Realtor CRM Revenue')).toBe(formatMoney(model('realtor', 'MONTHLY').current.total))
    expect(cardValue('Realtor CRM Revenue')).not.toBe(cardValue('Total Revenue'))
  })

  it('is the other way round in the Realtor CRM', () => {
    renderWithStore(<RevenuePage crm="realtor" />)
    expect(cardValue('Realtor CRM Revenue')).toBe(cardValue('Total Revenue'))
    expect(card('Realtor CRM Revenue')).toHaveTextContent('This page’s CRM')
    expect(card('Mortgage CRM Revenue')).toHaveTextContent('For comparison only')
  })

  it('shows failed payments in red, and a rising growth not in red', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    expect(model('mortgage', 'MONTHLY').growth).toBeGreaterThan(0)
    expect(card('Revenue Growth').querySelector('[data-slot="stat-value"]')).not.toHaveClass(
      'text-destructive',
    )
    expect(card('Failed Payments').querySelector('[data-slot="stat-value"]')).toHaveClass('text-destructive')
  })

  it('has a source table that adds up to the total, with the failed count apart from the failed amount', () => {
    renderWithStore(<RevenuePage crm="mortgage" />)
    const { current } = model('mortgage', 'MONTHLY')
    const body = rows('Revenue by source for Oct 2026').map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    )
    expect(body.map((row) => row[0])).toEqual([
      'Tenant Revenue',
      'White Label Partner Revenue',
      'Add-ons Revenue',
      'Optional Modules Revenue',
      'AI Credit Revenue',
      'Failed payments (count)',
      'Failed payments (amount not collected)',
      'Total revenue',
    ])
    expect(body[5][1]).toBe(String(current.failedCount))
    expect(body[6][1]).toBe(formatMoney(current.failedAmount))
    expect(body[7][1]).toBe(formatMoney(current.total))
  })

  it('follows a payment recorded on the Invoices page in the tenant revenue only', () => {
    const { store } = renderWithStore(<RevenuePage crm="mortgage" />)
    const wlp = cardValue('White Label Partner Revenue')
    const overdue = initialCrmCommercialData('mortgage').invoices.find((i) => i.status === 'OVERDUE')!
    const before = model('mortgage', 'MONTHLY').current
    act(() => {
      store.dispatch(invoiceMarkedPaid({ crm: 'mortgage', id: overdue.id, at: '2026-10-20T16:00:00Z' }))
    })
    expect(cardValue('Tenant Revenue')).toBe(formatMoney(before.tenant + overdue.amountDue))
    expect(cardValue('White Label Partner Revenue')).toBe(wlp)
    expect(cardValue('Realtor CRM Revenue')).toBe(formatMoney(model('realtor', 'MONTHLY').current.total))
  })
})
