import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { PartnerDetailPage } from '@/features/team-admin/partners/partner-detail-page'
import type { makeStore } from '@/redux/store'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

const search = vi.hoisted(() => ({ current: '' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
})

const mortgage = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/referral-partners/partner_002'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/referral-partners/partner_005'
  search.current = query
  signIn('user_020')
}
const tab = (name: RegExp | string) => screen.getByRole('tab', { name, hidden: true })
const state = (store: ReturnType<typeof makeStore>) => selectPartnersState(store.getState())
const partnerOf = (store: ReturnType<typeof makeStore>, id: string) =>
  state(store).partners.find((p) => p.id === id)
const numbers = () =>
  within(document.querySelector('[aria-label="Key numbers of the partner"]') as HTMLElement)

describe('Referral partner page', () => {
  it('opens a partner with name, company, standing, contact details and the key numbers', () => {
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Owen Blake' })).toBeInTheDocument()
    const hero = document.querySelector('[data-slot="partner-hero"]') as HTMLElement
    expect(within(hero).getByText('Active')).toBeInTheDocument()
    expect(within(hero).getByText('Portal: Active')).toBeInTheDocument()
    expect(within(hero).getByText('0.25% of the loan amount')).toBeInTheDocument()
    expect(within(hero).getByRole('link', { name: 'owen.blake@partners.example.com' })).toHaveAttribute(
      'href',
      'mailto:owen.blake@partners.example.com',
    )
    const n = numbers()
    expect(n.getByText('Leads sent').parentElement).toHaveTextContent('1')
    expect(n.getByText('Converted').parentElement).toHaveTextContent('100%')
    expect(n.getByText('Fees paid').parentElement).toHaveTextContent('$770.00')
    expect(n.getByText('Fees pending').parentElement).toHaveTextContent('$0.00')
  })

  it('links back to the Referral Partners page from the breadcrumb and the Back button', () => {
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(screen.getByRole('link', { name: 'Back to Referral Partners' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/referral-partners',
    )
    expect(screen.getByRole('link', { name: 'Referral Partners' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/referral-partners',
    )
  })

  it('shows the lead results, the profile, the fee agreement, the notes and recent activity on the Overview', () => {
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(screen.getByRole('list', { name: 'Leads by status' })).toHaveTextContent('Converted')
    expect(screen.getByText('Gets their leads')).toBeInTheDocument()
    expect(screen.getAllByText('Sofia Martinez').length).toBeGreaterThan(0)
    expect(screen.getByRole('list', { name: 'Notes' })).toHaveTextContent('Prefers SMS updates')
    const recent = screen.getByRole('list', { name: 'Recent activity' })
    expect(recent.children.length).toBeGreaterThan(0)
    expect(recent.children.length).toBeLessThanOrEqual(5)
  })

  it('lists the leads they sent, linked to the lead page', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    await user.click(tab(/^Leads \(/))
    const table = await screen.findByRole('table', { name: 'Leads sent by the partner' })
    expect(within(table).getAllByRole('link')[0].getAttribute('href')).toMatch(
      /^\/team-admin\/mortgage\/leads\/lead_\d+$/,
    )
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'zzzz')
    expect(await screen.findByText('No leads match')).toBeInTheDocument()
  })

  it('lists the loan files they sent with the fee each earned, linked to the loan file page', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    await user.click(tab(/^Loan files \(/))
    const table = await screen.findByRole('table', { name: 'Deals of the partner' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(within(table).getByRole('link').getAttribute('href')).toMatch(
      /^\/team-admin\/mortgage\/loan-files\/loan_\d+$/,
    )
    expect(table).toHaveTextContent('$770.00')
  })

  it('lists the fees with their status', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    await user.click(tab(/^Fees \(/))
    const table = await screen.findByRole('table', { name: 'Fees of the partner' })
    expect(table).toHaveTextContent('$770.00')
    expect(table).toHaveTextContent('Paid')
  })

  it('lists the leads the team referred to them, with the outcome', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    await user.click(tab(/^Referred out \(/))
    const table = await screen.findByRole('table', { name: 'Leads referred to the partner' })
    expect(table).toHaveTextContent('Waiting')
    expect(within(table).getByRole('link').getAttribute('href')).toMatch(/\/leads\/lead_\d+$/)
  })

  it('shows every activity, newest first', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    await user.click(tab(/^Activity \(/))
    const list = await screen.findByRole('list', { name: 'Partner activity' })
    expect(list.children).toHaveLength(5)
    const times = within(list)
      .getAllByText(/./, { selector: 'time' })
      .map((t) => Date.parse(t.getAttribute('datetime') ?? ''))
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('opens on the tab the address asks for, and on Overview for one it does not know', () => {
    mortgage('tab=fees')
    const first = renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(tab(/^Fees \(/)).toHaveAttribute('aria-selected', 'true')
    first.unmount()
    mortgage('tab=nonsense')
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(tab('Overview')).toHaveAttribute('aria-selected', 'true')
  })

  it('says so, instead of showing blank tables, for a partner who sent nothing', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/referral-partners/partner_004'
    signIn('user_010')
    renderWithStore(<PartnerDetailPage partnerId="partner_004" />)
    expect(screen.getByText('This partner has not sent a lead yet.')).toBeInTheDocument()
    expect(numbers().getByText('Converted').parentElement).toHaveTextContent('—')
    await user.click(tab(/^Fees \(/))
    expect(await screen.findByText('No fee has been earned.')).toBeInTheDocument()
    await user.click(tab(/^Loan files \(/))
    expect(await screen.findByText('No loan or deal came from this partner yet.')).toBeInTheDocument()
    await user.click(tab(/^Referred out \(/))
    expect(await screen.findByText('Your team has not sent this partner a lead.')).toBeInTheDocument()
  })
})

describe('The Realtor CRM', () => {
  it('shows the deals a partner sent, linked to the deal page', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<PartnerDetailPage partnerId="partner_005" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Lena Fischer' })).toBeInTheDocument()
    await user.click(tab(/^Deals \(/))
    const table = await screen.findByRole('table', { name: 'Deals of the partner' })
    expect(within(table).getByRole('link').getAttribute('href')).toMatch(
      /^\/team-admin\/realtor\/listings-transactions\/transactions\/transaction_\d+$/,
    )
    expect(within(table).getByText('Gross commission')).toBeInTheDocument()
  })
})

describe('Changing a partner from their page', () => {
  it('edits in the same form as the list', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_001" />)
    await user.click(screen.getByRole('button', { name: 'Edit partner' }))
    expect(await screen.findByRole('dialog', { name: 'Edit Nadia Kerr' })).toBeInTheDocument()
  })

  it('opens the fee agreement', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_001" />)
    await user.click(screen.getByRole('button', { name: 'Fee agreement' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('adds a note, checking it first, and keeps it in the notes and the activity', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PartnerDetailPage partnerId="partner_001" />)
    await user.click(screen.getAllByRole('button', { name: 'Add a note' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Add a note' })
    await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
    expect(await within(dialog).findByText('Write the note')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), 'Call on Fridays')
    await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add a note' })).not.toBeInTheDocument())
    expect(partnerOf(store, 'partner_001')?.internalNotes).toContain('Call on Fridays')
    expect(screen.getByRole('list', { name: 'Notes' })).toHaveTextContent('Call on Fridays')
    expect(screen.getByRole('list', { name: 'Recent activity' })).toHaveTextContent('Note added')
  })

  it('suspends after asking, which also takes their portal access away', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PartnerDetailPage partnerId="partner_001" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Nadia Kerr' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Suspend' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Suspend this partner?' })
    await user.click(within(confirm).getByRole('button', { name: 'Suspend partner' }))
    await waitFor(() => expect(partnerOf(store, 'partner_001')?.status).toBe('SUSPENDED'))
    expect(partnerOf(store, 'partner_001')?.portalAccessStatus).toBe('REVOKED')
    const hero = document.querySelector('[data-slot="partner-hero"]') as HTMLElement
    expect(within(hero).getByText('Suspended')).toBeInTheDocument()
  })

  it('revokes portal access after asking, and gives it back', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PartnerDetailPage partnerId="partner_001" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Nadia Kerr' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Revoke portal access' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Revoke portal access?' })
    await user.click(within(confirm).getByRole('button', { name: 'Revoke access' }))
    await waitFor(() => expect(partnerOf(store, 'partner_001')?.portalAccessStatus).toBe('REVOKED'))
    await user.click(screen.getByRole('button', { name: 'Actions for Nadia Kerr' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Give portal access' }))
    expect(partnerOf(store, 'partner_001')?.portalAccessStatus).toBe('ACTIVE')
  })

  it('activates a suspended partner without asking', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/referral-partners/partner_004'
    signIn('user_010')
    const { store } = renderWithStore(<PartnerDetailPage partnerId="partner_004" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Gary Huang' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activate' }))
    await waitFor(() => expect(partnerOf(store, 'partner_004')?.status).toBe('ACTIVE'))
    expect(screen.queryByRole('menuitem', { name: 'Suspend' })).not.toBeInTheDocument()
  })
})

describe('A partner that is not there, and permissions', () => {
  it('says not found for a partner that does not exist', () => {
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="nope" />)
    expect(screen.getByText('Referral partner not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Referral Partners' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/referral-partners',
    )
  })

  it('says not found for a partner of another organization', () => {
    mortgage()
    renderWithStore(<PartnerDetailPage partnerId="partner_005" />)
    expect(screen.getByText('Referral partner not found')).toBeInTheDocument()
  })

  it('shows the partner but no way to change them without permission', () => {
    pathHolder.current = '/team-admin/mortgage/referral-partners/partner_002'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Owen Blake' })).toBeInTheDocument()
    for (const name of ['Edit partner', 'Fee agreement', 'Add a note', 'Actions for Owen Blake']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/referral-partners/partner_002'
    renderWithStore(<PartnerDetailPage partnerId="partner_002" />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
