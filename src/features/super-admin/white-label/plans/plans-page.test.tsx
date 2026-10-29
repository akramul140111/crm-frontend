import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { plansForPartner } from '@/features/super-admin/white-label/shared/records'
import { PartnerPlansPage } from '@/features/super-admin/white-label/plans/plans-page'
import { summarizePlans } from '@/features/super-admin/white-label/plans/plans'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import { selectPartnerPlans, selectPartners } from '@/redux/white-label/white-label-slice'

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) => `Plans of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<PartnerPlansPage crm={crm} />)
  return { user, ...view }
}
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search plans' })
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
  selectPartnerPlans(store.getState(), crm).find((p) => p.id === id)!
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

describe('PartnerPlansPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'All Plans' })).toBeInTheDocument()
    expect(screen.getAllByText('White Label Partners').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s plans', (crm) => {
    setup(crm)
    const s = summarizePlans(initialCrmWhiteLabelData(crm).plans)
    expect(cardValue('Total plans')).toBe(String(s.total))
    expect(cardValue('Active plans')).toBe(String(s.active))
    expect(cardValue('Inactive plans')).toBe(String(s.inactive))
    expect(cardValue('Plans assigned to partners')).toBe(String(s.assigned))
    expect(s.active + s.inactive).toBe(s.total)
  })

  it('has its own numbers and rows for each CRM, and pages', async () => {
    const { user, unmount } = setup('mortgage')
    expect(cardValue('Total plans')).toBe('11')
    expect(cardValue('Plans assigned to partners')).toBe('6')
    expect(screen.getByText('Showing 1 to 6 of 11 plans')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 7 to 11 of 11 plans')).toBeInTheDocument()
    unmount()
    setup('realtor')
    expect(cardValue('Total plans')).toBe('10')
    expect(cardValue('Plans assigned to partners')).toBe('5')
  })

  describe('separation of the two CRMs', () => {
    it('shows Mortgage plans in the Mortgage CRM and never Realtor ones, and the other way round', async () => {
      const { user, unmount } = setup('mortgage')
      await show(user, 'Homestead')
      expect(names('mortgage')).toEqual([])
      await show(user, 'Cornerstone')
      // Its own package, and Gold, which its sub-tenants are on.
      expect(names('mortgage').sort()).toEqual(['Cornerstone Standard (custom package)', 'Gold'])
      unmount()
      const next = setup('realtor')
      await show(next.user, 'Cornerstone')
      expect(names('realtor')).toEqual([])
      await show(next.user, 'Homestead')
      expect(names('realtor')).toContain('Homestead Standard (custom package)')
      expect(names('realtor').every((n) => !/Cornerstone|Atlas/.test(n))).toBe(true)
    })

    it('has plans of the CRM only, with ids of the CRM', () => {
      const { store } = setup('realtor')
      const ids = selectPartnerPlans(store.getState(), 'realtor').map((p) => p.id)
      expect(ids.every((id) => id.startsWith('realtor_'))).toBe(true)
    })
  })

  describe('search, filters and sorting', () => {
    it('searches by plan, ID and description', async () => {
      const { user } = setup()
      await show(user, 'mortgage_plan_atlas_starter')
      expect(names('mortgage')).toEqual(['Atlas Starter (custom package)'])
      await show(user, 'small lenders')
      expect(names('mortgage')).toEqual(['Atlas Starter (custom package)'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No plans match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 6 of 11 plans')).toBeInTheDocument()
    })

    it('finds which plans a partner uses: its own package, and the plans its sub-tenants are on', async () => {
      const { user } = setup()
      await show(user, 'Cornerstone Broker Network')
      expect(names('mortgage').sort()).toEqual(['Cornerstone Standard (custom package)', 'Gold'])
      await show(user, 'Atlas Lender Services')
      expect(names('mortgage').sort()).toEqual(['Atlas Starter (custom package)', 'Bronze'])
    })

    it('filters by status, billing interval, kind and partner, and together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Plan status' }))
      await user.click(await screen.findByRole('option', { name: 'Inactive' }))
      expect(names('mortgage')).toEqual(['Legacy Starter'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))
      await user.click(screen.getByRole('combobox', { name: 'Plan kind' }))
      await user.click(await screen.findByRole('option', { name: 'Partner package' }))
      expect(screen.getByText('Showing 1 to 6 of 6 plans')).toBeInTheDocument()
      await user.click(screen.getByRole('combobox', { name: 'Used by partner' }))
      await user.click(await screen.findByRole('option', { name: 'Atlas Lender Services' }))
      expect(names('mortgage')).toEqual(['Atlas Starter (custom package)'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))
      await user.click(screen.getByRole('combobox', { name: 'Billing interval' }))
      await user.click(await screen.findByRole('option', { name: 'Monthly' }))
      expect(screen.getByText(/of 11 plans/)).toBeInTheDocument()
      await user.click(screen.getByRole('combobox', { name: 'Billing interval' }))
      await user.click(await screen.findByRole('option', { name: 'Annual' }))
      expect(screen.getByText('No plans match')).toBeInTheDocument()
    })

    it('offers each CRM only its own partners in the filter', async () => {
      const { user } = setup('realtor')
      await user.click(screen.getByRole('combobox', { name: 'Used by partner' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toContain('Homestead CRM Partners')
      expect(options).not.toContain('Cornerstone Broker Network')
    })

    it('sorts by name and by price', async () => {
      const { user } = setup()
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Plan/ }))
      const desc = names('mortgage')
      expect(desc).toEqual([...desc].sort((a, b) => b.localeCompare(a)))
      await user.click(screen.getByRole('button', { name: /^Price/ }))
      const prices = rows(caption('mortgage')).map((r) =>
        Number((r.querySelectorAll('td')[1]?.textContent ?? '').match(/\$([\d,.]+)/)?.[1].replace(',', '')),
      )
      expect(prices).toEqual([...prices].sort((a, b) => a - b))
    })
  })

  describe('details', () => {
    it('opens a plan with its price, features, limits and the partners and sub-tenants that use it', async () => {
      const { user } = setup()
      await show(user, 'Cornerstone Standard')
      await user.click(screen.getByRole('button', { name: 'Cornerstone Standard (custom package)' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('mortgage_plan_cornerstone_standard')).toBeInTheDocument()
      expect(within(sheet).getByText('Package of Cornerstone Broker Network')).toBeInTheDocument()
      expect(within(sheet).getByText('$379.00')).toBeInTheDocument()
      expect(within(sheet).getByText('$3,790.00')).toBeInTheDocument()
      expect(within(sheet).getByText('30 days')).toBeInTheDocument()
      const partners = within(sheet).getByRole('list', { name: 'Partners that use this plan' })
      expect(within(partners).getByText('Cornerstone Broker Network')).toBeInTheDocument()
      expect(within(partners).getByText(/Its own package/)).toBeInTheDocument()
      const subs = within(sheet).getByRole('list', { name: 'Sub-tenants on this plan' })
      expect(within(subs).getByText('Keystone Broker Group')).toBeInTheDocument()
      expect(within(subs).getByText('Blue Heron Mortgage')).toBeInTheDocument()
    })

    it('shows the partners that use a platform plan', async () => {
      const { user } = setup()
      await show(user, 'Gold')
      await user.click(screen.getByRole('button', { name: 'Gold' }))
      const sheet = await screen.findByRole('dialog')
      const partners = within(sheet).getByRole('list', { name: 'Partners that use this plan' })
      expect(within(partners).getByText('Cornerstone Broker Network')).toBeInTheDocument()
      expect(within(partners).getByText('Summit Lending Tech Partners')).toBeInTheDocument()
      expect(within(partners).getAllByText(/Has sub-tenants on it/).length).toBeGreaterThan(0)
    })

    it('says so when no partner or sub-tenant uses a plan', async () => {
      const { user } = setup()
      await show(user, 'Legacy Starter')
      await user.click(screen.getByRole('button', { name: 'Legacy Starter' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('No partner uses this plan.')).toBeInTheDocument()
      expect(within(sheet).getByText('No sub-tenant is on this plan.')).toBeInTheDocument()
    })
  })

  describe('creating a plan', () => {
    async function openForm(crm: CrmModule = 'mortgage') {
      const view = setup(crm)
      await view.user.click(screen.getByRole('button', { name: 'New plan' }))
      return { ...view, dialog: await screen.findByRole('dialog') }
    }

    it('offers the partners of this CRM only, and a platform plan', async () => {
      const { user, dialog } = await openForm()
      const options = await optionsOf(user, dialog, 'Partner')
      expect(options).toContain('No partner: a platform plan')
      expect(options).toContain('Cornerstone Broker Network')
      expect(options).not.toContain('Homestead CRM Partners')
    })

    it('shows what is missing and adds nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      expect(await within(dialog).findByText('Enter a plan name')).toBeInTheDocument()
      expect(within(dialog).getByText('Describe the plan')).toBeInTheDocument()
      expect(within(dialog).getByText('Include at least one feature')).toBeInTheDocument()
      expect(selectPartnerPlans(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('rejects a negative price, a limit of 0 and a trial that is too long', async () => {
      const { user, dialog } = await openForm()
      await user.type(within(dialog).getByLabelText('Plan name'), 'Odd plan')
      await user.type(within(dialog).getByLabelText('Description'), 'Odd')
      await user.clear(within(dialog).getByLabelText('Monthly price'))
      await user.type(within(dialog).getByLabelText('Monthly price'), '-5')
      await user.clear(within(dialog).getByLabelText('Users'))
      await user.type(within(dialog).getByLabelText('Users'), '0')
      await user.clear(within(dialog).getByLabelText('Trial length (days)'))
      await user.type(within(dialog).getByLabelText('Trial length (days)'), '120')
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      expect(await within(dialog).findByText('The price cannot be negative')).toBeInTheDocument()
      expect(within(dialog).getByText('Allow at least 1 user')).toBeInTheDocument()
      expect(within(dialog).getByText('Use 90 days or fewer')).toBeInTheDocument()
    })

    it('refuses a name another plan of this CRM has, even in other letters', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Plan name'), 'GOLD')
      await user.type(within(dialog).getByLabelText('Description'), 'Same name')
      await user.click(within(dialog).getAllByRole('checkbox')[0])
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      expect(
        await within(dialog).findByText('Another plan of this product already has this name'),
      ).toBeInTheDocument()
      expect(selectPartnerPlans(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('adds a package of a partner of this CRM, which becomes the partner’s package when it has none', async () => {
      const { user, dialog, store } = await openForm('realtor')
      await user.type(within(dialog).getByLabelText('Plan name'), 'Prairie Package')
      await user.type(within(dialog).getByLabelText('Description'), 'Prairie’s own package')
      await choose(user, dialog, 'Partner', 'Prairie Digital Realty Systems')
      await user.clear(within(dialog).getByLabelText('Monthly price'))
      await user.type(within(dialog).getByLabelText('Monthly price'), '199')
      await user.clear(within(dialog).getByLabelText('Annual price'))
      await user.type(within(dialog).getByLabelText('Annual price'), '1990')
      await user.click(within(dialog).getAllByRole('checkbox')[0])
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const plan = selectPartnerPlans(store.getState(), 'realtor').at(-1)!
      expect(plan).toMatchObject({
        id: 'realtor_plan_prairie_package',
        crm: 'realtor',
        resellerId: 'reseller_003',
        priceMonthly: 199,
        priceAnnual: 1990,
        status: 'ACTIVE',
      })
      expect(selectPartners(store.getState(), 'realtor').find((p) => p.id === 'reseller_003')?.planId).toBe(
        plan.id,
      )
      expect(selectPartnerPlans(store.getState(), 'mortgage')).toHaveLength(11)
      expect(cardValue('Total plans')).toBe('11')
      expect(cardValue('Plans assigned to partners')).toBe('6')
    })

    it('adds a platform plan with no partner', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Plan name'), 'Silver')
      await user.type(within(dialog).getByLabelText('Description'), 'A new platform tier')
      await user.click(within(dialog).getAllByRole('checkbox')[0])
      await user.click(within(dialog).getByRole('button', { name: 'Add plan' }))
      await waitFor(() => expect(selectPartnerPlans(store.getState(), 'mortgage')).toHaveLength(12))
      expect(selectPartnerPlans(store.getState(), 'mortgage').at(-1)).toMatchObject({
        id: 'mortgage_plan_silver',
        resellerId: null,
      })
      expect(selectPartnerPlans(store.getState(), 'realtor')).toHaveLength(10)
    })

    it('adds nothing when cancelled', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Plan name'), 'Half typed')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectPartnerPlans(store.getState(), 'mortgage')).toHaveLength(11)
    })
  })

  describe('customizing a partner’s plan', () => {
    it('lets the partner’s package be changed: price and limits, with the partner fixed', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Standard (custom package)', 'Edit plan', 'Cornerstone Standard')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('combobox', { name: 'Partner' })).toBeDisabled()
      expect(within(dialog).getByRole('combobox', { name: 'Partner' })).toHaveTextContent(
        'Cornerstone Broker Network',
      )
      await user.clear(within(dialog).getByLabelText('Monthly price'))
      await user.type(within(dialog).getByLabelText('Monthly price'), '399')
      await user.clear(within(dialog).getByLabelText('Users'))
      await user.type(within(dialog).getByLabelText('Users'), '20')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard')).toMatchObject({
        priceMonthly: 399,
        resellerId: 'partner_m_1',
      })
      expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard').limits.maxUsers).toBe(20)
      // The platform plan it was copied from is unchanged.
      expect(find(store, 'mortgage', 'mortgage_plan_gold').priceMonthly).toBe(349)
    })

    it('keeps its own name when saved, and refuses another plan’s name', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Standard (custom package)', 'Edit plan', 'Cornerstone Standard')
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard').name).toBe(
        'Cornerstone Standard (custom package)',
      )
      await menu(user, 'Cornerstone Standard (custom package)', 'Edit plan', 'Cornerstone Standard')
      const again = await screen.findByRole('dialog')
      await user.clear(within(again).getByLabelText('Plan name'))
      await user.type(within(again).getByLabelText('Plan name'), 'atlas starter (custom package)')
      await user.click(within(again).getByRole('button', { name: 'Save changes' }))
      expect(
        await within(again).findByText('Another plan of this product already has this name'),
      ).toBeInTheDocument()
    })
  })

  describe('activating and deactivating', () => {
    it('asks before deactivating, says how many sub-tenants stay on the plan, and can be cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Standard (custom package)', 'Deactivate plan', 'Cornerstone Standard')
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/2 sub-tenants stay on it/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard').status).toBe('ACTIVE')
      await menu(user, 'Cornerstone Standard (custom package)', 'Deactivate plan', 'Cornerstone Standard')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate plan' }),
      )
      await waitFor(() =>
        expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard').status).toBe('INACTIVE'),
      )
      expect(cardValue('Inactive plans')).toBe('2')
      // Its sub-tenants stay on it.
      expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard')).toBeDefined()
    })

    it('activates an inactive plan at once', async () => {
      const { user, store } = setup()
      await menu(user, 'Legacy Starter', 'Activate plan', 'Legacy Starter')
      expect(find(store, 'mortgage', 'mortgage_plan_legacy_starter').status).toBe('ACTIVE')
      expect(cardValue('Inactive plans')).toBe('0')
    })

    it('does not offer a deactivated plan for a new sub-tenant', async () => {
      const { user, store } = setup()
      await menu(user, 'Cornerstone Standard (custom package)', 'Deactivate plan', 'Cornerstone Standard')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate plan' }),
      )
      await waitFor(() =>
        expect(find(store, 'mortgage', 'mortgage_plan_cornerstone_standard').status).toBe('INACTIVE'),
      )
      const offered = plansForPartner(selectPartnerPlans(store.getState(), 'mortgage'), 'partner_m_1').map(
        (p) => p.id,
      )
      expect(offered).not.toContain('mortgage_plan_cornerstone_standard')
      expect(offered).toContain('mortgage_plan_gold')
    })
  })
})
