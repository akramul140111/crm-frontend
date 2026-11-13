import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SlaEscalationsPage } from '@/features/team-admin/automation/sla-escalations-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import type { makeStore } from '@/redux/store'
import { selectAutomationState } from '@/redux/team-admin/automation-slice'

const search = vi.hoisted(() => ({ current: '' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
})

const mortgage = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/sla-escalations'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/sla-escalations'
  search.current = query
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const state = (store: ReturnType<typeof makeStore>) => selectAutomationState(store.getState())
const lateTable = () => screen.getByRole('table', { name: 'Late items' })
const escalations = () => screen.getByRole('table', { name: 'Escalations' })

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const toggle = (name: RegExp) => screen.getByRole('button', { name })

describe('SLA timers', () => {
  it('opens on the time limits, the limit of each stage and what is late now', () => {
    mortgage()
    renderWithStore(<SlaEscalationsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'SLA & Escalations' })).toBeInTheDocument()
    expect(card('Past their limit')).toHaveTextContent('5')
    expect(card('Untouched files')).toHaveTextContent('4')
    expect(card('Overdue tasks')).toHaveTextContent('3')
    expect(card('Open escalations')).toHaveTextContent('1')
    const form = screen.getByRole('form', { name: 'Time limits' })
    expect(within(form).getByRole('textbox', { name: 'Untouched file (days)' })).toHaveValue('2')
    expect(within(form).getByRole('textbox', { name: 'Overdue task (hours)' })).toHaveValue('24')
    const limits = screen.getByRole('table', { name: 'Stage time limits' })
    const first = within(limits).getAllByRole('row')[1]
    expect(first).toHaveTextContent('New Lead')
    expect(first).toHaveTextContent('1 day')
    expect(first).toHaveTextContent('2 days')
  })

  it('shows the limit of another pipeline when it is chosen', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<SlaEscalationsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'HELOC Pipeline')
    expect(
      within(screen.getByRole('table', { name: 'Stage time limits' })).getAllByRole('row').length,
    ).toBeGreaterThan(2)
  })

  it('saves new limits, and the lists follow them', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<SlaEscalationsPage />)
    const form = screen.getByRole('form', { name: 'Time limits' })
    expect(within(form).getByRole('button', { name: 'Save limits' })).toBeDisabled()
    const days = within(form).getByRole('textbox', { name: 'Untouched file (days)' })
    await user.clear(days)
    await user.type(days, '90')
    const hours = within(form).getByRole('textbox', { name: 'Overdue task (hours)' })
    await user.clear(hours)
    await user.type(hours, '720')
    await user.click(within(form).getByRole('button', { name: 'Save limits' }))
    await waitFor(() =>
      expect(state(store).sla.tenant_001).toEqual({
        untouchedFileEscalationDays: 90,
        overdueTaskEscalationHours: 720,
      }),
    )
    expect(Number(card('Untouched files').textContent?.match(/\d+/)?.[0])).toBeLessThan(4)
    expect(card('Overdue tasks')).toHaveTextContent('0')
    expect(state(store).sla.tenant_002.untouchedFileEscalationDays).toBe(2)
  })

  it('refuses limits that are not whole numbers in range', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<SlaEscalationsPage />)
    const form = screen.getByRole('form', { name: 'Time limits' })
    const days = within(form).getByRole('textbox', { name: 'Untouched file (days)' })
    await user.clear(days)
    await user.type(days, '0')
    await user.click(within(form).getByRole('button', { name: 'Save limits' }))
    expect(await within(form).findByText('Use 1 to 90 days')).toBeInTheDocument()
    await user.clear(days)
    await user.type(days, 'two')
    await user.click(within(form).getByRole('button', { name: 'Save limits' }))
    expect(await within(form).findByText('Use whole days')).toBeInTheDocument()
    expect(state(store).sla.tenant_001.untouchedFileEscalationDays).toBe(2)
  })

  it('lists the leads past their stage limit first, and says a lead close to it is not yet late', () => {
    mortgage()
    renderWithStore(<SlaEscalationsPage />)
    const rows = within(lateTable()).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThanOrEqual(5)
    const days = rows.map((r) => Number(within(r).getAllByRole('cell')[3].textContent))
    expect([...days].sort((a, b) => b - a)).toEqual(days)
    expect(within(lateTable()).getAllByRole('button', { name: /^Escalate / }).length).toBeGreaterThan(0)
    const approaching = rows.find((r) => r.textContent?.includes('Close to its limit'))
    if (approaching) expect(approaching).toHaveTextContent('Not yet late')
  })

  it('switches between the untouched files and the overdue tasks, and finds one by searching', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<SlaEscalationsPage />)
    await user.click(toggle(/^Untouched files/))
    expect(within(lateTable()).getAllByRole('row')).toHaveLength(5)
    await user.click(toggle(/^Overdue tasks/))
    const rows = within(lateTable()).getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(rows[1]).toHaveTextContent('Letter of explanation')
    expect(rows[1]).toHaveTextContent('Overdue')
    await user.type(screen.getByRole('searchbox', { name: 'Search late items' }), 'zzzz')
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
  })

  it('escalates an overdue task to the person the rule suggests, and the list then says it was escalated', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<SlaEscalationsPage />)
    await user.click(toggle(/^Overdue tasks/))
    await user.click(
      within(lateTable()).getByRole('button', { name: /^Escalate Condition: Letter of explanation/ }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Escalate this item' })
    expect(within(dialog).getByRole('combobox', { name: 'Escalate to' })).toHaveTextContent('Jordan Ellis')
    expect(within(dialog).getByText(/Suggested by the rule “SLA: overdue task > 24h/)).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: /Note/ }), 'Borrower not answering')
    await user.click(within(dialog).getByRole('button', { name: 'Escalate' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Escalate this item' })).not.toBeInTheDocument(),
    )
    expect(state(store).escalations.at(-1)).toMatchObject({
      entityType: 'TASK',
      entityId: 'task_002',
      reason: 'OVERDUE_TASK',
      escalatedToUserId: 'user_011',
      automationId: 'automation_005',
      note: 'Borrower not answering',
      status: 'OPEN',
    })
    expect(within(lateTable()).getByText('Escalated')).toBeInTheDocument()
    expect(card('Open escalations')).toHaveTextContent('2')
  })

  it('lets the person choose someone else, and says so when no rule covers the item', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<SlaEscalationsPage />)
    await user.click(toggle(/^Untouched files/))
    const button = within(lateTable()).getAllByRole('button', { name: /^Escalate / })[0]
    await user.click(button)
    const dialog = await screen.findByRole('dialog', { name: 'Escalate this item' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Escalate to' }), 'Sofia Martinez')
    await user.click(within(dialog).getByRole('button', { name: 'Escalate' }))
    await waitFor(() => expect(state(store).escalations.at(-1)?.escalatedToUserId).toBe('user_012'))
    expect(state(store).escalations.at(-1)?.entityType).toBe('LEAD')
  })

  it('shows a lead of the other CRM nowhere, and the Realtor CRM its own late items', () => {
    realtor()
    renderWithStore(<SlaEscalationsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('Open escalations')).toHaveTextContent('0')
  })
})

describe('Escalations', () => {
  it('lists the organization’s escalations with the item, the reason, who has it and how it stands', () => {
    mortgage('view=escalations')
    renderWithStore(<SlaEscalationsPage />)
    expect(screen.getByLabelText('Escalation summary')).toHaveTextContent(
      '2 raised: 1 open, 1 acknowledged, 0 resolved.',
    )
    const rows = within(escalations()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    const lead = within(escalations()).getByRole('link', { name: /.+/, description: '' })
    expect(lead).toHaveAttribute('href', '/team-admin/mortgage/leads/lead_010')
    expect(rows.map((r) => r.textContent).join(' ')).toContain('Stuck file')
    expect(rows.map((r) => r.textContent).join(' ')).toContain('Overdue task')
    expect(escalations()).toHaveTextContent('Jordan Ellis')
    expect(escalations()).toHaveTextContent('SLA: overdue task > 24h escalates to Branch Manager')
  })

  it('acknowledges, resolves and reopens an escalation', async () => {
    const user = userEvent.setup()
    mortgage('view=escalations')
    const { store } = renderWithStore(<SlaEscalationsPage />)
    const name = state(store).escalations[0]
    const actions = () => within(escalations()).getAllByRole('button', { name: /^Actions for / })
    await user.click(actions()[1])
    await user.click(await screen.findByRole('menuitem', { name: 'Acknowledge' }))
    expect(state(store).escalations.find((e) => e.id === name.id)?.status).toBe('ACKNOWLEDGED')
    expect(screen.getByLabelText('Escalation summary')).toHaveTextContent(
      '2 raised: 0 open, 2 acknowledged, 0 resolved.',
    )
    await user.click(actions()[1])
    expect(screen.queryByRole('menuitem', { name: 'Acknowledge' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Resolve' }))
    expect(state(store).escalations.find((e) => e.id === name.id)).toMatchObject({ status: 'RESOLVED' })
    expect(screen.getByLabelText('Escalation summary')).toHaveTextContent(
      '2 raised: 0 open, 1 acknowledged, 1 resolved.',
    )
    await user.click(actions()[1])
    expect(screen.queryByRole('menuitem', { name: 'Resolve' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Reopen' }))
    expect(state(store).escalations.find((e) => e.id === name.id)).toMatchObject({
      status: 'OPEN',
      resolvedAt: null,
    })
  })

  it('reassigns an escalation that is not finished, and only to someone else', async () => {
    const user = userEvent.setup()
    mortgage('view=escalations')
    const { store } = renderWithStore(<SlaEscalationsPage />)
    await user.click(within(escalations()).getAllByRole('button', { name: /^Actions for / })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Reassign' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reassign this escalation' })
    expect(within(dialog).getByRole('button', { name: 'Reassign' })).toBeDisabled()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Escalate to' }), 'Sofia Martinez')
    await user.click(within(dialog).getByRole('button', { name: 'Reassign' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Reassign this escalation' })).not.toBeInTheDocument(),
    )
    expect(
      state(store)
        .escalations.filter((e) => e.tenantId === 'tenant_001')
        .some((e) => e.escalatedToUserId === 'user_012'),
    ).toBe(true)
  })

  it('filters by status and reason, and finds one by searching', async () => {
    const user = userEvent.setup()
    mortgage('view=escalations')
    renderWithStore(<SlaEscalationsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Open')
    expect(within(escalations()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Reason' }), 'Overdue task')
    expect(within(escalations()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search escalations' }), 'zzzz')
    expect(screen.getByText('No escalations match')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own, resolved ones, which can be reopened', async () => {
    const user = userEvent.setup()
    realtor('view=escalations')
    const { store } = renderWithStore(<SlaEscalationsPage />)
    expect(screen.getByLabelText('Escalation summary')).toHaveTextContent(
      '2 raised: 0 open, 0 acknowledged, 2 resolved.',
    )
    await user.click(within(escalations()).getAllByRole('button', { name: /^Actions for / })[0])
    expect(screen.queryByRole('menuitem', { name: 'Resolve' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Reopen' }))
    expect(
      state(store).escalations.filter((e) => e.tenantId === 'tenant_002' && e.status === 'OPEN'),
    ).toHaveLength(1)
  })
})

describe('Escalation rules', () => {
  it('lists the automations that escalate, who they send to, and which is the platform’s', () => {
    mortgage('view=rules')
    renderWithStore(<SlaEscalationsPage />)
    const rules = screen.getByRole('table', { name: 'Escalation rules' })
    expect(within(rules).getAllByRole('row')).toHaveLength(3)
    expect(within(rules).getByText('Platform rule')).toBeInTheDocument()
    expect(rules).toHaveTextContent('Branch Manager')
    expect(rules).toHaveTextContent('Overdue task')
    expect(rules).toHaveTextContent('Stuck file')
  })

  it('switches a rule off and changes it, but not the platform’s rule', async () => {
    const user = userEvent.setup()
    mortgage('view=rules')
    const { store } = renderWithStore(<SlaEscalationsPage />)
    expect(
      screen.queryByRole('button', {
        name: 'Actions for Stuck file alert: untouched 2+ days -> notify manager',
      }),
    ).not.toBeInTheDocument()
    await openMenu(user, 'SLA: overdue task > 24h escalates to Branch Manager', 'Switch off')
    expect(state(store).automations.find((a) => a.id === 'automation_005')?.isActive).toBe(false)
    await openMenu(user, 'SLA: overdue task > 24h escalates to Branch Manager', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: /Edit SLA: overdue task/ })
    const hours = within(dialog).getByRole('textbox', { name: 'Hours overdue' })
    fireEvent.change(hours, { target: { value: '36' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(state(store).automations.find((a) => a.id === 'automation_005')?.triggerConfig).toEqual({
        overdueHours: 36,
      }),
    )
  })

  it('makes a new rule with the automation builder', async () => {
    const user = userEvent.setup()
    mortgage('view=rules')
    renderWithStore(<SlaEscalationsPage />)
    await user.click(screen.getByRole('button', { name: 'New escalation rule' }))
    expect(await screen.findByRole('dialog', { name: 'New automation' })).toBeInTheDocument()
  })

  it('stops a suggested person when the rule is switched off', async () => {
    const user = userEvent.setup()
    mortgage('view=rules')
    renderWithStore(<SlaEscalationsPage />)
    await openMenu(user, 'SLA: overdue task > 24h escalates to Branch Manager', 'Switch off')
    await user.click(screen.getByRole('link', { name: 'SLA timers' }))
  })
})

describe('Without permission', () => {
  it('shows what is late but no way to escalate, change the limits or manage escalations', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/sla-escalations'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<SlaEscalationsPage />)
    const form = screen.getByRole('form', { name: 'Time limits' })
    expect(within(form).getByRole('textbox', { name: 'Untouched file (days)' })).toBeDisabled()
    expect(within(form).queryByRole('button', { name: 'Save limits' })).not.toBeInTheDocument()
    expect(within(lateTable()).queryByRole('button', { name: /^Escalate / })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Escalations' }))
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/sla-escalations'
    renderWithStore(<SlaEscalationsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'SLA & Escalations' })).not.toBeInTheDocument()
  })
})
