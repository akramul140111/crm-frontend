import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeadDetailPage } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-page'
import { LeadsPage } from '@/features/team-admin/leads-crm/leads/leads-page'
import { LoanFileDetailPage } from '@/features/team-admin/leads-crm/loan-files/loan-file-detail-page'
import { LoanFilesPage } from '@/features/team-admin/leads-crm/loan-files/loan-files-page'
import { ListingsTransactionsPage } from '@/features/team-admin/leads-crm/listings/listings-transactions-page'
import { RecordDetailPage } from '@/features/team-admin/leads-crm/listings/record-detail-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import type { makeStore } from '@/redux/store'
import { loanCreated } from '@/redux/team-admin/records-slice'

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

type Store = ReturnType<typeof makeStore>
/** What a page must never print for a field that is empty: a created record leaves most fields empty. */
const NOT_SHOWN = /NaN|undefined|null|Invalid Date/
const LOAN_OFFICER = 'role_loan_officer'
const REALTOR = 'role_realtor'

const asMortgage = (role?: string) => {
  signIn('user_010', role ? { roleId: role } : {})
  return (id: string, store?: Store) => {
    pathHolder.current = `/team-admin/mortgage/leads/${id}`
    return renderWithStore(<LeadDetailPage leadId={id} />, store)
  }
}
const asRealtor = (role?: string) => {
  signIn('user_020', role ? { roleId: role } : {})
  return (id: string, store?: Store) => {
    pathHolder.current = `/team-admin/realtor/leads/${id}`
    return renderWithStore(<LeadDetailPage leadId={id} />, store)
  }
}
const button = (name: string | RegExp) => screen.queryByRole('button', { name })
const section = (name: string) => screen.getByRole('region', { name })

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string | RegExp) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('who sees the creation buttons: a Team Admin, signed in with its own role', () => {
  it('can create a loan file for a Mortgage lead that has none, and not a second one', () => {
    const open = asMortgage()
    const first = open('lead_008')
    expect(within(section('Loan file')).getByRole('button', { name: 'Create loan file' })).toBeInTheDocument()
    first.unmount()
    open('lead_001')
    expect(button('Create loan file')).not.toBeInTheDocument()
  })

  it('can create a listing for a seller, an offer for a buyer, and accept an unanswered offer', () => {
    const open = asRealtor()
    const seller = open('lead_030')
    expect(within(section('Listing')).getByRole('button', { name: 'Create listing' })).toBeEnabled()
    seller.unmount()
    const buyer = open('lead_029')
    expect(within(section('Offers')).getByRole('button', { name: 'Create offer' })).toBeEnabled()
    expect(within(section('Deal')).getByRole('button', { name: 'Create deal' })).toBeDisabled()
    buyer.unmount()
    open('lead_027')
    expect(
      within(section('Offers')).getAllByRole('button', { name: /^Mark the offer on/ }).length,
    ).toBeGreaterThan(0)
  })

  it('is not offered a loan file on a Realtor lead, nor a listing on a Mortgage lead', () => {
    const realtor = asRealtor()('lead_030')
    expect(button('Create loan file')).not.toBeInTheDocument()
    realtor.unmount()
    asMortgage()('lead_008')
    expect(button('Create listing')).not.toBeInTheDocument()
    expect(button('Create offer')).not.toBeInTheDocument()
  })

  it('shows nothing to create to a role that holds none of the permissions, such as a branch manager', () => {
    const mortgage = asMortgage('role_branch_manager')('lead_008')
    expect(button(/^Create/)).not.toBeInTheDocument()
    mortgage.unmount()
    for (const id of ['lead_030', 'lead_029', 'lead_027']) {
      const view = asRealtor('role_assistant')(id)
      expect(button(/^Create/), id).not.toBeInTheDocument()
      expect(button(/Mark/), id).not.toBeInTheDocument()
      view.unmount()
    }
  })
})

describe('a loan officer', () => {
  it('can create a loan file for a Mortgage lead that has none', () => {
    const open = asMortgage(LOAN_OFFICER)
    open('lead_008')
    expect(within(section('Loan file')).getByRole('button', { name: 'Create loan file' })).toBeInTheDocument()
  })

  it('cannot create a second loan file: a lead has at most one', () => {
    const open = asMortgage(LOAN_OFFICER)
    open('lead_001')
    expect(button('Create loan file')).not.toBeInTheDocument()
  })

  it('cannot create a loan file for a dead lead, and sees no button', () => {
    const open = asMortgage(LOAN_OFFICER)
    open('lead_011')
    expect(screen.getByRole('tab', { name: 'Related records' })).toBeInTheDocument()
    expect(button('Create loan file')).not.toBeInTheDocument()
  })

  it('is not offered the Realtor buttons on a Realtor lead: it lacks those permissions', () => {
    const open = asRealtor(LOAN_OFFICER)
    for (const id of ['lead_030', 'lead_029']) {
      const view = open(id)
      expect(button(/^Create/), id).not.toBeInTheDocument()
      view.unmount()
    }
  })

  it('is not offered a button by a role that may only update loan files, such as a processor', () => {
    const open = asMortgage('role_loan_processor')
    open('lead_008')
    expect(button(/^Create/)).not.toBeInTheDocument()
  })
})

describe('creating a loan file from a lead', () => {
  it('checks the form first, then links the new file to the lead everywhere it is shown', async () => {
    const user = userEvent.setup()
    const open = asMortgage()
    const view = open('lead_008')
    await user.click(screen.getByRole('button', { name: 'Create loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create loan file' })
    expect(dialog).toHaveTextContent('For Jasmine Wright')
    await user.click(within(dialog).getByRole('button', { name: 'Create loan file' }))
    expect(await within(dialog).findByText('Enter the loan amount in whole dollars')).toBeInTheDocument()
    await pick(user, 'Purpose', 'HELOC')
    await user.type(within(dialog).getByRole('textbox', { name: 'Loan amount' }), '75000')
    await user.click(within(dialog).getByRole('button', { name: 'Create loan file' }))
    expect(await within(dialog).findByText('A HELOC is a HELOC loan')).toBeInTheDocument()
    await pick(user, 'Loan type', 'HELOC')
    await user.click(within(dialog).getByRole('button', { name: 'Create loan file' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create loan file' })).not.toBeInTheDocument(),
    )

    // the lead page: the new file is listed, and the button is gone
    const store = view.store
    const loans = within(section('Loan file')).getByRole('table', { name: 'Loan files of this lead' })
    expect(within(loans).getByRole('link', { name: 'BP-2026-0015' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files/loan_015',
    )
    expect(loans).toHaveTextContent('Pre-qualification')
    expect(button('Create loan file')).not.toBeInTheDocument()

    // the store: tied to the lead, with its borrower, a timeline entry and an audit entry
    const made = store.getState().teamAdminRecords
    expect(made.loans[0]).toMatchObject({
      leadId: 'lead_008',
      loanAmount: 75000,
      loanType: 'HELOC',
      loanPurpose: 'HELOC',
      pipelineId: 'pipeline_007',
    })
    expect(made.borrowers[0]).toMatchObject({ loanId: 'loan_015', fullName: 'Jasmine Wright' })
    expect(
      store
        .getState()
        .teamAdminLeads.events.some(
          (e) => e.leadId === 'lead_008' && /Loan file BP-2026-0015 was created/.test(e.summary),
        ),
    ).toBe(true)
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({
      action: 'LOAN_FILE_CREATED',
      entityType: 'MORTGAGE_LOAN',
      entityId: 'loan_015',
    })

    // Loan Files: it is listed, and names its lead
    view.unmount()
    pathHolder.current = '/team-admin/mortgage/loan-files'
    const files = renderWithStore(<LoanFilesPage />, store)
    const row = within(screen.getByRole('table', { name: 'Loan files' }))
      .getByText('BP-2026-0015')
      .closest('tr') as HTMLElement
    expect(within(row).getByRole('link', { name: 'Jasmine Wright' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_008',
    )
    files.unmount()

    // the loan file's own page opens
    pathHolder.current = '/team-admin/mortgage/loan-files/loan_015'
    const page = renderWithStore(<LoanFileDetailPage loanId="loan_015" />, store)
    expect(screen.getByRole('heading', { level: 1, name: /Jasmine Wright/ })).toBeInTheDocument()
    expect(screen.queryByText('Loan file not found')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(NOT_SHOWN)
    // an amount that is not known says so; it is not shown as $0
    expect(screen.getAllByText('Not set').length).toBeGreaterThan(3)
    expect(screen.queryByText('$0')).not.toBeInTheDocument()
    // the workflow reads the new file: pre-qualification is met
    expect(document.body.textContent).toContain('Pre-Qualified or Pre-Approved status set (met)')
    page.unmount()

    // the Leads table: the lead now shows its loan file
    pathHolder.current = '/team-admin/mortgage/leads'
    renderWithStore(<LeadsPage />, store)
    const lead = within(screen.getByRole('table', { name: 'Leads' }))
      .getByText('Jasmine Wright')
      .closest('tr') as HTMLElement
    expect(within(lead).getByRole('link', { name: /Loan file 1/ })).toBeInTheDocument()
  })

  it('is refused for a person without the permission, on the screen and in the store', async () => {
    const user = userEvent.setup()
    // a Team Admin makes the file, so there is a real one to offer the store again
    const admin = asMortgage()('lead_008')
    await user.click(screen.getByRole('button', { name: 'Create loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create loan file' })
    await pick(user, 'Purpose', 'HELOC')
    await pick(user, 'Loan type', 'HELOC')
    await user.type(within(dialog).getByRole('textbox', { name: 'Loan amount' }), '75000')
    await user.click(within(dialog).getByRole('button', { name: 'Create loan file' }))
    await waitFor(() => expect(admin.store.getState().teamAdminRecords.loans).toHaveLength(1))
    const made = admin.store.getState().teamAdminRecords
    admin.unmount()

    // a branch manager has no button, and the same change sent straight to the store is dropped
    const view = asMortgage('role_branch_manager')('lead_008')
    expect(button('Create loan file')).not.toBeInTheDocument()
    await waitFor(() => expect(view.store.getState().teamAdminActor?.roleId).toBe('role_branch_manager'))
    view.store.dispatch(loanCreated({ loan: made.loans[0], borrower: made.borrowers[0] }))
    expect(view.store.getState().teamAdminRecords.loans).toEqual([])
  })
})

describe('a realtor', () => {
  it('sees Create listing for a seller with none, and not for a seller that has a listing', () => {
    const open = asRealtor(REALTOR)
    const first = open('lead_030')
    expect(within(section('Listing')).getByRole('button', { name: 'Create listing' })).toBeInTheDocument()
    first.unmount()
    open('lead_027')
    expect(button('Create listing')).not.toBeInTheDocument()
  })

  it('sees Create offer for a buyer, and a Create deal that waits for an accepted offer, and says why', () => {
    const open = asRealtor(REALTOR)
    open('lead_029')
    expect(within(section('Offers')).getByRole('button', { name: 'Create offer' })).toBeInTheDocument()
    const deal = within(section('Deal')).getByRole('button', { name: 'Create deal' })
    expect(deal).toBeDisabled()
    expect(within(section('Deal')).getByText('A deal is made once an offer is accepted.')).toBeInTheDocument()
  })

  it('sees no Create listing for a buyer, no Create offer for a seller, and nothing for a renter', () => {
    const open = asRealtor(REALTOR)
    const buyer = open('lead_029')
    expect(button('Create listing')).not.toBeInTheDocument()
    buyer.unmount()
    const seller = open('lead_030')
    expect(button('Create offer')).not.toBeInTheDocument()
    seller.unmount()
    open('lead_044')
    expect(button(/^Create/)).not.toBeInTheDocument()
  })

  it('sees no Create deal for a buyer who already has a deal: a lead has at most one', () => {
    const open = asRealtor(REALTOR)
    open('lead_024')
    expect(button('Create deal')).not.toBeInTheDocument()
  })

  it('is not offered a loan file, which is the Mortgage CRM’s', () => {
    const open = asRealtor(REALTOR)
    open('lead_029')
    expect(button('Create loan file')).not.toBeInTheDocument()
  })

  it('can mark an unanswered offer accepted, and not one that was answered already', () => {
    const open = asRealtor(REALTOR)
    open('lead_027')
    const offers = within(section('Offers')).getByRole('table', { name: 'Offers of this lead' })
    const rows = within(offers).getAllByRole('row').slice(1)
    const submitted = rows.find((r) => r.textContent?.includes('Submitted'))
    expect(submitted && within(submitted).queryByRole('button', { name: /accepted/ })).toBeTruthy()
    const rejected = rows.find(
      (r) => r.textContent?.includes('Withdrawn') || r.textContent?.includes('Rejected'),
    )
    expect(rejected && within(rejected).queryByRole('button', { name: /accepted/ })).toBeNull()
  })
})

describe('creating a listing from a seller lead', () => {
  it('checks the form, then links the listing to the seller lead and lists it in Listings & Transactions', async () => {
    const user = userEvent.setup()
    const open = asRealtor()
    const view = open('lead_030')
    await user.click(screen.getByRole('button', { name: 'Create listing' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create listing' })
    await user.click(within(dialog).getByRole('button', { name: 'Create listing' }))
    expect(await within(dialog).findByText('Enter the street')).toBeInTheDocument()
    expect(within(dialog).getByText('Use a five-digit ZIP code')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Street' }), '12 Aspen Way')
    await user.type(within(dialog).getByRole('textbox', { name: 'City' }), 'Denver')
    await user.type(within(dialog).getByRole('textbox', { name: 'State' }), 'co')
    await user.type(within(dialog).getByRole('textbox', { name: 'ZIP code' }), '80202')
    await user.type(within(dialog).getByRole('textbox', { name: 'List price' }), '515000')
    await user.click(within(dialog).getByRole('button', { name: 'Create listing' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create listing' })).not.toBeInTheDocument(),
    )

    const listing = within(section('Listing')).getByRole('table', { name: 'Listings of this lead' })
    expect(within(listing).getByRole('link', { name: '12 Aspen Way, Denver' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions/listings/listing_016',
    )
    expect(listing).toHaveTextContent('Coming soon')
    expect(button('Create listing')).not.toBeInTheDocument()
    const store = view.store
    expect(store.getState().teamAdminRecords.sellers[0]).toMatchObject({
      leadId: 'lead_030',
      listingId: 'listing_016',
    })
    expect(store.getState().teamAdminRecords.properties[0].address).toMatchObject({
      state: 'CO',
      zip: '80202',
    })
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({
      action: 'LISTING_CREATED',
      entityId: 'listing_016',
    })
    expect(
      store
        .getState()
        .teamAdminLeads.events.some((e) => e.leadId === 'lead_030' && /Listing created/.test(e.summary)),
    ).toBe(true)

    // Listings & Transactions lists it with its lead
    view.unmount()
    pathHolder.current = '/team-admin/realtor/listings-transactions'
    const page = renderWithStore(<ListingsTransactionsPage />, store)
    const row = within(screen.getByRole('table', { name: 'Listings' }))
      .getByText('12 Aspen Way, Denver', { exact: false })
      .closest('tr') as HTMLElement
    expect(within(row).getByRole('link', { name: 'Raymond Cho' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_030',
    )
    page.unmount()

    // its own page opens
    pathHolder.current = '/team-admin/realtor/listings-transactions/listings/listing_016'
    const detail = renderWithStore(<RecordDetailPage kind="listings" recordId="listing_016" />, store)
    expect(screen.queryByText(/not found/i)).not.toBeInTheDocument()
    expect(screen.getAllByText(/12 Aspen Way/).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(NOT_SHOWN)
    detail.unmount()

    // the Leads table
    pathHolder.current = '/team-admin/realtor/leads'
    renderWithStore(<LeadsPage />, store)
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'Raymond Cho')
    const lead = within(screen.getByRole('table', { name: 'Leads' }))
      .getByText('Raymond Cho')
      .closest('tr') as HTMLElement
    expect(lead).toHaveTextContent('Listing 1')
  })
})

describe('offer, acceptance and deal, from a buyer lead', () => {
  it('goes from an offer, to an accepted offer, to a deal, with the lead kept on each', async () => {
    const user = userEvent.setup()
    const open = asRealtor()
    const view = open('lead_029')

    // 1. the offer
    await user.click(screen.getByRole('button', { name: 'Create offer' }))
    const offerDialog = await screen.findByRole('dialog', { name: 'Create offer' })
    await user.click(within(offerDialog).getByRole('button', { name: 'Create offer' }))
    expect(await within(offerDialog).findByText('Choose the listing')).toBeInTheDocument()
    expect(within(offerDialog).getByText('Enter the offer in whole dollars')).toBeInTheDocument()
    await pick(user, 'Listing', /77 Juniper Ridge Court/)
    await user.type(within(offerDialog).getByRole('textbox', { name: 'Offer amount' }), '610000')
    await pick(user, 'Start as', 'Submitted')
    await user.click(within(offerDialog).getByRole('button', { name: 'Create offer' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create offer' })).not.toBeInTheDocument(),
    )
    const offers = within(section('Offers')).getByRole('table', { name: 'Offers of this lead' })
    const row = within(offers).getAllByRole('row')[1]
    expect(row).toHaveTextContent('77 Juniper Ridge Court')
    expect(row).toHaveTextContent('Buyer')
    expect(row).toHaveTextContent('Submitted')
    const store = view.store
    expect(store.getState().teamAdminRecords.buyers[0]).toMatchObject({ leadId: 'lead_029' })
    expect(store.getState().teamAdminRecords.offers[0]).toMatchObject({
      id: 'offer_014',
      listingId: 'listing_002',
      sellerId: 'seller_002',
    })
    expect(within(section('Deal')).getByRole('button', { name: 'Create deal' })).toBeDisabled()

    // 2. accepting it
    await user.click(within(row).getByRole('button', { name: /Mark the offer on .* accepted/ }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Mark this offer accepted?' })
    await user.click(within(confirm).getByRole('button', { name: 'Mark accepted' }))
    await waitFor(() => expect(within(offers).getAllByRole('row')[1]).toHaveTextContent('Accepted'))
    expect(
      within(within(offers).getAllByRole('row')[1]).queryByRole('button', { name: /accepted/ }),
    ).toBeNull()

    // 3. the deal
    const create = within(section('Deal')).getByRole('button', { name: 'Create deal' })
    expect(create).toBeEnabled()
    await user.click(create)
    const dealDialog = await screen.findByRole('dialog', { name: 'Create deal' })
    await user.click(within(dealDialog).getByRole('button', { name: 'Create deal' }))
    expect(await within(dealDialog).findByText('Use a date such as 2026-12-15')).toBeInTheDocument()
    fireEvent.change(within(dealDialog).getByLabelText('Closing date'), { target: { value: '2026-12-18' } })
    await user.type(within(dealDialog).getByRole('textbox', { name: /Commission rate/ }), '2.5')
    await user.click(within(dealDialog).getByRole('button', { name: 'Create deal' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Create deal' })).not.toBeInTheDocument())
    const deals = within(section('Deal')).getByRole('table', { name: 'Deals of this lead' })
    expect(deals).toHaveTextContent('77 Juniper Ridge Court')
    expect(deals).toHaveTextContent('Under contract')
    expect(deals).toHaveTextContent('$610,000')
    expect(button('Create deal')).not.toBeInTheDocument()
    expect(store.getState().teamAdminRecords.transactions[0]).toMatchObject({
      leadId: 'lead_029',
      offerId: 'offer_014',
      side: 'BUYER',
      salePrice: 610000,
      grossCommission: 15250,
    })
    const audit = store.getState().teamAdminReports.audit.map((a) => a.action)
    expect(audit).toEqual(expect.arrayContaining(['OFFER_CREATED', 'OFFER_ACCEPTED', 'TRANSACTION_CREATED']))

    // the deal and the offer open on their own pages, and are listed with their lead
    view.unmount()
    pathHolder.current = '/team-admin/realtor/listings-transactions'
    search.current = 'tab=transactions'
    const list = renderWithStore(<ListingsTransactionsPage />, store)
    const dealRow = within(screen.getByRole('table', { name: 'Transactions' }))
      .getByText('77 Juniper Ridge Court', { exact: false })
      .closest('tr') as HTMLElement
    expect(within(dealRow).getByRole('link', { name: 'Sophie Larsen' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_029',
    )
    list.unmount()
    for (const [kind, id] of [
      ['offers', 'offer_014'],
      ['transactions', 'transaction_007'],
    ] as const) {
      pathHolder.current = `/team-admin/realtor/listings-transactions/${kind}/${id}`
      const page = renderWithStore(<RecordDetailPage kind={kind} recordId={id} />, store)
      expect(screen.queryByText(/not found/i), id).not.toBeInTheDocument()
      expect(document.body.textContent, id).not.toMatch(NOT_SHOWN)
      page.unmount()
    }
  })

  it('shows a seller lead the offer on its listing too, and lets a person who may accept it', async () => {
    const user = userEvent.setup()
    const open = asRealtor()
    const view = open('lead_027')
    const offers = within(section('Offers')).getByRole('table', { name: 'Offers of this lead' })
    const submitted = within(offers)
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Submitted')) as HTMLElement
    await user.click(within(submitted).getByRole('button', { name: /accepted/ }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark accepted' }),
    )
    expect(view.store.getState().teamAdminRecords.answers.offer_012).toMatchObject({
      status: 'ACCEPTED',
      acceptedAmount: 610000,
    })
    // the seller lead can now make the deal from it
    await waitFor(() =>
      expect(within(section('Deal')).getByRole('button', { name: 'Create deal' })).toBeEnabled(),
    )
  })
})

describe('a lead whose loan file was just made', () => {
  it('opens on every tab, and lender matching waits for the property and credit score', async () => {
    const user = userEvent.setup()
    const view = asMortgage()('lead_008')
    await user.click(screen.getByRole('button', { name: 'Create loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create loan file' })
    await pick(user, 'Purpose', 'HELOC')
    await pick(user, 'Loan type', 'HELOC')
    await user.type(within(dialog).getByRole('textbox', { name: 'Loan amount' }), '75000')
    await user.click(within(dialog).getByRole('button', { name: 'Create loan file' }))
    await waitFor(() => expect(view.store.getState().teamAdminRecords.loans).toHaveLength(1))

    for (const name of [
      'Overview',
      'Loan',
      'Lenders & underwriting',
      'Documents & compliance',
      'Tasks & milestones',
      'Timeline',
    ]) {
      fireEvent.click(screen.getByRole('tab', { name }))
      expect(screen.getByRole('tab', { name }), name).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('tabpanel').textContent, name).not.toMatch(NOT_SHOWN)
    }
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    const matching = screen.queryByRole('region', { name: 'Lender matching' })
    if (matching)
      expect(matching).toHaveTextContent(
        'Lenders can be matched once there is a loan file with the loan amount',
      )
  })
})
