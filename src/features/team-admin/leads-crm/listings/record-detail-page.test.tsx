import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { phaseLabel } from '@/features/team-admin/leads-crm/listings/listings-data'
import { propertyLine, type RecordKind } from '@/features/team-admin/leads-crm/listings/record-detail-data'
import { RecordDetailPage } from '@/features/team-admin/leads-crm/listings/record-detail-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { offers, transactions } from '@/mocks/modules/offers-transactions'
import { propertyListings } from '@/mocks/modules/property-management'

/** The query string of the page, such as 'tab=activity'. */
const search = vi.hoisted(() => ({ current: '' }))

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current, useSearchParams: () => new URLSearchParams(search.current) }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
  pathHolder.current = '/team-admin/realtor/listings-transactions'
  signIn('user_020')
})

const open = (kind: RecordKind, id: string) => renderWithStore(<RecordDetailPage kind={kind} recordId={id} />)
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const section = (name: string) => screen.getByRole('region', { name })
const hero = () => document.querySelector('[data-slot="record-hero"]') as HTMLElement
const figures = (label: string) => within(hero()).getByLabelText(label)
const addressOfListing = (id: string) => propertyLine(propertyListings.find((l) => l.id === id)?.propertyId)
const addressOfOffer = (id: string) => propertyLine(offers.find((o) => o.id === id)?.propertyId)
const addressOfDeal = (id: string) => propertyLine(transactions.find((t) => t.id === id)?.propertyId)

describe('the top of a listing', () => {
  it('says what the listing is, where it stands and who sells it', () => {
    open('listings', 'listing_001')
    expect(screen.getByRole('heading', { level: 1, name: '1842 Larkspur Lane, Aurora' })).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Under contract')
    expect(hero()).toHaveTextContent('Our listing')
    expect(hero()).toHaveTextContent('Aurora, CO 80013')
    expect(hero()).toHaveTextContent('MOCK-MLS-24000')
  })

  it('shows the figures of how it is doing', () => {
    open('listings', 'listing_001')
    const f = figures('About the listing')
    expect(f).toHaveTextContent('List price')
    expect(f).toHaveTextContent('$489,000')
    expect(f).toHaveTextContent('Not changed')
    expect(f).toHaveTextContent('38 days')
    expect(f).toHaveTextContent('Showings')
    expect(f).toHaveTextContent('Offers')
  })

  it('says how far a price that was cut has moved', () => {
    open('listings', 'listing_007')
    expect(figures('About the listing')).toHaveTextContent('-2.1% from $469,000')
  })

  it('has a way back, breadcrumbs, and links to the seller and the deal', () => {
    open('listings', 'listing_001')
    expect(within(hero()).getByRole('link', { name: 'Back to listings' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions',
    )
    expect(
      within(screen.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', {
        name: 'Listings & Transactions',
      }),
    ).toHaveAttribute('href', '/team-admin/realtor/listings-transactions')
    expect(within(hero()).getByRole('link', { name: 'Open the seller' }).getAttribute('href')).toMatch(
      /^\/team-admin\/realtor\/leads\/lead_/,
    )
    expect(within(hero()).getByRole('link', { name: 'Open the deal' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions/transactions/transaction_002',
    )
  })

  it('has no link to a deal or a seller for a listing that has none', () => {
    open('listings', 'listing_002')
    expect(within(hero()).queryByRole('link', { name: 'Open the deal' })).not.toBeInTheDocument()
  })
})

describe('the tabs of a listing', () => {
  it('has four tabs, starting on the overview, and opens the one a link asks for', () => {
    const { unmount } = open('listings', 'listing_001')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Overview',
      'Property',
      'Activity',
      'Offers',
    ])
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    unmount()
    search.current = 'tab=activity'
    open('listings', 'listing_001')
    expect(screen.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the terms, the phase, the performance and the price history on the overview', () => {
    open('listings', 'listing_007')
    const terms = section('Listing terms')
    expect(terms).toHaveTextContent('$459,000')
    expect(terms).toHaveTextContent('$469,000')
    expect(terms).toHaveTextContent('Offered to the buyer’s agent')
    expect(section('Performance')).toHaveTextContent('Portal views')
    expect(section('Workflow phase')).toHaveTextContent('Workflow phase:')
    const history = within(section('Price history')).getByRole('table', { name: 'Price history' })
    expect(within(history).getAllByRole('row')).toHaveLength(2)
    expect(history).toHaveTextContent('Back on market after buyer contract cancelled')
  })

  it('says the price has not changed when it has not', () => {
    open('listings', 'listing_001')
    expect(section('Price history')).toHaveTextContent('The price has not changed since the listing began.')
  })

  it('shows the property: its facts and its description', () => {
    open('listings', 'listing_001')
    tab('Property')
    const p = section('The property')
    expect(p).toHaveTextContent('4-bed, 3-bath single family in Aurora')
    expect(p).toHaveTextContent('2,450 sq ft')
    expect(p).toHaveTextContent('1998')
    expect(p).toHaveTextContent('$45 a month')
    expect(p).toHaveTextContent('$3,900 a year')
    expect(p).toHaveTextContent('Photos on file')
  })

  it('shows the showings with their feedback, the inquiries, the interest and the open houses', () => {
    open('listings', 'listing_002')
    tab('Activity')
    const showings = within(section('Showings')).getByRole('table', { name: 'Showings' })
    expect(within(showings).getAllByRole('row')).toHaveLength(5)
    expect(showings).toHaveTextContent('of 5')
    const inquiries = within(section('Inquiries')).getByRole('table', { name: 'Inquiries' })
    expect(within(inquiries).getAllByRole('row')).toHaveLength(4)
    const interest = within(section('Interest')).getByRole('list', { name: 'Interest by action' })
    expect(within(interest).getAllByRole('listitem')).toHaveLength(3)
    const houses = within(section('Open houses')).getByRole('table', { name: 'Open houses' })
    expect(within(houses).getAllByRole('row')).toHaveLength(3)
  })

  it('says so when there has been no showing, inquiry or open house', () => {
    open('listings', 'listing_005')
    tab('Activity')
    expect(section('Inquiries')).toHaveTextContent('No inquiry has come in.')
    expect(section('Open houses')).toHaveTextContent('No open house has been held or planned.')
  })

  it('lists the offers, each linked to its page', () => {
    open('listings', 'listing_001')
    tab('Offers')
    const table = within(section('Offers on this listing')).getByRole('table', {
      name: 'Offers on this listing',
    })
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    const link = within(table).getByRole('link', { name: 'Elena Petrova' })
    expect(link.getAttribute('href')).toMatch(/\/listings-transactions\/offers\/offer_003$/)
  })

  it('says so when no offer has been made', () => {
    open('listings', 'listing_004')
    tab('Offers')
    expect(section('Offers on this listing')).toHaveTextContent('No offer has been made on this listing.')
  })
})

describe('an offer', () => {
  it('says what the offer is, who made it and where it stands', () => {
    open('offers', 'offer_001')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Offer on ' + addressOfOffer('offer_001') }),
    ).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Accepted')
    expect(hero()).toHaveTextContent('James Harper')
    expect(hero()).toHaveTextContent('Version 3')
    expect(hero()).toHaveTextContent('Conventional')
  })

  it('shows the figures: the amount and how it moved, the money, the dates', () => {
    open('offers', 'offer_001')
    const f = figures('About the offer')
    expect(f).toHaveTextContent('$428,000')
    expect(f).toHaveTextContent('+$18,000 from $410,000')
    expect(f).toHaveTextContent('Earnest money')
    expect(f).toHaveTextContent('$4,100')
    expect(f).toHaveTextContent('20%')
    expect(f).toHaveTextContent('Proposed closing')
  })

  it('shows the terms, the contingencies and the people on the offer', () => {
    open('offers', 'offer_001')
    expect(section('Offer terms')).toHaveTextContent('Inspection period')
    expect(section('Offer terms')).toHaveTextContent('10 days')
    const list = within(section('Offer terms')).getByRole('list', { name: 'Contingencies' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((l) => l.textContent),
    ).toEqual(['Inspection', 'Appraisal', 'Financing'])
    expect(section('People on the offer')).toHaveTextContent('James Harper')
    expect(section('People on the offer')).toHaveTextContent('Dana Holt')
  })

  it('tells the story of the negotiation: the offer as first made, then each counter, with what it changed', () => {
    open('offers', 'offer_001')
    tab('Negotiation')
    const steps = Array.from(screen.getByRole('list', { name: 'Negotiation steps' }).children)
    expect(steps).toHaveLength(3)
    expect(steps[0]).toHaveTextContent('The buyer offered $410,000')
    expect(steps[1]).toHaveTextContent('The seller countered with $432,000')
    expect(steps[1]).toHaveTextContent('+$22,000')
    expect(steps[1]).toHaveTextContent('Closing date: 2026-11-15')
    expect(steps[2]).toHaveTextContent('The buyer countered with $428,000')
    expect(steps[2]).toHaveTextContent('-$4,000')
    expect(steps[2]).toHaveTextContent('Accepted')
  })

  it('shows an offer with no counter as a single step with its own status', () => {
    open('offers', 'offer_003')
    tab('Negotiation')
    const steps = Array.from(screen.getByRole('list', { name: 'Negotiation steps' }).children)
    expect(steps).toHaveLength(1)
    expect(steps[0]).toHaveTextContent('Rejected')
  })

  it('links the listing and the deal, and lists the payment estimates', () => {
    open('offers', 'offer_001')
    tab('Related')
    expect(
      within(section('Listing and property'))
        .getByRole('link', { name: 'Open the listing' })
        .getAttribute('href'),
    ).toMatch(/\/listings\/listing_005$/)
    expect(within(section('The deal')).getByRole('link', { name: 'Open the deal' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions/transactions/transaction_001',
    )
    const estimates = within(section('Payment estimates')).getByRole('table', { name: 'Payment estimates' })
    expect(within(estimates).getAllByRole('row')).toHaveLength(3)
    expect(estimates).toHaveTextContent('$428,000')
  })

  it('says an offer that did not become a deal has no deal, and an offer with no estimate has none', () => {
    open('offers', 'offer_003')
    tab('Related')
    expect(section('The deal')).toHaveTextContent('This offer has not become a deal.')
    expect(section('Payment estimates')).toHaveTextContent(
      'The buyer has not run an estimate for this property.',
    )
  })

  it('says an offer from an outside buyer has no buyer of ours, and names the seller', () => {
    open('offers', 'offer_002')
    expect(section('People on the offer')).toHaveTextContent('Not one of ours')
    expect(section('People on the offer')).toHaveTextContent('Thomas Whitaker')
  })

  it('puts a rejected offer out of the line and a submitted one in the negotiation', () => {
    const { unmount } = open('offers', 'offer_003')
    expect(section('Workflow phase')).toHaveTextContent('Out of the line')
    unmount()
    open('offers', 'offer_012')
    expect(section('Workflow phase')).toHaveTextContent(phaseLabel('OFFER_NEGOTIATION') as string)
  })
})

describe('a deal', () => {
  it('says what the deal is, for whom and where it stands', () => {
    open('transactions', 'transaction_001')
    expect(
      screen.getByRole('heading', { level: 1, name: addressOfDeal('transaction_001') }),
    ).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Under contract')
    expect(hero()).toHaveTextContent('Buyer side')
    expect(hero()).toHaveTextContent('James Harper')
  })

  it('shows the figures: the price, the commission, the money, the closing and the milestones', () => {
    open('transactions', 'transaction_001')
    const f = figures('About the deal')
    expect(f).toHaveTextContent('$428,000')
    expect(f).toHaveTextContent('$10,700')
    expect(f).toHaveTextContent('2.5% of the price')
    expect(f).toHaveTextContent('$7,490')
    expect(f).toHaveTextContent('70% split')
    expect(f).toHaveTextContent('3 of 7')
  })

  it('has links to the listing, the offer and the lead', () => {
    open('transactions', 'transaction_001')
    expect(within(hero()).getByRole('link', { name: 'Open the listing' }).getAttribute('href')).toMatch(
      /\/listings\/listing_005$/,
    )
    expect(within(hero()).getByRole('link', { name: 'Open the offer' }).getAttribute('href')).toMatch(
      /\/offers\/offer_001$/,
    )
    expect(within(hero()).getByRole('link', { name: 'Open the lead' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_024',
    )
    expect(within(hero()).getByRole('link', { name: 'Back to transactions' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions?tab=transactions',
    )
  })

  it('shows the terms, the people and the phase with its exit criteria to read', () => {
    open('transactions', 'transaction_001')
    expect(section('Deal terms')).toHaveTextContent('Scheduled closing')
    expect(section('Deal terms')).toHaveTextContent('/deal-room/transaction_001')
    expect(section('Deal terms')).not.toHaveTextContent('Why it was cancelled')
    expect(section('People on the deal')).toHaveTextContent('James Harper')
    const criteria = within(section('Workflow phase')).getByRole('list', {
      name: 'Exit criteria of Under Contract',
    })
    expect(within(criteria).getAllByRole('listitem').length).toBeGreaterThan(2)
    expect(within(criteria).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('shows the milestones in order with how far along they are', () => {
    open('transactions', 'transaction_001')
    tab('Milestones')
    const s = section('Milestones to closing')
    expect(s).toHaveTextContent('3 of 7 done (43%)')
    expect(within(s).getByRole('progressbar', { name: 'Milestones done' })).toBeInTheDocument()
    const table = within(s).getByRole('table', { name: 'Milestones' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(7)
    expect(rows[0]).toHaveTextContent('Contract signed')
    expect(rows[0]).toHaveTextContent('Completed')
    expect(rows.at(-1)).toHaveTextContent('Closing')
  })

  it('shows how the commission splits, and a referral fee when there is one', () => {
    const { unmount } = open('transactions', 'transaction_001')
    tab('Commission')
    const split = screen.getByRole('list', { name: 'How the commission splits' })
    expect(
      within(split)
        .getAllByRole('listitem')
        .map((l) => l.textContent),
    ).toEqual(['Agent$7,49070%', 'Brokerage$3,21030%'])
    unmount()
    open('transactions', 'transaction_003')
    tab('Commission')
    expect(
      within(screen.getByRole('list', { name: 'How the commission splits' })).getAllByRole('listitem'),
    ).toHaveLength(3)
    expect(section('Commission')).toHaveTextContent('Referral fee')
    expect(section('Commission')).toHaveTextContent('$500')
  })

  it('names a referral partner on a deal that has one', () => {
    open('transactions', 'transaction_003')
    expect(section('People on the deal')).toHaveTextContent('Lena Fischer')
  })

  it('says a closed deal closed, and shows its closing date', () => {
    open('transactions', 'transaction_003')
    expect(hero()).toHaveTextContent('Closed')
    expect(figures('About the deal')).toHaveTextContent('Aug 21, 2026')
  })

  it('says a cancelled deal has no phase to finish, and shows why it was cancelled', () => {
    open('transactions', 'transaction_006')
    expect(hero()).toHaveTextContent('Cancelled')
    expect(section('Workflow phase')).toHaveTextContent(
      'This deal is out of the line, so it has no phase to finish.',
    )
    expect(section('Deal terms')).toHaveTextContent('Why it was cancelled')
  })
})

describe('a record that is not there', () => {
  it('says not found, with a way back, for an id that does not exist', () => {
    open('listings', 'listing_does_not_exist')
    expect(screen.getByText('Listing not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Listings & Transactions' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('says not found for an offer and a deal that do not exist', () => {
    const { unmount } = open('offers', 'offer_nope')
    expect(screen.getByText('Offer not found')).toBeInTheDocument()
    unmount()
    open('transactions', 'transaction_nope')
    expect(screen.getByText('Transaction not found')).toBeInTheDocument()
  })

  it('does not show a record of another organization', () => {
    const { unmount } = open('listings', 'listing_011')
    expect(screen.getByText('Listing not found')).toBeInTheDocument()
    unmount()
    const second = open('offers', 'offer_008')
    expect(screen.getByText('Offer not found')).toBeInTheDocument()
    second.unmount()
    open('transactions', 'transaction_005')
    expect(screen.getByText('Transaction not found')).toBeInTheDocument()
  })

  it('does not show a listing under the offers kind', () => {
    open('offers', 'listing_001')
    expect(screen.getByText('Offer not found')).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open('listings', 'listing_001')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('Listing not found')).not.toBeInTheDocument()
  })
})

describe('the addresses', () => {
  it('names the street of every sample listing', () => {
    for (const l of propertyListings.filter((x) => x.tenantId === 'tenant_002')) {
      expect(addressOfListing(l.id)).not.toBe('Unknown property')
    }
  })
})
