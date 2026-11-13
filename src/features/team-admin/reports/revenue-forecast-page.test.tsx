import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { RevenueForecastPage } from '@/features/team-admin/reports/revenue-forecast-page'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(''),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const mortgage = () => {
  pathHolder.current = '/team-admin/mortgage/revenue-forecast'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/revenue-forecast'
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const goals = () => screen.getByRole('table', { name: 'Production goals' })

describe('Revenue & Forecast', () => {
  it('shows the company goal with what has closed and what is left, as the sample works it out', () => {
    mortgage()
    renderWithStore(<RevenueForecastPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Revenue & Forecast' })).toBeInTheDocument()
    expect(card('Closed')).toHaveTextContent('$3,080')
    expect(card('Projected')).toHaveTextContent('$9,486')
    expect(card('Goal reached')).toHaveTextContent('6.8%')
    expect(card('To go')).toHaveTextContent('$41,920')
    expect(within(goals()).getAllByRole('row').length).toBeGreaterThan(1)
    expect(within(goals()).getAllByText('Company').length).toBeGreaterThan(0)
  })

  it('shows the Realtor CRM its own goals', () => {
    realtor()
    renderWithStore(<RevenueForecastPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(goals()).getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.getByRole('button', { name: 'Set a goal' })).toBeInTheDocument()
  })

  it('forecasts the open pipeline by stage, and exports it', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<RevenueForecastPage />)
    await user.click(screen.getByRole('tab', { name: 'Pipeline forecast' }))
    const table = screen.getByRole('table', { name: 'Forecast by stage' })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('lists commission and production for a year, and changes with the year', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<RevenueForecastPage />)
    await user.click(screen.getByRole('tab', { name: 'Commission' }))
    const table = screen.getByRole('table', { name: 'Commission and production' })
    expect(within(table).getByText('$3,080.00')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Year'), '2025')
    expect(screen.getByText('No commission in this year.')).toBeInTheDocument()
  })

  it('sets a goal for a team, and writes it in the audit log', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<RevenueForecastPage />)
    const before = selectReportsState(store.getState()).goals.length
    await user.click(screen.getByRole('button', { name: 'Set a goal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Set a production goal' })
    await user.selectOptions(within(dialog).getByLabelText('Goal for'), 'TEAM')
    const team = within(dialog).getByLabelText('Team')
    await user.selectOptions(team, (team as HTMLSelectElement).options[1].value)
    await user.selectOptions(within(dialog).getByLabelText('Over a'), 'MONTHLY')
    await user.clear(within(dialog).getByLabelText('Month'))
    await user.type(within(dialog).getByLabelText('Month'), '2027-05')
    await user.type(within(dialog).getByLabelText('Revenue goal ($)'), '25000')
    await user.type(within(dialog).getByLabelText('Units goal'), '6')
    await user.click(within(dialog).getByRole('button', { name: 'Set goal' }))
    const state = selectReportsState(store.getState())
    expect(state.goals).toHaveLength(before + 1)
    expect(state.goals.at(-1)).toMatchObject({
      scopeType: 'TEAM',
      period: 'MONTHLY',
      periodStart: '2027-05-01',
      revenueGoal: 25000,
      unitsGoal: 6,
    })
    expect(state.audit).toHaveLength(1)
    expect(state.audit[0].action).toBe('PRODUCTION_GOAL_UPDATED')
  })

  it('explains what is missing and saves nothing', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<RevenueForecastPage />)
    await user.click(screen.getByRole('button', { name: 'Set a goal' }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Goal for'), 'INDIVIDUAL')
    await user.click(within(dialog).getByRole('button', { name: 'Set goal' }))
    expect(within(dialog).getByText('Choose a person.')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter a revenue goal above zero.')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter a whole number of units, zero or more.')).toBeInTheDocument()
    expect(selectReportsState(store.getState()).audit).toEqual([])
  })

  it('refuses a second goal for the same scope and period', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<RevenueForecastPage />)
    const existing = selectReportsState(store.getState()).goals.find(
      (g) => g.tenantId === 'tenant_001' && g.scopeType === 'COMPANY' && g.period === 'YEARLY',
    )!
    await user.click(screen.getByRole('button', { name: 'Set a goal' }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Year'))
    await user.type(within(dialog).getByLabelText('Year'), existing.periodStart.slice(0, 4))
    await user.type(within(dialog).getByLabelText('Revenue goal ($)'), '1000')
    await user.type(within(dialog).getByLabelText('Units goal'), '1')
    await user.click(within(dialog).getByRole('button', { name: 'Set goal' }))
    expect(within(dialog).getByText(/already a goal for this scope and period/)).toBeInTheDocument()
  })

  it('changes a goal and records the old and new revenue', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<RevenueForecastPage />)
    const company = selectReportsState(store.getState()).goals.find(
      (g) => g.tenantId === 'tenant_001' && g.scopeType === 'COMPANY' && g.period === 'YEARLY',
    )!
    await user.click(screen.getByRole('button', { name: 'Actions for Company Year 2026' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Change goal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change production goal' })
    expect(within(dialog).getByLabelText('Goal for')).toBeDisabled()
    const revenue = within(dialog).getByLabelText('Revenue goal ($)')
    await user.clear(revenue)
    await user.type(revenue, '60000')
    await user.click(within(dialog).getByRole('button', { name: 'Save goal' }))
    const state = selectReportsState(store.getState())
    expect(state.goals.find((g) => g.id === company.id)!.revenueGoal).toBe(60000)
    expect(state.audit[0].changes).toEqual([
      { field: 'revenueGoal', oldValue: company.revenueGoal, newValue: 60000 },
    ])
  })

  it('removes a goal after asking, and keeps it when the person cancels', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<RevenueForecastPage />)
    const before = selectReportsState(store.getState()).goals.length
    await user.click(screen.getAllByRole('button', { name: /^Actions for / })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Remove goal' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(selectReportsState(store.getState()).goals).toHaveLength(before)
    await user.click(screen.getAllByRole('button', { name: /^Actions for / })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Remove goal' }))
    await user.click(await screen.findByRole('button', { name: 'Remove goal' }))
    const state = selectReportsState(store.getState())
    expect(state.goals).toHaveLength(before - 1)
    expect(state.audit[0].action).toBe('PRODUCTION_GOAL_DELETED')
  })

  it('hides goal editing from a person who may not update the team', () => {
    mortgage()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<RevenueForecastPage />)
    expect(screen.queryByRole('button', { name: 'Set a goal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Actions for / })).not.toBeInTheDocument()
    expect(within(goals()).getAllByRole('row').length).toBeGreaterThan(1)
  })

  it('shows the skeleton while the session loads', () => {
    mortgage()
    resetSession()
    renderWithStore(<RevenueForecastPage />)
    expect(screen.queryByRole('heading', { name: 'Revenue & Forecast' })).not.toBeInTheDocument()
  })
})
