import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeaveHolidaysPage } from '@/features/team-admin/attendance/leave-holidays-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { makeStore } from '@/redux/store'
import {
  holidayMarked,
  leaveApplied,
  leaveMarked,
  selectAttendanceState,
} from '@/redux/team-admin/attendance-slice'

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
  pathHolder.current = '/team-admin/mortgage/leave-holidays'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/leave-holidays'
  search.current = query
  signIn('user_020')
}
const readOnly = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/leave-holidays'
  search.current = query
  signIn('user_010', { roleId: 'role_without_any_permission' })
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const state = (store: ReturnType<typeof makeStore>) => selectAttendanceState(store.getState())
const leaveTable = () => screen.getByRole('table', { name: 'Leave applications' })
const holidayTable = () => screen.getByRole('table', { name: 'Holidays' })

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}

describe('Leave applications', () => {
  const tab = (name: RegExp | string) => screen.getByRole('tab', { name })
  const rowsOf = () => within(leaveTable()).getAllByRole('row').slice(1)
  const rowFor = (name: string) => {
    const row = rowsOf().find((r) => within(r).getAllByRole('cell')[0].textContent?.includes(name))
    if (!row) throw new Error('no row for ' + name)
    return row
  }
  const menu = (name: string) => `${name}'s leave application`

  it('lists every application with its status, and the numbers', () => {
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Leave & Holidays' })).toBeInTheDocument()
    expect(card('Waiting for a decision')).toHaveTextContent('2')
    expect(card('On leave now')).toHaveTextContent('0')
    expect(card('Leave days this month')).toHaveTextContent('0')
    expect(card('Holidays ahead')).toHaveTextContent('1')
    expect(within(leaveTable()).getByRole('columnheader', { name: 'Action' })).toBeInTheDocument()
    expect(rowsOf()).toHaveLength(5)
    expect(rowFor('Noah Patel')).toHaveTextContent('Pending')
    expect(rowFor('Liam Okafor')).toHaveTextContent('Approved')
    expect(rowFor('Sofia Martinez')).toHaveTextContent('Denied')
    expect(rowFor('Jordan Ellis')).toHaveTextContent('Cancelled')
  })

  it('has a tab for each status with how many applications are in it', () => {
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    expect(tab(/^All applications/)).toHaveTextContent('5')
    expect(tab(/^Pending/)).toHaveTextContent('2')
    expect(tab(/^Approved/)).toHaveTextContent('1')
    expect(tab(/^Denied/)).toHaveTextContent('1')
    expect(tab(/^Cancelled/)).toHaveTextContent('1')
    expect(tab(/^All applications/)).toHaveAttribute('aria-selected', 'true')
  })

  it('shows only the applications of the chosen status', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    await user.click(tab(/^Pending/))
    expect(rowsOf().map((r) => r.textContent)).toEqual([
      expect.stringContaining('Grace Kim'),
      expect.stringContaining('Noah Patel'),
    ])
    await user.click(tab(/^Approved/))
    expect(rowsOf()).toHaveLength(1)
    expect(rowsOf()[0]).toHaveTextContent('Liam Okafor')
    await user.click(tab(/^Denied/))
    expect(rowsOf()[0]).toHaveTextContent('Sofia Martinez')
    await user.click(tab(/^Cancelled/))
    expect(rowsOf()[0]).toHaveTextContent('Jordan Ellis')
  })

  it('says so when no application has a status', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<LeaveHolidaysPage />)
    await user.click(tab(/^Cancelled/))
    expect(await screen.findByText('No applications here')).toBeInTheDocument()
    expect(screen.getByText('No application is cancelled.')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own applications, and none of the Mortgage CRM’s', () => {
    realtor()
    renderWithStore(<LeaveHolidaysPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(rowsOf()).toHaveLength(4)
    expect(within(leaveTable()).queryByText('Liam Okafor')).not.toBeInTheDocument()
    expect(rowFor('Lucas Reyes')).toHaveTextContent('Pending')
  })

  it('opens an application in full: the days, the reason, what happened, the balance and who else is away', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Noah Patel'), 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Noah Patel: vacation leave/ })
    expect(dialog).toHaveTextContent('Pending')
    expect(dialog).toHaveTextContent('Family trip over the Thanksgiving week')
    expect(dialog).toHaveTextContent('4')
    expect(within(dialog).getByRole('list', { name: 'History of this application' })).toHaveTextContent(
      'Applied',
    )
    expect(dialog).toHaveTextContent('Vacation leave in 2026')
    expect(dialog).toHaveTextContent('15 working days')
    expect(within(dialog).getByRole('list', { name: 'History of this application' })).not.toHaveTextContent(
      'Approved',
    )
    expect(dialog).toHaveTextContent('Nobody else is away or waiting on these days.')
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: /^Noah Patel/ })).not.toBeInTheDocument()
  })

  it('shows who else is away on the same days', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await waitFor(() => expect(store.getState().teamAdminActor?.userId).toBe('user_010'))
    act(() => {
      store.dispatch(
        leaveApplied({
          tenantId: 'tenant_001',
          userId: 'user_012',
          leaveType: 'VACATION',
          startDate: '2026-11-24',
          endDate: '2026-11-25',
          reason: 'Also off that week',
          byUserId: 'user_012',
          at: '2026-10-20T16:00:00Z',
        }),
      )
    })
    expect(state(store).requests).toHaveLength(12)
    await openMenu(user, menu('Noah Patel'), 'View details')
    const dialog = await screen.findByRole('dialog', { name: /^Noah Patel/ })
    const others = within(dialog).getByRole('list', { name: 'Others on the same days' })
    expect(others).toHaveTextContent('Sofia Martinez')
    expect(others).toHaveTextContent('Waiting')
  })

  it('opens an approved and a denied application with who decided, when, and what they said', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Sofia Martinez'), 'View details')
    const denied = await screen.findByRole('dialog', { name: /^Sofia Martinez/ })
    const history = within(denied).getByRole('list', { name: 'History of this application' })
    expect(history).toHaveTextContent('Denied')
    expect(history).toHaveTextContent('Emily Carter')
    expect(history).toHaveTextContent('Please pick dates after January 5.')
    await user.click(within(denied).getByRole('button', { name: 'Done' }))
    await openMenu(user, menu('Liam Okafor'), 'View details')
    const approved = await screen.findByRole('dialog', { name: /^Liam Okafor/ })
    expect(within(approved).getByRole('list', { name: 'History of this application' })).toHaveTextContent(
      'Jordan Ellis',
    )
    expect(approved).toHaveTextContent('Enjoy the trip.')
  })

  it('approves an application, which makes the leave, and writes it to the audit log', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    const audit = store.getState().teamAdminReports.audit.length
    await openMenu(user, menu('Grace Kim'), 'Approve')
    const dialog = await screen.findByRole('dialog', { name: 'Approve leave' })
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Note (optional)' }),
      'Fine, thanks for the notice.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Approve leave' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Approve leave' })).not.toBeInTheDocument(),
    )
    expect(state(store).requests.find((r) => r.id === 'leave_request_002')).toMatchObject({
      status: 'APPROVED',
      decidedByUserId: 'user_010',
      decisionNote: 'Fine, thanks for the notice.',
      leaveId: 'leave_006',
    })
    expect(state(store).leaves.at(-1)).toMatchObject({ userId: 'user_014', startDate: '2026-10-28' })
    expect(card('Waiting for a decision')).toHaveTextContent('1')
    expect(rowFor('Grace Kim')).toHaveTextContent('Approved')
    const last = store.getState().teamAdminReports.audit.at(-1)
    expect(store.getState().teamAdminReports.audit).toHaveLength(audit + 1)
    expect(last).toMatchObject({ action: 'LEAVE_APPROVED', entityId: 'leave_request_002' })
  })

  it('denies an application only with a reason, and makes no leave', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Noah Patel'), 'Deny')
    const dialog = await screen.findByRole('dialog', { name: 'Deny leave' })
    await user.click(within(dialog).getByRole('button', { name: 'Deny leave' }))
    expect(await within(dialog).findByText('Say why it is denied')).toBeInTheDocument()
    expect(state(store).requests.find((r) => r.id === 'leave_request_001')?.status).toBe('PENDING')
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Why is it denied?' }),
      'Thanksgiving week is our busiest.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Deny leave' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Deny leave' })).not.toBeInTheDocument())
    expect(state(store).requests.find((r) => r.id === 'leave_request_001')).toMatchObject({
      status: 'DENIED',
      decisionNote: 'Thanksgiving week is our busiest.',
      leaveId: null,
    })
    expect(state(store).leaves.filter((l) => l.tenantId === 'tenant_001')).toHaveLength(1)
    expect(rowFor('Noah Patel')).toHaveTextContent('Denied')
  })

  it('decides from the details too', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Grace Kim'), 'View details')
    const details = await screen.findByRole('dialog', { name: /^Grace Kim/ })
    await user.click(within(details).getByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog', { name: 'Approve leave' })
    expect(screen.queryByRole('dialog', { name: /^Grace Kim/ })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Approve leave' }))
    await waitFor(() =>
      expect(state(store).requests.find((r) => r.id === 'leave_request_002')?.status).toBe('APPROVED'),
    )
  })

  it('never lets the person an application is for decide it', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await waitFor(() => expect(store.getState().teamAdminActor?.userId).toBe('user_010'))
    act(() => {
      store.dispatch(
        leaveApplied({
          tenantId: 'tenant_001',
          userId: 'user_010',
          leaveType: 'PERSONAL',
          startDate: '2026-12-01',
          endDate: '2026-12-01',
          reason: 'A day for myself',
          byUserId: 'user_010',
          at: '2026-10-20T16:00:00Z',
        }),
      )
    })
    await user.click(screen.getByRole('button', { name: `Actions for ${menu('Emily Carter')}` }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Deny' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'View details' }))
    const dialog = await screen.findByRole('dialog', { name: /^Emily Carter/ })
    expect(within(dialog).getByText(/This application is yours/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('applies for leave, checking the form, and shows what it does to the balance', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(screen.getByRole('button', { name: 'New leave application' }))
    const dialog = await screen.findByRole('dialog', { name: 'New leave application' })
    await user.click(within(dialog).getByRole('button', { name: 'Send application' }))
    expect(await within(dialog).findByText('Say why, in at least 5 characters')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Person' }), 'Sofia Martinez')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Type' }), 'Sick')
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-12-08' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-12-09' } })
    expect(within(dialog).getByText('2 working days')).toBeInTheDocument()
    expect(
      within(dialog).getByText(/Sick leave in 2026: 10 a year, 0 used, 0 waiting\. 10 left, 8 after this\./),
    ).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), 'Dentist, then a day to recover')
    await user.click(within(dialog).getByRole('button', { name: 'Send application' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New leave application' })).not.toBeInTheDocument(),
    )
    expect(state(store).requests.at(-1)).toMatchObject({
      id: 'leave_request_012',
      userId: 'user_012',
      leaveType: 'SICK',
      startDate: '2026-12-08',
      endDate: '2026-12-09',
      status: 'PENDING',
      appliedByUserId: 'user_010',
      reason: 'Dentist, then a day to recover',
    })
    expect(card('Waiting for a decision')).toHaveTextContent('3')
    expect(rowsOf()).toHaveLength(6)
    expect(state(store).leaves.filter((l) => l.tenantId === 'tenant_001')).toHaveLength(1)
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({ action: 'LEAVE_APPLIED' })
    expect(store.getState().teamAdminReports.audit).toHaveLength(audit + 1)
  })

  it('says at once when leave cannot be asked for, and does not send it', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'New leave application' }))
    const dialog = await screen.findByRole('dialog', { name: 'New leave application' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Person' }), 'Liam Okafor')
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-11-05' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-06' } })
    expect(
      within(dialog).getByText('This person already has leave on some of these days.'),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Send application' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-11-07' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-08' } })
    expect(within(dialog).getByText(/no working day/)).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Type' }), 'Personal')
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-12-01' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-12-08' } })
    expect(
      within(dialog).getByText(
        'Not enough personal leave left in 2026: 5 working days left, and this takes 6.',
      ),
    ).toBeInTheDocument()
    expect(state(store).requests).toHaveLength(11)
  })

  it('changes an application that is waiting, and offers no change to one that was decided', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Noah Patel'), 'Change')
    const dialog = await screen.findByRole('dialog', { name: 'Change leave application' })
    expect(within(dialog).getByLabelText('First day')).toHaveValue('2026-11-23')
    const reason = within(dialog).getByRole('textbox', { name: 'Reason' })
    await user.clear(reason)
    await user.type(reason, 'A shorter trip than I planned')
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-25' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Change leave application' })).not.toBeInTheDocument(),
    )
    expect(state(store).requests.find((r) => r.id === 'leave_request_001')).toMatchObject({
      endDate: '2026-11-25',
      reason: 'A shorter trip than I planned',
      status: 'PENDING',
    })
    await user.click(screen.getByRole('button', { name: "Actions for Sofia Martinez's leave application" }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Change' })).not.toBeInTheDocument()
  })

  it('cancels an application that waits, after confirming', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Noah Patel'), 'Cancel application')
    const confirm = await screen.findByRole('alertdialog', { name: 'Cancel this application?' })
    await user.click(within(confirm).getByRole('button', { name: 'Cancel application' }))
    await waitFor(() =>
      expect(state(store).requests.find((r) => r.id === 'leave_request_001')?.status).toBe('CANCELLED'),
    )
    expect(card('Waiting for a decision')).toHaveTextContent('1')
    expect(rowFor('Noah Patel')).toHaveTextContent('Cancelled')
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({ action: 'LEAVE_CANCELLED' })
  })

  it('cancels an approved application that has not started, which takes its leave away', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, menu('Liam Okafor'), 'Cancel application')
    const confirm = await screen.findByRole('alertdialog', { name: 'Cancel this application?' })
    expect(confirm).toHaveTextContent('The leave is taken away')
    await user.click(within(confirm).getByRole('button', { name: 'Cancel application' }))
    await waitFor(() =>
      expect(state(store).leaves.filter((l) => l.tenantId === 'tenant_001')).toHaveLength(0),
    )
    expect(state(store).requests.find((r) => r.id === 'leave_request_004')).toMatchObject({
      status: 'CANCELLED',
      leaveId: null,
    })
  })

  it('offers no cancel on a denied or cancelled application', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    for (const name of ['Sofia Martinez', 'Jordan Ellis']) {
      await user.click(screen.getByRole('button', { name: `Actions for ${menu(name)}` }))
      expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Cancel application' })).not.toBeInTheDocument()
      await user.keyboard('{Escape}')
    }
  })

  it('lists leave an admin marked directly as approved, which can be edited and deleted', async () => {
    const user = userEvent.setup()
    mortgage()
    const store = makeStore()
    store.dispatch(
      leaveMarked({
        id: null,
        tenantId: 'tenant_001',
        userId: 'user_012',
        leaveType: 'SICK',
        startDate: '2026-10-26',
        endDate: '2026-10-27',
        byUserId: 'user_010',
        at: '2026-10-20T17:00:00Z',
      }),
    )
    renderWithStore(<LeaveHolidaysPage />, store)
    const row = rowFor('Sofia Martinez')
    expect(rowsOf()).toHaveLength(6)
    const marked = rowsOf().find((r) => r.textContent?.includes('Marked by HR'))!
    expect(marked).toHaveTextContent('Approved')
    await user.click(within(marked).getByRole('button', { name: /^Actions for/ }))
    expect(await screen.findByRole('menuitem', { name: 'Edit leave' })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Delete leave' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this leave?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete leave' }))
    await waitFor(() => expect(rowsOf()).toHaveLength(5))
    expect(row).toBeDefined()
  })

  it('marks leave directly, checking the form, and says how many working days it is', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'Mark leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark leave' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark leave' }))
    expect(await within(dialog).findByText('Choose the person')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Person' }), 'Sofia Martinez')
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-10-28' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-10-27' } })
    await user.click(within(dialog).getByRole('button', { name: 'Mark leave' }))
    expect(await within(dialog).findByText('The last day cannot be before the first')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-02' } })
    expect(within(dialog).getByText('4 working days of leave.')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Type' }), 'Sick')
    await user.click(within(dialog).getByRole('button', { name: 'Mark leave' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mark leave' })).not.toBeInTheDocument())
    expect(state(store).leaves.at(-1)).toMatchObject({
      userId: 'user_012',
      leaveType: 'SICK',
      startDate: '2026-10-28',
      endDate: '2026-11-02',
      markedByUserId: 'user_010',
    })
    expect(card('Leave days this month')).toHaveTextContent('3')
  })

  it('refuses leave marked over the person’s other leave', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'Mark leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark leave' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Person' }), 'Liam Okafor')
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-11-05' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-06' } })
    await user.click(within(dialog).getByRole('button', { name: 'Mark leave' }))
    expect(
      await within(dialog).findByText('Liam Okafor already has leave on some of these days'),
    ).toBeInTheDocument()
    expect(state(store).leaves.filter((l) => l.tenantId === 'tenant_001')).toHaveLength(1)
  })

  it('does not count a holiday as a day of leave', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'Mark leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark leave' })
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-11-25' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-27' } })
    expect(within(dialog).getByText('2 working days of leave.')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('First day'), { target: { value: '2026-11-07' } })
    fireEvent.change(within(dialog).getByLabelText('Last day'), { target: { value: '2026-11-08' } })
    expect(within(dialog).getByText('0 working days of leave.')).toBeInTheDocument()
  })

  it('filters by person, type and when, and finds an application by searching', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Person' }), 'Liam Okafor')
    expect(rowsOf()).toHaveLength(1)
    await user.click(screen.getAllByRole('button', { name: /Reset/ })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Sick')
    expect(rowsOf()).toHaveLength(1)
    expect(rowsOf()[0]).toHaveTextContent('Jordan Ellis')
    await user.click(screen.getAllByRole('button', { name: /Reset/ })[0])
    await pick(user, screen.getByRole('combobox', { name: 'When' }), 'Past')
    expect(
      rowsOf()
        .map((r) => r.textContent)
        .join(' '),
    ).toContain('Jordan Ellis')
    await user.click(screen.getAllByRole('button', { name: /Reset/ })[0])
    await user.type(screen.getByRole('searchbox', { name: 'Search leave' }), 'thanksgiving')
    expect(rowsOf()).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox', { name: 'Search leave' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search leave' }), 'zzzz')
    expect(screen.getByText('No applications match')).toBeInTheDocument()
  })

  it('filters by the organization’s own people, and only them', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('combobox', { name: 'Person' }))
    const names = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(names).toContain('Noah Patel')
    expect(names).not.toContain('Lucas Reyes')
  })

  it('lets a role that may not change leave look at every application, and do nothing to one', async () => {
    const user = userEvent.setup()
    readOnly()
    renderWithStore(<LeaveHolidaysPage />)
    expect(screen.queryByRole('button', { name: 'New leave application' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark leave' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark holiday' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Actions for Noah Patel's leave application" }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    for (const item of ['Approve', 'Deny', 'Change', 'Cancel application'])
      expect(screen.queryByRole('menuitem', { name: item }), item).not.toBeInTheDocument()
  })
})

describe('Balances', () => {
  const balances = () => screen.getByRole('table', { name: 'Leave balances' })
  const rowFor = (name: string) =>
    within(balances())
      .getAllByRole('row')
      .find((r) => r.textContent?.includes(name))!

  it('shows each person’s balance for every type: what is left, used and waiting, against the allowance', () => {
    mortgage('view=balances')
    renderWithStore(<LeaveHolidaysPage />)
    expect(
      within(screen.getByRole('navigation', { name: 'Leave views' })).getByRole('link', { name: 'Balances' }),
    ).toHaveAttribute('href', '/team-admin/mortgage/leave-holidays?view=balances')
    for (const header of ['Person', 'Vacation', 'Sick', 'Personal'])
      expect(within(balances()).getByRole('columnheader', { name: header })).toBeInTheDocument()
    expect(within(balances()).getAllByRole('row').slice(1)).toHaveLength(6)
    expect(rowFor('Liam Okafor')).toHaveTextContent('12 left')
    expect(rowFor('Liam Okafor')).toHaveTextContent('3 used · 0 waiting · 15 a year')
    expect(rowFor('Noah Patel')).toHaveTextContent('11 left')
    expect(rowFor('Noah Patel')).toHaveTextContent('0 used · 4 waiting · 15 a year')
    expect(rowFor('Sofia Martinez')).toHaveTextContent('15 left')
    expect(rowFor('Sofia Martinez')).toHaveTextContent('10 left')
    expect(within(balances()).queryByText('Olivia Grant')).not.toBeInTheDocument()
  })

  it('moves to another year, where nothing is used yet', async () => {
    const user = userEvent.setup()
    mortgage('view=balances')
    renderWithStore(<LeaveHolidaysPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Year' }), '2027')
    expect(rowFor('Liam Okafor')).toHaveTextContent('15 left')
    expect(rowFor('Liam Okafor')).toHaveTextContent('0 used')
    expect(screen.getByText(/Working days of leave in 2027/)).toBeInTheDocument()
  })

  it('sets the allowances, checking them, and every balance follows', async () => {
    const user = userEvent.setup()
    mortgage('view=balances')
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(screen.getByRole('button', { name: 'Set allowances' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave allowances' })
    const vacation = within(dialog).getByRole('textbox', { name: 'Vacation leave (working days a year)' })
    expect(vacation).toHaveValue('15')
    await user.clear(vacation)
    await user.type(vacation, '61')
    await user.click(within(dialog).getByRole('button', { name: 'Save allowances' }))
    expect(await within(dialog).findByText('Use 60 days or fewer')).toBeInTheDocument()
    await user.clear(vacation)
    await user.type(vacation, '20')
    await user.click(within(dialog).getByRole('button', { name: 'Save allowances' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Leave allowances' })).not.toBeInTheDocument(),
    )
    expect(state(store).allowances.tenant_001).toEqual({ VACATION: 20, SICK: 10, PERSONAL: 5 })
    expect(rowFor('Liam Okafor')).toHaveTextContent('17 left')
    expect(rowFor('Liam Okafor')).toHaveTextContent('3 used · 0 waiting · 20 a year')
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({
      action: 'LEAVE_ALLOWANCES_UPDATED',
    })
    expect(store.getState().teamAdminReports.audit).toHaveLength(audit + 1)
  })

  it('shows the Realtor organization its own people and its own allowances', () => {
    realtor('view=balances')
    renderWithStore(<LeaveHolidaysPage />)
    expect(rowFor('Mia Thompson')).toHaveTextContent('1 used')
    expect(within(balances()).queryByText('Liam Okafor')).not.toBeInTheDocument()
  })

  it('has no way to set the allowances without the right', () => {
    readOnly('view=balances')
    renderWithStore(<LeaveHolidaysPage />)
    expect(screen.queryByRole('button', { name: 'Set allowances' })).not.toBeInTheDocument()
  })
})

describe('Holidays', () => {
  it('lists the holidays of the organization', () => {
    mortgage('view=holidays')
    renderWithStore(<LeaveHolidaysPage />)
    const rows = within(holidayTable()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('Thanksgiving')
    expect(rows[0]).toHaveTextContent('In 37 days')
    expect(rows[0]).toHaveTextContent('Emily Carter')
  })

  it('marks a holiday, with one holiday a day', async () => {
    const user = userEvent.setup()
    mortgage('view=holidays')
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'Mark holiday' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark holiday' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark holiday' }))
    expect(await within(dialog).findByText('Name the holiday')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Holiday' }), 'Day after Thanksgiving')
    fireEvent.change(within(dialog).getByLabelText('Day'), { target: { value: '2026-11-26' } })
    await user.click(within(dialog).getByRole('button', { name: 'Mark holiday' }))
    expect(await within(dialog).findByText('This day is already a holiday')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Day'), { target: { value: '2026-11-27' } })
    await user.click(within(dialog).getByRole('button', { name: 'Mark holiday' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Mark holiday' })).not.toBeInTheDocument(),
    )
    expect(state(store).holidays.at(-1)).toMatchObject({
      name: 'Day after Thanksgiving',
      date: '2026-11-27',
      tenantId: 'tenant_001',
    })
    expect(within(holidayTable()).getAllByRole('row')).toHaveLength(3)
    expect(card('Holidays ahead')).toHaveTextContent('2')
  })

  it('changes and deletes a holiday', async () => {
    const user = userEvent.setup()
    mortgage('view=holidays')
    const { store } = renderWithStore(<LeaveHolidaysPage />)
    await openMenu(user, 'Thanksgiving', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit holiday' })
    const name = within(dialog).getByRole('textbox', { name: 'Holiday' })
    await user.clear(name)
    await user.type(name, 'Thanksgiving Day')
    await user.click(within(dialog).getByRole('button', { name: 'Save holiday' }))
    await waitFor(() =>
      expect(state(store).holidays.find((h) => h.id === 'holiday_002')?.name).toBe('Thanksgiving Day'),
    )
    await openMenu(user, 'Thanksgiving Day', 'Delete')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this holiday?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete holiday' }))
    await waitFor(() =>
      expect(state(store).holidays.filter((h) => h.tenantId === 'tenant_001')).toHaveLength(0),
    )
    expect(screen.getByText('No holidays marked')).toBeInTheDocument()
  })

  it('filters coming and past holidays, and finds one by searching', async () => {
    const user = userEvent.setup()
    mortgage('view=holidays')
    renderWithStore(<LeaveHolidaysPage />)
    await pick(user, screen.getByRole('combobox', { name: 'When' }), 'Past')
    expect(screen.getByText('No holidays match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /Reset/ })[0])
    await user.type(screen.getByRole('searchbox', { name: 'Search holidays' }), 'thanks')
    expect(within(holidayTable()).getAllByRole('row')).toHaveLength(2)
  })

  it('does not count a holiday inside a leave as a day of leave', async () => {
    const user = userEvent.setup()
    mortgage()
    const store = makeStore()
    store.dispatch(
      holidayMarked({
        id: null,
        tenantId: 'tenant_001',
        name: 'Office day',
        date: '2026-11-04',
        byUserId: 'user_010',
      }),
    )
    renderWithStore(<LeaveHolidaysPage />, store)
    const row = within(leaveTable())
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Liam Okafor'))!
    expect(row).toHaveTextContent('2 working days')
    expect(user).toBeDefined()
    expect(card('Holidays ahead')).toHaveTextContent('2')
  })
})

describe('Calendar', () => {
  it('shows the month with its holidays and who is on leave, and moves between months', async () => {
    const user = userEvent.setup()
    mortgage('view=calendar')
    renderWithStore(<LeaveHolidaysPage />)
    expect(screen.getByRole('heading', { level: 3, name: /October 2026/ })).toBeInTheDocument()
    const calendar = screen.getByRole('table', { name: 'Leave and holiday calendar' })
    expect(within(calendar).queryByText('Thanksgiving')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('heading', { level: 3, name: /November 2026/ })).toBeInTheDocument()
    expect(within(calendar).getByText('Thanksgiving')).toBeInTheDocument()
    expect(within(calendar).getAllByText('Liam Okafor')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('heading', { level: 3, name: /September 2026/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('heading', { level: 3, name: /October 2026/ })).toBeInTheDocument()
  })

  it('marks or changes a holiday by choosing its day', async () => {
    const user = userEvent.setup()
    mortgage('view=calendar')
    renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.click(screen.getByRole('button', { name: 'Mark holiday on 2026-11-11' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark holiday' })
    expect(within(dialog).getByLabelText('Day')).toHaveValue('2026-11-11')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Change holiday on 2026-11-26' }))
    const edit = await screen.findByRole('dialog', { name: 'Edit holiday' })
    expect(within(edit).getByRole('textbox', { name: 'Holiday' })).toHaveValue('Thanksgiving')
  })

  it('offers no day buttons without the right', async () => {
    const user = userEvent.setup()
    readOnly('view=calendar')
    renderWithStore(<LeaveHolidaysPage />)
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.queryByRole('button', { name: /Mark holiday on/ })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/leave-holidays'
    renderWithStore(<LeaveHolidaysPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Leave & Holidays' })).not.toBeInTheDocument()
  })
})
