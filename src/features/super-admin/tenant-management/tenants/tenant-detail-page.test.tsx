import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithStore } from '@/features/super-admin/commercial/shared/test-utils'
import { TenantDetailPage } from '@/features/super-admin/tenant-management/tenants/tenant-detail-page'
import { tenantStatusChanged } from '@/redux/tenant-management/tenant-management-slice'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
beforeEach(() => push.mockClear())

const title = (name: string) => screen.getByText(name, { selector: '[data-slot="card-title"]' })
const section = (name: string) => title(name).closest('[data-slot="card"]') as HTMLElement

describe('TenantDetailPage', () => {
  it('names the tenant, its status and CRM, with a way back to all tenants', () => {
    renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Ironwood Lending Partners' })).toBeInTheDocument()
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'All tenants' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/tenants',
    )
    expect(screen.getByRole('link', { name: 'All Tenants' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/tenants',
    )
  })

  it('shows the totals: users, teams and leads', () => {
    renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    const card = (label: string) =>
      screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
    expect(card('Total users')).toHaveTextContent('11')
    expect(card('Total users')).toHaveTextContent('of 15 seats')
    expect(card('Total teams')).toHaveTextContent('3')
    expect(card('Total leads')).toBeInTheDocument()
  })

  it('shows the active plan with its start and end dates', () => {
    renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    const plan = section('Plan')
    expect(within(plan).getByText('Plan start date')).toBeInTheDocument()
    expect(within(plan).getByText('Plan end date')).toBeInTheDocument()
    expect(within(plan).getByText('Active plan')).toBeInTheDocument()
    expect(within(plan).getByText('Gold')).toBeInTheDocument()
    expect(within(plan).getByText(/\$349\.00 per month, billed monthly/)).toBeInTheDocument()
    expect(within(plan).getByText(/Renews on · \d+ days left/)).toBeInTheDocument()
  })

  it('shows AI, SMS, email and voicemail credits with total, used and left', () => {
    renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    const list = screen.getByRole('list', { name: 'Credits and usage' })
    for (const label of ['AI credits', 'SMS credits', 'Email credits', 'Voicemail credits']) {
      const meter = within(list).getByRole('listitem', { name: label })
      expect(within(meter).getByText('Total')).toBeInTheDocument()
      expect(within(meter).getByText('Used')).toBeInTheDocument()
      expect(within(meter).getByText('Left')).toBeInTheDocument()
      expect(within(meter).getByRole('progressbar', { name: `${label} used` })).toBeInTheDocument()
    }
  })

  it('lists the add-ons and the optional modules in use, apart', () => {
    renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_001" />)
    expect(title('Add-ons in use')).toBeInTheDocument()
    expect(title('Optional modules in use')).toBeInTheDocument()
    const count =
      screen.queryAllByRole('list', { name: 'Add-ons in use' }).length +
      screen.queryAllByRole('list', { name: 'Optional modules in use' }).length
    expect(count).toBeGreaterThan(0)
  })

  it('has its own page for a tenant that is only in the other CRM: not found', () => {
    renderWithStore(<TenantDetailPage crm="realtor" tenantId="tenant_008" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Tenant not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to all tenants' })).toHaveAttribute(
      'href',
      '/super-admin/realtor/tenants',
    )
  })

  it('logs in as the tenant from the page, with a reason, and records the session', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    await user.click(screen.getByRole('button', { name: 'Login as tenant' }))
    const dialog = await screen.findByRole('dialog', { name: 'Login as tenant' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Check the lender match results')
    await user.click(within(dialog).getByRole('button', { name: 'Login as' }))
    expect(store.getState().loginAs.sessions.mortgage[0]).toMatchObject({
      targetTenantId: 'tenant_008',
      status: 'ACTIVE',
    })
    expect(push).toHaveBeenCalledWith('/super-admin/mortgage/impersonation')
  })

  it('cannot log in as a suspended tenant, and says why', () => {
    const { store } = renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    expect(screen.getByRole('button', { name: 'Login as tenant' })).toBeEnabled()
    // A fresh render with the tenant suspended.
    act(() => {
      store.dispatch(
        tenantStatusChanged({
          crm: 'mortgage',
          id: 'tenant_008',
          status: 'SUSPENDED',
          reason: 'PAYMENT_FAILED',
          at: '2026-10-20T12:00:00.000Z',
        }),
      )
    })
    expect(screen.getByRole('button', { name: 'Login as tenant' })).toBeDisabled()
    expect(screen.getByText(/is suspended. Reactivate it before logging in/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change plan' })).not.toBeInTheDocument()
  })

  it('shows the sessions that logged in as this tenant', async () => {
    const user = userEvent.setup()
    renderWithStore(<TenantDetailPage crm="mortgage" tenantId="tenant_008" />)
    expect(screen.getByText('No Super Admin has logged in as this tenant yet.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Login as tenant' }))
    const dialog = await screen.findByRole('dialog', { name: 'Login as tenant' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Check the lender match results')
    await user.click(within(dialog).getByRole('button', { name: 'Login as' }))
    const list = await screen.findByRole('list', { name: 'Login As sessions' })
    expect(within(list).getByText(/as Marissa Keane/)).toBeInTheDocument()
  })
})
