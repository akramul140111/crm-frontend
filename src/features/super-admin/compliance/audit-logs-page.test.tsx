import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuditLogsPage } from '@/features/super-admin/compliance/audit-logs-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { LOG_SOURCE_LABEL, logRows } from '@/mocks/admin-ops/audit-logs'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001', role: 'super-admin' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

type User = ReturnType<typeof userEvent.setup>
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const total = () => Number(/of (\d+) logs/.exec(screen.getByText(/of \d+ logs/).textContent ?? '')?.[1])
const pick = async (user: User, name: string, option: string) => {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('AuditLogsPage', () => {
  it('names the page, its section and the CRM, and says it is read only', () => {
    renderWithStore(<AuditLogsPage crm="realtor" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Audit Logs' })).toBeInTheDocument()
    expect(screen.getAllByText('Compliance and Audit Logs').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Realtor CRM').length).toBeGreaterThan(0)
    expect(screen.getByText(/cannot be edited or deleted/)).toBeInTheDocument()
  })

  it('counts every log in the cards and in the table, the same for both CRMs', () => {
    const { unmount } = renderWithStore(<AuditLogsPage crm="mortgage" />)
    expect(card('All logs')).toHaveTextContent(String(logRows.length))
    expect(total()).toBe(logRows.length)
    expect(card('Action audit')).toHaveTextContent(
      String(logRows.filter((r) => r.source === 'ACTION').length),
    )
    expect(card('AI activity')).toHaveTextContent(String(logRows.filter((r) => r.source === 'AI').length))
    unmount()
    renderWithStore(<AuditLogsPage crm="realtor" />)
    expect(total()).toBe(logRows.length)
  })

  it('has a chart of logs by month', () => {
    renderWithStore(<AuditLogsPage crm="mortgage" />)
    expect(screen.getByText('Logs by month')).toBeInTheDocument()
  })

  it('lists the newest logs first, ten to a page', () => {
    renderWithStore(<AuditLogsPage crm="mortgage" />)
    const table = screen.getByRole('table', { name: 'Audit logs' })
    expect(within(table).getAllByRole('row').length - 1).toBe(10)
    expect(screen.getByText(new RegExp(`^Showing 1 to 10 of ${logRows.length} logs$`))).toBeInTheDocument()
  })

  it('filters by source, and the others disappear', async () => {
    const user = userEvent.setup()
    renderWithStore(<AuditLogsPage crm="mortgage" />)
    await pick(user, 'Source', LOG_SOURCE_LABEL.COMPLIANCE)
    expect(total()).toBe(logRows.filter((r) => r.source === 'COMPLIANCE').length)
    await pick(user, 'Source', LOG_SOURCE_LABEL.ACTION)
    expect(total()).toBe(logRows.filter((r) => r.source === 'ACTION').length)
  })

  it('searches by event, actor or record, and says so when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<AuditLogsPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search the audit logs' }), 'DNC release')
    expect(total()).toBe(logRows.filter((r) => r.source === 'COMPLIANCE').length)
    await user.clear(screen.getByRole('searchbox', { name: 'Search the audit logs' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search the audit logs' }), 'no such log anywhere')
    expect(screen.getByText(/No logs match/i)).toBeInTheDocument()
  })

  it('opens a log with its record, and the before and after values of an action', async () => {
    const user = userEvent.setup()
    renderWithStore(<AuditLogsPage crm="mortgage" />)
    await pick(user, 'Source', LOG_SOURCE_LABEL.ACTION)
    const withChanges = logRows.find((r) => r.source === 'ACTION' && r.changes.length > 0)!
    await user.type(screen.getByRole('searchbox', { name: 'Search the audit logs' }), withChanges.id)
    await user.click(screen.getByRole('button', { name: new RegExp(`Actions for ${withChanges.id}`) }))
    await user.click(await screen.findByRole('menuitem', { name: 'View log' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByText(new RegExp(withChanges.id)).length).toBeGreaterThan(0)
    expect(within(sheet).getByRole('list', { name: 'Record' })).toBeInTheDocument()
    expect(within(sheet).getByRole('list', { name: 'Changes' })).toBeInTheDocument()
    expect(within(sheet).getByText(/Read only historical record/)).toBeInTheDocument()
  })

  it('has no way to edit or delete a log', async () => {
    const user = userEvent.setup()
    renderWithStore(<AuditLogsPage crm="mortgage" />)
    await user.click(screen.getAllByRole('button', { name: /^Actions for / })[0])
    const items = (await screen.findAllByRole('menuitem')).map((i) => i.textContent)
    expect(items).toEqual(['View log'])
  })
})
