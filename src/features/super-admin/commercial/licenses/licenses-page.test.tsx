import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { summarizeLicenses } from '@/features/super-admin/commercial/licenses/licenses'
import { LicensesPage } from '@/features/super-admin/commercial/licenses/licenses-page'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { selectLicenses } from '@/redux/commercial/commercial-slice'

const data = (crm: 'mortgage' | 'realtor') => initialCrmCommercialData(crm)
const CAPTION = (label: string) => `Licenses of the ${label}`

const rowOf = (id: string) => screen.getByRole('button', { name: id }).closest('tr') as HTMLElement

describe('LicensesPage', () => {
  it('names the page and the CRM', () => {
    renderWithStore(<LicensesPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Licenses' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByText(/separate from the customer’s subscription/)).toBeInTheDocument()
  })

  it('shows cards that match the licenses', () => {
    renderWithStore(<LicensesPage crm="mortgage" />)
    const s = summarizeLicenses(data('mortgage').licenses)
    expect(cardValue('Total licenses')).toBe(String(s.total))
    expect(cardValue('Active licenses')).toBe(String(s.active))
    expect(cardValue('Expired licenses')).toBe(String(s.expired))
    expect(cardValue('Suspended licenses')).toBe(String(s.suspended))
    expect(cardValue('Expiring soon')).toBe(String(s.expiringSoon))
    expect(cardValue('Available seats')).toBe(String(s.seatsAvailable))
  })

  it('keeps each CRM’s licenses apart', () => {
    const { unmount } = renderWithStore(<LicensesPage crm="mortgage" />)
    expect(screen.getByText('Showing 1 to 8 of 9 licenses')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM seat license').length).toBeGreaterThan(0)
    unmount()
    renderWithStore(<LicensesPage crm="realtor" />)
    expect(screen.getByText('Showing 1 to 7 of 7 licenses')).toBeInTheDocument()
    expect(screen.queryByText('Mortgage CRM seat license')).not.toBeInTheDocument()
    expect(screen.getAllByText('Realtor CRM seat license').length).toBeGreaterThan(0)
  })

  it('shows the license status apart from the subscription status', () => {
    renderWithStore(<LicensesPage crm="mortgage" />)
    expect(screen.getByRole('columnheader', { name: 'License status' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Subscription' })).toBeInTheDocument()
  })

  it('shows seats used and bought as text and a bar', () => {
    renderWithStore(<LicensesPage crm="mortgage" />)
    expect(within(rowOf('lic_m_001')).getByText('7 of 16 seats')).toBeInTheDocument()
    expect(within(rowOf('lic_m_001')).getByRole('progressbar', { name: /seats used/ })).toHaveAttribute(
      'aria-valuenow',
      '44',
    )
    expect(within(rowOf('lic_m_007')).getByText('Not seat-based')).toBeInTheDocument()
  })

  it('marks a license that expires soon', () => {
    renderWithStore(<LicensesPage crm="mortgage" />)
    expect(within(rowOf('lic_m_002')).getByText('Expiring soon')).toBeInTheDocument()
    expect(within(rowOf('lic_m_001')).queryByText('Expiring soon')).not.toBeInTheDocument()
  })

  it('filters by customer, plan, status and expiry, and searches', async () => {
    const user = userEvent.setup()
    renderWithStore(<LicensesPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'License status' }))
    await user.click(await screen.findByRole('option', { name: 'Suspended' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Expiry' }))
    await user.click(await screen.findByRole('option', { name: 'Already expired' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Expiry' }))
    await user.click(await screen.findByRole('option', { name: 'Expiring within 45 days' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Customer' }))
    await user.click(await screen.findByRole('option', { name: 'Pinnacle Mortgage Advisors' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search licenses' }), 'zzz-nothing')
    expect(screen.getByText('No licenses match')).toBeInTheDocument()
  })

  it('opens a license with both statuses, seats and history', async () => {
    const user = userEvent.setup()
    renderWithStore(<LicensesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'lic_m_006' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('License status')).toBeInTheDocument()
    expect(within(sheet).getByText('Subscription status')).toBeInTheDocument()
    expect(within(sheet).getByText('Suspended with the tenant for unpaid invoices.')).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Seats' })).toBeInTheDocument()
    expect(within(sheet).getByText('1 seats are free to assign.')).toBeInTheDocument()
  })

  describe('assigning a license', () => {
    async function openNew() {
      const user = userEvent.setup()
      const view = renderWithStore(<LicensesPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'Assign license' }))
      return { user, dialog: await screen.findByRole('dialog'), ...view }
    }

    it('shows what is missing and creates nothing', async () => {
      const { user, dialog, store } = await openNew()
      await user.click(within(dialog).getByRole('button', { name: 'Assign license' }))
      expect(await within(dialog).findByText('Enter a license name')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a customer')).toBeInTheDocument()
      expect(within(dialog).getByText('Say what the license covers')).toBeInTheDocument()
      expect(selectLicenses(store.getState(), 'mortgage')).toHaveLength(9)
    })

    it('rejects an expiry that is not after the issue date', async () => {
      const { user, dialog } = await openNew()
      await user.type(within(dialog).getByLabelText('License name'), 'Test')
      await user.type(within(dialog).getByLabelText('Scope'), 'Whole tenant')
      await user.click(within(dialog).getByRole('button', { name: 'Assign license' }))
      expect(
        await within(dialog).findByText('The license must expire after it is issued'),
      ).toBeInTheDocument()
    })

    it('adds a seat license to this CRM with its history started', async () => {
      const { user, dialog, store } = await openNew()
      await user.type(within(dialog).getByLabelText('License name'), 'Extra seats')
      await user.click(within(dialog).getByRole('combobox', { name: 'Customer' }))
      await user.click(await screen.findByRole('option', { name: 'BluePeak Mortgage Group' }))
      await user.click(within(dialog).getByRole('combobox', { name: 'Subscription plan' }))
      await user.click(await screen.findByRole('option', { name: 'Platinum' }))
      await user.type(within(dialog).getByLabelText('Scope'), 'Whole tenant')
      await user.clear(within(dialog).getByLabelText('Expires'))
      await user.type(within(dialog).getByLabelText('Expires'), '2027-10-20')
      await user.clear(within(dialog).getByLabelText('Seats purchased'))
      await user.type(within(dialog).getByLabelText('Seats purchased'), '12')
      await user.click(within(dialog).getByRole('button', { name: 'Assign license' }))
      await waitFor(() => expect(selectLicenses(store.getState(), 'mortgage')).toHaveLength(10))
      const added = selectLicenses(store.getState(), 'mortgage').at(-1)!
      expect(added).toMatchObject({
        id: 'lic_m_010',
        name: 'Extra seats',
        kind: 'SEAT',
        status: 'ACTIVE',
        seatsPurchased: 12,
        seatsAssigned: 0,
        subscriptionId: 'sub_m_001',
      })
      expect(added.history).toHaveLength(1)
      expect(selectLicenses(store.getState(), 'realtor')).toHaveLength(7)
      expect(cardValue('Total licenses')).toBe('10')
    })
  })

  describe('editing', () => {
    it('does not let seats go below the seats already assigned', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<LicensesPage crm="mortgage" />)
      await user.click(within(rowOf('lic_m_001')).getByRole('button', { name: /^Actions for/ }))
      await user.click(await screen.findByRole('menuitem', { name: 'Edit license' }))
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Seats purchased'))
      await user.type(within(dialog).getByLabelText('Seats purchased'), '5')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(
        await within(dialog).findByText('7 seats are assigned: buy at least that many'),
      ).toBeInTheDocument()
      expect(selectLicenses(store.getState(), 'mortgage')[0].seatsPurchased).toBe(16)
    })

    it('changes the seats and records it in the history', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<LicensesPage crm="mortgage" />)
      await user.click(within(rowOf('lic_m_001')).getByRole('button', { name: /^Actions for/ }))
      await user.click(await screen.findByRole('menuitem', { name: 'Edit license' }))
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Seats purchased'))
      await user.type(within(dialog).getByLabelText('Seats purchased'), '20')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(selectLicenses(store.getState(), 'mortgage')[0].seatsPurchased).toBe(20))
      expect(selectLicenses(store.getState(), 'mortgage')[0].history.at(-1)?.type).toBe('SEATS_CHANGED')
    })

    it('renews an expired license by giving it a future expiry', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<LicensesPage crm="mortgage" />)
      await user.click(within(rowOf('lic_m_004')).getByRole('button', { name: /^Actions for/ }))
      await user.click(await screen.findByRole('menuitem', { name: 'Renew license' }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText(/renews an expired license/)).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Expires'))
      await user.type(within(dialog).getByLabelText('Expires'), '2027-12-31')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() =>
        expect(selectLicenses(store.getState(), 'mortgage').find((l) => l.id === 'lic_m_004')?.status).toBe(
          'ACTIVE',
        ),
      )
      expect(cardValue('Expired licenses')).toBe('1')
    })
  })

  it('asks before suspending, leaves the subscription alone, and reactivates at once', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<LicensesPage crm="mortgage" />)
    await user.click(within(rowOf('lic_m_003')).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Suspend license' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText(/subscription is not changed/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(selectLicenses(store.getState(), 'mortgage').find((l) => l.id === 'lic_m_003')?.status).toBe(
      'ACTIVE',
    )

    await user.click(within(rowOf('lic_m_003')).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Suspend license' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Suspend license' }),
    )
    await waitFor(() => expect(cardValue('Suspended licenses')).toBe('2'))
    expect(
      store.getState().commercial.byCrm.mortgage.subscriptions.find((s) => s.id === 'sub_m_003')?.status,
    ).toBe('ACTIVE')

    await user.click(within(rowOf('lic_m_003')).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Reactivate license' }))
    await waitFor(() => expect(cardValue('Suspended licenses')).toBe('1'))
  })
})
