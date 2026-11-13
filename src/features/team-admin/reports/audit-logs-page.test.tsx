import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { AuditLogsPage } from '@/features/team-admin/reports/audit-logs-page'
import { auditLogs } from '@/mocks/modules/compliance'
import { auditLogged, selectReportsState } from '@/redux/team-admin/reports-slice'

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
  pathHolder.current = '/team-admin/mortgage/audit-logs'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/audit-logs'
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const trail = () => screen.getByRole('table', { name: 'Audit entries' })
const ownCount = (tenantId: string) => auditLogs.filter((a) => a.tenantId === tenantId).length

describe('Audit Logs', () => {
  it('lists the organization’s entries, newest first, and none of another organization', () => {
    mortgage()
    renderWithStore(<AuditLogsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Audit Logs' })).toBeInTheDocument()
    expect(card('Entries')).toHaveTextContent(String(ownCount('tenant_001')))
    expect(within(trail()).getAllByRole('row')).toHaveLength(16)
    expect(card('While impersonated')).toHaveTextContent('1')
  })

  it('shows the Realtor CRM its own entries', () => {
    realtor()
    renderWithStore(<AuditLogsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Entries')).toHaveTextContent(String(ownCount('tenant_002')))
  })

  it('shows more entries on request and says how many are shown', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AuditLogsPage />)
    expect(screen.getByText(`Showing 15 of ${ownCount('tenant_001')}`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show more' }))
    expect(within(trail()).getAllByRole('row')).toHaveLength(Math.min(30, ownCount('tenant_001')) + 1)
  })

  it('searches, filters by category and clears the filters', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AuditLogsPage />)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'lender assigned')
    const rows = within(trail()).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row).toHaveTextContent('Lender assigned')
    await user.type(screen.getByRole('textbox', { name: 'Search' }), ' zzz')
    expect(screen.getByText('No entry matches.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(trail()).getAllByRole('row').length).toBeGreaterThan(1)
    await user.click(screen.getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Security' }))
    for (const row of within(trail()).getAllByRole('row').slice(1)) expect(row).toHaveTextContent('Security')
  })

  it('refuses a date range that runs backward', () => {
    mortgage()
    renderWithStore(<AuditLogsPage />)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-10' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-10-01' } })
    expect(screen.getByRole('alert')).toHaveTextContent('The last day is before the first')
  })

  it('opens an entry to show the old and the new value', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AuditLogsPage />)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'audit_004')
    await user.click(screen.getByRole('button', { name: 'Open entry audit_004' }))
    const dialog = await screen.findByRole('dialog', { name: 'Lender assigned' })
    const changes = within(dialog).getByRole('table', { name: 'What changed' })
    expect(within(changes).getByText('None')).toBeInTheDocument()
    expect(within(changes).getByText('lender_003')).toBeInTheDocument()
    expect(within(dialog).getByText('192.0.2.10')).toBeInTheDocument()
  })

  it('shows who impersonated, when support acted on someone’s behalf', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AuditLogsPage />)
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'audit_047')
    await user.click(screen.getByRole('button', { name: 'Open entry audit_047' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Platform support/)).toBeInTheDocument()
  })

  it('adds an export to the end of the log, and never removes an entry', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AuditLogsPage />)
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(download).toHaveBeenCalledTimes(1)
    expect(download.mock.calls[0][1]).toContain('When,Who,Action')
    expect(card('Entries')).toHaveTextContent(String(ownCount('tenant_001') + 1))
    expect(selectReportsState(store.getState()).audit[0].action).toBe('BULK_EXPORT')
    const first = within(trail()).getAllByRole('row')[1]
    expect(first).toHaveTextContent('Bulk export')
  })

  it('does not show an entry another organization added', () => {
    mortgage()
    const { store } = renderWithStore(<AuditLogsPage />)
    store.dispatch(
      auditLogged({
        tenantId: 'tenant_002',
        action: 'BULK_EXPORT',
        category: 'DATA_EXPORT',
        entityType: 'TENANT',
        entityId: 'tenant_002',
        changes: [],
        byUserId: 'user_020',
        at: '2026-10-20T16:00:00Z',
      }),
    )
    expect(card('Entries')).toHaveTextContent(String(ownCount('tenant_001')))
  })

  it('hides the export without the permission, and the log without the permission to read it', () => {
    mortgage()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<AuditLogsPage />)
    expect(screen.getByText('You cannot read the audit log')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Audit entries' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    mortgage()
    resetSession()
    renderWithStore(<AuditLogsPage />)
    expect(screen.queryByRole('heading', { name: 'Audit Logs' })).not.toBeInTheDocument()
  })
})
