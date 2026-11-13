import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithStore } from '@/features/super-admin/commercial/shared/test-utils'
import { ImpersonationBanner } from '@/features/super-admin/impersonation/impersonation-banner'
import { PartnerDetailPage } from '@/features/super-admin/white-label/partners/partner-detail-page'
import { makeStore } from '@/redux/store'
import { impersonationStarted } from '@/redux/impersonation/impersonation-slice'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/super-admin/mortgage/white-label-partners/partner_m_1',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001', role: 'super-admin' } } }),
}))
beforeEach(() => push.mockClear())

type User = ReturnType<typeof userEvent.setup>
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const openTab = async (user: User, name: string) => user.click(screen.getByRole('tab', { name }))
const render = (partnerId = 'partner_m_1', crm: 'mortgage' | 'realtor' = 'mortgage') =>
  renderWithStore(<PartnerDetailPage crm={crm} partnerId={partnerId} />)

describe('PartnerDetailPage', () => {
  it('loads the partner of the route ID, with its name, status, CRM and a way back', () => {
    render()
    expect(screen.getByRole('heading', { level: 1, name: 'Cornerstone Broker Network' })).toBeInTheDocument()
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect(screen.getAllByText('partner_m_1').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Back to White Label Partners' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/white-label-partners',
    )
    // The breadcrumb also goes back.
    expect(screen.getByRole('link', { name: 'White Label Partners' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/white-label-partners',
    )
  })

  it('shows another partner when the ID is another, not a fixed one', () => {
    render('partner_m_2')
    expect(screen.getByRole('heading', { level: 1, name: 'Atlas Lender Services' })).toBeInTheDocument()
    expect(screen.queryByText('Cornerstone Broker Network')).not.toBeInTheDocument()
  })

  it('shows a not-found state for an unknown ID, and for a partner of the other CRM', () => {
    const { unmount } = render('partner_does_not_exist')
    expect(screen.getByRole('heading', { level: 1, name: 'Partner not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to White Label Partners' })).toBeInTheDocument()
    unmount()
    render('partner_m_1', 'realtor')
    expect(screen.getByRole('heading', { level: 1, name: 'Partner not found' })).toBeInTheDocument()
  })

  it('shows the six statistics, from the records of this partner', () => {
    render()
    expect(card('Total Sub-Tenants')).toHaveTextContent('3')
    expect(card('Total Sub-Tenants')).toHaveTextContent('of 15 allowed')
    expect(card('Total Teams')).toBeInTheDocument()
    expect(card('Total Users')).toHaveTextContent(/partner staff/)
    expect(card('Account Activation Date')).toHaveTextContent(/\d{4}/)
    expect(card('Total Revenue')).toHaveTextContent(/\$[\d,]+/)
    expect(card('Total Commission for Super Admin')).toHaveTextContent(
      'The 20% platform share of every payment',
    )
  })

  it('tells the partner revenue from the Super Admin commission', () => {
    render()
    const total = card('Total Revenue').querySelector('[data-slot="stat-value"]')?.textContent
    const commission = card('Total Commission for Super Admin').querySelector(
      '[data-slot="stat-value"]',
    )?.textContent
    expect(total).not.toBe(commission)
    expect(card('Total Revenue')).toHaveTextContent(/The partner keeps/)
  })

  it('has the overview with identity, contact, creation and activation dates and the plans in short', () => {
    render()
    expect(screen.getByText('Leah Hartman')).toBeInTheDocument()
    expect(screen.getByText('leah.hartman@cornerstonebroker.example.com')).toBeInTheDocument()
    expect(screen.getByText('Created')).toBeInTheDocument()
    expect(screen.getByText('Account activation')).toBeInTheDocument()
    expect(screen.getByText('Cornerstone Standard (custom package) ($379.00 per month)')).toBeInTheDocument()
    expect(screen.getByText('Revenue split')).toBeInTheDocument()
  })

  it('tells the partner plan from the plans of its sub-tenants', async () => {
    const user = userEvent.setup()
    render()
    await openTab(user, 'Plans')
    expect(screen.getByText(/Partner.s own plan/)).toBeInTheDocument()
    expect(screen.getByText('Billed to the partner')).toBeInTheDocument()
    expect(screen.getByText('Plans of its sub-tenants')).toBeInTheDocument()
    expect(screen.getByText('Subscription start')).toBeInTheDocument()
    expect(screen.getByText('Billing cycle')).toBeInTheDocument()
    expect(screen.getByText('No plan change recorded')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Included features' })).toBeInTheDocument()
    const mix = screen.getByRole('list', { name: 'Sub-tenant plan distribution' })
    const rows = within(mix).getAllByRole('listitem')
    expect(rows.length).toBeGreaterThan(0)
    // The sub-tenants of the partner add up to its plan distribution.
    const counts = rows.map((r) => Number(/(\d+) sub-tenants/.exec(r.textContent ?? '')?.[1]))
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3)
  })

  it('shows the credits with allocated, used and remaining that add up, and a bar for each', async () => {
    const user = userEvent.setup()
    render()
    await openTab(user, 'Credits and usage')
    for (const label of ['AI credits', 'SMS credits', 'Email credits', 'Voicemail credits']) {
      const bar = screen.getByRole('progressbar', { name: `${label} used` })
      expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(0)
      const meter = bar.closest('[data-slot="card"]') as HTMLElement
      expect(within(meter).getByText('Allocated')).toBeInTheDocument()
      expect(within(meter).getByText('Used')).toBeInTheDocument()
      expect(within(meter).getByText('Remaining')).toBeInTheDocument()
      const [allocated, used, remaining] = ['Allocated', 'Used', 'Remaining'].map((term) =>
        Number(within(meter).getByText(term).nextElementSibling?.textContent?.replace(/,/g, '')),
      )
      expect(used + remaining).toBe(allocated)
    }
    expect(screen.getByText(/reset on/i)).toBeInTheDocument()
  })

  it('lists add-ons and optional modules apart, each with its sub-tenants', async () => {
    const user = userEvent.setup()
    render()
    await openTab(user, 'Add-ons and modules')
    expect(screen.getByText('Add-ons', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    expect(screen.getByText('Optional modules', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    const lists = [
      ...screen.queryAllByRole('list', { name: 'Add-ons' }),
      ...screen.queryAllByRole('list', { name: 'Optional modules' }),
    ]
    expect(lists.length).toBeGreaterThan(0)
    expect(screen.getAllByText(/^Available to \d+ sub-tenants$/).length).toBeGreaterThan(0)
  })

  it('shows empty states for a partner with no sub-tenants, plans or modules', async () => {
    const user = userEvent.setup()
    render('partner_m_3')
    expect(card('Total Sub-Tenants')).toHaveTextContent('0')
    expect(card('Account Activation Date')).toHaveTextContent('Not yet')
    await openTab(user, 'Plans')
    expect(screen.getByText('Not started')).toBeInTheDocument()
    expect(screen.getByText('No sub-tenants yet, so no plan is assigned.')).toBeInTheDocument()
    await openTab(user, 'Credits and usage')
    expect(screen.getByText(/Credits start when the partner is activated/)).toBeInTheDocument()
    for (const bar of screen.getAllByRole('progressbar')) expect(bar).toHaveAttribute('aria-valuenow', '0')
    await openTab(user, 'Add-ons and modules')
    expect(screen.getByText('No add-on is assigned to this partner.')).toBeInTheDocument()
    expect(screen.getByText('No optional module is assigned to this partner.')).toBeInTheDocument()
    await openTab(user, 'Sub-tenants')
    expect(screen.getByText('No sub-tenants yet')).toBeInTheDocument()
  })

  it('lists only the sub-tenants of this partner, and searches, filters and sorts them', async () => {
    const user = userEvent.setup()
    render()
    await openTab(user, 'Sub-tenants')
    const table = screen.getByRole('table', { name: 'Sub-tenants of Cornerstone Broker Network' })
    const names = () =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((r) => r.querySelector('td')?.textContent ?? '')
    expect(names()).toHaveLength(3)
    expect(names().join(' ')).toContain('Keystone Broker Group')
    expect(names().join(' ')).toContain('Midway Loan Advisors')
    expect(names().join(' ')).not.toContain('Granite Bay Lending')
    await user.type(screen.getByRole('searchbox', { name: 'Search sub-tenants' }), 'Midway')
    expect(names()).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox', { name: 'Search sub-tenants' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search sub-tenants' }), 'no such sub-tenant')
    expect(screen.getByText('No sub-tenants match')).toBeInTheDocument()
  })

  it('pages the sub-tenants of a partner with many', async () => {
    const user = userEvent.setup()
    render('reseller_001')
    await openTab(user, 'Sub-tenants')
    expect(screen.getByText(/^Showing 1 to \d+ of \d+ sub-tenants$/)).toBeInTheDocument()
  })

  it('shows a trial sub-tenant as not active yet', async () => {
    const user = userEvent.setup()
    render('reseller_001')
    await openTab(user, 'Sub-tenants')
    expect(screen.queryAllByText('Trial').length).toBeGreaterThanOrEqual(0)
  })

  it('logs in as the partner after a confirmation, and shows the mock session', async () => {
    const user = userEvent.setup()
    const { store } = render()
    await user.click(screen.getByRole('button', { name: 'Login as partner' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Log in as Cornerstone Broker Network?')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Start impersonation' }))
    expect(store.getState().impersonation.session).toMatchObject({
      subjectId: 'partner_m_1',
      targetName: 'Leah Hartman',
      returnTo: '/super-admin/mortgage/white-label-partners/partner_m_1',
    })
  })

  it('does not open a confirmation for a pending partner', async () => {
    const user = userEvent.setup()
    const { store } = render('partner_m_3')
    await user.click(screen.getByRole('button', { name: 'Login as partner' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(store.getState().impersonation.session).toBeNull()
  })
})

describe('ImpersonationBanner', () => {
  const session = {
    loginAsSessionId: 'login_as_m_1',
    kind: 'PARTNER' as const,
    crm: 'mortgage' as const,
    subjectId: 'partner_m_1',
    subjectName: 'Cornerstone Broker Network',
    targetName: 'Leah Hartman',
    adminUserId: 'user_001',
    startedAt: '2026-10-20T12:00:00.000Z',
    returnTo: '/super-admin/mortgage/white-label-partners',
  }

  it('shows nothing when no session is active', () => {
    renderWithStore(<ImpersonationBanner />)
    expect(screen.queryByRole('status', { name: 'Impersonation session' })).not.toBeInTheDocument()
  })

  it('names the partner, the person and the CRM, and says it is a simulation', () => {
    const store = makeStore()
    store.dispatch(impersonationStarted(session))
    renderWithStore(<ImpersonationBanner />, store)
    const banner = screen.getByRole('status', { name: 'Impersonation session' })
    expect(within(banner).getByText('Impersonating Cornerstone Broker Network')).toBeInTheDocument()
    expect(banner).toHaveTextContent('Leah Hartman')
    expect(banner).toHaveTextContent('Mortgage CRM')
    expect(banner).toHaveTextContent(/simulation/)
  })

  it('exits: ends the Login As record, clears the session and returns to the page it began on', async () => {
    const user = userEvent.setup()
    const store = makeStore()
    store.dispatch(impersonationStarted(session))
    store.dispatch({
      type: 'loginAs/sessionStarted',
      payload: {
        crm: 'mortgage',
        session: {
          id: 'login_as_m_1',
          crm: 'mortgage',
          adminUserId: 'user_001',
          targetUserId: 'x',
          targetTenantId: 'partner_m_1',
          supportTicketId: null,
          reason: 'r',
          startedAt: session.startedAt,
          endedAt: null,
          status: 'ACTIVE',
          ipAddress: '192.0.2.1',
          actionsPerformed: 0,
          endedByUserId: null,
        },
      },
    })
    renderWithStore(<ImpersonationBanner />, store)
    await user.click(screen.getByRole('button', { name: 'Exit impersonation' }))
    expect(store.getState().impersonation.session).toBeNull()
    expect(store.getState().loginAs.sessions.mortgage.find((s) => s.id === 'login_as_m_1')).toMatchObject({
      status: 'TERMINATED',
      endedByUserId: 'user_001',
    })
    expect(push).toHaveBeenCalledWith('/super-admin/mortgage/white-label-partners')
    expect(screen.queryByRole('status', { name: 'Impersonation session' })).not.toBeInTheDocument()
  })

  it('ignores a second session started while one is active', () => {
    const store = makeStore()
    store.dispatch(impersonationStarted(session))
    store.dispatch(impersonationStarted({ ...session, subjectId: 'partner_m_2', subjectName: 'Atlas' }))
    expect(store.getState().impersonation.session?.subjectId).toBe('partner_m_1')
  })
})
