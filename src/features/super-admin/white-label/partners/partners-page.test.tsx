import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { PartnersPage } from '@/features/super-admin/white-label/partners/partners-page'
import { summarizePartners } from '@/features/super-admin/white-label/partners/partners'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import { selectPartnerPlans, selectPartners } from '@/redux/white-label/white-label-slice'

const push = vi.hoisted(() => vi.fn())
const session = vi.hoisted(() => ({ role: 'super-admin' as string }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/super-admin/mortgage/white-label-partners',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001', role: session.role } } }),
}))
beforeEach(() => {
  push.mockClear()
  session.role = 'super-admin'
})

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) =>
  `White-label partners of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<PartnersPage crm={crm} />)
  return { user, ...view }
}
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search partners' })
  await user.clear(box)
  await user.type(box, text)
}
async function menu(user: User, name: string, item: string, search = name) {
  await show(user, search)
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const names = (crm: CrmModule) => {
  const table = screen.queryByRole('table', { name: caption(crm) })
  return table ? rows(caption(crm)).map((r) => r.querySelector('td a')?.textContent ?? '') : []
}
const find = (store: ReturnType<typeof setup>['store'], crm: CrmModule, id: string) =>
  selectPartners(store.getState(), crm).find((p) => p.id === id)!
async function choose(user: User, dialog: HTMLElement, field: string, option: string | RegExp) {
  await user.click(within(dialog).getByRole('combobox', { name: field }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('PartnersPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'White Label Partners' })).toBeInTheDocument()
    expect(screen.getAllByText('White Label Partners').length).toBeGreaterThan(1)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s partners', (crm) => {
    setup(crm)
    const s = summarizePartners(initialCrmWhiteLabelData(crm).partners)
    expect(cardValue('Total partners')).toBe(String(s.total))
    expect(cardValue('Active partners')).toBe(String(s.active))
    expect(cardValue('Pending partners')).toBe(String(s.pending))
    expect(cardValue('Suspended partners')).toBe(String(s.suspended))
    expect(s.active + s.pending + s.suspended).toBe(s.total)
  })

  it('has no Inactive card, because the documentation has no such partner status', () => {
    setup()
    expect(screen.queryByText('Inactive partners')).not.toBeInTheDocument()
  })

  it('pages through the partners', async () => {
    const { user } = setup()
    expect(rows(caption('mortgage'))).toHaveLength(5)
    expect(screen.getByText('Showing 1 to 5 of 6 partners')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 6 to 6 of 6 partners')).toBeInTheDocument()
  })

  describe('separation of the two CRMs', () => {
    it('shows Mortgage partners in the Mortgage CRM and never Realtor ones', async () => {
      const { user } = setup('mortgage')
      await show(user, 'Homestead')
      expect(names('mortgage')).toEqual([])
      await show(user, 'Cornerstone')
      expect(names('mortgage')).toEqual(['Cornerstone Broker Network'])
    })

    it('shows Realtor partners in the Realtor CRM and never Mortgage ones', async () => {
      const { user } = setup('realtor')
      await show(user, 'Cornerstone')
      expect(names('realtor')).toEqual([])
      await show(user, 'Homestead')
      expect(names('realtor')).toEqual(['Homestead CRM Partners'])
    })

    it('lists an account that works in both CRMs in each, as separate records', async () => {
      const { user, unmount } = setup('mortgage')
      await show(user, 'Summit')
      expect(names('mortgage')).toEqual(['Summit Lending Tech Partners'])
      unmount()
      const next = setup('realtor')
      await show(next.user, 'Summit')
      expect(names('realtor')).toEqual(['Summit Lending Tech Partners'])
    })
  })

  describe('search, filters and sorting', () => {
    it('searches by name, company, email, contact and ID', async () => {
      const { user } = setup()
      await show(user, 'partner_m_2')
      expect(names('mortgage')).toEqual(['Atlas Lender Services'])
      await show(user, 'Atlas Lender Services LLC')
      expect(names('mortgage')).toEqual(['Atlas Lender Services'])
      await show(user, 'victor.okafor@atlaslender')
      expect(names('mortgage')).toEqual(['Atlas Lender Services'])
      await show(user, 'priya raman')
      expect(names('mortgage')).toEqual(['Summit Lending Tech Partners'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No partners match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 5 of 6 partners')).toBeInTheDocument()
    })

    it('filters by status, plan and gateway, and together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Partner status' }))
      await user.click(await screen.findByRole('option', { name: 'Pending' }))
      expect(names('mortgage')).toEqual(['Pacific Loan Technologies'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))
      await user.click(screen.getByRole('combobox', { name: 'Gateway' }))
      await user.click(await screen.findByRole('option', { name: 'Restricted' }))
      expect(names('mortgage')).toEqual(['Ridgeline Mortgage Platforms'])
      await user.click(screen.getByRole('combobox', { name: 'Partner status' }))
      await user.click(await screen.findByRole('option', { name: 'Active' }))
      expect(screen.getByText('No partners match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      await user.click(screen.getByRole('combobox', { name: 'Partner plan' }))
      await user.click(await screen.findByRole('option', { name: 'Atlas Starter (custom package)' }))
      expect(names('mortgage')).toEqual(['Atlas Lender Services'])
    })

    it('offers each CRM only its own packages in the plan filter', async () => {
      const { user } = setup('realtor')
      await user.click(screen.getByRole('combobox', { name: 'Partner plan' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toContain('Homestead Standard (custom package)')
      expect(options).not.toContain('Cornerstone Standard (custom package)')
    })

    it('sorts by name, and by the platform share', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Partner/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Platform share/ }))
      const shares = rows(caption('mortgage')).map((r) =>
        Number(r.querySelectorAll('td')[4]?.textContent?.replace('%', '')),
      )
      expect(shares).toEqual([...shares].sort((a, b) => a - b))
    })
  })

  describe('details page and login as', () => {
    it('links the partner name to its own page, not to a side panel', async () => {
      const { user } = setup()
      await show(user, 'Cornerstone')
      expect(screen.getByRole('link', { name: 'Cornerstone Broker Network' })).toHaveAttribute(
        'href',
        '/super-admin/mortgage/white-label-partners/partner_m_1',
      )
      await user.click(screen.getByRole('link', { name: 'Cornerstone Broker Network' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('has a three-dot menu on every row, with View details and Login as partner', async () => {
      const { user } = setup()
      for (const row of rows(caption('mortgage'))) {
        expect(within(row).getByRole('button', { name: /^Actions for / })).toBeInTheDocument()
      }
      await show(user, 'Cornerstone')
      await user.click(screen.getByRole('button', { name: 'Actions for Cornerstone Broker Network' }))
      expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
      expect(screen.getByRole('menuitem', { name: 'Login as partner' })).toBeInTheDocument()
    })

    it('opens the details page of the row from the menu, in the CRM of the page', async () => {
      const { user } = setup('realtor')
      await menu(user, 'Homestead CRM Partners', 'View details', 'Homestead')
      expect(push).toHaveBeenCalledWith(
        expect.stringMatching(/^\/super-admin\/realtor\/white-label-partners\/[a-z_0-9]+$/),
      )
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('asks first, naming the partner, its ID and the CRM, and starts nothing when cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Broker Network', 'Login as partner', 'Cornerstone')
      const dialog = await screen.findByRole('alertdialog')
      expect(within(dialog).getByText('Log in as Cornerstone Broker Network?')).toBeInTheDocument()
      expect(within(dialog).getByText('partner_m_1')).toBeInTheDocument()
      expect(within(dialog).getByText(/impersonation session/)).toBeInTheDocument()
      expect(within(dialog).getByText(/Mortgage CRM/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(store.getState().impersonation.session).toBeNull()
    })

    it('starts a mock session for that partner after confirming, and records it in Login As Sessions', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Broker Network', 'Login as partner', 'Cornerstone')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Start impersonation' }),
      )
      const state = store.getState()
      expect(state.impersonation.session).toMatchObject({
        kind: 'PARTNER',
        crm: 'mortgage',
        subjectId: 'partner_m_1',
        subjectName: 'Cornerstone Broker Network',
        targetName: 'Leah Hartman',
        adminUserId: 'user_001',
        returnTo: '/super-admin/mortgage/white-label-partners',
      })
      expect(state.loginAs.sessions.mortgage[0]).toMatchObject({
        status: 'ACTIVE',
        targetTenantId: 'partner_m_1',
        id: state.impersonation.session?.loginAsSessionId,
      })
      expect(state.loginAs.sessions.realtor.some((x) => x.targetTenantId === 'partner_m_1')).toBe(false)
    })

    it('acts on the row that was chosen, not another', async () => {
      const { user, store } = setup()
      await menu(user, 'Atlas Lender Services', 'Login as partner', 'Atlas')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Start impersonation' }),
      )
      expect(store.getState().impersonation.session?.subjectId).toBe('partner_m_2')
    })

    it('does not let a second session start while one is active', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Broker Network', 'Login as partner', 'Cornerstone')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Start impersonation' }),
      )
      await menu(user, 'Atlas Lender Services', 'Login as partner', 'Atlas')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(store.getState().impersonation.session?.subjectId).toBe('partner_m_1')
    })

    it('does not open a confirmation for a pending or a suspended partner', async () => {
      const { user, store } = setup()
      await menu(user, 'Pacific Loan Technologies', 'Login as partner', 'Pacific')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      await menu(user, 'Ridgeline Mortgage Platforms', 'Login as partner', 'Ridgeline')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(store.getState().impersonation.session).toBeNull()
    })

    it('is refused for anyone who is not a Super Admin', async () => {
      session.role = 'white-label-admin'
      const { user, store } = setup()
      await menu(user, 'Cornerstone Broker Network', 'Login as partner', 'Cornerstone')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(store.getState().impersonation.session).toBeNull()
    })
  })

  describe('creating a partner', () => {
    async function openForm(crm: CrmModule = 'mortgage') {
      const view = setup(crm)
      await view.user.click(screen.getByRole('button', { name: 'New partner' }))
      return { ...view, dialog: await screen.findByRole('dialog') }
    }
    const fill = async (user: User, dialog: HTMLElement, name = 'Fresh Partner') => {
      await user.type(within(dialog).getByLabelText('Partner name'), name)
      await user.type(within(dialog).getByLabelText('Company name'), `${name} LLC`)
      await user.type(within(dialog).getByLabelText('Contact person'), 'Pat Doe')
      await user.type(within(dialog).getByLabelText('Email address'), 'pat@fresh.example.com')
      await user.type(within(dialog).getByLabelText('Billing email'), 'billing@fresh.example.com')
      await user.type(within(dialog).getByLabelText('Support email'), 'support@fresh.example.com')
    }

    it('starts with the default platform share and a limit of 10 sub-tenants', async () => {
      const { dialog } = await openForm()
      expect(within(dialog).getByLabelText('Platform share (%)')).toHaveValue('20')
      expect(within(dialog).getByLabelText('Sub-tenant limit')).toHaveValue('10')
    })

    it('shows what is missing and adds nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
      expect(await within(dialog).findByText('Enter the partner name')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter the company name')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter a valid email address')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a platform plan')).toBeInTheDocument()
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })

    it('checks the share and the limit', async () => {
      const { user, dialog } = await openForm()
      await fill(user, dialog)
      await user.clear(within(dialog).getByLabelText('Platform share (%)'))
      await user.type(within(dialog).getByLabelText('Platform share (%)'), '75')
      await user.clear(within(dialog).getByLabelText('Sub-tenant limit'))
      await user.type(within(dialog).getByLabelText('Sub-tenant limit'), '0')
      await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
      expect(
        await within(dialog).findByText('The platform share cannot be more than 60%'),
      ).toBeInTheDocument()
      expect(within(dialog).getByText('Allow at least 1 sub-tenant')).toBeInTheDocument()
    })

    it('offers only the platform plans of this CRM to base the default package on', async () => {
      const { user, dialog } = await openForm()
      await user.click(within(dialog).getByRole('combobox', { name: 'Default package based on' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent ?? '')
      expect(options.some((o) => o.startsWith('Gold '))).toBe(true)
      expect(options.some((o) => /custom package|Legacy/.test(o))).toBe(false)
    })

    it('refuses a name another partner of this CRM has, even in other letters', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog, 'ATLAS lender services')
      await choose(user, dialog, 'Default package based on', /^Gold/)
      await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
      expect(
        await within(dialog).findByText('Another partner of this product already has this name'),
      ).toBeInTheDocument()
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })

    it('adds a pending partner and its default package, in this CRM only', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog)
      await choose(user, dialog, 'Default package based on', /^Gold/)
      await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const partner = selectPartners(store.getState(), 'mortgage').at(-1)!
      expect(partner).toMatchObject({
        id: 'partner_m_5',
        crm: 'mortgage',
        name: 'Fresh Partner',
        status: 'PENDING',
        platformSharePercent: 20,
        maxSubTenants: 10,
        gatewayStatus: 'DISCONNECTED',
      })
      const plan = selectPartnerPlans(store.getState(), 'mortgage').find((p) => p.id === partner.planId)!
      expect(plan).toMatchObject({
        resellerId: 'partner_m_5',
        crm: 'mortgage',
        status: 'ACTIVE',
        priceMonthly: 349,
      })
      expect(selectPartners(store.getState(), 'realtor')).toHaveLength(6)
      expect(selectPartnerPlans(store.getState(), 'realtor')).toHaveLength(10)
      expect(cardValue('Total partners')).toBe('7')
      expect(cardValue('Pending partners')).toBe('2')
    })

    it('adds a Realtor partner to the Realtor CRM only, even with a name the other CRM has', async () => {
      const { user, dialog, store } = await openForm('realtor')
      await fill(user, dialog, 'Cornerstone Broker Network')
      await choose(user, dialog, 'Default package based on', /^Bronze/)
      await user.click(within(dialog).getByRole('button', { name: 'Add partner' }))
      await waitFor(() => expect(selectPartners(store.getState(), 'realtor')).toHaveLength(7))
      expect(selectPartners(store.getState(), 'realtor').at(-1)).toMatchObject({
        id: 'partner_r_4',
        crm: 'realtor',
      })
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })

    it('adds nothing when cancelled', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Partner name'), 'Half typed')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })
  })

  describe('editing a partner', () => {
    it('changes the contact and the platform share, in this CRM only', async () => {
      const { user, store } = setup()
      await menu(user, 'Summit Lending Tech Partners', 'Edit partner', 'Summit')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText('Platform share (%)')).toHaveValue('20')
      await user.clear(within(dialog).getByLabelText('Platform share (%)'))
      await user.type(within(dialog).getByLabelText('Platform share (%)'), '22.5')
      await user.clear(within(dialog).getByLabelText('Contact person'))
      await user.type(within(dialog).getByLabelText('Contact person'), 'Dana Park')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'reseller_001')).toMatchObject({
        platformSharePercent: 22.5,
        contactName: 'Dana Park',
      })
      expect(find(store, 'realtor', 'reseller_001')).toMatchObject({
        platformSharePercent: 20,
        contactName: 'Priya Raman',
      })
    })

    it('checks the form, and refuses another partner’s name', async () => {
      const { user, store } = setup()
      await menu(user, 'Atlas Lender Services', 'Edit partner', 'Atlas')
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Billing email'))
      await user.type(within(dialog).getByLabelText('Billing email'), 'nope')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(await within(dialog).findByText('Enter a valid billing email address')).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Billing email'))
      await user.type(within(dialog).getByLabelText('Billing email'), 'ok@atlas.example.com')
      await user.clear(within(dialog).getByLabelText('Partner name'))
      await user.type(within(dialog).getByLabelText('Partner name'), 'cornerstone broker network')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(
        await within(dialog).findByText('Another partner of this product already has this name'),
      ).toBeInTheDocument()
      expect(find(store, 'mortgage', 'partner_m_2').name).toBe('Atlas Lender Services')
    })
  })

  describe('activating, suspending and reactivating', () => {
    it('activates a pending partner after asking', async () => {
      const { user, store } = setup()
      await menu(user, 'Pacific Loan Technologies', 'Activate partner', 'Pacific')
      const confirm = await screen.findByRole('alertdialog')
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'partner_m_3').status).toBe('PENDING')
      await menu(user, 'Pacific Loan Technologies', 'Activate partner', 'Pacific')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Activate partner' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'partner_m_3').status).toBe('ACTIVE'))
      expect(cardValue('Pending partners')).toBe('0')
      expect(cardValue('Active partners')).toBe('5')
    })

    it('suspends with a required reason, and only in this CRM', async () => {
      const { user, store } = setup()
      await menu(user, 'Summit Lending Tech Partners', 'Suspend partner', 'Summit')
      const dialog = await screen.findByRole('dialog', { name: 'Suspend this partner?' })
      await user.click(within(dialog).getByRole('button', { name: 'Suspend' }))
      expect(await within(dialog).findByText('Choose a reason')).toBeInTheDocument()
      expect(find(store, 'mortgage', 'reseller_001').status).toBe('ACTIVE')
      await choose(user, dialog, 'Reason', 'Unpaid platform fees')
      await user.click(within(dialog).getByRole('button', { name: 'Suspend' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'reseller_001')).toMatchObject({
        status: 'SUSPENDED',
        suspensionReason: 'UNPAID_PLATFORM_FEES',
      })
      expect(find(store, 'realtor', 'reseller_001').status).toBe('ACTIVE')
      expect(cardValue('Suspended partners')).toBe('2')
    })

    it('reactivates a suspended partner after asking', async () => {
      const { user, store } = setup()
      await menu(user, 'Ridgeline Mortgage Platforms', 'Reactivate partner', 'Ridgeline')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reactivate partner' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'partner_m_4').status).toBe('ACTIVE'))
      expect(find(store, 'mortgage', 'partner_m_4')).toMatchObject({
        suspendedAt: null,
        suspensionReason: null,
      })
      expect(cardValue('Suspended partners')).toBe('0')
    })

    it('offers only the actions that fit the status', async () => {
      const { user } = setup()
      const items = async (name: string, search: string) => {
        await show(user, search)
        await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
        const list = (await screen.findAllByRole('menuitem')).map((i) => i.textContent)
        await user.keyboard('{Escape}')
        return list
      }
      expect(await items('Atlas Lender Services', 'Atlas')).toEqual([
        'View details',
        'Edit partner',
        'Login as partner',
        'Suspend partner',
      ])
      expect(await items('Pacific Loan Technologies', 'Pacific')).toEqual([
        'View details',
        'Edit partner',
        'Login as partner',
        'Activate partner',
      ])
      expect(await items('Ridgeline Mortgage Platforms', 'Ridgeline')).toEqual([
        'View details',
        'Edit partner',
        'Login as partner',
        'Reactivate partner',
      ])
    })
  })
})
