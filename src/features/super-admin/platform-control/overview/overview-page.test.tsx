import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OverviewPage } from '@/features/super-admin/platform-control/overview/overview-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageRateLimitPolicies } from '@/mocks/platform-control/rate-limits'
import { selectRoutingRules, ruleStatusChanged } from '@/redux/platform-control/call-routing-slice'
import { userStatusChanged } from '@/redux/platform-control/directory-slice'
import { policyStatusChanged } from '@/redux/platform-control/rate-limits-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement

describe('OverviewPage', () => {
  it('names the CRM it shows', () => {
    renderWithStore(<OverviewPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByText(/snapshot of the platform for the Mortgage CRM/)).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it('shows the CRM’s own numbers, and different ones for the other CRM', () => {
    const { unmount } = renderWithStore(<OverviewPage crm="mortgage" />)
    expect(card('Users')).toHaveTextContent('27')
    expect(card('Teams')).toHaveTextContent('8')
    expect(card('Routing rules')).toHaveTextContent('7')
    unmount()
    renderWithStore(<OverviewPage crm="realtor" />)
    expect(card('Users')).toHaveTextContent('16')
    expect(card('Teams')).toHaveTextContent('4')
    expect(card('Routing rules')).toHaveTextContent('6')
  })

  it('has cards for users, teams, sign-ins, Login As, limits and routing', () => {
    renderWithStore(<OverviewPage crm="mortgage" />)
    for (const label of [
      'Users',
      'Teams',
      'Sign-ins',
      'Login As sessions',
      'Invited accounts',
      'Ended early',
      'Rate-limit utilization',
      'Routing rules',
    ]) {
      expect(card(label)).toBeInTheDocument()
    }
  })

  it.each([
    ['Add-ons Module', '2/5', 2, 3],
    ['Optional Module', '3/6', 3, 3],
    ['Team Admin', '21/24', 21, 3],
    ['White Label Admin', '21/24', 21, 3],
  ])('shows the %s card as %s with its active and inactive counts', (label, total, active, inactive) => {
    renderWithStore(<OverviewPage crm="realtor" />)
    const stat = card(label) as HTMLElement
    expect(stat.querySelector('[data-slot="stat-value"]')).toHaveTextContent(total)
    expect(within(stat).getByText(`${active} active`)).toBeInTheDocument()
    expect(within(stat).getByText(`${inactive} inactive`)).toBeInTheDocument()
  })

  it('keeps the module cards when the date range changes', async () => {
    const user = userEvent.setup()
    renderWithStore(<OverviewPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Date range' }))
    await user.click(await screen.findByRole('option', { name: 'Last 7 days' }))
    expect(card('Team Admin')).toHaveTextContent('21/24')
  })

  it('shows the charts and lists, each with a heading', () => {
    renderWithStore(<OverviewPage crm="mortgage" />)
    for (const heading of [
      'Sign-ins',
      'Users by role',
      'Rate-limit utilization',
      'Call routing',
      'Recent platform activity',
      'Recent sign-ins',
    ]) {
      expect(screen.getAllByText(heading, { selector: '[data-slot="card-title"]' }).length).toBe(1)
    }
  })

  it('lists the rate-limit policies closest to their limit, as labelled bars', () => {
    renderWithStore(<OverviewPage crm="mortgage" />)
    expect(screen.getByRole('progressbar', { name: 'AI draft generation utilization' })).toHaveAttribute(
      'aria-valuenow',
      '92',
    )
  })

  it('lists recent sign-ins with a readable device, not a code', () => {
    renderWithStore(<OverviewPage crm="mortgage" />)
    expect(screen.getAllByText(/Mobile iOS|Web/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/MOBILE_IOS|Mobile ios/)).not.toBeInTheDocument()
  })

  it('links to the other five pages, inside the same CRM', () => {
    renderWithStore(<OverviewPage crm="realtor" />)
    const manage = screen.getByRole('heading', { name: 'Manage' }).closest('section') as HTMLElement
    const links = within(manage).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/super-admin/realtor/users',
      '/super-admin/realtor/roles',
      '/super-admin/realtor/rate-limits',
      '/super-admin/realtor/impersonation',
      '/super-admin/realtor/call-routing',
    ])
    expect(links.map((l) => l.textContent)).toEqual([
      expect.stringContaining('Users and Team Management'),
      expect.stringContaining('Global Role and Permissions'),
      expect.stringContaining('Rate Limits'),
      expect.stringContaining('Login As Sessions'),
      expect.stringContaining('Call Routing'),
    ])
  })

  it('has breadcrumbs back to the dashboard of the same CRM', () => {
    renderWithStore(<OverviewPage crm="realtor" />)
    expect(screen.getByRole('link', { name: 'Super Admin' })).toHaveAttribute(
      'href',
      '/super-admin/realtor/dashboard',
    )
  })

  describe('the date range', () => {
    it('starts at 30 days', () => {
      renderWithStore(<OverviewPage crm="mortgage" />)
      expect(screen.getByRole('combobox', { name: 'Date range' })).toHaveTextContent('Last 30 days')
      expect(screen.getByText(/in the last 30 days, per day/)).toBeInTheDocument()
    })

    it('changes the sign-in figures when another range is chosen', async () => {
      const user = userEvent.setup()
      renderWithStore(<OverviewPage crm="mortgage" />)
      const total = () => Number(card('Sign-ins')?.querySelector('[data-slot="stat-value"]')?.textContent)
      const month = total()
      await user.click(screen.getByRole('combobox', { name: 'Date range' }))
      await user.click(await screen.findByRole('option', { name: 'Last 7 days' }))
      expect(total()).toBeLessThanOrEqual(month)
      expect(card('Sign-ins')).toHaveTextContent('Last 7 days')
      await user.click(screen.getByRole('combobox', { name: 'Date range' }))
      await user.click(await screen.findByRole('option', { name: 'Last 90 days' }))
      expect(total()).toBeGreaterThanOrEqual(month)
      expect(screen.getByText(/per week/)).toBeInTheDocument()
    })

    it('leaves the numbers that are not about a range alone', async () => {
      const user = userEvent.setup()
      renderWithStore(<OverviewPage crm="mortgage" />)
      await user.click(screen.getByRole('combobox', { name: 'Date range' }))
      await user.click(await screen.findByRole('option', { name: 'Last 7 days' }))
      expect(card('Users')).toHaveTextContent('27')
      expect(card('Routing rules')).toHaveTextContent('7')
    })
  })

  describe('following changes made on the other pages', () => {
    it('shows a policy that was disabled', () => {
      const { store } = renderWithStore(<OverviewPage crm="mortgage" />)
      const first = mortgageRateLimitPolicies.find((p) => p.name === 'AI draft generation')!
      act(() => {
        store.dispatch(
          policyStatusChanged({
            crm: 'mortgage',
            id: first.id,
            status: 'DISABLED',
            updatedAt: '2026-11-01T00:00:00Z',
            updatedByUserId: 'user_001',
          }),
        )
      })
      expect(
        screen.queryByRole('progressbar', { name: 'AI draft generation utilization' }),
      ).not.toBeInTheDocument()
      expect(screen.getByText(/across 8 active policies/)).toBeInTheDocument()
    })

    it('shows a rule that was deactivated', () => {
      const { store } = renderWithStore(<OverviewPage crm="mortgage" />)
      const id = selectRoutingRules(store.getState(), 'mortgage')[0].id
      act(() => {
        store.dispatch(
          ruleStatusChanged({
            crm: 'mortgage',
            id,
            status: 'INACTIVE',
            updatedAt: '2026-11-01T00:00:00Z',
            updatedByUserId: 'user_001',
          }),
        )
      })
      expect(card('Routing rules')).toHaveTextContent('6')
      expect(screen.getByText(/6 of 8 rules active/)).toBeInTheDocument()
    })

    it('shows a user who was deactivated', () => {
      const { store } = renderWithStore(<OverviewPage crm="mortgage" />)
      act(() => {
        store.dispatch(userStatusChanged({ id: 'user_010', status: 'DEACTIVATED' }))
      })
      expect(card('Users')).toHaveTextContent('24 active, 2 inactive')
    })

    it('does not show a change made in the other CRM', () => {
      const { store } = renderWithStore(<OverviewPage crm="mortgage" />)
      const before = card('Rate-limit utilization')?.textContent
      act(() => {
        store.dispatch(
          policyStatusChanged({
            crm: 'realtor',
            id: 'rl_rlt_004',
            status: 'DISABLED',
            updatedAt: '2026-11-01T00:00:00Z',
            updatedByUserId: 'user_001',
          }),
        )
      })
      expect(card('Rate-limit utilization')?.textContent).toBe(before)
    })
  })
})
