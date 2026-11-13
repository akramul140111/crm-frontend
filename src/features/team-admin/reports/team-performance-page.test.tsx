import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { TeamPerformancePage } from '@/features/team-admin/reports/team-performance-page'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

const download = vi.hoisted(() => vi.fn())
vi.mock('@/lib/csv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/csv')>()),
  downloadCsv: download,
}))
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

beforeEach(() => {
  resetSession()
  download.mockReset()
})

const mortgage = () => {
  pathHolder.current = '/team-admin/mortgage/team-performance'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/team-performance'
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const people = () => screen.getByRole('table', { name: 'Performance of each person' })

describe('Team Performance', () => {
  it('shows the conversion, response time and outreach of the Mortgage CRM’s people', () => {
    mortgage()
    renderWithStore(<TeamPerformancePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Team Performance' })).toBeInTheDocument()
    expect(card('Conversion')).toHaveTextContent('50%')
    expect(card('Conversion')).toHaveTextContent('7 of 14 leads converted')
    expect(card('Outbound activity')).toHaveTextContent('22 calls, 20 emails, 10 texts')
    expect(card('Closed')).toHaveTextContent('$3,080')
    const rows = within(people()).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThanOrEqual(2)
  })

  it('shows the Realtor CRM its own people', () => {
    realtor()
    renderWithStore(<TeamPerformancePage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(people()).getAllByRole('row').length).toBeGreaterThan(1)
  })

  it('counts activity and closed deals only inside the period', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TeamPerformancePage />)
    expect(card('Closed')).toHaveTextContent('1 deal')
    await user.selectOptions(screen.getByLabelText('Period'), 'MONTH')
    expect(card('Closed')).toHaveTextContent('$0')
    expect(card('Closed')).toHaveTextContent('0 deals')
    expect(card('Conversion')).toHaveTextContent('7 of 14 leads converted')
  })

  it('narrows to one team', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TeamPerformancePage />)
    const all = within(people()).getAllByRole('row').length
    await user.click(screen.getByRole('combobox', { name: 'Team' }))
    const options = await screen.findAllByRole('option')
    await user.click(options[1])
    expect(within(people()).getAllByRole('row').length).toBeLessThanOrEqual(all)
  })

  it('lists the teams and the outreach views', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TeamPerformancePage />)
    await user.click(screen.getByRole('tab', { name: 'Teams' }))
    expect(
      within(screen.getByRole('table', { name: 'Performance of each team' })).getAllByRole('row').length,
    ).toBeGreaterThan(1)
    await user.click(screen.getByRole('tab', { name: 'Activity' }))
    const table = screen.getByRole('table', { name: 'Outreach of each person' })
    expect(within(table).getByRole('columnheader', { name: 'Appointments' })).toBeInTheDocument()
  })

  it('opens a person to see their leads and goal', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TeamPerformancePage />)
    const first = within(people()).getAllByRole('button', { name: /^Open / })[0]
    await user.click(first)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Goal this year')).toBeInTheDocument()
    expect(within(dialog).getByRole('table', { name: /^Leads of / })).toBeInTheDocument()
  })

  it('exports as CSV and writes the export in the audit log', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TeamPerformancePage />)
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(download).toHaveBeenCalledTimes(1)
    expect(download.mock.calls[0][1]).toContain('Revenue closed ($)')
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'BULK_EXPORT',
      category: 'DATA_EXPORT',
    })
  })

  it('hides the export without the permission', () => {
    mortgage()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<TeamPerformancePage />)
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    mortgage()
    resetSession()
    renderWithStore(<TeamPerformancePage />)
    expect(screen.queryByRole('heading', { name: 'Team Performance' })).not.toBeInTheDocument()
  })
})
