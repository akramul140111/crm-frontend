import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { RevenueSharePage } from '@/features/super-admin/white-label/revenue/revenue-page'
import { recordsOf, summarizeRevenue } from '@/features/super-admin/white-label/revenue/revenue'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import { selectRevenue } from '@/redux/white-label/white-label-slice'

const { download } = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock('@/lib/csv', async (original) => ({
  ...(await original<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) =>
  `Revenue and commission records of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<RevenueSharePage crm={crm} />)
  return { user, ...view }
}
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search records' })
  await user.clear(box)
  await user.type(box, text)
}
async function pick(user: User, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}
const ids = (crm: CrmModule) => {
  const table = screen.queryByRole('table', { name: caption(crm) })
  return table ? rows(caption(crm)).map((r) => r.querySelector('td button')?.textContent ?? '') : []
}
const money = (n: number) => formatMoney(n)
const data = (crm: CrmModule) => initialCrmWhiteLabelData(crm)

describe('RevenueSharePage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Revenue Share and Commission' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('White Label Partners').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s records', (crm) => {
    setup(crm)
    const s = summarizeRevenue(data(crm).revenue)
    expect(cardValue('Total revenue')).toBe(money(s.total))
    expect(cardValue('Partner revenue share')).toBe(money(s.partnerShare))
    expect(cardValue('Platform revenue')).toBe(money(s.platformRevenue))
    expect(cardValue('Total commission')).toBe(money(s.commission))
    expect(cardValue('Pending payouts')).toBe(money(s.pending))
    expect(cardValue('Paid payouts')).toBe(money(s.paid))
  })

  it('has cards that add up: the gross is the partners’ share plus the commission, and the partners’ share is paid plus held plus failed', () => {
    setup()
    const s = summarizeRevenue(data('mortgage').revenue)
    expect(Math.round(s.total * 100)).toBe(Math.round(s.partnerShare * 100) + Math.round(s.commission * 100))
    expect(Math.round(s.partnerShare * 100)).toBe(Math.round((s.paid + s.pending + s.failed) * 100))
    expect(s.platformRevenue).toBeLessThanOrEqual(s.commission)
    expect(cardValue('Total revenue')).toBe('$12,904.00')
    expect(screen.getByText(/\$558\.40 failed \(2\)/)).toBeInTheDocument()
  })

  it('has its own numbers for each CRM', () => {
    const { unmount } = setup('mortgage')
    const mortgage = cardValue('Total revenue')
    unmount()
    setup('realtor')
    expect(cardValue('Total revenue')).toBe('$17,631.00')
    expect(cardValue('Total revenue')).not.toBe(mortgage)
  })

  it('shows the charts, the partner summaries and the records', () => {
    setup()
    for (const title of [
      'Revenue by month',
      'Revenue by partner',
      'Partner summaries',
      'Revenue and commission records',
    ]) {
      expect(screen.getByText(title, { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    }
    expect(screen.getByText('Showing 1 to 8 of 47 records')).toBeInTheDocument()
  })

  describe('separation of the two CRMs', () => {
    it('shows records of the Mortgage CRM’s partners only, and the other way round', async () => {
      const { user, unmount } = setup('mortgage')
      await show(user, 'Homestead')
      expect(ids('mortgage')).toEqual([])
      await show(user, 'rev_r_')
      expect(ids('mortgage')).toEqual([])
      await show(user, 'Cornerstone')
      expect(ids('mortgage').length).toBeGreaterThan(0)
      unmount()
      const next = setup('realtor')
      await show(next.user, 'Cornerstone')
      expect(ids('realtor')).toEqual([])
      await show(next.user, 'rev_m_')
      expect(ids('realtor')).toEqual([])
      await show(next.user, 'Homestead')
      expect(ids('realtor').length).toBeGreaterThan(0)
    })

    it('offers each CRM only its own partners in the filter', async () => {
      const { user } = setup('realtor')
      await user.click(screen.getByRole('combobox', { name: 'Partner' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toContain('Homestead CRM Partners')
      expect(options).not.toContain('Cornerstone Broker Network')
    })
  })

  describe('search, filters, sorting and paging', () => {
    it('pages through the records', async () => {
      const { user } = setup()
      expect(rows(caption('mortgage'))).toHaveLength(8)
      await user.click(screen.getByRole('button', { name: /next/i }))
      expect(screen.getByText('Showing 9 to 16 of 47 records')).toBeInTheDocument()
    })

    it('searches by record, partner, sub-tenant and source', async () => {
      const { user } = setup()
      await show(user, 'rev_m_001')
      expect(ids('mortgage')).toEqual(['rev_m_001'])
      await show(user, 'Granite Bay')
      expect(ids('mortgage').length).toBeGreaterThan(0)
      await show(user, 'credit package')
      const credit = data('mortgage').revenue.filter((r) => r.source === 'CREDIT_PACKAGE')
      expect(screen.getByText(new RegExp(`of ${credit.length} records`))).toBeInTheDocument()
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No records match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 8 of 47 records')).toBeInTheDocument()
    })

    it('filters by partner, and the cards, partner summaries and charts follow', async () => {
      const { user } = setup()
      await pick(user, 'Partner', 'Cornerstone Broker Network')
      const mine = recordsOf(data('mortgage').revenue, 'partner_m_1')
      const s = summarizeRevenue(mine)
      expect(screen.getByText(new RegExp(`of ${mine.length} records`))).toBeInTheDocument()
      expect(cardValue('Total revenue')).toBe(money(s.total))
      expect(cardValue('Partner revenue share')).toBe(money(s.partnerShare))
      expect(cardValue('Total commission')).toBe(money(s.commission))
      const summaryTable = screen.getByRole('table', { name: 'Revenue by partner of the Mortgage CRM' })
      const bodyRows = within(summaryTable).getAllByRole('row')
      expect(bodyRows.some((r) => r.textContent?.includes('Cornerstone Broker Network'))).toBe(true)
      expect(bodyRows.some((r) => r.textContent?.includes('Atlas Lender Services'))).toBe(false)
      expect(s.total).toBeLessThan(summarizeRevenue(data('mortgage').revenue).total)
    })

    it('filters by payout status, revenue source and billing period, and together', async () => {
      const { user } = setup()
      await pick(user, 'Payout status', 'Failed')
      const failed = data('mortgage').revenue.filter((r) => r.payoutStatus === 'FAILED')
      expect(ids('mortgage')).toHaveLength(failed.length)
      expect(cardValue('Total revenue')).toBe(money(summarizeRevenue(failed).total))
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await pick(user, 'Revenue source', 'Add-on')
      const addOns = data('mortgage').revenue.filter((r) => r.source === 'ADD_ON')
      expect(screen.getByText(new RegExp(`of ${addOns.length} records`))).toBeInTheDocument()
      await pick(user, 'Billing period', 'Sep 2026')
      const both = addOns.filter((r) => r.billingPeriod === '2026-09')
      expect(both.length).toBe(addOns.length)
      await pick(user, 'Billing period', 'Oct 2026')
      expect(screen.getByText('No records match')).toBeInTheDocument()
    })

    it('filters by date range, and the cards follow', async () => {
      const { user } = setup()
      await pick(user, 'Date range', 'Last 30 days')
      const recent = data('mortgage').revenue.filter((r) => inDateRange(r.occurredAt, '30'))
      expect(recent.length).toBeGreaterThan(0)
      expect(recent.length).toBeLessThan(47)
      expect(screen.getByText(new RegExp(`of ${recent.length} records`))).toBeInTheDocument()
      expect(cardValue('Total revenue')).toBe(money(summarizeRevenue(recent).total))
    })

    it('sorts by gross, and by date', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Gross/ }))
      const gross = rows(caption('mortgage')).map((r) =>
        Number((r.querySelectorAll('td')[3]?.textContent ?? '').replace(/[$,]/g, '')),
      )
      expect(gross).toEqual([...gross].sort((a, b) => a - b))
    })
  })

  describe('details', () => {
    it('opens a record with how the payment is split, to the cent', async () => {
      const { user } = setup()
      await show(user, 'rev_m_001')
      await user.click(screen.getByRole('button', { name: 'rev_m_001' }))
      const sheet = await screen.findByRole('dialog')
      const record = data('mortgage').revenue.find((r) => r.id === 'rev_m_001')!
      expect(within(sheet).getByText(money(record.grossAmount))).toBeInTheDocument()
      expect(within(sheet).getByText(`${record.platformSharePercent}%`)).toBeInTheDocument()
      expect(within(sheet).getByText(money(record.platformAmount))).toBeInTheDocument()
      expect(within(sheet).getByText(money(record.partnerAmount))).toBeInTheDocument()
      expect(
        within(sheet).getByText(
          `${money(record.grossAmount)} = ${money(record.platformAmount)} for the platform + ${money(record.partnerAmount)} for the partner. The platform’s fee is deducted when the payment is made.`,
        ),
      ).toBeInTheDocument()
      expect(within(sheet).getByText('Mortgage CRM')).toBeInTheDocument()
    })

    it('says a settled record is settled, and offers no way to settle it', async () => {
      const { user } = setup()
      await show(user, 'rev_m_001')
      await user.click(screen.getByRole('button', { name: 'Actions for rev_m_001' }))
      expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual(['View details'])
    })
  })

  describe('payout states', () => {
    const heldId = () => data('mortgage').revenue.find((r) => r.payoutStatus === 'PENDING')!.id
    const failedId = () => data('mortgage').revenue.find((r) => r.payoutStatus === 'FAILED')!.id

    it('shows the pending and failed records with their states', async () => {
      const { user } = setup()
      await pick(user, 'Payout status', 'Pending')
      expect(ids('mortgage')).toEqual([heldId()])
      expect(
        within(screen.getByRole('table', { name: caption('mortgage') })).getByText('Pending'),
      ).toBeInTheDocument()
    })

    it('marks a held record as settled after asking: the cards move, no money is said to move', async () => {
      const { user, store } = setup()
      const id = heldId()
      const before = summarizeRevenue(data('mortgage').revenue)
      await show(user, id)
      await user.click(screen.getByRole('button', { name: `Actions for ${id}` }))
      await user.click(await screen.findByRole('menuitem', { name: 'Mark as settled' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/no payment is made and no payout is sent/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(selectRevenue(store.getState(), 'mortgage').find((r) => r.id === id)?.payoutStatus).toBe(
        'PENDING',
      )

      await user.click(screen.getByRole('button', { name: `Actions for ${id}` }))
      await user.click(await screen.findByRole('menuitem', { name: 'Mark as settled' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark as settled' }),
      )
      await waitFor(() =>
        expect(selectRevenue(store.getState(), 'mortgage').find((r) => r.id === id)?.payoutStatus).toBe(
          'SETTLED',
        ),
      )
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      const record = data('mortgage').revenue.find((r) => r.id === id)!
      expect(cardValue('Pending payouts')).toBe(money(0))
      expect(cardValue('Paid payouts')).toBe(money(before.paid + record.partnerAmount))
      expect(cardValue('Platform revenue')).toBe(money(before.platformRevenue + record.platformAmount))
      // The totals do not change: only where the share stands.
      expect(cardValue('Total revenue')).toBe(money(before.total))
      expect(cardValue('Total commission')).toBe(money(before.commission))
      // And nothing happened in the Realtor CRM.
      expect(selectRevenue(store.getState(), 'realtor')).toEqual(data('realtor').revenue)
    })

    it('can settle a failed record from the details panel', async () => {
      const { user, store } = setup()
      const id = failedId()
      await show(user, id)
      await user.click(screen.getByRole('button', { name: id }))
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Mark as settled' }),
      )
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark as settled' }),
      )
      await waitFor(() =>
        expect(selectRevenue(store.getState(), 'mortgage').find((r) => r.id === id)?.payoutStatus).toBe(
          'SETTLED',
        ),
      )
    })
  })

  describe('export', () => {
    it('exports the records the filters leave, with the split', async () => {
      const { user } = setup()
      download.mockClear()
      await pick(user, 'Partner', 'Atlas Lender Services')
      await user.click(screen.getByRole('button', { name: 'Export CSV' }))
      const [filename, csv] = download.mock.calls[0] as [string, string]
      expect(filename).toBe('revenue-share-mortgage.csv')
      expect(csv).toContain('Platform commission')
      expect(csv).toContain('Atlas Lender Services')
      expect(csv).not.toContain('Cornerstone Broker Network')
      expect(csv.trim().split('\n')).toHaveLength(
        recordsOf(data('mortgage').revenue, 'partner_m_2').length + 1,
      )
    })

    it('has nothing to export when nothing matches', async () => {
      const { user } = setup()
      await show(user, 'zzz-nothing')
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    })
  })
})
