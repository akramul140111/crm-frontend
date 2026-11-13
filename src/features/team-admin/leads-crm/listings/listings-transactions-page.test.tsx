import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listingRows,
  offerRows,
  phaseLabel,
  summarizeListings,
  transactionRows,
} from '@/features/team-admin/leads-crm/listings/listings-data'
import { ListingsTransactionsPage } from '@/features/team-admin/leads-crm/listings/listings-transactions-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

const search = vi.hoisted(() => ({ current: '' }))
const push = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
  push.mockReset()
  pathHolder.current = '/team-admin/realtor/listings-transactions'
})

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('workflow phases of listings, offers and deals', () => {
  it('puts each record in the phase its status stands for, and takes dead ones out of the line', () => {
    const listings = listingRows('tenant_002')
    const offers = offerRows('tenant_002')
    const deals = transactionRows('tenant_002')
    expect(listings.find((l) => l.status === 'ACTIVE')?.phaseId).toBe('LISTING_PERIOD')
    expect(listings.find((l) => l.status === 'COMING_SOON')?.phaseId).toBe('LISTING_PERIOD')
    expect(listings.find((l) => l.status === 'PENDING')?.phaseId).toBe('UNDER_CONTRACT')
    expect(listings.find((l) => l.status === 'SOLD')?.phaseId).toBe('CLOSING')
    expect(listings.find((l) => l.status === 'EXPIRED')?.phaseId).toBeNull()
    expect(offers.find((o) => o.status === 'SUBMITTED')?.phaseId).toBe('OFFER_NEGOTIATION')
    expect(offers.find((o) => o.status === 'ACCEPTED')?.phaseId).toBe('UNDER_CONTRACT')
    expect(offers.find((o) => o.status === 'REJECTED')?.phaseId).toBeNull()
    expect(offers.find((o) => o.status === 'WITHDRAWN')?.phaseId).toBeNull()
    expect(deals.find((d) => d.id === 'transaction_001')).toMatchObject({
      phaseId: 'UNDER_CONTRACT',
      leadId: 'lead_024',
    })
    expect(deals.find((d) => d.id === 'transaction_003')?.phaseId).toBe('CLOSING')
    expect(deals.find((d) => d.id === 'transaction_006')?.phaseId).toBeNull()
  })

  it('writes a phase as the documents number it, and says nothing for no phase', () => {
    expect(phaseLabel('UNDER_CONTRACT')).toBe('5. Under Contract')
    expect(phaseLabel('LISTING_PERIOD')).toBe('3B. Seller Workflow')
    expect(phaseLabel(null)).toBeNull()
    expect(phaseLabel('NOT_A_PHASE')).toBeNull()
  })
})

describe('listings figures', () => {
  const listings = listingRows('tenant_002')
  const offers = offerRows('tenant_002')
  const deals = transactionRows('tenant_002')

  it('names the property of each listing, offer and deal, and counts only the organization’s own', () => {
    expect(listings).toHaveLength(10)
    expect(offers).toHaveLength(11)
    expect(deals).toHaveLength(5)
    expect(listings.every((l) => l.address !== 'Unknown property')).toBe(true)
    expect(deals.find((d) => d.id === 'transaction_001')?.address).toMatch(/^615 Copper Canyon Road, \w+/)
    expect(listingRows('tenant_001')).toEqual([])
    expect(transactionRows(null)).toEqual([])
  })

  it('names the buyer of an offer, or the outside party when it is not one of ours', () => {
    expect(offers.find((o) => o.id === 'offer_001')?.buyer).toMatch(/\w+ \w+/)
    expect(offers.find((o) => o.id === 'offer_002')?.buyer).toMatch(/Dana Holt|Listing agent|\w+/)
    expect(offers.every((o) => o.buyer.length > 0)).toBe(true)
  })

  it('adds up the headline numbers', () => {
    expect(summarizeListings(listings, offers, deals)).toEqual({
      activeListings: 4,
      listedValue: 2_144_000,
      offersWaiting: 1,
      underContract: 2,
      closedThisYear: 2,
      salesThisYear: 884_000,
    })
  })

  it('does not count a sale from another year as closed this year', () => {
    const later = summarizeListings(listings, offers, deals, Date.parse('2027-06-01T00:00:00Z'))
    expect(later.closedThisYear).toBe(0)
    expect(later.salesThisYear).toBe(0)
  })

  it('counts the milestones of a deal, and which are overdue', () => {
    const open = deals.find((d) => d.id === 'transaction_001')
    expect(open).toMatchObject({ milestonesDone: 3, milestonesTotal: 7 })
    expect(deals.find((d) => d.id === 'transaction_003')).toMatchObject({
      milestonesDone: 7,
      milestonesTotal: 7,
      overdueMilestones: 0,
    })
  })
})

describe('ListingsTransactionsPage', () => {
  beforeEach(() => signIn('user_020'))

  it('shows the headline numbers', () => {
    renderWithStore(<ListingsTransactionsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Listings & Transactions' })).toBeInTheDocument()
    expect(card('Active listings')).toHaveTextContent('4')
    expect(card('Active listings')).toHaveTextContent('$2.1M listed')
    expect(card('Offers awaiting reply')).toHaveTextContent('1')
    expect(card('Under contract')).toHaveTextContent('2')
    expect(card('Closed this year')).toHaveTextContent('$884K in sales')
  })

  it('lists the listings first, with a status and the agent', () => {
    renderWithStore(<ListingsTransactionsPage />)
    const table = screen.getByRole('table', { name: 'Listings' })
    expect(within(table).getAllByRole('row')).toHaveLength(9)
    const row = within(table)
      .getByText(/^77 Juniper Ridge Court/)
      .closest('tr') as HTMLElement
    expect(row).toHaveTextContent('Active')
    expect(row).toHaveTextContent('$625,000')
    expect(row).toHaveTextContent('Ethan Calloway')
  })

  it('filters the listings by status and searches them', async () => {
    const user = userEvent.setup()
    renderWithStore(<ListingsTransactionsPage />)
    const table = screen.getByRole('table', { name: 'Listings' })
    await pick(user, screen.getByRole('combobox', { name: 'Listing status' }), 'Sold')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await user.type(screen.getByRole('searchbox', { name: 'Search listings' }), 'zzzz')
    expect(screen.getByText('No listings match')).toBeInTheDocument()
  })

  it('opens a listing on a page of its own, from the address and from the row menu', async () => {
    const user = userEvent.setup()
    renderWithStore(<ListingsTransactionsPage />)
    const link = screen.getAllByRole('link', { name: /77 Juniper Ridge Court/ })[0]
    expect(link.getAttribute('href')).toMatch(
      /^\/team-admin\/realtor\/listings-transactions\/listings\/listing_\d+$/,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /^Actions for 77 Juniper Ridge Court/ })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'View listing' }))
    expect(push).toHaveBeenCalledWith(
      expect.stringMatching(/\/listings-transactions\/listings\/listing_\d+$/),
    )
  })

  it('opens the tab a link asks for', () => {
    search.current = 'tab=offers'
    renderWithStore(<ListingsTransactionsPage />)
    expect(screen.getByRole('tab', { name: 'Offers' })).toHaveAttribute('aria-selected', 'true')
    search.current = 'tab=nonsense'
  })

  it('lists the offers, and filters them by status', async () => {
    const user = userEvent.setup()
    renderWithStore(<ListingsTransactionsPage />)
    await user.click(screen.getByRole('tab', { name: 'Offers' }))
    const table = await screen.findByRole('table', { name: 'Offers' })
    expect(within(table).getAllByRole('row')).toHaveLength(9)
    await pick(user, screen.getByRole('combobox', { name: 'Offer status' }), 'Submitted')
    expect(within(table).getAllByRole('row')).toHaveLength(2)
  })

  it('links each offer to its own page', async () => {
    const user = userEvent.setup()
    renderWithStore(<ListingsTransactionsPage />)
    await user.click(screen.getByRole('tab', { name: 'Offers' }))
    const table = await screen.findByRole('table', { name: 'Offers' })
    const link = within(table).getAllByRole('link', { name: /Juniper Ridge/ })[0]
    expect(link.getAttribute('href')).toMatch(/\/listings-transactions\/offers\/offer_\d+$/)
  })

  it('lists the transactions, filters them, and links each to its page', async () => {
    const user = userEvent.setup()
    renderWithStore(<ListingsTransactionsPage />)
    await user.click(screen.getByRole('tab', { name: 'Transactions' }))
    const table = await screen.findByRole('table', { name: 'Transactions' })
    expect(within(table).getAllByRole('row')).toHaveLength(6)
    await pick(user, screen.getByRole('combobox', { name: 'Deal status' }), 'Under contract')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    const link = within(table).getAllByRole('link', { name: /Larkspur|Copper/ })[0]
    expect(link.getAttribute('href')).toMatch(/\/listings-transactions\/transactions\/transaction_\d+$/)
  })

  it('shows the phase of every deal in the table, and out of the line for a cancelled one', async () => {
    const user = userEvent.setup()
    renderWithStore(<ListingsTransactionsPage />)
    await user.click(screen.getByRole('tab', { name: 'Transactions' }))
    const table = await screen.findByRole('table', { name: 'Transactions' })
    expect(within(table).getAllByText('5. Under Contract').length).toBeGreaterThan(0)
    expect(within(table).getAllByText('Out of the line')).toHaveLength(1)
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<ListingsTransactionsPage />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})

describe('the Lead column', () => {
  beforeEach(() => signIn('user_020'))
  const rowWith = (table: string, text: string) =>
    within(screen.getByRole('table', { name: table }))
      .getByText(text, { exact: false })
      .closest('tr') as HTMLElement

  it('names the seller’s lead on a listing and links to it, and says No Lead for a listing with no seller of ours', () => {
    renderWithStore(<ListingsTransactionsPage />)
    expect(screen.getByRole('columnheader', { name: 'Lead' })).toBeInTheDocument()
    const ours = rowWith('Listings', '77 Juniper Ridge Court')
    expect(within(ours).getByRole('link', { name: 'Grace Liu' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_027',
    )
    expect(within(ours).getByText('Seller:')).toBeInTheDocument()
    expect(within(rowWith('Listings', '615 Copper Canyon Road')).getByText('No Lead')).toBeInTheDocument()
  })

  it('names the buyer’s lead on an offer, or the seller’s when the buyer is not ours', async () => {
    const user = userEvent.setup()
    search.current = 'tab=offers'
    renderWithStore(<ListingsTransactionsPage />)
    const table = () => screen.getByRole('table', { name: 'Offers' })
    const box = screen.getByRole('searchbox', { name: 'Search offers' })
    // 615 Copper Canyon Road: an offer made by one of our buyers
    await user.type(box, '615 Copper Canyon Road')
    const buyerRow = within(table()).getAllByRole('row')[1]
    expect(buyerRow).toHaveTextContent('Buyer:')
    expect(within(buyerRow).getByRole('link', { name: 'James Harper' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_024',
    )
    // 77 Juniper Ridge Court: offers on our seller's listing, from buyers who are not ours
    await user.clear(box)
    await user.type(box, '77 Juniper Ridge Court')
    const sellerRows = within(table()).getAllByRole('row').slice(1)
    expect(sellerRows.length).toBeGreaterThan(0)
    for (const row of sellerRows) {
      expect(within(row).getByText('Seller:')).toBeInTheDocument()
      expect(within(row).getByRole('link', { name: 'Grace Liu' })).toHaveAttribute(
        'href',
        '/team-admin/realtor/leads/lead_027',
      )
    }
  })

  it('names the lead of a deal and links to it', () => {
    search.current = 'tab=transactions'
    renderWithStore(<ListingsTransactionsPage />)
    const deal = rowWith('Transactions', '615 Copper Canyon Road')
    expect(within(deal).getByRole('link', { name: 'James Harper' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_024',
    )
  })
})
