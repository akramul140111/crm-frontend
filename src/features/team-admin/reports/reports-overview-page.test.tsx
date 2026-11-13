import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { REPORT_SPECS } from '@/features/team-admin/reports/report-registry'
import { ReportsOverviewPage } from '@/features/team-admin/reports/reports-overview-page'
import { reportDefinitions } from '@/mocks/modules/dashboard-reporting'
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
  pathHolder.current = '/team-admin/mortgage/reports'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/reports'
  signIn('user_020')
}
const nameOf = (id: string) => reportDefinitions.find((d) => d.id === id)!.name
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

describe('Reports Overview', () => {
  it('lists the reports of the Mortgage CRM, with the lender report and without the realtor one', () => {
    mortgage()
    renderWithStore(<ReportsOverviewPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Reports Overview' })).toBeInTheDocument()
    expect(card('Reports')).toHaveTextContent('15')
    expect(
      screen.getByRole('button', { name: `Run ${nameOf('report_lender_submission_success')}` }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `Run ${nameOf('report_realtor_volume')}` }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `Run ${nameOf('report_platform_financial')}` }),
    ).not.toBeInTheDocument()
  })

  it('lists the reports of the Realtor CRM, with the volume report and without the lender one', () => {
    realtor()
    renderWithStore(<ReportsOverviewPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Run ${nameOf('report_realtor_volume')}` })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `Run ${nameOf('report_lender_submission_success')}` }),
    ).not.toBeInTheDocument()
  })

  it('finds a report by searching and by category, and says when none match', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReportsOverviewPage />)
    await user.type(screen.getByRole('textbox', { name: 'Search reports' }), 'attendance')
    expect(screen.getAllByRole('button', { name: /^Run / })).toHaveLength(2)
    await user.clear(screen.getByRole('textbox', { name: 'Search reports' }))
    await user.type(screen.getByRole('textbox', { name: 'Search reports' }), 'nothing like this')
    expect(screen.getByText('No report matches.')).toBeInTheDocument()
  })

  it.each([
    ['Mortgage', mortgage],
    ['Realtor', realtor],
  ])('runs every report of the %s CRM without error', async (_crm, signedIn) => {
    const user = userEvent.setup()
    signedIn()
    renderWithStore(<ReportsOverviewPage />)
    const names = screen
      .getAllByRole('button', { name: /^Run / })
      .map((b) => b.getAttribute('aria-label') as string)
    expect(names).toHaveLength(15)
    for (const label of names) {
      await user.click(screen.getByRole('button', { name: label }))
      const dialog = await screen.findByRole('dialog', { name: label.replace(/^Run /, '') })
      expect(within(dialog).getByRole('table')).toBeInTheDocument()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }
  })

  it('runs team performance and shows the people with their leads and outreach', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReportsOverviewPage />)
    await user.click(screen.getByRole('button', { name: `Run ${nameOf('report_team_performance')}` }))
    const dialog = await screen.findByRole('dialog', { name: nameOf('report_team_performance') })
    const rows = within(dialog).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThanOrEqual(2)
    expect(within(dialog).getByRole('columnheader', { name: 'Outbound activity' })).toBeInTheDocument()
  })

  it('refuses a range that runs backward', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReportsOverviewPage />)
    await user.click(screen.getByRole('button', { name: `Run ${nameOf('report_attendance_summary')}` }))
    const dialog = await screen.findByRole('dialog')
    const from = within(dialog).getByLabelText('From')
    fireEvent.change(from, { target: { value: '2026-12-31' } })
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The last day is before the first')
    expect(within(dialog).getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Save this report' })).toBeDisabled()
  })

  it('keeps a report as it was run, and lists it with the saved reports', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReportsOverviewPage />)
    await user.click(screen.getByRole('button', { name: `Run ${nameOf('report_team_performance')}` }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Save this report' }))
    const kept = selectReportsState(store.getState()).snapshots
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatchObject({ reportDefinitionId: 'report_team_performance', tenantId: 'tenant_001' })
    expect(kept[0].rows.length).toBeGreaterThan(0)
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('tab', { name: /Saved reports/ }))
    await user.click(screen.getByRole('button', { name: `Open saved report ${kept[0].id}` }))
    const saved = await screen.findByRole('dialog', { name: nameOf('report_team_performance') })
    expect(within(saved).getByRole('columnheader', { name: 'Person' })).toBeInTheDocument()
  })

  it('exports a report as CSV and writes the export in the audit log', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<ReportsOverviewPage />)
    await user.click(screen.getByRole('button', { name: `Run ${nameOf('report_team_performance')}` }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Export CSV' }))
    expect(download).toHaveBeenCalledTimes(1)
    expect(download.mock.calls[0][0]).toMatch(/^team-performance-.*\.csv$/)
    expect(download.mock.calls[0][1]).toContain('Person,Leads')
    const audit = selectReportsState(store.getState()).audit
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({
      action: 'BULK_EXPORT',
      category: 'DATA_EXPORT',
      tenantId: 'tenant_001',
      actorUserId: 'user_010',
    })
  })

  it('opens a report the sample saved, with names for the people', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<ReportsOverviewPage />)
    await user.click(screen.getByRole('tab', { name: /Saved reports/ }))
    await user.click(screen.getByRole('button', { name: 'Open saved report report_result_019' }))
    const dialog = await screen.findByRole('dialog', { name: nameOf('report_team_performance') })
    expect(within(dialog).getByRole('columnheader', { name: 'Person' })).toBeInTheDocument()
    expect(within(dialog).queryByText('user_012')).not.toBeInTheDocument()
  })

  it('hides Run without the permission to read reports', () => {
    mortgage()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<ReportsOverviewPage />)
    expect(screen.queryByRole('button', { name: /^Run / })).not.toBeInTheDocument()
    expect(REPORT_SPECS.length).toBeGreaterThan(0)
  })

  it('shows the skeleton while the session loads', () => {
    mortgage()
    resetSession()
    renderWithStore(<ReportsOverviewPage />)
    expect(screen.queryByRole('heading', { name: 'Reports Overview' })).not.toBeInTheDocument()
  })
})
