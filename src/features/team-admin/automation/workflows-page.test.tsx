import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkflowsPage } from '@/features/team-admin/automation/workflows-page'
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
  pathHolder.current = '/team-admin/mortgage/workflows'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/workflows'
  search.current = query
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: 'Automations' })
const state = (store: ReturnType<typeof makeStore>) => selectAutomationState(store.getState())
const own = (store: ReturnType<typeof makeStore>, tenantId = 'tenant_001') =>
  state(store).automations.filter((a) => a.tenantId === tenantId)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const WELCOME = 'Welcome new leads'

describe('Workflows', () => {
  it('lists the organization’s automations and the platform’s rule, with the numbers of the run log', () => {
    mortgage()
    renderWithStore(<WorkflowsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Workflows' })).toBeInTheDocument()
    expect(card('Automations')).toHaveTextContent('6')
    expect(card('Switched on')).toHaveTextContent('6')
    expect(card('Runs')).toHaveTextContent('9')
    expect(card('Run success')).toHaveTextContent('78%')
    const rows = within(table()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(6)
    expect(within(table()).getByText('Platform rule')).toBeInTheDocument()
    expect(within(table()).queryByText('Contingency deadline alert 3 days before')).not.toBeInTheDocument()
  })

  it('shows what starts each automation and how its runs went', () => {
    mortgage()
    renderWithStore(<WorkflowsPage />)
    const row = within(table())
      .getByText('Condition created -> task with owner & due date')
      .closest('tr') as HTMLElement
    expect(within(row).getByText('A loan condition is created')).toBeInTheDocument()
    expect(within(row).getByText('50% of 2')).toBeInTheDocument()
    expect(within(row).getByText('v3')).toBeInTheDocument()
    const never = within(table())
      .getByText(/Stuck file alert/)
      .closest('tr') as HTMLElement
    expect(within(never).getByText('Never run')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own automations', () => {
    realtor()
    renderWithStore(<WorkflowsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(table()).getByText('Contingency deadline alert 3 days before')).toBeInTheDocument()
    expect(within(table()).queryByText(/Processing stage/)).not.toBeInTheDocument()
  })

  it('finds an automation by searching or filtering, and says when nothing matches', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<WorkflowsPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search automations' }), 'speed')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.clear(screen.getByRole('searchbox', { name: 'Search automations' }))
    await pick(user, screen.getByRole('combobox', { name: 'Owner' }), 'Platform rule')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    expect(within(table()).getByText(/Stuck file alert/)).toBeInTheDocument()
    await pick(user, screen.getByRole('combobox', { name: 'Owner' }), 'Yours')
    await pick(user, screen.getByRole('combobox', { name: 'Trigger' }), 'A task is overdue')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'Search automations' }), 'zzzz')
    expect(screen.getByText('No automations match')).toBeInTheDocument()
  })

  it('opens an automation with its steps in order, its runs and its facts', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<WorkflowsPage />)
    await user.click(within(table()).getByText('Processing stage: doc tasks + borrower SMS + realtor update'))
    const panel = await screen.findByRole('dialog', {
      name: 'Processing stage: doc tasks + borrower SMS + realtor update',
    })
    const steps = within(panel).getByRole('list', { name: 'Steps' })
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '1Create a task: Document collection',
      '2Send a text message: Borrower milestone',
      '3Update the realtor partner',
    ])
    expect(within(panel).getByText('AI messages need approval')).toBeInTheDocument()
    expect(within(panel).getByText('Purchase Pipeline › Processing')).toBeInTheDocument()
    expect(within(panel).getByRole('table', { name: 'Recent runs' })).toBeInTheDocument()
    expect(within(panel).getByText(/2: 2 succeeded, 0 partly, 0 failed, 0 skipped/)).toBeInTheDocument()
  })

  it('opens the platform’s rule as read only', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<WorkflowsPage />)
    await user.click(within(table()).getByText(/Stuck file alert/))
    const panel = await screen.findByRole('dialog', { name: /Stuck file alert/ })
    expect(within(panel).getByText('Platform rule: read only')).toBeInTheDocument()
    expect(within(panel).getByText('This automation has not run yet.')).toBeInTheDocument()
  })
})

describe('The builder', () => {
  it('makes an automation, checking the name, the setting of the trigger and each step first', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await user.click(screen.getByRole('button', { name: 'New automation' }))
    const dialog = await screen.findByRole('dialog', { name: 'New automation' })
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    expect(await within(dialog).findByText('Name the automation')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose the task type')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('textbox', { name: 'Automation name' }), WELCOME)
    await pick(user, within(dialog).getByRole('combobox', { name: 'This happens' }), 'A file is untouched')
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    expect(await within(dialog).findByText('Enter the days')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Days without activity' }), '4')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action 1' }), 'Send an email')
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    expect(await within(dialog).findByText('Use a template key such as WELCOME')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Template key of action 1' }), 'WELCOME')
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New automation' })).not.toBeInTheDocument(),
    )

    expect(own(store).at(-1)).toMatchObject({
      name: WELCOME,
      triggerType: 'NO_ACTIVITY',
      triggerConfig: { idleDays: 4 },
      actions: [{ type: 'SEND_EMAIL', templateKey: 'WELCOME' }],
      requiresHitlForAiContent: true,
      isActive: true,
      version: 1,
    })
    expect(card('Automations')).toHaveTextContent('7')
    expect(within(table()).getByText('A file is untouched for 4 days')).toBeInTheDocument()
  })

  it('adds, reorders and removes steps, and shows the settings of each kind of step', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await user.click(screen.getByRole('button', { name: 'New automation' }))
    const dialog = await screen.findByRole('dialog', { name: 'New automation' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Automation name' }), 'Docs in')
    await pick(user, within(dialog).getByRole('combobox', { name: 'This happens' }), 'A document is uploaded')
    await pick(
      user,
      within(dialog).getByRole('combobox', { name: 'Action 1' }),
      'Classify the document with AI',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Add action' }))
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action 2' }), 'Notify someone')
    expect(within(dialog).getByRole('combobox', { name: 'Who is told by action 2' })).toHaveTextContent(
      'The manager',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Add action' }))
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action 3' }), 'Escalate')
    expect(within(dialog).getByRole('combobox', { name: 'Escalate to of action 3' })).toHaveTextContent(
      'The manager',
    )
    expect(within(dialog).getByRole('button', { name: 'Move action 1 up' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Move action 3 down' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Move action 3 up' }))
    await user.click(within(dialog).getByRole('button', { name: 'Remove action 1' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New automation' })).not.toBeInTheDocument(),
    )
    expect(own(store).at(-1)?.actions).toEqual([
      { type: 'ESCALATE' },
      { type: 'NOTIFY_USER', target: 'MANAGER' },
    ])
    // Nothing the AI would write is sent, so the approval switch was not offered.
    expect(own(store).at(-1)?.requiresHitlForAiContent).toBe(true)
  })

  it('keeps one step at least, and no more than six', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<WorkflowsPage />)
    await user.click(screen.getByRole('button', { name: 'New automation' }))
    const dialog = await screen.findByRole('dialog', { name: 'New automation' })
    expect(within(dialog).getByRole('button', { name: 'Remove action 1' })).toBeDisabled()
    for (let i = 0; i < 5; i += 1)
      await user.click(within(dialog).getByRole('button', { name: 'Add action' }))
    expect(within(dialog).getByRole('button', { name: 'Add action' })).toBeDisabled()
    expect(within(dialog).getByText('The most actions is 6.')).toBeInTheDocument()
  })

  it('ties a stage change to a pipeline and a stage, and only offers the stages of that pipeline', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await user.click(screen.getByRole('button', { name: 'New automation' }))
    const dialog = await screen.findByRole('dialog', { name: 'New automation' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Automation name' }), 'Into underwriting')
    await pick(user, within(dialog).getByRole('combobox', { name: 'This happens' }), 'A lead enters a stage')
    expect(within(dialog).getByRole('combobox', { name: 'Stage' })).toBeDisabled()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Pipeline' }), 'Refinance Pipeline')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Stage' }), 'Processing')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action 1' }), 'List the conditions')
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New automation' })).not.toBeInTheDocument(),
    )
    const made = own(store).at(-1)
    expect(made).toMatchObject({ triggerType: 'STAGE_CHANGE', pipelineId: 'pipeline_006' })
    expect(made?.stageId).toMatch(/^stage_/)
  })

  it('asks for the approval of AI messages when a step sends one, and warns when it is switched off', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await user.click(screen.getByRole('button', { name: 'New automation' }))
    const dialog = await screen.findByRole('dialog', { name: 'New automation' })
    expect(
      within(dialog).queryByRole('switch', { name: 'Hold AI-written messages for approval' }),
    ).not.toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action 1' }), 'Send a text message')
    const hitl = within(dialog).getByRole('switch', { name: 'Hold AI-written messages for approval' })
    expect(hitl).toBeChecked()
    await user.click(hitl)
    expect(within(dialog).getByText('AI messages will go out without approval')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Automation name' }), 'Text first')
    await user.type(within(dialog).getByRole('textbox', { name: 'Template key of action 1' }), 'FIRST_TEXT')
    await user.click(within(dialog).getByRole('switch', { name: 'Switched on' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    await waitFor(() => expect(own(store).at(-1)?.name).toBe('Text first'))
    expect(own(store).at(-1)).toMatchObject({ requiresHitlForAiContent: false, isActive: false })
  })

  it('does not let two automations of the organization share a name', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await user.click(screen.getByRole('button', { name: 'New automation' }))
    const dialog = await screen.findByRole('dialog', { name: 'New automation' })
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Automation name' }),
      ' clear to close: notify borrower and partner ',
    )
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action 1' }), 'Update the checklist')
    await user.click(within(dialog).getByRole('button', { name: 'Add automation' }))
    expect(
      await within(dialog).findByText('You already have an automation with this name'),
    ).toBeInTheDocument()
    expect(own(store)).toHaveLength(5)
  })

  it('changes an automation, starting a new version', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await openMenu(user, 'SLA: overdue task > 24h escalates to Branch Manager', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: /Edit SLA: overdue task/ })
    const hours = within(dialog).getByRole('textbox', { name: 'Hours overdue' })
    expect(hours).toHaveValue('24')
    await user.clear(hours)
    await user.type(hours, '48')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Edit SLA/ })).not.toBeInTheDocument())
    expect(state(store).automations.find((a) => a.id === 'automation_005')).toMatchObject({
      version: 3,
      triggerConfig: { overdueHours: 48 },
    })
    expect(within(table()).getByText('A task is overdue for 48 hours')).toBeInTheDocument()
  })
})

describe('Managing automations', () => {
  it('switches one off and on', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await openMenu(user, 'Condition created -> task with owner & due date', 'Switch off')
    expect(state(store).automations.find((a) => a.id === 'automation_006')?.isActive).toBe(false)
    expect(card('Switched on')).toHaveTextContent('5')
    await openMenu(user, 'Condition created -> task with owner & due date', 'Switch on')
    expect(state(store).automations.find((a) => a.id === 'automation_006')?.isActive).toBe(true)
  })

  it('copies an automation, and the platform’s rule, as the organization’s own and switched off', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await openMenu(user, 'Stuck file alert: untouched 2+ days -> notify manager', 'Make a copy to change')
    await waitFor(() => expect(own(store)).toHaveLength(6))
    expect(own(store).at(-1)).toMatchObject({
      name: 'Stuck file alert: untouched 2+ days -> notify manager (copy)',
      isActive: false,
    })
    await openMenu(user, 'Condition created -> task with owner & due date', 'Duplicate')
    expect(own(store)).toHaveLength(7)
  })

  it('offers only Open and a copy on the platform’s rule', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<WorkflowsPage />)
    await user.click(
      screen.getByRole('button', {
        name: 'Actions for Stuck file alert: untouched 2+ days -> notify manager',
      }),
    )
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Make a copy to change' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Switch off' })).not.toBeInTheDocument()
  })

  it('deletes an automation after confirming', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<WorkflowsPage />)
    await openMenu(user, 'Speed-to-lead: call-now task within 5 minutes', 'Delete')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this automation?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete automation' }))
    await waitFor(() => expect(own(store)).toHaveLength(4))
    expect(
      within(table()).queryByText('Speed-to-lead: call-now task within 5 minutes'),
    ).not.toBeInTheDocument()
  })
})

describe('Run log', () => {
  it('lists every run of the organization, newest first, with how it went', () => {
    mortgage('view=runs')
    renderWithStore(<WorkflowsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Run log' })).toBeInTheDocument()
    const log = screen.getByRole('table', { name: 'Automation runs' })
    const rows = within(log).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(9)
    expect(rows[0]).toHaveTextContent('Speed-to-lead')
    const failed = within(log).getByText('Failed').closest('tr') as HTMLElement
    expect(failed).toHaveTextContent('The email provider timed out')
    expect(within(failed).getByText('1 of 2')).toBeInTheDocument()
    expect(within(log).getByRole('link', { name: 'Lead lead_001' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001',
    )
  })

  it('filters runs by result and by automation', async () => {
    const user = userEvent.setup()
    mortgage('view=runs')
    renderWithStore(<WorkflowsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Result' }), 'Partly done')
    const log = () => screen.getByRole('table', { name: 'Automation runs' })
    expect(within(log()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(
      user,
      screen.getByRole('combobox', { name: 'Automation' }),
      'Condition created -> task with owner & due date',
    )
    expect(within(log()).getAllByRole('row')).toHaveLength(3)
    await user.type(screen.getByRole('searchbox', { name: 'Search runs' }), 'zzzz')
    expect(screen.getByText('No runs match')).toBeInTheDocument()
  })

  it('shows the Realtor CRM only its own runs, and a skipped one with its reason', () => {
    realtor('view=runs')
    renderWithStore(<WorkflowsPage />)
    const log = screen.getByRole('table', { name: 'Automation runs' })
    expect(within(log).getByText('Skipped').closest('tr')).toHaveTextContent('Outside the calling window')
    expect(within(log).queryByText(/Processing stage/)).not.toBeInTheDocument()
  })
})

describe('Without permission', () => {
  it('shows the automations but no way to make or change them', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/workflows'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<WorkflowsPage />)
    expect(screen.queryByRole('button', { name: 'New automation' })).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Actions for Condition created -> task with owner & due date' }),
    )
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Duplicate' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/workflows'
    renderWithStore(<WorkflowsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Workflows' })).not.toBeInTheDocument()
  })
})
