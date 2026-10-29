import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PaymentGatewayPage } from '@/features/super-admin/commercial/payment-gateway/payment-gateway-page'
import { summarizeGateways } from '@/features/super-admin/commercial/payment-gateway/gateways'
import { card, cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { initialGateways } from '@/mocks/commercial/gateways'
import type { Gateway } from '@/mocks/commercial/types'
import {
  gatewayAdded,
  gatewayStatusChanged,
  gatewayUpdated,
  selectGateways,
} from '@/redux/commercial/commercial-slice'

const byCrm = {
  mortgage: initialCrmCommercialData('mortgage').transactions,
  realtor: initialCrmCommercialData('realtor').transactions,
}
const CAPTION = 'Payment gateways'
const AT = '2026-10-20T16:00:00Z'

/** A gateway added by hand for one CRM: the sample data has only the three that serve both. */
const addedFor = (crm: 'mortgage' | 'realtor', name: string): Gateway => {
  const base = initialGateways[0]
  const off = { enabled: false, statementDescriptor: '', webhookStatus: 'NOT_SET_UP' as const }
  return {
    ...base,
    id: `gw_added_${crm}`,
    name,
    products: {
      mortgage: crm === 'mortgage' ? base.products.mortgage : off,
      realtor: crm === 'realtor' ? base.products.realtor : off,
    },
  }
}

async function openActions(user: ReturnType<typeof userEvent.setup>, gateway: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${gateway}` }))
}

describe('PaymentGatewayPage', () => {
  it('is one page for both CRMs, and says so', () => {
    renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Payment Gateway' })).toBeInTheDocument()
    expect(screen.getByText('Common to both CRMs')).toBeInTheDocument()
    expect(screen.getByText('Shared gateways, separate payments')).toBeInTheDocument()
  })

  it('has the three gateways: Stripe, Chargebee and manual payment through Accounting', () => {
    renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    const names = rows(CAPTION).map((r) => r.querySelector('td')?.textContent ?? '')
    for (const name of [
      'Stripe: platform account',
      'Chargebee: subscription billing',
      'Manual payment through Accounting',
    ]) {
      expect(
        names.some((n) => n.startsWith(name)),
        name,
      ).toBe(true)
    }
    expect(names).toHaveLength(3)
    expect(cardValue('Configured gateways')).toBe('3')
    expect(cardValue('Active gateways')).toBe('3')
    expect(cardValue('Inactive gateways')).toBe('0')
    expect(screen.queryByText(/Stripe Connect/)).not.toBeInTheDocument()
  })

  it('shows the same gateways whichever CRM it is opened from', () => {
    const { unmount } = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    const fromMortgage = rows(CAPTION).map((r) => r.textContent)
    expect(screen.getByText('Showing 1 to 3 of 3 gateways')).toBeInTheDocument()
    unmount()
    renderWithStore(<PaymentGatewayPage crm="realtor" />)
    expect(rows(CAPTION).map((r) => r.textContent)).toEqual(fromMortgage)
    expect(screen.getByRole('link', { name: 'Super Admin' })).toHaveAttribute(
      'href',
      '/super-admin/realtor/dashboard',
    )
  })

  it('shows cards from the gateways and the payments of both CRMs', () => {
    renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    const s = summarizeGateways(initialGateways, byCrm, 'all')
    expect(cardValue('Configured gateways')).toBe(String(s.total))
    expect(cardValue('Active gateways')).toBe(String(s.active))
    expect(cardValue('Inactive gateways')).toBe(String(s.inactive))
    expect(cardValue('Successful payments')).toBe(String(s.succeeded))
    expect(cardValue('Failed payments')).toBe(String(s.failed))
    expect(cardValue('Payment success rate')).toBe(`${Math.round(s.rate ?? 0)}%`)
  })

  it('narrows the gateways and the payments to one CRM with the product view', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    act(() => {
      store.dispatch(gatewayAdded(addedFor('realtor', 'Realtor-only gateway')))
      store.dispatch(gatewayAdded(addedFor('mortgage', 'Mortgage-only gateway')))
    })
    expect(screen.getByText('Showing 1 to 5 of 5 gateways')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Product view' }))
    await user.click(await screen.findByRole('option', { name: 'Realtor CRM' }))
    const r = summarizeGateways(selectGateways(store.getState()), byCrm, 'realtor')
    expect(cardValue('Configured gateways')).toBe(String(r.total))
    expect(cardValue('Successful payments')).toBe(String(r.succeeded))
    expect(card('Successful payments')).toHaveTextContent('Realtor CRM')
    expect(screen.getByText('Realtor-only gateway')).toBeInTheDocument()
    expect(screen.queryByText('Mortgage-only gateway')).not.toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: 'Product view' }))
    await user.click(await screen.findByRole('option', { name: 'Mortgage CRM' }))
    expect(screen.queryByText('Realtor-only gateway')).not.toBeInTheDocument()
    expect(screen.getByText('Mortgage-only gateway')).toBeInTheDocument()
  })

  it('shows which CRMs use each gateway', () => {
    const { store } = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    act(() => {
      store.dispatch(gatewayAdded(addedFor('realtor', 'Realtor-only gateway')))
    })
    const only = screen.getByText('Realtor-only gateway').closest('tr') as HTMLElement
    expect(within(only).getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(only).queryByText('Mortgage CRM')).not.toBeInTheDocument()
    for (const name of ['Stripe: platform account', 'Chargebee: subscription billing']) {
      const row = screen.getByText(name).closest('tr') as HTMLElement
      expect(within(row).getByText('Mortgage CRM')).toBeInTheDocument()
      expect(within(row).getByText('Realtor CRM')).toBeInTheDocument()
    }
  })

  it('filters by status, provider and configuration', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    act(() => {
      store.dispatch(gatewayStatusChanged({ id: 'gw_manual_accounting', status: 'INACTIVE', at: AT }))
      store.dispatch(
        gatewayUpdated({ id: 'gw_stripe_platform', changes: { configStatus: 'NEEDS_ATTENTION' }, at: AT }),
      )
    })
    await user.click(screen.getByRole('combobox', { name: 'Gateway status' }))
    await user.click(await screen.findByRole('option', { name: 'Inactive' }))
    expect(rows(CAPTION)).toHaveLength(1)
    expect(rows(CAPTION)[0]).toHaveTextContent('Manual payment through Accounting')
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Configuration' }))
    await user.click(await screen.findByRole('option', { name: 'Needs attention' }))
    expect(rows(CAPTION)).toHaveLength(1)
    expect(rows(CAPTION)[0]).toHaveTextContent('Stripe: platform account')
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search gateways' }), 'chargebee')
    expect(rows(CAPTION)).toHaveLength(1)
  })

  it('opens a gateway with its configuration and payments kept apart by CRM', async () => {
    const user = userEvent.setup()
    renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Stripe: platform account' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Mortgage CRM' })).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Realtor CRM' })).toBeInTheDocument()
    expect(within(sheet).getAllByText('Successful payments')).toHaveLength(2)
    expect(within(sheet).getByText('sk_test_••••••••••••')).toBeInTheDocument()
  })

  describe('creating a gateway', () => {
    async function openForm() {
      const user = userEvent.setup()
      const view = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New gateway' }))
      return { user, dialog: await screen.findByRole('dialog'), ...view }
    }

    it('says no credential is entered or kept', async () => {
      const { dialog } = await openForm()
      expect(within(dialog).getByText(/never typed into or kept by/)).toBeInTheDocument()
      expect(within(dialog).queryByLabelText(/secret|api key|password/i)).not.toBeInTheDocument()
    })

    it('shows what is missing and creates nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add gateway' }))
      expect(await within(dialog).findByText('Enter a gateway name')).toBeInTheDocument()
      expect(within(dialog).getByText('Enter an account reference')).toBeInTheDocument()
      expect(within(dialog).getByText('Enable the gateway for at least one CRM')).toBeInTheDocument()
      expect(selectGateways(store.getState())).toHaveLength(3)
    })

    it('needs a statement descriptor for a CRM it is enabled for', async () => {
      const { user, dialog } = await openForm()
      await user.type(within(dialog).getByLabelText('Gateway name'), 'Test gateway')
      await user.type(within(dialog).getByLabelText('Account reference'), 'acct_mock_test')
      await user.click(within(dialog).getByRole('switch', { name: 'Available to the Realtor CRM' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add gateway' }))
      expect(await within(dialog).findByText('Enter a statement descriptor')).toBeInTheDocument()
    })

    it('refuses a name another gateway has', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Gateway name'), 'stripe: platform account')
      await user.type(within(dialog).getByLabelText('Account reference'), 'acct_mock_test')
      await user.click(within(dialog).getByRole('switch', { name: 'Available to the Mortgage CRM' }))
      await user.type(within(dialog).getByLabelText('Mortgage CRM statement descriptor'), 'TEST')
      await user.click(within(dialog).getByRole('button', { name: 'Add gateway' }))
      expect(await within(dialog).findByText('Another gateway already has this name')).toBeInTheDocument()
      expect(selectGateways(store.getState())).toHaveLength(3)
    })

    it('adds a gateway for one CRM only, as not configured and with a masked credential', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Gateway name'), 'Test gateway')
      await user.type(within(dialog).getByLabelText('Account reference'), 'acct_mock_test')
      await user.click(within(dialog).getByRole('switch', { name: 'Available to the Realtor CRM' }))
      await user.type(within(dialog).getByLabelText('Realtor CRM statement descriptor'), 'TEST REALTOR')
      await user.click(within(dialog).getByRole('button', { name: 'Add gateway' }))
      await waitFor(() => expect(selectGateways(store.getState())).toHaveLength(4))
      const added = selectGateways(store.getState()).at(-1)!
      expect(added).toMatchObject({
        name: 'Test gateway',
        configStatus: 'NOT_CONFIGURED',
        status: 'INACTIVE',
      })
      expect(added.credentialMask).toMatch(/•/)
      expect(added.products.realtor).toMatchObject({ enabled: true, statementDescriptor: 'TEST REALTOR' })
      expect(added.products.mortgage.enabled).toBe(false)
    })
  })

  it('edits a gateway', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    await openActions(user, 'Manual payment through Accounting')
    await user.click(await screen.findByRole('menuitem', { name: 'Edit gateway' }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Gateway name'))
    await user.type(within(dialog).getByLabelText('Gateway name'), 'Accounting payments')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(selectGateways(store.getState()).find((g) => g.id === 'gw_manual_accounting')?.name).toBe(
        'Accounting payments',
      ),
    )
  })

  it('asks before disabling, says how many subscriptions use the gateway, and enables again at once', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PaymentGatewayPage crm="mortgage" />)
    await openActions(user, 'Chargebee: subscription billing')
    await user.click(await screen.findByRole('menuitem', { name: 'Disable gateway' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText(/3 active subscriptions bill through it/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(selectGateways(store.getState()).find((g) => g.id === 'gw_chargebee_platform')?.status).toBe(
      'ACTIVE',
    )

    await openActions(user, 'Chargebee: subscription billing')
    await user.click(await screen.findByRole('menuitem', { name: 'Disable gateway' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Disable gateway' }),
    )
    await waitFor(() =>
      expect(selectGateways(store.getState()).find((g) => g.id === 'gw_chargebee_platform')?.status).toBe(
        'INACTIVE',
      ),
    )
    expect(cardValue('Inactive gateways')).toBe('1')

    await openActions(user, 'Chargebee: subscription billing')
    await user.click(await screen.findByRole('menuitem', { name: 'Enable gateway' }))
    await waitFor(() =>
      expect(selectGateways(store.getState()).find((g) => g.id === 'gw_chargebee_platform')?.status).toBe(
        'ACTIVE',
      ),
    )
  })
})
