import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { SubTenantsPage } from '@/features/super-admin/white-label/sub-tenants/sub-tenants-page'
import { summarizeSubTenants } from '@/features/super-admin/white-label/sub-tenants/sub-tenants'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import { partnerUpdated, selectSubTenants } from '@/redux/white-label/white-label-slice'

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) => `Sub-tenants of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<SubTenantsPage crm={crm} />)
  return { user, ...view }
}
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search sub-tenants' })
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
  return table ? rows(caption(crm)).map((r) => r.querySelector('td button')?.textContent ?? '') : []
}
const find = (store: ReturnType<typeof setup>['store'], crm: CrmModule, id: string) =>
  selectSubTenants(store.getState(), crm).find((s) => s.id === id)!
async function choose(user: User, dialog: HTMLElement, field: string, option: string | RegExp) {
  await user.click(within(dialog).getByRole('combobox', { name: field }))
  await user.click(await screen.findByRole('option', { name: option }))
}
const optionsOf = async (user: User, dialog: HTMLElement, label: string) => {
  await user.click(within(dialog).getByRole('combobox', { name: label }))
  const options = (await screen.findAllByRole('option')).map((o) => o.textContent ?? '')
  await user.keyboard('{Escape}')
  return options
}

describe('SubTenantsPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'All Sub Tenants' })).toBeInTheDocument()
    expect(screen.getAllByText('White Label Partners').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s sub-tenants', (crm) => {
    setup(crm)
    const s = summarizeSubTenants(initialCrmWhiteLabelData(crm).subTenants)
    expect(cardValue('Total sub-tenants')).toBe(String(s.total))
    expect(cardValue('Active sub-tenants')).toBe(String(s.active))
    expect(cardValue('Trial sub-tenants')).toBe(String(s.trial))
    expect(cardValue('Suspended sub-tenants')).toBe(String(s.suspended))
    expect(cardValue('Cancelled sub-tenants')).toBe(String(s.cancelled))
    expect(s.active + s.trial + s.suspended + s.cancelled).toBe(s.total)
  })

  it('has its own numbers and rows for each CRM, and pages', async () => {
    const { user, unmount } = setup('mortgage')
    expect(cardValue('Total sub-tenants')).toBe('14')
    expect(screen.getByText('Showing 1 to 6 of 14 sub-tenants')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 7 to 12 of 14 sub-tenants')).toBeInTheDocument()
    unmount()
    setup('realtor')
    expect(cardValue('Total sub-tenants')).toBe('15')
    expect(screen.getByText('Showing 1 to 6 of 15 sub-tenants')).toBeInTheDocument()
  })

  describe('separation of the two CRMs', () => {
    it('shows Mortgage sub-tenants in the Mortgage CRM and never Realtor ones, and the other way round', async () => {
      const { user, unmount } = setup('mortgage')
      await show(user, 'Hearthstone')
      expect(names('mortgage')).toEqual([])
      await show(user, 'Keystone Realty')
      expect(names('mortgage')).toEqual([])
      await show(user, 'Granite Bay')
      expect(names('mortgage')).toEqual(['Granite Bay Lending'])
      unmount()
      const next = setup('realtor')
      await show(next.user, 'Granite Bay')
      expect(names('realtor')).toEqual([])
      await show(next.user, 'Hearthstone')
      expect(names('realtor')).toEqual(['Hearthstone Homes'])
    })

    it('shows every sub-tenant under a partner of its own CRM', async () => {
      const { user } = setup('mortgage')
      await user.click(screen.getByRole('combobox', { name: 'Partner' }))
      const partners = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(partners).toContain('Cornerstone Broker Network')
      expect(partners).not.toContain('Homestead CRM Partners')
      expect(partners).not.toContain('Prairie Digital Realty Systems')
    })

    it('keeps the same account’s sub-tenant in each CRM separate', async () => {
      const { user, store } = setup('mortgage')
      await menu(user, 'Lakeshore Homes & Loans', 'Suspend sub-tenant', 'Lakeshore')
      const dialog = await screen.findByRole('dialog', { name: 'Suspend this sub-tenant?' })
      await choose(user, dialog, 'Reason', 'Payment failed')
      await user.click(within(dialog).getByRole('button', { name: 'Suspend' }))
      await waitFor(() => expect(find(store, 'mortgage', 'tenant_004').status).toBe('SUSPENDED'))
      expect(selectSubTenants(store.getState(), 'realtor').find((s) => s.id === 'tenant_004')?.status).toBe(
        'ACTIVE',
      )
    })
  })

  describe('search, filters and sorting', () => {
    it('searches by name, ID, partner, contact and email', async () => {
      const { user } = setup()
      await show(user, 'sub_m_7')
      expect(names('mortgage')).toEqual(['Redstone Lending'])
      await show(user, 'Atlas Lender')
      expect(names('mortgage').sort()).toEqual(['Harvest Home Finance', 'Redstone Lending'])
      await show(user, 'nadia petrov')
      expect(names('mortgage')).toEqual(['Redstone Lending'])
      await show(user, 'hugo.delacroix@quarrylending')
      expect(names('mortgage')).toEqual(['Quarry Lending'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No sub-tenants match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 6 of 14 sub-tenants')).toBeInTheDocument()
    })

    it('filters by status, partner and plan, and together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Sub-tenant status' }))
      await user.click(await screen.findByRole('option', { name: 'Suspended' }))
      expect(names('mortgage').sort()).toEqual(['Midway Loan Advisors', 'Quarry Lending'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))
      await user.click(screen.getByRole('combobox', { name: 'Partner' }))
      await user.click(await screen.findByRole('option', { name: 'Cornerstone Broker Network' }))
      expect(names('mortgage').sort()).toEqual([
        'Blue Heron Mortgage',
        'Keystone Broker Group',
        'Midway Loan Advisors',
      ])
      await user.click(screen.getByRole('combobox', { name: 'Sub-tenant plan' }))
      await user.click(await screen.findByRole('option', { name: 'Gold' }))
      expect(names('mortgage')).toEqual(['Midway Loan Advisors'])
    })

    it('sorts by name and by partner', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Sub-tenant/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Partner/ }))
      const partners = rows(caption('mortgage')).map((r) => r.querySelectorAll('td')[1]?.textContent ?? '')
      expect(partners).toEqual([...partners].sort((a, b) => a.localeCompare(b)))
    })
  })

  describe('details', () => {
    it('opens a sub-tenant with its contact, plan and parent partner', async () => {
      const { user } = setup()
      await show(user, 'Keystone Broker')
      await user.click(screen.getByRole('button', { name: 'Keystone Broker Group' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('sub_m_4')).toBeInTheDocument()
      expect(within(sheet).getByText('Dennis Pruitt')).toBeInTheDocument()
      const parent = within(sheet).getByRole('heading', { name: 'Parent white-label partner' })
        .parentElement as HTMLElement
      expect(within(parent).getByText('Cornerstone Broker Network')).toBeInTheDocument()
      expect(within(parent).getByText('partner_m_1')).toBeInTheDocument()
      expect(within(parent).getByText('20% of each payment')).toBeInTheDocument()
      expect(within(sheet).getByText('Cornerstone Standard (custom package)')).toBeInTheDocument()
      expect(within(sheet).getByText('The partner’s own package')).toBeInTheDocument()
    })

    it('shows a suspension with its reason', async () => {
      const { user } = setup()
      await show(user, 'Midway')
      await user.click(screen.getByRole('button', { name: 'Midway Loan Advisors' }))
      expect(within(await screen.findByRole('dialog')).getByText('Payment failed')).toBeInTheDocument()
    })
  })

  describe('creating a sub-tenant', () => {
    async function openForm(crm: CrmModule = 'mortgage') {
      const view = setup(crm)
      await view.user.click(screen.getByRole('button', { name: 'New sub-tenant' }))
      return { ...view, dialog: await screen.findByRole('dialog') }
    }
    const fill = async (user: User, dialog: HTMLElement, name = 'Newcomer Lending') => {
      await user.type(within(dialog).getByLabelText('Company name'), name)
      await user.type(within(dialog).getByLabelText('Contact person'), 'Pat Doe')
      await user.type(within(dialog).getByLabelText('Email address'), 'pat@newcomer.example.com')
      await user.type(within(dialog).getByLabelText('City'), 'Denver')
      await user.type(within(dialog).getByLabelText('State'), 'co')
    }

    it('offers only the active partners of this CRM that have room', async () => {
      const { user, dialog } = await openForm()
      const options = await optionsOf(user, dialog, 'Partner')
      expect(options).toEqual(
        expect.arrayContaining([
          'Summit Lending Tech Partners',
          'HarborView CRM Solutions',
          'Cornerstone Broker Network',
          'Atlas Lender Services',
        ]),
      )
      expect(options).not.toContain('Pacific Loan Technologies')
      expect(options).not.toContain('Ridgeline Mortgage Platforms')
      expect(options).not.toContain('Homestead CRM Partners')
    })

    it('leaves a partner out once it is at its limit', async () => {
      const view = setup()
      const used = selectSubTenants(view.store.getState(), 'mortgage').filter(
        (s) => s.partnerId === 'partner_m_2',
      ).length
      view.store.dispatch(
        partnerUpdated({
          crm: 'mortgage',
          id: 'partner_m_2',
          changes: { maxSubTenants: used },
          at: '2026-10-20T16:00:00Z',
        }),
      )
      await view.user.click(screen.getByRole('button', { name: 'New sub-tenant' }))
      const dialog = await screen.findByRole('dialog')
      expect(await optionsOf(view.user, dialog, 'Partner')).not.toContain('Atlas Lender Services')
    })

    it('offers the plans of the chosen partner: the platform plans and its own package, nobody else’s', async () => {
      const { user, dialog } = await openForm()
      await choose(user, dialog, 'Partner', 'Cornerstone Broker Network')
      const options = await optionsOf(user, dialog, 'Plan')
      expect(options.some((o) => o.startsWith('Gold '))).toBe(true)
      expect(options.some((o) => o.startsWith('Cornerstone Standard'))).toBe(true)
      expect(options.some((o) => o.startsWith('Atlas Starter'))).toBe(false)
      expect(options.some((o) => o.startsWith('Summit Gold Plus'))).toBe(false)
      expect(options.some((o) => /Legacy/.test(o))).toBe(false)
    })

    it('shows what is missing and adds nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add sub-tenant' }))
      expect(await within(dialog).findByText('Enter the company name')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a partner')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a plan')).toBeInTheDocument()
      expect(within(dialog).getByText('Use the two-letter state, such as CO')).toBeInTheDocument()
      expect(selectSubTenants(store.getState(), 'mortgage')).toHaveLength(14)
    })

    it('refuses a name another sub-tenant of this CRM has', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog, 'granite bay LENDING')
      await choose(user, dialog, 'Partner', 'Summit Lending Tech Partners')
      await choose(user, dialog, 'Plan', /^Gold/)
      await user.click(within(dialog).getByRole('button', { name: 'Add sub-tenant' }))
      expect(
        await within(dialog).findByText('Another sub-tenant of this product already has this name'),
      ).toBeInTheDocument()
      expect(selectSubTenants(store.getState(), 'mortgage')).toHaveLength(14)
    })

    it('clears a plan that belongs to another partner when the partner is changed', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog)
      await choose(user, dialog, 'Partner', 'Cornerstone Broker Network')
      await choose(user, dialog, 'Plan', /^Cornerstone Standard/)
      await choose(user, dialog, 'Partner', 'Atlas Lender Services')
      await user.click(within(dialog).getByRole('button', { name: 'Add sub-tenant' }))
      expect(within(dialog).getByRole('combobox', { name: 'Plan' })).toHaveTextContent('Choose a plan')
      await waitFor(() => expect(within(dialog).getAllByText('Choose a plan').length).toBeGreaterThan(1))
      expect(selectSubTenants(store.getState(), 'mortgage')).toHaveLength(14)
    })

    it('adds a sub-tenant under a partner of this CRM, as a trial, on that partner’s package', async () => {
      const { user, dialog, store } = await openForm()
      await fill(user, dialog)
      await choose(user, dialog, 'Partner', 'Cornerstone Broker Network')
      await choose(user, dialog, 'Plan', /^Cornerstone Standard/)
      await user.click(within(dialog).getByRole('button', { name: 'Add sub-tenant' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectSubTenants(store.getState(), 'mortgage').at(-1)).toMatchObject({
        id: 'sub_m_11',
        crm: 'mortgage',
        partnerId: 'partner_m_1',
        name: 'Newcomer Lending',
        planId: 'mortgage_plan_cornerstone_standard',
        status: 'TRIAL',
        headquarters: { city: 'Denver', state: 'CO' },
      })
      expect(selectSubTenants(store.getState(), 'realtor')).toHaveLength(15)
      expect(cardValue('Total sub-tenants')).toBe('15')
      expect(cardValue('Trial sub-tenants')).toBe('3')
    })

    it('adds a Realtor sub-tenant under a Realtor partner only, even with a name the other CRM has', async () => {
      const { user, dialog, store } = await openForm('realtor')
      await fill(user, dialog, 'Granite Bay Lending')
      await choose(user, dialog, 'Partner', 'Homestead CRM Partners')
      await choose(user, dialog, 'Plan', /^Gold/)
      await user.click(within(dialog).getByRole('button', { name: 'Add sub-tenant' }))
      await waitFor(() => expect(selectSubTenants(store.getState(), 'realtor')).toHaveLength(16))
      expect(selectSubTenants(store.getState(), 'realtor').at(-1)).toMatchObject({
        id: 'sub_r_11',
        partnerId: 'partner_r_1',
        crm: 'realtor',
      })
      expect(selectSubTenants(store.getState(), 'mortgage')).toHaveLength(14)
    })

    it('adds nothing when cancelled', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Company name'), 'Half typed')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectSubTenants(store.getState(), 'mortgage')).toHaveLength(14)
    })
  })

  describe('editing a sub-tenant', () => {
    it('changes the contact and the plan to one the partner can offer, and keeps the partner', async () => {
      const { user, store } = setup()
      await menu(user, 'Granite Bay Lending', 'Edit sub-tenant', 'Granite Bay')
      const dialog = await screen.findByRole('dialog')
      const options = await optionsOf(user, dialog, 'Plan')
      expect(options.some((o) => o.startsWith('Summit Gold Plus'))).toBe(true)
      expect(options.some((o) => o.startsWith('Atlas Starter'))).toBe(false)
      await user.clear(within(dialog).getByLabelText('Contact person'))
      await user.type(within(dialog).getByLabelText('Contact person'), 'Dana Park')
      await choose(user, dialog, 'Plan', /^Gold \(/)
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'sub_m_1')).toMatchObject({
        contactName: 'Dana Park',
        planId: 'mortgage_plan_gold',
        partnerId: 'reseller_001',
      })
    })

    it('checks the form, and refuses another sub-tenant’s name', async () => {
      const { user, store } = setup()
      await menu(user, 'Granite Bay Lending', 'Edit sub-tenant', 'Granite Bay')
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Email address'))
      await user.type(within(dialog).getByLabelText('Email address'), 'nope')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Email address'))
      await user.type(within(dialog).getByLabelText('Email address'), 'ok@granitebay.example.com')
      await user.clear(within(dialog).getByLabelText('Company name'))
      await user.type(within(dialog).getByLabelText('Company name'), 'orchard home loans')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(
        await within(dialog).findByText('Another sub-tenant of this product already has this name'),
      ).toBeInTheDocument()
      expect(find(store, 'mortgage', 'sub_m_1').name).toBe('Granite Bay Lending')
    })
  })

  describe('suspending, activating and cancelling', () => {
    it('suspends with a required reason, then reactivates after asking', async () => {
      const { user, store } = setup()
      await menu(user, 'Granite Bay Lending', 'Suspend sub-tenant', 'Granite Bay')
      const dialog = await screen.findByRole('dialog', { name: 'Suspend this sub-tenant?' })
      await user.click(within(dialog).getByRole('button', { name: 'Suspend' }))
      expect(await within(dialog).findByText('Choose a reason')).toBeInTheDocument()
      await choose(user, dialog, 'Reason', 'Policy violation')
      await user.click(within(dialog).getByRole('button', { name: 'Suspend' }))
      await waitFor(() => expect(find(store, 'mortgage', 'sub_m_1').status).toBe('SUSPENDED'))
      expect(find(store, 'mortgage', 'sub_m_1').suspensionReason).toBe('POLICY_VIOLATION')
      expect(cardValue('Suspended sub-tenants')).toBe('3')
      await menu(user, 'Granite Bay Lending', 'Reactivate sub-tenant', 'Granite Bay')
      const confirm = await screen.findByRole('alertdialog')
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'sub_m_1').status).toBe('SUSPENDED')
      await menu(user, 'Granite Bay Lending', 'Reactivate sub-tenant', 'Granite Bay')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reactivate sub-tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'sub_m_1').status).toBe('ACTIVE'))
    })

    it('activates a trial, which ends the trial', async () => {
      const { user, store } = setup()
      await menu(user, 'Orchard Home Loans', 'Activate sub-tenant', 'Orchard')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Activate sub-tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'sub_m_2').status).toBe('ACTIVE'))
      expect(find(store, 'mortgage', 'sub_m_2').trialEndsAt).toBeNull()
      expect(cardValue('Trial sub-tenants')).toBe('1')
    })

    it('cancels after asking, and reactivates a cancelled one', async () => {
      const { user, store } = setup()
      await menu(user, 'Granite Bay Lending', 'Cancel sub-tenant', 'Granite Bay')
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/can be reactivated later/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'sub_m_1').status).toBe('ACTIVE')
      await menu(user, 'Granite Bay Lending', 'Cancel sub-tenant', 'Granite Bay')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel sub-tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'sub_m_1').status).toBe('CANCELLED'))
      expect(selectSubTenants(store.getState(), 'mortgage')).toHaveLength(14)
      await menu(user, 'Granite Bay Lending', 'Reactivate sub-tenant', 'Granite Bay')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reactivate sub-tenant' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'sub_m_1').status).toBe('ACTIVE'))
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
      expect(await items('Granite Bay Lending', 'Granite Bay')).toEqual([
        'View details',
        'Edit sub-tenant',
        'Suspend sub-tenant',
        'Cancel sub-tenant',
      ])
      expect(await items('Midway Loan Advisors', 'Midway')).toEqual([
        'View details',
        'Edit sub-tenant',
        'Reactivate sub-tenant',
        'Cancel sub-tenant',
      ])
      expect(await items('Harvest Home Finance', 'Harvest')).toEqual([
        'View details',
        'Edit sub-tenant',
        'Reactivate sub-tenant',
      ])
      expect(await items('Orchard Home Loans', 'Orchard')).toEqual([
        'View details',
        'Edit sub-tenant',
        'Activate sub-tenant',
        'Suspend sub-tenant',
        'Cancel sub-tenant',
      ])
    })
  })
})
