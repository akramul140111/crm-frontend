import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeadDetailPage } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-page'
import { LeadLink, OfferLeads, RecordsCell } from '@/features/team-admin/leads-crm/records/records-ui'
import { indexRecordsByLead } from '@/features/team-admin/leads-crm/records/lead-records'
import { loanFileRows } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'

const search = vi.hoisted(() => ({ current: 'tab=records' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useRouter: () => ({ push: pushMock }),
    useSearchParams: () => new URLSearchParams(search.current),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = 'tab=records'
})

const mortgageLead = (id: string) => {
  pathHolder.current = `/team-admin/mortgage/leads/${id}`
  signIn('user_010')
  return renderWithStore(<LeadDetailPage leadId={id} />)
}
const realtorLead = (id: string) => {
  pathHolder.current = `/team-admin/realtor/leads/${id}`
  signIn('user_020')
  return renderWithStore(<LeadDetailPage leadId={id} />)
}
const section = (name: string) => screen.getByRole('region', { name })
const tab = () => screen.getByRole('tab', { name: 'Related records' })

describe('the Related records tab of a Mortgage lead', () => {
  it('is a tab of the lead page, and opens from the Records link of the table', () => {
    mortgageLead('lead_001')
    expect(tab()).toHaveAttribute('aria-selected', 'true')
  })

  it('lists the loan file made for the lead, with its status and a link to its page', () => {
    mortgageLead('lead_001')
    const loan = within(section('Loan file')).getByRole('table', { name: 'Loan files of this lead' })
    expect(within(loan).getByRole('link', { name: 'BP-2026-0001' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files/loan_001',
    )
    expect(loan).toHaveTextContent('Processing')
    expect(loan).toHaveTextContent('Sofia Martinez')
    expect(within(loan).getByRole('link', { name: 'Open BP-2026-0001' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files/loan_001',
    )
    expect(within(section('Loan file')).getByRole('link', { name: 'All loan files' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files',
    )
  })

  it('says so when no loan file has been made for the lead, and shows nothing made up', () => {
    mortgageLead('lead_008')
    const s = section('Loan file')
    expect(within(s).getByText('No loan file has been created for this lead yet.')).toBeInTheDocument()
    expect(within(s).queryByRole('table')).not.toBeInTheDocument()
  })

  it('offers a Team Admin the button to create the loan file a lead does not have yet', () => {
    mortgageLead('lead_008')
    expect(within(section('Loan file')).getByRole('button', { name: 'Create loan file' })).toBeInTheDocument()
  })

  it('has no Realtor sections', () => {
    mortgageLead('lead_001')
    expect(screen.queryByRole('region', { name: 'Listing' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Offers' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Deal' })).not.toBeInTheDocument()
  })
})

describe('the Related records tab of a Realtor lead', () => {
  it('shows a seller’s listing, the offers on it and the deal, each linked', () => {
    realtorLead('lead_026')
    const listing = within(section('Listing')).getByRole('table', { name: 'Listings of this lead' })
    expect(within(listing).getByRole('link', { name: '1842 Larkspur Lane, Aurora' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions/listings/listing_001',
    )
    const offers = within(section('Offers')).getByRole('table', { name: 'Offers of this lead' })
    expect(within(offers).getAllByRole('row').length).toBeGreaterThan(1)
    for (const row of within(offers).getAllByRole('row').slice(1)) {
      expect(row).toHaveTextContent('Seller')
    }
    const deal = within(section('Deal')).getByRole('table', { name: 'Deals of this lead' })
    expect(within(deal).getByRole('link', { name: '1842 Larkspur Lane, Aurora' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions/transactions/transaction_002',
    )
  })

  it('shows a buyer’s offer as the buyer’s, and the deal, but no listing section', () => {
    realtorLead('lead_024')
    expect(screen.queryByRole('region', { name: 'Listing' })).not.toBeInTheDocument()
    const offers = within(section('Offers')).getByRole('table', { name: 'Offers of this lead' })
    expect(within(offers).getAllByRole('row')).toHaveLength(2)
    expect(offers).toHaveTextContent('Buyer')
    expect(
      within(section('Deal')).getByRole('link', { name: '615 Copper Canyon Road, Englewood' }),
    ).toHaveAttribute('href', '/team-admin/realtor/listings-transactions/transactions/transaction_001')
  })

  it('says so, kind by kind, for a buyer who has made no offer and has no deal', () => {
    realtorLead('lead_029')
    expect(screen.queryByRole('region', { name: 'Listing' })).not.toBeInTheDocument()
    expect(within(section('Offers')).getByText('No offer has been made yet.')).toBeInTheDocument()
    expect(
      within(section('Deal')).getByText('No deal has been created for this lead yet.'),
    ).toBeInTheDocument()
  })

  it('says so for a seller who has no listing yet', () => {
    realtorLead('lead_030')
    expect(
      within(section('Listing')).getByText('No listing has been created for this seller yet.'),
    ).toBeInTheDocument()
    expect(
      within(section('Offers')).getByText('No offer has been made on this listing yet.'),
    ).toBeInTheDocument()
  })

  it('says a renter has no listing, offer or deal to link, instead of showing empty sections', () => {
    realtorLead('lead_044')
    expect(
      screen.getByText(/This is a renter lead, so no listing, offer or deal is linked to it\./),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Offers' })).not.toBeInTheDocument()
  })

  it('has no loan file section', () => {
    realtorLead('lead_024')
    expect(screen.queryByRole('region', { name: 'Loan file' })).not.toBeInTheDocument()
  })

  it('links to the pages that list every record of a kind', () => {
    realtorLead('lead_026')
    expect(within(section('Listing')).getByRole('link', { name: 'All listings' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions',
    )
    expect(within(section('Offers')).getByRole('link', { name: 'All offers' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions?tab=offers',
    )
    expect(within(section('Deal')).getByRole('link', { name: 'All deals' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions?tab=transactions',
    )
  })
})

describe('the Records cell, the Lead link and the offer leads', () => {
  const scope = (leads: Array<{ id: string; contactName: string }>) =>
    ({
      people: { crm: 'realtor' },
      leads,
      nameOfLead: (id: string) => leads.find((l) => l.id === id)?.contactName ?? id,
    }) as unknown as TenantLeads

  it('RecordsCell says None for a lead with no records, and links the counts to the Related records tab', () => {
    const none = render(<RecordsCell leadId="lead_x" records={undefined} crm="mortgage" />)
    expect(screen.getByText('None')).toBeInTheDocument()
    none.unmount()
    const records = indexRecordsByLead({
      loans: loanFileRows('tenant_001'),
      listings: [],
      offers: [],
      transactions: [],
    }).get('lead_001')
    render(<RecordsCell leadId="lead_001" records={records} crm="mortgage" />)
    expect(screen.getByRole('link', { name: 'Records of this lead: Loan file 1' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001?tab=records',
    )
  })

  it('LeadLink says No Lead when a record has none, names but does not link a lead that has no page, and links the rest', () => {
    const s = scope([{ id: 'lead_a', contactName: 'Ada Lovelace' }])
    const view = render(<LeadLink leadId={null} scope={s} />)
    expect(screen.getByText('No Lead')).toBeInTheDocument()
    view.unmount()
    const merged = render(<LeadLink leadId="lead_gone" scope={s} />)
    expect(screen.getByText('lead_gone')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    merged.unmount()
    render(<LeadLink leadId="lead_a" scope={s} prefix="Buyer" />)
    expect(screen.getByText('Buyer:')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ada Lovelace' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_a',
    )
  })

  it('OfferLeads shows the buyer and the seller, once when they are one lead, and No Lead when there is none', () => {
    const s = scope([
      { id: 'b', contactName: 'Bea Buyer' },
      { id: 's', contactName: 'Sam Seller' },
    ])
    const both = render(<OfferLeads buyerLeadId="b" sellerLeadId="s" scope={s} />)
    expect(screen.getByRole('link', { name: 'Bea Buyer' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sam Seller' })).toBeInTheDocument()
    both.unmount()
    const same = render(<OfferLeads buyerLeadId="b" sellerLeadId="b" scope={s} />)
    expect(screen.getAllByRole('link')).toHaveLength(1)
    same.unmount()
    render(<OfferLeads buyerLeadId={null} sellerLeadId={null} scope={s} />)
    expect(screen.getByText('No Lead')).toBeInTheDocument()
  })
})
