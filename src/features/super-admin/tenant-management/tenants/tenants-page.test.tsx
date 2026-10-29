import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { summarizeTenants } from '@/features/super-admin/tenant-management/tenants/tenants'
import { TenantsPage } from '@/features/super-admin/tenant-management/tenants/tenants-page'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'
import { selectTenants } from '@/redux/tenant-management/tenant-management-slice'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
beforeEach(() => push.mockClear())

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) => `Tenants of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<TenantsPage crm={crm} />)
  return { user, ...view }
}
/** Narrows the table to what a search finds, so a tenant is on the page whatever the order and page size. */
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search tenants' })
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
  selectTenants(store.getState(), crm).find((t) => t.id === id)!
async function choose(user: User, dialog: HTMLElement, field: string, option: string | RegExp) {
  await user.click(within(dialog).getByRole('combobox', { name: field }))
  await user.click(await screen.findByRole('option', { name: option }))
}
const optionsOf = async (user: User, dialog: HTMLElement, label: string) => {
  await user.click(within(dialog).getByRole('combobox', { name: label }))
  const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
  await user.keyboard('{Escape}')
  return options
}

describe('TenantsPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'All Tenants' })).toBeInTheDocument()
    expect(screen.getAllByText('Tenants').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s tenants', (crm) => {
    setup(crm)
    const s = summarizeTenants(initialCrmTenantData(crm).tenants)
    expect(cardValue('Total tenants')).toBe(String(s.total))
    expect(cardValue('Active tenants')).toBe(String(s.active))
    expect(cardValue('Trial tenants')).toBe(String(s.trial))
    expect(cardValue('Suspended tenants')).toBe(String(s.suspended))
    expect(cardValue('Cancelled tenants')).toBe(String(s.cancelled))
    expect(s.active + s.trial + s.suspended + s.cancelled).toBe(s.total)
  })

  it('has its own numbers and rows for each CRM', () => {
    const { unmount } = setup('mortgage')
    expect(cardValue('Total tenants')).toBe('11')
    expect(screen.getByText('Showing 1 to 6 of 11 tenants')).toBeInTheDocument()
    unmount()
    setup('realtor')
    expect(cardValue('Total tenants')).toBe('10')
    expect(screen.getByText('Showing 1 to 6 of 10 tenants')).toBeInTheDocument()
  })

  it('pages through the tenants', async () => {
    const { user } = setup()
    expect(rows(caption('mortgage'))).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 7 to 11 of 11 tenants')).toBeInTheDocument()
  })

  describe('separation of the two CRMs', () => {
    it('shows Mortgage tenants in the Mortgage CRM and never Realtor ones', async () => {
      const { user } = setup('mortgage')
      await show(user, 'Keystone')
      expect(names('mortgage')).toEqual([])
      await show(user, 'Oakline')
      expect(names('mortgage')).toEqual([])
      await show(user, 'BluePeak')
      expect(names('mortgage')).toEqual(['BluePeak Mortgage Group'])
    })

    it('shows Realtor tenants in the Realtor CRM and never Mortgage ones', async () => {
      const { user } = setup('realtor')
      await show(user, 'BluePeak')
      expect(names('realtor')).toEqual([])
      await show(user, 'Ironwood')
      expect(names('realtor')).toEqual([])
      await show(user, 'Keystone')
      expect(names('realtor')).toEqual(['Keystone Realty Partners'])
    })

    it('lists the account that has both products in each CRM, as two records', async () => {
      const { user, unmount } = setup('mortgage')
      await show(user, 'Lakeshore')
      expect(names('mortgage')).toEqual(['Lakeshore Homes & Loans'])
      unmount()
      const next = setup('realtor')
      await show(next.user, 'Lakeshore')
      expect(names('realtor')).toEqual(['Lakeshore Homes & Loans'])
    })

    it('offers each CRM only its own plans and business types in the filters', async () => {
      const { user, unmount } = setup('mortgage')
      await user.click(screen.getByRole('combobox', { name: 'Tenant plan' }))
      const plans = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(plans).toContain('Gold')
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('combobox', { name: 'Business type' }))
      const types = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(types).toContain('Direct lender')
      expect(types).not.toContain('Realtor brokerage')
      unmount()
      const next = setup('realtor')
      await next.user.click(screen.getByRole('combobox', { name: 'Business type' }))
      const realtor = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(realtor).toContain('Realtor brokerage')
      expect(realtor).not.toContain('Direct lender')
      expect(realtor).not.toContain('Mortgage broker')
    })
  })

  describe('search, filters and sorting', () => {
    it('searches by name, tenant ID, contact, email and domain', async () => {
      const { user } = setup()
      await show(user, 'tenant_008')
      expect(names('mortgage')).toEqual(['Ironwood Lending Partners'])
      await show(user, 'marissa keane')
      expect(names('mortgage')).toEqual(['Ironwood Lending Partners'])
      await show(user, 'thomas.aldridge@beaconhillmortgage')
      expect(names('mortgage')).toEqual(['Beacon Hill Mortgage'])
      await show(user, 'granitestate.example.com')
      expect(names('mortgage')).toEqual(['Granite State Lending'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No tenants match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 6 of 11 tenants')).toBeInTheDocument()
    })

    it('filters by status, plan, business type and source, and the filters together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Tenant status' }))
      await user.click(await screen.findByRole('option', { name: 'Suspended' }))
      expect(names('mortgage').sort()).toEqual(['Coastal Home Finance', 'Granite State Lending'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Business type' }))
      await user.click(await screen.findByRole('option', { name: 'Direct lender' }))
      expect(names('mortgage').sort()).toEqual(['Redwood Direct Lending', 'Riverbend Home Lending'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Tenant source' }))
      await user.click(await screen.findByRole('option', { name: 'HarborView CRM Solutions' }))
      expect(names('mortgage').sort()).toEqual(['Pinnacle Mortgage Advisors', 'Prairie Capital Lending'])
      await user.click(screen.getByRole('combobox', { name: 'Tenant status' }))
      await user.click(await screen.findByRole('option', { name: 'Trial' }))
      expect(names('mortgage')).toEqual(['Prairie Capital Lending'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Tenant plan' }))
      await user.click(await screen.findByRole('option', { name: 'Gold' }))
      expect(names('mortgage').sort()).toEqual([
        'Ironwood Lending Partners',
        'Lakeshore Homes & Loans',
        'Redwood Direct Lending',
      ])
    })

    it('filters to the direct tenants', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Tenant source' }))
      await user.click(await screen.findByRole('option', { name: 'Direct (no partner)' }))
      const direct = initialCrmTenantData('mortgage').tenants.filter((t) => t.resellerId === null).length
      expect(screen.getByText(new RegExp(`of ${direct} tenants`))).toBeInTheDocument()
      expect(direct).toBeLessThan(11)
    })

    it('sorts by name, and by the number of users', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Tenant/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Users/ }))
      const users = rows(caption('mortgage')).map((r) =>
        Number(r.querySelectorAll('td')[4]?.textContent?.split(' / ')[0]),
      )
      expect(users).toEqual([...users].sort((a, b) => a - b))
    })
  })

  describe('details page and login as', () => {
    it('links the tenant name to its own page, not to a side panel', async () => {
      const { user } = setup()
      await show(user, 'Ironwood')
      expect(screen.getByRole('link', { name: 'Ironwood Lending Partners' })).toHaveAttribute(
        'href',
        '/super-admin/mortgage/tenants/tenant_008',
      )
      await user.click(screen.getByRole('link', { name: 'Ironwood Lending Partners' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('opens the details page from the menu, in the CRM of the page', async () => {
      const { user } = setup('realtor')
      await menu(user, 'Oakline Realty Group', 'View details', 'Oakline')
      expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/super-admin\/realtor\/tenants\/tenant_/))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('logs in as a tenant: needs a reason, then records an active session and opens Login As Sessions', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Login as tenant', 'Ironwood')
      const dialog = await screen.findByRole('dialog', { name: 'Login as tenant' })
      await user.click(within(dialog).getByRole('button', { name: 'Login as' }))
      expect(await within(dialog).findByText(/Say why, in at least 10 characters/)).toBeInTheDocument()
      await user.type(within(dialog).getByLabelText('Reason'), 'short')
      await user.click(within(dialog).getByRole('button', { name: 'Login as' }))
      expect(await within(dialog).findByText(/Say why, in at least 10 characters/)).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Reason'))
      await user.type(within(dialog).getByLabelText('Reason'), 'Check why the lender list is empty')
      await user.click(within(dialog).getByRole('button', { name: 'Login as' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const sessions = store.getState().loginAs.sessions
      expect(sessions.realtor.some((x) => x.targetTenantId === 'tenant_008')).toBe(false)
      expect(sessions.mortgage[0]).toMatchObject({
        targetTenantId: 'tenant_008',
        adminUserId: 'user_001',
        status: 'ACTIVE',
        reason: 'Check why the lender list is empty',
        targetName: 'Marissa Keane',
      })
      expect(push).toHaveBeenCalledWith('/super-admin/mortgage/impersonation')
    })

    it('does not log in when cancelled', async () => {
      const { user, store } = setup()
      const before = store.getState().loginAs.sessions.mortgage.length
      await menu(user, 'Ironwood Lending Partners', 'Login as tenant', 'Ironwood')
      const dialog = await screen.findByRole('dialog', { name: 'Login as tenant' })
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(store.getState().loginAs.sessions.mortgage).toHaveLength(before)
      expect(push).not.toHaveBeenCalled()
    })

    it('cannot log in as a suspended or a cancelled tenant', async () => {
      const { user } = setup()
      for (const [name, search] of [
        ['Coastal Home Finance', 'Coastal'],
        ['Maple Street Mortgage', 'Maple'],
      ]) {
        await show(user, search)
        await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
        expect(await screen.findByRole('menuitem', { name: 'Login as tenant' })).toHaveAttribute(
          'aria-disabled',
          'true',
        )
        await user.keyboard('{Escape}')
      }
    })
  })

  describe('creating a tenant', () => {
    async function openForm(crm: CrmModule = 'mortgage') {
      const view = setup(crm)
      await view.user.click(screen.getByRole('button', { name: 'New tenant' }))
      return { ...view, dialog: await screen.findByRole('dialog') }
    }
    const fill = async (user: User, dialog: HTMLElement, name = 'Northwind Lending') => {
      await user.type(within(dialog).getByLabelText('Company name'), name)
      await user.type(within(dialog).getByLabelText('Contact person'), 'Pat Doe')
      await user.type(within(dialog).getByLabelText('Email address'), 'pat@northwind.example.com')
      await user.type(within(dialog).getByLabelText('City'), 'Denver')
      await user.type(within(dialog).getByLabelText('State'), 'co')
    }

    it('starts as a trial, direct, with a business type of this CRM', async () => {
      const { dialog } = await openForm()
      expect(within(dialog).getByRole('combobox', { name: 'Starts as' })).toHaveTextContent('Trial')
      expect(within(dialog).getByRole('combobox', { name: 'Partner' })).toHaveTextContent(
        'Direct (no partner)',
      )
      expect(within(dialog).getByRole('combobox', { name: 'Business type' })).toHaveTextContent(
        'Mortgage broker',
      )
    })

    it('shows what is missing and adds nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add tenant' }))
      expect(await within(dialog).findByText('Enter the company name')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter the contact person')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter a valid email address')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter the city')).toBeInTheDocument()
      expect(within(dialog).getByText('Use the two-letter state, such as CO')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a plan')).toBeInTheDocument()
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('checks the email, the phone and the state', async () => {
      const { user, dialog } = await openForm()
      await fill(user, dialog)
      await user.clear(within(dialog).getByLabelText('Email address'))
      await user.type(within(dialog).getByLabelText('Email address'), 'not-an-email')
      await user.type(within(dialog).getByLabelText('Phone number'), 'call me')
      await user.clear(within(dialog).getByLabelText('State'))
      await user.type(within(dialog).getByLabelText('State'), 'Colorado')
      await user.click(within(dialog).getByRole('button', { name: 'Add tenant' }))
      expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter a phone number such as +1-303-555-0100')).toBeInTheDocument()
      expect(within(dialog).getByText('Use the two-letter state, such as CO')).toBeInTheDocument()
    })

    it('offers the Mortgage CRM’s plans, and a partner’s package only for that partner', async () => {
      const { user, dialog } = await openForm()
      const direct = await optionsOf(user, dialog, 'Plan')
      expect(direct.some((o) => o?.startsWith('Gold '))).toBe(true)
      expect(direct.some((o) => /custom package/.test(o ?? ''))).toBe(false)
      await choose(user, dialog, 'Partner', 'Summit Lending Tech Partners')
      const summit = await optionsOf(user, dialog, 'Plan')
      expect(summit.some((o) => o?.startsWith('Summit Gold Plus (custom package)'))).toBe(true)
      expect(summit.some((o) => o?.startsWith('HarborView Starter'))).toBe(false)
    })

    it('refuses a name another tenant of this CRM has, even in other letters', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog, 'bluepeak MORTGAGE group')
      await choose(user, dialog, 'Plan', /^Gold/)
      await user.click(within(dialog).getByRole('button', { name: 'Add tenant' }))
      expect(
        await within(dialog).findByText('Another tenant of this product already has this name'),
      ).toBeInTheDocument()
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('adds a tenant to this CRM only, as a trial with the plan’s seats', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog)
      await user.type(within(dialog).getByLabelText('Phone number'), '+1-303-555-0100')
      await user.click(within(dialog).getByRole('combobox', { name: 'Plan' }))
      await user.click(await screen.findByRole('option', { name: /^Gold/ }))
      await user.click(within(dialog).getByRole('button', { name: 'Add tenant' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const added = selectTenants(store.getState(), 'mortgage').at(-1)!
      expect(added).toMatchObject({
        id: 'tenant_m_1',
        crm: 'mortgage',
        name: 'Northwind Lending',
        slug: 'northwindlending',
        status: 'TRIAL',
        planId: 'mortgage_plan_gold',
        seatLimit: 15,
        activeUserCount: 0,
        resellerId: null,
        headquarters: { city: 'Denver', state: 'CO' },
        contactPhone: '+1-303-555-0100',
        applicationId: null,
      })
      expect(added.trialEndsAt).not.toBeNull()
      expect(selectTenants(store.getState(), 'realtor')).toHaveLength(10)
      expect(cardValue('Total tenants')).toBe('12')
      expect(cardValue('Trial tenants')).toBe('3')
      await show(user, 'Northwind')
      expect(names('mortgage')).toEqual(['Northwind Lending'])
    })

    it('adds a Realtor tenant to the Realtor CRM only, even with a name the other CRM has', async () => {
      const { user, dialog, store } = await openForm('realtor')
      await fill(user, dialog, 'BluePeak Mortgage Group')
      await user.click(within(dialog).getByRole('combobox', { name: 'Plan' }))
      await user.click(await screen.findByRole('option', { name: /^Bronze/ }))
      await user.click(within(dialog).getByRole('button', { name: 'Add tenant' }))
      await waitFor(() => expect(selectTenants(store.getState(), 'realtor')).toHaveLength(11))
      expect(selectTenants(store.getState(), 'realtor').at(-1)).toMatchObject({
        id: 'tenant_r_1',
        crm: 'realtor',
        planId: 'realtor_plan_bronze',
        businessType: 'REALTOR_BROKERAGE',
      })
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('adds nothing when cancelled', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Company name'), 'Half typed')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })
  })

  describe('editing a tenant', () => {
    it('changes the contact, and the name with its short name and domain', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Edit tenant', 'Ironwood')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText('Company name')).toHaveValue('Ironwood Lending Partners')
      await user.clear(within(dialog).getByLabelText('Company name'))
      await user.type(within(dialog).getByLabelText('Company name'), 'Ironwood Capital')
      await user.clear(within(dialog).getByLabelText('Contact person'))
      await user.type(within(dialog).getByLabelText('Contact person'), 'Dana Park')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'tenant_008')).toMatchObject({
        name: 'Ironwood Capital',
        contactName: 'Dana Park',
        slug: 'ironwoodcapital',
        primaryDomain: 'ironwoodcapital.example.com',
        planId: 'mortgage_plan_gold',
        status: 'ACTIVE',
      })
    })

    it('checks the form, refuses another tenant’s name, and keeps its own', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Edit tenant', 'Ironwood')
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Email address'))
      await user.type(within(dialog).getByLabelText('Email address'), 'nope')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Email address'))
      await user.type(within(dialog).getByLabelText('Email address'), 'ok@ironwood.example.com')
      await user.clear(within(dialog).getByLabelText('Company name'))
      await user.type(within(dialog).getByLabelText('Company name'), 'beacon hill mortgage')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(
        await within(dialog).findByText('Another tenant of this product already has this name'),
      ).toBeInTheDocument()
      expect(find(store, 'mortgage', 'tenant_008').name).toBe('Ironwood Lending Partners')
    })

    it('does not change the tenant when cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Edit tenant', 'Ironwood')
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Company name'))
      await user.type(within(dialog).getByLabelText('Company name'), 'Unsaved')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'tenant_008').name).toBe('Ironwood Lending Partners')
    })

    it('keeps the hybrid business type of the account that has both products', async () => {
      const { user } = setup()
      await menu(user, 'Lakeshore Homes & Loans', 'Edit tenant', 'Lakeshore')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('combobox', { name: 'Business type' })).toHaveTextContent('Hybrid')
    })
  })

  describe('suspending, activating and cancelling', () => {
    it('suspends with a required reason, and does not touch the same account in the other CRM', async () => {
      const { user, store } = setup()
      await menu(user, 'Lakeshore Homes & Loans', 'Suspend tenant', 'Lakeshore')
      const dialog = await screen.findByRole('dialog', { name: 'Suspend this tenant?' })
      await user.click(within(dialog).getByRole('button', { name: 'Suspend tenant' }))
      expect(await within(dialog).findByText('Choose a reason')).toBeInTheDocument()
      expect(find(store, 'mortgage', 'tenant_004').status).toBe('ACTIVE')
      await choose(user, dialog, 'Reason', 'Compliance review')
      await user.click(within(dialog).getByRole('button', { name: 'Suspend tenant' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'tenant_004')).toMatchObject({
        status: 'SUSPENDED',
        suspensionReason: 'COMPLIANCE_REVIEW',
      })
      expect(find(store, 'realtor', 'tenant_004').status).toBe('ACTIVE')
      expect(cardValue('Suspended tenants')).toBe('3')
      expect(cardValue('Active tenants')).toBe('5')
    })

    it('can be cancelled without suspending', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Suspend tenant', 'Ironwood')
      const dialog = await screen.findByRole('dialog', { name: 'Suspend this tenant?' })
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'tenant_008').status).toBe('ACTIVE')
    })

    it('reactivates a suspended tenant after asking', async () => {
      const { user, store } = setup()
      await menu(user, 'Coastal Home Finance', 'Reactivate tenant', 'Coastal')
      const confirm = await screen.findByRole('alertdialog')
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'tenant_011').status).toBe('SUSPENDED')
      await menu(user, 'Coastal Home Finance', 'Reactivate tenant', 'Coastal')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reactivate tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'tenant_011').status).toBe('ACTIVE'))
      expect(find(store, 'mortgage', 'tenant_011')).toMatchObject({
        suspendedAt: null,
        suspensionReason: null,
      })
      expect(cardValue('Suspended tenants')).toBe('1')
    })

    it('activates a trial, which ends the trial', async () => {
      const { user, store } = setup()
      await menu(user, 'Redwood Direct Lending', 'Activate tenant', 'Redwood')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Activate tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'tenant_010').status).toBe('ACTIVE'))
      expect(find(store, 'mortgage', 'tenant_010').trialEndsAt).toBeNull()
      expect(cardValue('Trial tenants')).toBe('1')
    })

    it('cancels a tenant after asking, and reactivates a cancelled one', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Cancel tenant', 'Ironwood')
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/can be reactivated later/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'tenant_008').status).toBe('ACTIVE')
      await menu(user, 'Ironwood Lending Partners', 'Cancel tenant', 'Ironwood')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'tenant_008').status).toBe('CANCELLED'))
      expect(cardValue('Cancelled tenants')).toBe('2')
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
      await menu(user, 'Ironwood Lending Partners', 'Reactivate tenant', 'Ironwood')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reactivate tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'tenant_008').status).toBe('ACTIVE'))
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
      expect(await items('Ironwood Lending Partners', 'Ironwood')).toEqual([
        'View details',
        'Edit tenant',
        'Change plan',
        'Login as tenant',
        'Suspend tenant',
        'Cancel tenant',
      ])
      expect(await items('Coastal Home Finance', 'Coastal')).toEqual([
        'View details',
        'Edit tenant',
        'Login as tenant',
        'Reactivate tenant',
        'Cancel tenant',
      ])
      expect(await items('Maple Street Mortgage', 'Maple')).toEqual([
        'View details',
        'Edit tenant',
        'Login as tenant',
        'Reactivate tenant',
      ])
      expect(await items('Redwood Direct Lending', 'Redwood')).toEqual([
        'View details',
        'Edit tenant',
        'Change plan',
        'Login as tenant',
        'Activate tenant',
        'Suspend tenant',
        'Cancel tenant',
      ])
    })
  })

  describe('changing the plan', () => {
    it('offers the CRM’s plans except the current one, and a partner’s package only to its tenants', async () => {
      const { user } = setup()
      await menu(user, 'Beacon Hill Mortgage', 'Change plan', 'Beacon Hill')
      const dialog = await screen.findByRole('dialog', { name: 'Change plan' })
      const options = await optionsOf(user, dialog, 'New plan')
      expect(options.some((o) => o?.startsWith('Summit Gold Plus'))).toBe(false)
      expect(options.some((o) => o?.startsWith('Gold '))).toBe(true)
      expect(options.some((o) => o?.startsWith('HarborView'))).toBe(false)
    })

    it('downgrades: says what becomes read-only, then changes plan, seats and features', async () => {
      const { user, store } = setup()
      await menu(user, 'BluePeak Mortgage Group', 'Change plan', 'BluePeak')
      const dialog = await screen.findByRole('dialog', { name: 'Change plan' })
      await user.click(within(dialog).getByRole('button', { name: 'Change plan' }))
      expect(await within(dialog).findByText('Choose a plan')).toBeInTheDocument()
      await choose(user, dialog, 'New plan', /^Gold/)
      expect(within(dialog).getByRole('status')).toHaveTextContent(/A downgrade. The seat limit becomes 15\./)
      expect(within(dialog).getByRole('status')).toHaveTextContent(/become read-only/)
      await user.click(within(dialog).getByRole('button', { name: 'Change plan' }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Change plan' })).not.toBeInTheDocument(),
      )
      const tenant = find(store, 'mortgage', 'tenant_001')
      expect(tenant).toMatchObject({
        planId: 'mortgage_plan_gold',
        seatLimit: 15,
        downgradedFromPlanId: 'mortgage_plan_platinum',
      })
      expect(tenant.readOnlyFeatures.length).toBeGreaterThan(0)
      // The same account's Realtor record is unchanged.
      expect(find(store, 'realtor', 'tenant_004').planId).toBe('realtor_plan_gold')
    })

    it('refuses a plan with fewer seats than the tenant has users', async () => {
      const { user, store } = setup()
      await menu(user, 'Ironwood Lending Partners', 'Change plan', 'Ironwood')
      const dialog = await screen.findByRole('dialog', { name: 'Change plan' })
      await choose(user, dialog, 'New plan', /^Bronze/)
      expect(within(dialog).getByRole('status')).toHaveTextContent(
        'Bronze allows 5 users and the tenant has 11',
      )
      await user.click(within(dialog).getByRole('button', { name: 'Change plan' }))
      expect(
        await within(dialog).findAllByText('Bronze allows 5 users and the tenant has 11'),
      ).not.toHaveLength(0)
      expect(find(store, 'mortgage', 'tenant_008').planId).toBe('mortgage_plan_gold')
    })

    it('upgrades, and clears an earlier downgrade', async () => {
      const { user, store } = setup()
      await menu(user, 'Pinnacle Mortgage Advisors', 'Change plan', 'Pinnacle')
      const dialog = await screen.findByRole('dialog', { name: 'Change plan' })
      await choose(user, dialog, 'New plan', /^Gold/)
      await user.click(within(dialog).getByRole('button', { name: 'Change plan' }))
      await waitFor(() => expect(find(store, 'mortgage', 'tenant_006').planId).toBe('mortgage_plan_gold'))
      expect(find(store, 'mortgage', 'tenant_006')).toMatchObject({
        downgradedFromPlanId: null,
        readOnlyFeatures: [],
        seatLimit: 15,
      })
    })
  })
})
