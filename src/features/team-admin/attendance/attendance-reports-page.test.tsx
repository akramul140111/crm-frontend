import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AttendanceReportsPage } from '@/features/team-admin/attendance/attendance-reports-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { reportResults } from '@/mocks/modules/dashboard-reporting'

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
  pathHolder.current = '/team-admin/mortgage/attendance-reports'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/attendance-reports'
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const summary = () => screen.getByRole('table', { name: 'Attendance summary' })
const rowOf = (name: string) => within(summary()).getByText(name).closest('tr') as HTMLElement
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((c) => c.textContent)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Attendance Reports: summary', () => {
  it('opens on last week and this week so far, with the numbers of the organization', () => {
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Attendance Reports' })).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toHaveValue('2026-10-12')
    expect(screen.getByLabelText('To')).toHaveValue('2026-10-20')
    expect(card('Attendance rate')).toHaveTextContent('100%')
    expect(card('Late arrivals')).toHaveTextContent('2')
    expect(card('Absences')).toHaveTextContent('0')
    expect(card('Average day')).toHaveTextContent('8.39 h')
    expect(within(summary()).getAllByRole('row')).toHaveLength(7)
  })

  it('counts each person’s days: on time, late, remote, leave and absent, with the hours and the share that came', () => {
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    const grace = cells(rowOf('Grace Kim'))
    // Person, expected, on time, late, remote, leave, absent, hours, came.
    expect(grace.slice(0, 7)).toEqual(['Grace Kim', '7', '5', '2', '0', '0', '0'])
    expect(grace[7]).toBe('41.87')
    expect(grace[8]).toContain('100%')
    expect(cells(rowOf('Emily Carter')).slice(0, 4)).toEqual(['Emily Carter', '7', '7', '0'])
  })

  it('counts a working day with no record as an absence', () => {
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-05' } })
    // Five working days with no record for each of the six people.
    expect(card('Absences')).toHaveTextContent('30')
    expect(cells(rowOf('Emily Carter')).slice(0, 7)).toEqual(['Emily Carter', '12', '7', '0', '0', '0', '5'])
    expect(card('Attendance rate')).toHaveTextContent('58%')
  })

  it('shows a short range and a person, and says when no one is expected', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Person' }), 'Grace Kim')
    expect(within(summary()).getAllByRole('row')).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-17' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-10-18' } })
    expect(card('Attendance rate')).toHaveTextContent('None')
    expect(cells(rowOf('Grace Kim'))[8]).toBe('None expected')
  })

  it('filters by team', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Team' }), 'Processing Desk')
    expect(within(summary()).getAllByRole('row')).toHaveLength(2)
    expect(within(summary()).getByText('Grace Kim')).toBeInTheDocument()
  })

  it('warns when the last day is before the first', () => {
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-10-01' } })
    expect(screen.getByRole('alert')).toHaveTextContent('The last day is before the first')
  })

  it('offers CSV export to someone with the right, and not to someone without', () => {
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own organization, with a remote day and a leave day', () => {
    realtor()
    renderWithStore(<AttendanceReportsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(summary()).getAllByRole('row')).toHaveLength(5)
    expect(within(summary()).queryByText('Grace Kim')).not.toBeInTheDocument()
    const remoteDays = within(summary())
      .getAllByRole('row')
      .slice(1)
      .map((r) => Number(within(r).getAllByRole('cell')[4].textContent))
    expect(remoteDays.reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    const leaveDays = within(summary())
      .getAllByRole('row')
      .slice(1)
      .map((r) => Number(within(r).getAllByRole('cell')[5].textContent))
    expect(leaveDays.reduce((a, b) => a + b, 0)).toBe(1)
  })
})

describe('Attendance Reports: exceptions', () => {
  it('lists the days that need a look, newest first', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    expect(screen.getByRole('tab', { name: /Exceptions/ })).toHaveTextContent('4')
    await user.click(screen.getByRole('tab', { name: /Exceptions/ }))
    const table = screen.getByRole('table', { name: 'Attendance exceptions' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent('2026-10-20')
    expect(rows[0]).toHaveTextContent('Late arrival')
    expect(rows[0]).toHaveTextContent('Checked in at 15:47 UTC')
    expect(table).toHaveTextContent('Correction pending')
    expect(table).toHaveTextContent('Checked in at 15:07 UTC, never checked out')
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('filters by kind, and says when nothing needs a look', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    await user.click(screen.getByRole('tab', { name: /Exceptions/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Kind' }), 'Late arrival')
    expect(
      within(screen.getByRole('table', { name: 'Attendance exceptions' })).getAllByRole('row'),
    ).toHaveLength(3)
    await pick(user, screen.getByRole('combobox', { name: 'Kind' }), 'Absent')
    expect(screen.getByText('Nothing needs a look in these days.')).toBeInTheDocument()
  })

  it('lists a working day with no record', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-08' } })
    await user.click(screen.getByRole('tab', { name: /Exceptions/ }))
    const table = screen.getByRole('table', { name: 'Attendance exceptions' })
    expect(within(table).getAllByText('No record').length).toBe(12)
    expect(within(table).getAllByText('No attendance recorded').length).toBe(12)
  })
})

describe('Attendance Reports: saved reports', () => {
  it('lists the reports saved for the organization and the platform-wide exception report', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Saved reports' }))
    const table = screen.getByRole('table', { name: 'Saved attendance reports' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(table).toHaveTextContent('Attendance summary report')
    expect(table).toHaveTextContent('Attendance exception report')
  })

  it('opens a saved summary with its rows, a person shown by name', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Saved reports' }))
    await user.click(screen.getByRole('button', { name: 'Open report report_result_012' }))
    const dialog = await screen.findByRole('dialog', { name: 'Attendance summary report' })
    const rows = within(within(dialog).getByRole('table', { name: 'Saved report rows' })).getAllByRole('row')
    expect(rows).toHaveLength(7)
    expect(dialog).toHaveTextContent('Emily Carter')
    expect(dialog).toHaveTextContent('Days present')
  })

  it('opens the platform-wide exception report with only this organization’s rows', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendanceReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Saved reports' }))
    const own = (
      reportResults.find((r) => r.id === 'report_result_014')?.rows as Array<{ tenantId: string }>
    ).filter((r) => r.tenantId === 'tenant_001').length
    const row = within(screen.getByRole('table', { name: 'Saved attendance reports' }))
      .getByText('Attendance exception report')
      .closest('tr') as HTMLElement
    expect(within(row).getByText(String(own))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open report report_result_014' }))
    const dialog = await screen.findByRole('dialog', { name: 'Attendance exception report' })
    expect(
      within(within(dialog).getByRole('table', { name: 'Saved report rows' })).getAllByRole('row'),
    ).toHaveLength(own + 1)
    expect(dialog).toHaveTextContent('Grace Kim')
    expect(dialog).toHaveTextContent('Correction pending')
  })

  it('shows the Realtor CRM no saved summary of another organization', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<AttendanceReportsPage />)
    await user.click(screen.getByRole('tab', { name: 'Saved reports' }))
    const table = screen.getByRole('table', { name: 'Saved attendance reports' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(table).not.toHaveTextContent('Attendance summary report')
  })
})

describe('Attendance Reports: without permission', () => {
  it('shows the reports but no export', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/attendance-reports'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<AttendanceReportsPage />)
    expect(summary()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Exceptions/ }))
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/attendance-reports'
    renderWithStore(<AttendanceReportsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Attendance Reports' })).not.toBeInTheDocument()
  })
})
