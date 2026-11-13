import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { TasksPage } from '@/features/team-admin/tasks/tasks-page'
import { selectTasksState } from '@/redux/team-admin/tasks-slice'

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
  pathHolder.current = '/team-admin/mortgage/tasks'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/tasks'
  search.current = query
  signIn('user_020')
}
const readOnly = () => signIn('user_010', { roleId: 'role_without_any_permission' })
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const crumbs = () => document.querySelector('[data-slot="page-header"]') as HTMLElement
const tab = (name: RegExp | string) => screen.getByRole('tab', { name, hidden: true })
const taskDialog = (name: string) => screen.findByRole('dialog', { name })
const state = (store: ReturnType<typeof renderWithStore>['store']) => selectTasksState(store.getState())

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Tasks', () => {
  it('opens on the signed-in person’s own tasks, with the numbers of the whole organization', () => {
    mortgage()
    renderWithStore(<TasksPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    expect(within(crumbs()).getByText('Tasks & Collaboration')).toBeInTheDocument()
    expect(card('Open tasks')).toHaveTextContent('32')
    expect(card('Completion rate')).toHaveTextContent('37%')
    const table = screen.getByRole('table', { name: 'Tasks' })
    expect(within(table).getByText('Approve attendance correction - Grace Kim (10/14)')).toBeInTheDocument()
    expect(within(table).getByText('Re-send invite or reallocate seat (Olivia Grant)')).toBeInTheDocument()
    expect(within(table).queryByText(/Condition: Verbal verification/)).not.toBeInTheDocument()
  })

  it('counts every view on its tab and keeps scheduled and snoozed tasks out of the working views', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    expect(tab(/^My tasks/)).toHaveTextContent('2')
    expect(tab(/^Scheduled/)).toHaveTextContent('3')
    expect(tab(/^Snoozed/)).toHaveTextContent('1')
    expect(tab(/^All/)).toHaveTextContent('52')
    await user.click(tab(/^Team tasks/))
    const table = screen.getByRole('table', { name: 'Tasks' })
    expect(within(table).queryByText('Call Patricia Gomez re: refinance timing')).not.toBeInTheDocument()
    expect(within(table).queryByText('Weekly pipeline review (2026-10-26)')).not.toBeInTheDocument()
    await user.click(tab(/^Snoozed/))
    expect(screen.getByText('Call Patricia Gomez re: refinance timing')).toBeInTheDocument()
    await user.click(tab(/^Scheduled/))
    expect(screen.getByText('Weekly pipeline review (2026-10-26)')).toBeInTheDocument()
  })

  it('shows an overdue task as overdue even though its stored status is old', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await user.click(tab(/^Overdue/))
    const row = screen.getByText(/Letter of explanation and source/).closest('tr') as HTMLElement
    expect(within(row).getByText('Overdue')).toBeInTheDocument()
    expect(Number(card('Overdue').textContent?.match(/\d+/)?.[0])).toBeGreaterThan(0)
  })

  it('shows the Realtor CRM its own organization’s tasks', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<TasksPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    await user.click(tab(/^All/))
    expect(screen.queryByText(/Condition: Verbal verification/)).not.toBeInTheDocument()
    expect(screen.queryByText('Approve attendance correction - Grace Kim (10/14)')).not.toBeInTheDocument()
  })

  it('finds a task by searching, filters by priority, and says when nothing matches', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await user.click(tab(/^Team tasks/))
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'final verbal')
    const table = screen.getByRole('table', { name: 'Tasks' })
    expect(within(table).getByText('Condition: Final verbal VOE day of funding')).toBeInTheDocument()
    expect(within(table).queryByText(/Updated pay stub/)).not.toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: 'Search tasks' }))
    await pick(user, screen.getByRole('combobox', { name: 'Priority' }), 'Low')
    expect(within(table).getByText('Re-send invite or reallocate seat (Olivia Grant)')).toBeInTheDocument()
    expect(within(table).queryByText(/Final verbal VOE/)).not.toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'zzzz')
    expect(screen.getByText('No tasks match')).toBeInTheDocument()
  })

  it('shows the tasks in groups and on a calendar', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await user.click(tab(/^Team tasks/))
    await user.click(screen.getByRole('button', { name: 'Grouped' }))
    const groups = screen.getByLabelText('Tasks in groups')
    expect(within(groups).getByRole('button', { name: /^Pending/ })).toBeInTheDocument()
    await pick(user, screen.getByRole('combobox', { name: 'Group by' }), 'Priority')
    expect(
      within(screen.getByLabelText('Tasks in groups')).getByRole('button', { name: /^Urgent/ }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Calendar' }))
    expect(screen.getByLabelText('Task calendar')).toBeInTheDocument()
    const before = screen.getByRole('heading', { name: /\d{4}/ }).textContent
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('heading', { name: /\d{4}/ }).textContent).not.toBe(before)
  })
})

describe('Working a task', () => {
  it('opens a task in a dialog, not a side sheet, with its details, comments, assignments and history', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    expect(panel).toHaveAttribute('data-slot', 'dialog-content')
    expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const again = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    expect(within(again).getByText('Assigned to')).toBeInTheDocument()
    expect(within(again).getByRole('table', { name: 'Assignment history' })).toBeInTheDocument()
    expect(within(again).getByRole('list', { name: 'Task history' })).toBeInTheDocument()
    expect(within(again).getByRole('group', { name: 'Task actions' })).toBeInTheDocument()
  })

  it('completes a task with a note, which becomes a completion comment and updates the numbers', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    await user.click(within(panel).getByRole('button', { name: 'Complete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete this task' })
    await user.type(within(dialog).getByRole('textbox', { name: /Completion note/ }), 'Approved in payroll')
    await user.click(within(dialog).getByRole('button', { name: 'Complete task' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Complete this task' })).not.toBeInTheDocument(),
    )
    const done = state(store).tasks.find((t) => t.id === 'task_053')
    expect(done).toMatchObject({
      status: 'COMPLETED',
      completionNote: 'Approved in payroll',
      completedByUserId: 'user_010',
    })
    expect(card('Open tasks')).toHaveTextContent('31')
    expect(within(panel).getAllByText('Completion note')).toHaveLength(2)
    expect(within(panel).getByRole('button', { name: 'Reopen' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Complete' })).not.toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Reopen' }))
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.status).toBe('PENDING')
  })

  it('starts a task, marks it waiting, and escalates it once', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    await user.click(within(panel).getByRole('button', { name: 'Start' }))
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.status).toBe('IN_PROGRESS')
    expect(within(panel).queryByRole('button', { name: 'Start' })).not.toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Mark waiting' }))
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.status).toBe('WAITING')
    await user.click(within(panel).getByRole('button', { name: 'Escalate' }))
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.status).toBe('ESCALATED')
    expect(within(panel).queryByRole('button', { name: 'Escalate' })).not.toBeInTheDocument()
  })

  it('snoozes a task until tomorrow, which takes it out of My tasks, and brings it back', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    await user.click(within(panel).getByRole('button', { name: 'Snooze' }))
    const dialog = await screen.findByRole('dialog', { name: 'Snooze this task' })
    expect(within(dialog).getByText(/It will come back/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Snooze' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Snooze this task' })).not.toBeInTheDocument(),
    )
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.snoozedUntil).not.toBeNull()
    expect(tab(/^My tasks/)).toHaveTextContent('1')
    await user.click(within(panel).getByRole('button', { name: 'Bring back now' }))
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.snoozedUntil).toBeNull()
    expect(tab(/^My tasks/)).toHaveTextContent('2')
  })

  it('does not let a snooze be saved without a time in the future', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    await user.click(within(panel).getByRole('button', { name: 'Snooze' }))
    const dialog = await screen.findByRole('dialog', { name: 'Snooze this task' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Snooze until' }), 'Pick a date and time')
    expect(within(dialog).getByText('Choose a time in the future.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Snooze' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Date and time (UTC)'), {
      target: { value: '2020-01-01T10:00' },
    })
    expect(within(dialog).getByRole('button', { name: 'Snooze' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Date and time (UTC)'), {
      target: { value: '2099-01-01T10:00' },
    })
    expect(within(dialog).getByRole('button', { name: 'Snooze' })).toBeEnabled()
  })

  it('reassigns a task to a colleague from the row menu, keeping the change in its assignment history', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByRole('button', { name: 'Actions for Approve attendance correction - Grace Kim (10/14)' }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Reassign' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reassign this task' })
    expect(within(dialog).getByRole('button', { name: 'Reassign' })).toBeDisabled()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Assign to' }), 'Unassigned (the team)')
    await user.click(within(dialog).getByRole('button', { name: 'Reassign' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Reassign this task' })).not.toBeInTheDocument(),
    )
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.assignedUserId).toBeNull()
    expect(state(store).assignments.at(-1)).toMatchObject({
      taskId: 'task_053',
      assignmentType: 'REASSIGN',
      toUserId: null,
    })
    expect(tab(/^My tasks/)).toHaveTextContent('1')
  })

  it('cancels a task after confirming, and reopens it', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Re-send invite or reallocate seat (Olivia Grant)', { selector: 'span' }),
    )
    const panel = await taskDialog('Re-send invite or reallocate seat (Olivia Grant)')
    await user.click(within(panel).getByRole('button', { name: 'Cancel task' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Cancel this task?' })
    await user.click(within(confirm).getByRole('button', { name: 'Cancel task' }))
    await waitFor(() => expect(state(store).tasks.find((t) => t.id === 'task_054')?.status).toBe('CANCELLED'))
    // Made by a person and cancelled: it can now be deleted too.
    expect(await within(panel).findByRole('button', { name: 'Delete' })).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Reopen' }))
    expect(state(store).tasks.find((t) => t.id === 'task_054')?.status).toBe('PENDING')
  })

  it('adds a comment, as an internal note when asked, and records an attached file by name', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    const add = within(panel).getByRole('button', { name: 'Add comment' })
    expect(add).toBeDisabled()
    await user.type(within(panel).getByRole('textbox', { name: 'Add a comment' }), 'Checked with payroll')
    await user.click(within(panel).getByRole('checkbox', { name: 'Internal note' }))
    await user.click(add)
    const list = within(panel).getByRole('list', { name: 'Comments' })
    expect(within(list).getByText('Checked with payroll')).toBeInTheDocument()
    expect(within(list).getByText('Internal note')).toBeInTheDocument()
    expect(state(store).comments.at(-1)).toMatchObject({ isInternalNote: true })

    const file = new File(['x'], 'timesheet.pdf', { type: 'application/pdf' })
    await user.upload(within(panel).getByLabelText('Attach a file'), file)
    expect(
      within(within(panel).getByRole('list', { name: 'Attachments' })).getByText('timesheet.pdf'),
    ).toBeInTheDocument()
  })
})

describe('Making and changing tasks', () => {
  it('makes a task, checking the title and the time first, and shows it in My tasks', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(screen.getByRole('button', { name: 'New task' }))
    const dialog = await screen.findByRole('dialog', { name: 'New task' })
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }))
    expect(await within(dialog).findAllByRole('alert')).not.toHaveLength(0)
    expect(state(store).tasks).toHaveLength(115)

    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Send closing disclosure')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Task type' }), 'Admin task')
    await user.clear(within(dialog).getByRole('textbox', { name: /Due time/ }))
    await user.type(within(dialog).getByRole('textbox', { name: /Due time/ }), '25:99')
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }))
    expect(state(store).tasks).toHaveLength(115)

    await user.clear(within(dialog).getByRole('textbox', { name: /Due time/ }))
    await user.type(within(dialog).getByRole('textbox', { name: /Due time/ }), '17:00')
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New task' })).not.toBeInTheDocument())
    expect(state(store).tasks.at(-1)).toMatchObject({
      title: 'Send closing disclosure',
      assignedUserId: 'user_010',
      createdBy: 'USER',
      status: 'NEW',
    })
    expect(tab(/^My tasks/)).toHaveTextContent('3')
    expect(screen.getByText('Send closing disclosure')).toBeInTheDocument()
  })

  it('makes a repeating task, which also makes the weekly schedule', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(screen.getByRole('button', { name: 'New task' }))
    const dialog = await screen.findByRole('dialog', { name: 'New task' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Weekly lender call')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Task type' }), 'Admin task')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Repeat' }), 'Every week')
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }))
    await waitFor(() => expect(state(store).schedules).toHaveLength(6))
    expect(state(store).schedules.at(-1)).toMatchObject({
      title: 'Weekly lender call',
      assignedUserId: 'user_010',
    })
    expect(state(store).schedules.at(-1)?.recurrenceRule).toMatch(/^FREQ=WEEKLY;BYDAY=/)
  })

  it('will not repeat a task that is left to the team', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(screen.getByRole('button', { name: 'New task' }))
    const dialog = await screen.findByRole('dialog', { name: 'New task' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Monthly report')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Task type' }), 'Admin task')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Assigned to' }), 'Unassigned (the team)')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Repeat' }), 'Every month')
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }))
    expect(await within(dialog).findByText('Choose who the repeating task goes to')).toBeInTheDocument()
    expect(state(store).tasks).toHaveLength(115)
  })

  it('edits an open task and keeps the change in its history', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<TasksPage />)
    await user.click(
      screen.getByRole('button', { name: 'Actions for Approve attendance correction - Grace Kim (10/14)' }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit task' })
    const title = within(dialog).getByRole('textbox', { name: 'Title' })
    expect(title).toHaveValue('Approve attendance correction - Grace Kim (10/14)')
    expect(within(dialog).queryByRole('combobox', { name: 'Repeat' })).not.toBeInTheDocument()
    await user.clear(title)
    await user.type(title, 'Approve Grace’s correction')
    await user.click(within(dialog).getByRole('button', { name: 'Save task' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument())
    expect(state(store).tasks.find((t) => t.id === 'task_053')?.title).toBe('Approve Grace’s correction')
    expect(
      state(store)
        .history.filter((h) => h.taskId === 'task_053')
        .at(-1)?.event,
    ).toBe('EDITED')
  })

  it('does not offer Complete, Edit or Reassign for a finished task', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await user.click(tab(/^Completed/))
    // Any finished task will do; the first one on the page.
    await user.click(screen.getAllByRole('button', { name: /^Actions for / })[0])
    expect(await screen.findByRole('menuitem', { name: 'Open task' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Complete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Reassign' })).not.toBeInTheDocument()
  })
})

describe('Recurring tasks and set-up', () => {
  it('lists the recurring schedules and the scheduled tasks they made', () => {
    mortgage('view=recurring')
    renderWithStore(<TasksPage />)
    expect(screen.getByRole('table', { name: 'Recurring schedules' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Recurring schedules' })).getByText('Weekly pipeline review'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Scheduled tasks' })).getByText(
        'Weekly pipeline review (2026-10-26)',
      ),
    ).toBeInTheDocument()
  })

  it('makes a schedule, switches it off, and deletes it after confirming', async () => {
    const user = userEvent.setup()
    mortgage('view=recurring')
    const { store } = renderWithStore(<TasksPage />)
    await user.click(screen.getByRole('button', { name: 'New recurring task' }))
    const dialog = await screen.findByRole('dialog', { name: 'New recurring task' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Friday wrap-up')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Task type' }), 'Admin task')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Goes to' }), 'Emily Carter')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Goes to' }), 'Emily Carter')
    await user.click(within(dialog).getByRole('button', { name: 'Create schedule' }))
    await waitFor(() => expect(state(store).schedules.at(-1)?.title).toBe('Friday wrap-up'))

    await user.click(screen.getByRole('button', { name: 'Actions for Friday wrap-up' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Switch off' }))
    expect(state(store).schedules.at(-1)?.isActive).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Actions for Friday wrap-up' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this schedule?' })
    await user.click(within(confirm).getByRole('button', { name: /Delete/ }))
    await waitFor(() => expect(state(store).schedules.some((s) => s.title === 'Friday wrap-up')).toBe(false))
  })

  it('renames a status for the organization and adds a task type', async () => {
    const user = userEvent.setup()
    mortgage('view=setup')
    const { store } = renderWithStore(<TasksPage />)
    const names = screen.getByRole('form', { name: 'Status names' })
    const waiting = within(names).getByRole('textbox', { name: 'Waiting' })
    await user.type(waiting, 'On hold')
    await user.click(within(names).getByRole('button', { name: /Save/ }))
    expect(state(store).statusLabels.tenant_001).toEqual({ WAITING: 'On hold' })

    const form = screen.getByRole('form', { name: 'New task type' })
    const add = within(form).getByRole('button', { name: /Add/ })
    expect(add).toBeDisabled()
    await user.type(within(form).getByRole('textbox', { name: 'New task type' }), 'Client visit')
    await user.click(add)
    expect(
      within(screen.getByRole('list', { name: 'Task types' })).getByText('Client visit'),
    ).toBeInTheDocument()
    await user.type(within(form).getByRole('textbox', { name: 'New task type' }), 'client visit')
    expect(within(form).getByRole('button', { name: /Add/ })).toBeDisabled()
  })

  it('uses the organization’s own name for a status', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<TasksPage />)
    await user.click(tab(/^All/))
    // tenant_002 calls WAITING "Waiting on Client"; open the Status filter to see it offered.
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    expect(await screen.findByRole('option', { name: 'Waiting on Client' })).toBeInTheDocument()
  })
})

describe('Without permission', () => {
  it('shows the tasks but offers no way to make or change them', async () => {
    const user = userEvent.setup()
    readOnly()
    renderWithStore(<TasksPage />)
    expect(screen.queryByRole('button', { name: 'New task' })).not.toBeInTheDocument()
    await user.click(
      screen.getByText('Approve attendance correction - Grace Kim (10/14)', { selector: 'span' }),
    )
    const panel = await taskDialog('Approve attendance correction - Grace Kim (10/14)')
    expect(within(panel).queryByRole('group', { name: 'Task actions' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('textbox', { name: 'Add a comment' })).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('Attach a file')).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/tasks'
    renderWithStore(<TasksPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Tasks' })).not.toBeInTheDocument()
  })
})

describe('the tabs of the task views', () => {
  it('puts My tasks first, then All, then Team tasks, then the others', () => {
    mortgage()
    renderWithStore(<TasksPage />)
    const names = within(screen.getByRole('tablist', { name: 'Task views' }))
      .getAllByRole('tab')
      .map((t) => t.textContent?.replace(/\d+$/, '').trim())
    expect(names.slice(0, 3)).toEqual(['My tasks', 'All', 'Team tasks'])
    expect(names).toHaveLength(11)
    expect(names.slice(3)).toEqual([
      'Overdue',
      'Today',
      'Upcoming',
      'Completed',
      'HR & Admin',
      'Linked to a CRM',
      'Scheduled',
      'Snoozed',
    ])
  })

  it('still opens on My tasks, and All shows every task', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    expect(tab(/^My tasks/)).toHaveAttribute('aria-selected', 'true')
    await user.click(tab(/^All/))
    expect(tab(/^All/)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/^Showing 1 to 10 of 52 tasks$/)).toBeInTheDocument()
  })
})

describe('the grouped view: statuses on the left, tasks on the right', () => {
  const STATUSES = [
    'Pending',
    'In progress',
    'Completed',
    'New',
    'Waiting',
    'Overdue',
    'Escalated',
    'Cancelled',
  ]
  const groupsNav = () => screen.getByRole('navigation', { name: 'Task groups' })
  const countOf = (name: RegExp) =>
    Number(
      within(groupsNav())
        .getByRole('button', { name })
        .textContent?.match(/(\d+)$/)?.[1],
    )
  async function openGrouped(user: ReturnType<typeof userEvent.setup>) {
    await user.click(tab(/^All/))
    await user.click(screen.getByRole('button', { name: 'Grouped' }))
  }

  it('lists every status on the left, Pending, In progress and Completed first, with its count', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    const buttons = within(groupsNav()).getAllByRole('button')
    expect(buttons.map((b) => b.textContent?.replace(/\d+$/, '').trim())).toEqual(STATUSES)
    expect(within(groupsNav()).getByText('Other statuses')).toBeInTheDocument()
    // every task of the view is in exactly one status
    const total = buttons.reduce((n, b) => n + Number(b.textContent?.match(/(\d+)$/)?.[1]), 0)
    expect(total).toBe(52)
  })

  it('shows the tasks of the chosen status on the right, and the first one that has tasks to begin with', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    const first = within(groupsNav())
      .getAllByRole('button')
      .find((b) => b.getAttribute('aria-current') === 'true')!
    expect(first).toHaveTextContent(/^Pending/)
    const pending = countOf(/^Pending/)
    expect(
      within(screen.getByRole('region', { name: 'Pending tasks' })).getAllByRole('listitem'),
    ).toHaveLength(pending)

    await user.click(within(groupsNav()).getByRole('button', { name: /^Completed/ }))
    const completed = screen.getByRole('region', { name: 'Completed tasks' })
    expect(within(completed).getAllByRole('listitem')).toHaveLength(countOf(/^Completed/))
    expect(screen.queryByRole('region', { name: 'Pending tasks' })).not.toBeInTheDocument()
    expect(within(groupsNav()).getByRole('button', { name: /^Completed/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(within(groupsNav()).getByRole('button', { name: /^Pending/ })).not.toHaveAttribute('aria-current')

    await user.click(within(groupsNav()).getByRole('button', { name: /^In progress/ }))
    expect(
      within(screen.getByRole('region', { name: 'In progress tasks' })).getAllByRole('listitem'),
    ).toHaveLength(countOf(/^In progress/))
  })

  it('says so when a status has no task', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    await user.click(within(groupsNav()).getByRole('button', { name: /^Escalated/ }))
    expect(countOf(/^Escalated/)).toBe(0)
    expect(
      within(screen.getByRole('region', { name: 'Escalated tasks' })).getByText(
        'No task is in this group in this view.',
      ),
    ).toBeInTheDocument()
  })

  it('opens a task from the right, and has the same actions as the list', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    const panel = screen.getByRole('region', { name: 'Pending tasks' })
    const first = within(panel).getAllByRole('listitem')[0]
    const title = within(first).getAllByRole('button')[0].querySelector('span')!.textContent!
    await user.click(within(first).getByRole('button', { name: new RegExp(`^Actions for`) }))
    expect(await screen.findByRole('menuitem', { name: 'Open task' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Complete' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(within(first).getAllByRole('button')[0])
    expect(await taskDialog(title)).toBeInTheDocument()
  })

  it('offers a role that may only read the tasks and no action beside them', async () => {
    const user = userEvent.setup()
    mortgage()
    readOnly()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    const first = within(screen.getByRole('region', { name: /tasks$/ })).getAllByRole('listitem')[0]
    await user.click(within(first).getByRole('button', { name: /^Actions for/ }))
    expect(await screen.findByRole('menuitem', { name: 'Open task' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Complete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Reassign' })).not.toBeInTheDocument()
  })

  it('groups by person and by priority in the same two panes', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    await pick(user, screen.getByRole('combobox', { name: 'Group by' }), 'Priority')
    expect(
      within(groupsNav())
        .getAllByRole('button')
        .map((b) => b.textContent?.replace(/\d+$/, '').trim()),
    ).toEqual(['Urgent', 'High', 'Medium', 'Low'])
    expect(within(groupsNav()).queryByText('Other statuses')).not.toBeInTheDocument()
    await pick(user, screen.getByRole('combobox', { name: 'Group by' }), 'Person')
    const people = within(groupsNav()).getAllByRole('button')
    expect(people.length).toBeGreaterThan(1)
    const picked = people.find((b) => b.getAttribute('aria-current') === 'true')!
    expect(picked).toBeDefined()
    expect(screen.getByRole('region', { name: /tasks$/ })).toBeInTheDocument()
  })

  it('follows the search, the filters and the tab, and shows the Realtor organization’s own tasks', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<TasksPage />)
    await openGrouped(user)
    const total = within(groupsNav())
      .getAllByRole('button')
      .reduce((n, b) => n + Number(b.textContent?.match(/(\d+)$/)?.[1]), 0)
    expect(total).toBe(39)
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'zzzz')
    expect(await screen.findByText('No tasks match')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Task groups' })).not.toBeInTheDocument()
  })
})
