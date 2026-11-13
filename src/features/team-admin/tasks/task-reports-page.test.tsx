import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { dailyReport, monthlyReport, weeklyReport, weekStartOf } from '@/features/team-admin/tasks/task-model'
import { TaskReportsPage } from '@/features/team-admin/tasks/task-reports-page'
import { communicationNow } from '@/redux/communication/clock'
import { makeInitialTasksState } from '@/redux/team-admin/tasks-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
})

const mortgage = () => {
  pathHolder.current = '/team-admin/mortgage/task-reports'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/task-reports'
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const tenantTasks = (tenantId: string) => makeInitialTasksState().tasks.filter((t) => t.tenantId === tenantId)
const ACTIVE_T1 = ['user_010', 'user_011', 'user_012', 'user_013', 'user_014', 'user_015'] // user_016 is only invited

describe('Task Reports', () => {
  it('opens on the daily report with the numbers of the whole organization', () => {
    mortgage()
    renderWithStore(<TaskReportsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Task Reports' })).toBeInTheDocument()
    expect(card('Tasks')).toHaveTextContent('51')
    expect(card('Completed')).toHaveTextContent('19')
    expect(card('Completion rate')).toHaveTextContent('37%')
    expect(screen.getByRole('table', { name: 'Daily task report' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Daily' })).toHaveAttribute('aria-selected', 'true')
  })

  it('works out the daily report for a day the person chooses', () => {
    mortgage()
    renderWithStore(<TaskReportsPage />)
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-10-19' } })
    const rows = dailyReport(tenantTasks('tenant_001'), '2026-10-19', ACTIVE_T1, communicationNow())
    const table = screen.getByRole('table', { name: 'Daily task report' })
    expect(within(table).getAllByRole('row')).toHaveLength(rows.length + 1)
    const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + pick(r), 0)
    expect(screen.getByText('Due today:').parentElement).toHaveTextContent(String(sum((r) => r.dueToday)))
    expect(screen.getByText('Completed today:').parentElement).toHaveTextContent(
      String(sum((r) => r.completedToday)),
    )
    // 10/19 had a weekly review and two AI call tasks finished.
    expect(sum((r) => r.completedToday)).toBeGreaterThan(0)
  })

  it('works out the weekly report from the Monday of the chosen week', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TaskReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Weekly' }))
    fireEvent.change(screen.getByLabelText('Any day of the week'), { target: { value: '2026-10-21' } })
    expect(weekStartOf('2026-10-21')).toBe('2026-10-19')
    expect(screen.getByText(/the week from Monday/)).toHaveTextContent('Oct 19, 2026')
    const rows = weeklyReport(tenantTasks('tenant_001'), '2026-10-19', ACTIVE_T1, communicationNow())
    const table = screen.getByRole('table', { name: 'Weekly task report' })
    expect(within(table).getAllByRole('row')).toHaveLength(rows.length + 1)
    // A person with nothing due that week shows "None due", not 0%.
    if (rows.some((r) => r.completionRate === null))
      expect(within(table).getAllByText('None due').length).toBeGreaterThan(0)
  })

  it('works out the monthly completion by area and says how many of the month’s tasks are done', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TaskReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Monthly completion' }))
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-10' } })
    const rows = monthlyReport(tenantTasks('tenant_001'), '2026-10')
    const done = rows.reduce((n, r) => n + r.completed, 0)
    const total = rows.reduce((n, r) => n + r.total, 0)
    expect(
      screen.getByText(new RegExp(`${done} of ${total} tasks due in 2026-10 are completed`)),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Monthly task completion report' })).getByText('Mortgage'),
    ).toBeInTheDocument()
  })

  it('says so for a month with no tasks', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TaskReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Monthly completion' }))
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2019-01' } })
    expect(screen.getByText(/0 of 0 tasks due in 2019-01 are completed/)).toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Monthly task completion report' })).getAllByText('None due')
        .length,
    ).toBeGreaterThan(0)
  })

  it('lists the escalations of the organization, and the tasks escalated by hand', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TaskReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Escalations' }))
    const table = screen.getByRole('table', { name: 'Escalations' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getByText(/stuck file/i)).toBeInTheDocument()
    expect(within(table).getByText(/overdue task/i)).toBeInTheDocument()
    expect(screen.getByText('No task is marked escalated.')).toBeInTheDocument()
  })

  it('lists the reports saved for the organization, and opens one with its rows', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TaskReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Saved reports' }))
    const table = screen.getByRole('table', { name: 'Saved task reports' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Open report report_result_010' }))
    const dialog = await screen.findByRole('dialog', { name: 'Daily task report' })
    expect(within(dialog).getByRole('table', { name: 'Saved report rows' })).toBeInTheDocument()
    expect(within(dialog).getAllByRole('row').length).toBeGreaterThan(1)
  })

  it('shows the Realtor CRM its own organization’s reports', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<TaskReportsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    const own = tenantTasks('tenant_002').filter((t) => t.status !== 'CANCELLED').length
    expect(card('Tasks')).toHaveTextContent(String(own))
    await user.click(screen.getByRole('tab', { name: 'Escalations' }))
    const table = screen.getByRole('table', { name: 'Escalations' })
    expect(within(table).queryByText('Lead lead_010')).not.toBeInTheDocument()
    expect(within(table).queryByText('Mortgage Loan loan_002')).not.toBeInTheDocument()
  })

  it('offers CSV export of each report to a person who may export', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TaskReportsPage />)
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Weekly' }))
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Monthly completion' }))
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('shows the reports but no export to someone without permission', async () => {
    const user = userEvent.setup()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    pathHolder.current = '/team-admin/mortgage/task-reports'
    renderWithStore(<TaskReportsPage />)
    expect(screen.getByRole('table', { name: 'Daily task report' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Weekly' }))
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/task-reports'
    renderWithStore(<TaskReportsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Task Reports' })).not.toBeInTheDocument()
  })
})
