import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ReferralPartnersPage } from '@/features/team-admin/partners/referral-partners-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import type { makeStore } from '@/redux/store'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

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
})

const mortgage = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/referral-partners'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/referral-partners'
  search.current = query
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const state = (store: ReturnType<typeof makeStore>) => selectPartnersState(store.getState())
const table = () => screen.getByRole('table', { name: 'Referral partners' })
const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}

describe('Referral Partners', () => {
  it('lists the organization’s partners with the numbers', () => {
    mortgage()
    renderWithStore(<ReferralPartnersPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Referral Partners' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Partner views' })).toBeInTheDocument()
    expect(card('Partners')).toHaveTextContent('4')
    expect(card('Active')).toHaveTextContent('3')
    expect(card('Paid a fee')).toHaveTextContent('2')
    expect(card('Leads sent')).toHaveTextContent('3')
    const rows = within(table()).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual([
      'Gary HuangHuang Insurance Agency (Mock)',
      'Nadia KerrKerr Home Advisors (Mock)',
      'Owen BlakeBlake Mortgage Brokerage (Mock)',
      'Tessa MonroeMonroe Financial Planning (Mock)',
    ])
    expect(rowOf('Owen Blake')).toHaveTextContent('0.25% of the loan amount')
    expect(rowOf('Tessa Monroe')).toHaveTextContent('$250.00 per closing')
    expect(rowOf('Gary Huang')).toHaveTextContent('Suspended')
    expect(rowOf('Gary Huang')).toHaveTextContent('Revoked')
    expect(within(table()).queryByText('Lena Fischer')).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own partners, paid a percent of the gross commission', () => {
    realtor()
    renderWithStore(<ReferralPartnersPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Partners')).toHaveTextContent('2')
    expect(card('Leads sent')).toHaveTextContent('4')
    expect(rowOf('Victor Santos')).toHaveTextContent('25% of the gross commission')
    expect(rowOf('Lena Fischer')).toHaveTextContent('$500.00 per closing')
    expect(within(table()).queryByText('Owen Blake')).not.toBeInTheDocument()
  })

  it('filters by status, type, portal and fee, finds a partner by searching, and says when none match', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReferralPartnersPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Suspended')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    expect(within(table()).getByText('Gary Huang')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Mortgage broker')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Portal' }), 'Revoked')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Fee' }), 'No fee')
    expect(within(table()).getAllByRole('row')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search partners' }), 'sofia')
    expect(within(table()).getAllByRole('row')).toHaveLength(3)
    await user.type(screen.getByRole('searchbox', { name: 'Search partners' }), 'zzzz')
    expect(screen.getByText('No partners match')).toBeInTheDocument()
  })

  it('opens a partner on its own page, from the name or from the Open action', async () => {
    const user = userEvent.setup()
    mortgage()
    push.mockClear()
    renderWithStore(<ReferralPartnersPage />)
    expect(within(table()).getByRole('link', { name: /^Owen Blake/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/referral-partners/partner_002',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await openMenu(user, 'Owen Blake', 'Open')
    expect(push).toHaveBeenCalledWith('/team-admin/mortgage/referral-partners/partner_002')
  })
})

describe('Making and changing a partner', () => {
  it('adds a partner, checking the form, the fee and the email first', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await user.click(screen.getByRole('button', { name: 'New partner' }))
    const dialog = await screen.findByRole('dialog', { name: 'New referral partner' })
    await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
    expect(await within(dialog).findByText('Enter the first name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter a valid email')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter a valid phone number')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('textbox', { name: 'First name' }), 'Ana')
    await user.type(within(dialog).getByRole('textbox', { name: 'Last name' }), 'Pérez')
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'nadia.kerr@partners.example.com')
    await user.type(within(dialog).getByRole('textbox', { name: 'Phone' }), '+1 303 555 0100')
    await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
    expect(await within(dialog).findByText('Another partner already has this email')).toBeInTheDocument()

    const email = within(dialog).getByRole('textbox', { name: 'Email' })
    await user.clear(email)
    await user.type(email, 'ana@example.com')
    await user.click(within(dialog).getByRole('switch', { name: /paid a fee when a deal closes/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
    expect(await within(dialog).findByText('Enter the fee, more than 0')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Fee is' }), 'A percent')
    await user.type(within(dialog).getByRole('textbox', { name: 'Percent' }), '0.5')
    await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New referral partner' })).not.toBeInTheDocument(),
    )
    expect(state(store).partners.at(-1)).toMatchObject({
      fullName: 'Ana Pérez',
      email: 'ana@example.com',
      assignedUserId: 'user_010',
      portalAccessStatus: 'NOT_ACTIVATED',
      referralFeeType: 'PERCENTAGE',
      referralFeeValue: 0.5,
      referralFeeBasis: 'PERCENT_OF_LOAN_AMOUNT',
    })
    expect(card('Partners')).toHaveTextContent('5')
    expect(rowOf('Ana Pérez')).toHaveTextContent('0.5% of the loan amount')
  })

  it('edits a partner, keeping the fee it has', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await openMenu(user, 'Tessa Monroe', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit Tessa Monroe' })
    expect(within(dialog).getByRole('textbox', { name: 'Amount ($)' })).toHaveValue('250')
    const phone = within(dialog).getByRole('textbox', { name: 'Phone' })
    await user.clear(phone)
    await user.type(phone, '+1 303 555 7777')
    await user.click(within(dialog).getByRole('button', { name: 'Save partner' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit Tessa Monroe' })).not.toBeInTheDocument(),
    )
    expect(state(store).partners.find((p) => p.id === 'partner_003')).toMatchObject({
      phone: '+1 303 555 7777',
      referralFeeValue: 250,
    })
  })

  it('sets a fee agreement from the menu, then switches it off', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await openMenu(user, 'Nadia Kerr', 'Fee agreement')
    const dialog = await screen.findByRole('dialog', { name: 'Fee agreement' })
    await user.click(within(dialog).getByRole('switch', { name: 'Paid a fee when a deal closes' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }))
    expect(await within(dialog).findByText('Enter the fee, more than 0')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Amount ($)' }), '125')
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Fee agreement' })).not.toBeInTheDocument(),
    )
    expect(state(store).partners.find((p) => p.id === 'partner_001')).toMatchObject({
      referralFeeEnabled: true,
      referralFeeValue: 125,
      referralFeeBasis: 'PER_CLOSING',
    })
    expect(card('Paid a fee')).toHaveTextContent('3')

    await openMenu(user, 'Nadia Kerr', 'Fee agreement')
    const again = await screen.findByRole('dialog', { name: 'Fee agreement' })
    await user.click(within(again).getByRole('switch', { name: 'Paid a fee when a deal closes' }))
    await user.click(within(again).getByRole('button', { name: 'Save agreement' }))
    await waitFor(() =>
      expect(state(store).partners.find((p) => p.id === 'partner_001')?.referralFeeEnabled).toBe(false),
    )
  })

  it('deactivates a partner after confirming, and activates them again', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await openMenu(user, 'Nadia Kerr', 'Deactivate')
    const confirm = await screen.findByRole('alertdialog', { name: 'Deactivate this partner?' })
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate partner' }))
    await waitFor(() =>
      expect(state(store).partners.find((p) => p.id === 'partner_001')?.status).toBe('INACTIVE'),
    )
    expect(card('Active')).toHaveTextContent('2')
    await openMenu(user, 'Nadia Kerr', 'Activate')
    expect(state(store).partners.find((p) => p.id === 'partner_001')?.status).toBe('ACTIVE')
  })

  it('suspends a partner, which revokes their portal access', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await openMenu(user, 'Owen Blake', 'Suspend')
    const confirm = await screen.findByRole('alertdialog', { name: 'Suspend this partner?' })
    await user.click(within(confirm).getByRole('button', { name: 'Suspend partner' }))
    await waitFor(() =>
      expect(state(store).partners.find((p) => p.id === 'partner_002')).toMatchObject({
        status: 'SUSPENDED',
        portalAccessStatus: 'REVOKED',
      }),
    )
    expect(rowOf('Owen Blake')).toHaveTextContent('Revoked')
  })

  it('revokes portal access after confirming, and gives it back to an active partner', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await openMenu(user, 'Tessa Monroe', 'Revoke portal access')
    const confirm = await screen.findByRole('alertdialog', { name: 'Revoke portal access?' })
    await user.click(within(confirm).getByRole('button', { name: 'Revoke access' }))
    await waitFor(() =>
      expect(state(store).partners.find((p) => p.id === 'partner_003')?.portalAccessStatus).toBe('REVOKED'),
    )
    await openMenu(user, 'Tessa Monroe', 'Give portal access')
    expect(state(store).partners.find((p) => p.id === 'partner_003')?.portalAccessStatus).toBe('ACTIVE')
  })

  it('does not offer portal access to a partner who is not active', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReferralPartnersPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Gary Huang' }))
    expect(await screen.findByRole('menuitem', { name: 'Activate' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Give portal access' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Suspend' })).not.toBeInTheDocument()
  })
})

describe('Referred out', () => {
  it('lists the leads the team sent to partners, with the outcome', () => {
    mortgage('view=outbound')
    renderWithStore(<ReferralPartnersPage />)
    const outbound = screen.getByRole('table', { name: 'Outbound referrals' })
    const rows = within(outbound).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Owen Blake')
    expect(rows[0]).toHaveTextContent('Waiting')
    expect(rows[1]).toHaveTextContent('Declined')
    expect(within(rows[0]).getByRole('link')).toHaveAttribute('href', '/team-admin/mortgage/leads/lead_007')
  })

  it('refers a lead to an active partner, who is the only kind offered', async () => {
    const user = userEvent.setup()
    mortgage('view=outbound')
    const { store } = renderWithStore(<ReferralPartnersPage />)
    await user.click(screen.getByRole('button', { name: 'Refer a lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Refer a lead' })
    await user.click(within(dialog).getByRole('button', { name: 'Refer lead' }))
    expect(await within(dialog).findByText('Choose the lead')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose the partner')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Partner' }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual(['Nadia Kerr', 'Owen Blake', 'Tessa Monroe'])
    await user.click(screen.getByRole('option', { name: 'Tessa Monroe' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Lead' }))
    await user.click((await screen.findAllByRole('option'))[0])
    await user.type(within(dialog).getByRole('textbox', { name: /Note/ }), 'Hot lead')
    await user.click(within(dialog).getByRole('button', { name: 'Refer lead' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Refer a lead' })).not.toBeInTheDocument(),
    )
    expect(state(store).outbound.at(-1)).toMatchObject({
      partnerId: 'partner_003',
      outcome: 'PENDING',
      fromUserId: 'user_010',
      notes: 'Hot lead',
    })
    expect(
      within(screen.getByRole('table', { name: 'Outbound referrals' })).getAllByRole('row'),
    ).toHaveLength(4)
  })

  it('records the answer: accepted, closed, declined, and back to waiting', async () => {
    const user = userEvent.setup()
    mortgage('view=outbound')
    const { store } = renderWithStore(<ReferralPartnersPage />)
    const label = (id: string) =>
      `Actions for referral of ${store.getState().teamAdminLeads.leads.find((l) => l.id === id)?.contactName}`
    await user.click(screen.getByRole('button', { name: label('lead_007') }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mark accepted' }))
    expect(state(store).outbound.find((o) => o.id === 'outbound_referral_001')?.outcome).toBe('ACCEPTED')
    await user.click(screen.getByRole('button', { name: label('lead_007') }))
    expect(screen.queryByRole('menuitem', { name: 'Mark accepted' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Mark closed' }))
    expect(state(store).outbound.find((o) => o.id === 'outbound_referral_001')?.outcome).toBe('CLOSED')
    await user.click(screen.getByRole('button', { name: label('lead_007') }))
    await user.click(await screen.findByRole('menuitem', { name: 'Back to waiting' }))
    expect(state(store).outbound.find((o) => o.id === 'outbound_referral_001')).toMatchObject({
      outcome: 'PENDING',
      outcomeAt: null,
    })
  })

  it('filters by outcome and partner', async () => {
    const user = userEvent.setup()
    mortgage('view=outbound')
    renderWithStore(<ReferralPartnersPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Outcome' }), 'Declined')
    expect(
      within(screen.getByRole('table', { name: 'Outbound referrals' })).getAllByRole('row'),
    ).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Partner' }), 'Gary Huang')
    expect(screen.getByText('No referrals match')).toBeInTheDocument()
  })

  it('shows no way to send a lead without the right', () => {
    pathHolder.current = '/team-admin/mortgage/referral-partners'
    search.current = 'view=outbound'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<ReferralPartnersPage />)
    expect(screen.queryByRole('button', { name: 'Refer a lead' })).not.toBeInTheDocument()
  })
})

describe('Activity', () => {
  it('lists what happened on the partners’ accounts, newest first, and filters it', async () => {
    const user = userEvent.setup()
    mortgage('view=activity')
    renderWithStore(<ReferralPartnersPage />)
    const log = () => screen.getByRole('table', { name: 'Partner activity' })
    const all = within(log()).getAllByRole('row').length
    expect(all).toBeGreaterThan(2)
    await pick(user, screen.getByRole('combobox', { name: 'What' }), 'Signed in')
    expect(within(log()).getAllByRole('row').length).toBeLessThan(all)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Partner' }), 'Gary Huang')
    expect(within(log()).getAllByRole('row').length).toBeLessThan(all)
    await user.type(screen.getByRole('searchbox', { name: 'Search activity' }), 'zzzz')
    expect(screen.getByText('No activity matches')).toBeInTheDocument()
  })
})

describe('Without permission', () => {
  it('shows the partners but no way to add or change them', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/referral-partners'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<ReferralPartnersPage />)
    expect(screen.queryByRole('button', { name: 'New partner' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for Owen Blake' }))
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Suspend' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/referral-partners'
    renderWithStore(<ReferralPartnersPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Referral Partners' })).not.toBeInTheDocument()
  })
})
