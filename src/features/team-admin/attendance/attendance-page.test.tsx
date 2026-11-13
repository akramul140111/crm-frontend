import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AttendancePage } from '@/features/team-admin/attendance/attendance-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import type { makeStore } from '@/redux/store'
import { selectAttendanceState } from '@/redux/team-admin/attendance-slice'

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
  pathHolder.current = '/team-admin/mortgage/attendance'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/attendance'
  search.current = query
  signIn('user_020')
}
/** The invited user_016 has no record today, so can clock in. */
const newcomer = () => {
  pathHolder.current = '/team-admin/mortgage/attendance'
  signIn('user_010', { id: 'user_016', roleId: 'role_loan_officer' })
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const state = (store: ReturnType<typeof makeStore>) => selectAttendanceState(store.getState())
const board = () => screen.getByRole('table', { name: /^Attendance on / })
const rowOf = (name: string) => within(board()).getByText(name).closest('tr') as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const clock = () => document.querySelector('[data-slot="my-clock"]') as HTMLElement

describe('Attendance: the day board', () => {
  it('shows who is in today, with the numbers', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Attendance' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Attendance views' })).toBeInTheDocument()
    expect(card('In today')).toHaveTextContent('6 of 6')
    expect(card('Late today')).toHaveTextContent('1')
    expect(card('Away today')).toHaveTextContent('0')
    expect(card('Corrections waiting')).toHaveTextContent('1')
    expect(within(board()).getAllByRole('row')).toHaveLength(7)
    expect(within(rowOf('Grace Kim')).getByText('Late')).toBeInTheDocument()
    expect(within(rowOf('Liam Okafor')).getByText('On break')).toBeInTheDocument()
    expect(within(rowOf('Emily Carter')).getByText('15:01 UTC')).toBeInTheDocument()
    expect(within(board()).queryByText('Olivia Grant')).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own organization', () => {
    realtor()
    renderWithStore(<AttendancePage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('In today')).toHaveTextContent('4 of 4')
    expect(within(board()).queryByText('Grace Kim')).not.toBeInTheDocument()
    expect(within(board()).getAllByText('Remote').length).toBeGreaterThan(0)
  })

  it('moves to another day, and says why a person has no record: leave, a holiday, not clocked in', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(screen.getByRole('table', { name: 'Attendance on 2026-10-19' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Today' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Next day' }))
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-11-04' } })
    expect(within(rowOf('Liam Okafor')).getByText('On leave')).toBeInTheDocument()
    expect(within(rowOf('Sofia Martinez')).getByText('Not clocked in')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-11-26' } })
    expect(within(rowOf('Sofia Martinez')).getByText('Holiday')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-10-17' } })
    expect(within(rowOf('Sofia Martinez')).getByText('Day off')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('table', { name: 'Attendance on 2026-10-20' })).toBeInTheDocument()
  })

  it('filters by status and by person, finds a person, and says when nobody matches', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Late')
    expect(within(board()).getAllByRole('row')).toHaveLength(2)
    expect(within(board()).getByText('Grace Kim')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search people' }), 'jordan')
    expect(within(board()).getAllByRole('row')).toHaveLength(2)
    await user.clear(screen.getByRole('searchbox', { name: 'Search people' }))
    await pick(user, screen.getByRole('combobox', { name: 'Person' }), 'Grace Kim')
    expect(within(board()).getByText('Grace Kim')).toBeInTheDocument()
    expect(within(board()).queryByText('Jordan Ellis')).not.toBeInTheDocument()
    expect(within(board()).getAllByRole('row')).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'Search people' }), 'zzzz')
    expect(screen.getByText('Nobody matches')).toBeInTheDocument()
  })

  it('opens a person’s day with the times, the breaks and the corrections asked for it', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-10-14' } })
    await user.click(within(board()).getByText('Grace Kim'))
    const panel = await screen.findByRole('dialog', { name: 'Grace Kim' })
    expect(within(panel).getByText('Correction pending')).toBeInTheDocument()
    expect(within(within(panel).getByRole('table', { name: 'Breaks' })).getAllByRole('row')).toHaveLength(2)
    const corrections = within(panel).getByRole('table', { name: 'Corrections of this day' })
    expect(corrections).toHaveTextContent('Check-out none → 23:50 UTC')
    expect(corrections).toHaveTextContent('Forgot to clock out')
    expect(corrections).toHaveTextContent('Waiting')
  })
})

describe('Attendance: the clock', () => {
  it('shows a person who is in their day so far, and lets them take a break and come back', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AttendancePage />)
    expect(within(clock()).getByText(/Clocked in at 15:01 UTC/)).toBeInTheDocument()
    expect(within(clock()).queryByRole('button', { name: 'Clock in' })).not.toBeInTheDocument()
    await user.click(within(clock()).getByRole('button', { name: 'Start break' }))
    expect(within(clock()).getByText(/On a break since/)).toBeInTheDocument()
    expect(state(store).records.find((r) => r.id === 'attendance_007')?.status).toBe('ON_BREAK')
    expect(within(rowOf('Emily Carter')).getByText('On break')).toBeInTheDocument()
    await user.click(within(clock()).getByRole('button', { name: 'End break' }))
    expect(state(store).records.find((r) => r.id === 'attendance_007')?.status).toBe('BACK_FROM_BREAK')
    expect(within(clock()).getByRole('button', { name: 'Start break' })).toBeInTheDocument()
  })

  it('ends the day, and says how long was worked', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AttendancePage />)
    await user.click(within(clock()).getByRole('button', { name: 'Clock out' }))
    const done = state(store).records.find((r) => r.id === 'attendance_007')
    expect(done?.checkOutAt).not.toBeNull()
    expect(done?.status).toBe('HALF_DAY')
    expect(within(clock()).getByText(/Day finished. You worked/)).toBeInTheDocument()
    expect(within(clock()).queryByRole('button', { name: 'Clock out' })).not.toBeInTheDocument()
  })

  it('starts the day for someone who has not clocked in, on site or remote', async () => {
    const user = userEvent.setup()
    newcomer()
    const { store } = renderWithStore(<AttendancePage />)
    expect(within(clock()).getByText('You have not clocked in today.')).toBeInTheDocument()
    await user.click(within(clock()).getByRole('checkbox', { name: 'Working remotely today' }))
    await user.click(within(clock()).getByRole('button', { name: 'Clock in' }))
    expect(state(store).records.at(-1)).toMatchObject({
      userId: 'user_016',
      status: 'REMOTE',
      captureMode: 'WEB_APP',
      date: '2026-10-20',
    })
    expect(within(clock()).getByText(/Clocked in at/)).toBeInTheDocument()
    expect(within(clock()).getByText('Remote')).toBeInTheDocument()
  })

  it('does not let a role that cannot clock in do it', () => {
    pathHolder.current = '/team-admin/mortgage/attendance'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<AttendancePage />)
    expect(within(clock()).queryByRole('button', { name: 'Start break' })).not.toBeInTheDocument()
    expect(within(clock()).getByText('Your role cannot clock in here.')).toBeInTheDocument()
  })
})

describe('Attendance: entering and correcting a day', () => {
  it('marks a day by hand for someone with no record, checking the form first', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AttendancePage />)
    await user.click(screen.getByRole('button', { name: 'Mark attendance' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark attendance' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark attendance' }))
    expect(await within(dialog).findByText('Choose the person')).toBeInTheDocument()
    expect(within(dialog).getByText('Say why you are changing it')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Person' }), 'Sofia Martinez')
    fireEvent.change(within(dialog).getByLabelText('Day'), { target: { value: '2026-10-19' } })
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this entry' }), 'Forgot')
    await user.click(within(dialog).getByRole('button', { name: 'Mark attendance' }))
    expect(
      await within(dialog).findByText('This person already has a record for this day: correct it instead'),
    ).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Day'), { target: { value: '2026-10-21' } })
    await user.click(within(dialog).getByRole('button', { name: 'Mark attendance' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Mark attendance' })).not.toBeInTheDocument(),
    )
    expect(state(store).records.at(-1)).toMatchObject({
      userId: 'user_012',
      date: '2026-10-21',
      captureMode: 'MANUAL',
      status: 'PRESENT',
      checkInAt: '2026-10-21T15:00:00Z',
    })
  })

  it('checks the times and the breaks', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    await user.click(screen.getByRole('button', { name: 'Mark attendance' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark attendance' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Check-out (UTC)' }), '14:00')
    await user.click(within(dialog).getByRole('button', { name: 'Mark attendance' }))
    expect(await within(dialog).findByText('Check-out must be after check-in')).toBeInTheDocument()
    const checkOut = within(dialog).getByRole('textbox', { name: 'Check-out (UTC)' })
    await user.clear(checkOut)
    await user.type(checkOut, '16:00')
    const breaks = within(dialog).getByRole('textbox', { name: 'Breaks (minutes)' })
    await user.clear(breaks)
    await user.type(breaks, '90')
    await user.click(within(dialog).getByRole('button', { name: 'Mark attendance' }))
    expect(await within(dialog).findByText('The breaks are longer than the day')).toBeInTheDocument()
  })

  it('marks a person who did not clock in from their row, for a day with no record', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AttendancePage />)
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-10-21' } })
    await openMenu(user, 'Sofia Martinez', 'Mark attendance')
    const dialog = await screen.findByRole('dialog', { name: 'Mark attendance' })
    expect(within(dialog).getByRole('combobox', { name: 'Person' })).toBeDisabled()
    expect(within(dialog).getByLabelText('Day')).toHaveValue('2026-10-21')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Status' }), 'Absent')
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this entry' }), 'Did not come')
    await user.click(within(dialog).getByRole('button', { name: 'Mark attendance' }))
    await waitFor(() => expect(state(store).records.at(-1)?.status).toBe('ABSENT'))
    expect(within(rowOf('Sofia Martinez')).getByText('Absent')).toBeInTheDocument()
  })

  it('corrects a recorded day, with the reason kept as an approved correction', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AttendancePage />)
    await openMenu(user, 'Grace Kim', 'Correct')
    const dialog = await screen.findByRole('dialog', { name: 'Correct attendance' })
    expect(within(dialog).getByRole('combobox', { name: 'Person' })).toBeDisabled()
    expect(within(dialog).getByLabelText('Day')).toBeDisabled()
    const checkIn = within(dialog).getByRole('textbox', { name: 'Check-in (UTC)' })
    expect(checkIn).toHaveValue('15:47')
    await user.clear(checkIn)
    await user.type(checkIn, '15:05')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Status' }), 'Present')
    await user.click(within(dialog).getByRole('button', { name: 'Save correction' }))
    expect(await within(dialog).findByText('Say why you are changing it')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this entry' }), 'Phone was dead')
    await user.click(within(dialog).getByRole('button', { name: 'Save correction' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Correct attendance' })).not.toBeInTheDocument(),
    )
    expect(state(store).records.find((r) => r.id === 'attendance_035')).toMatchObject({
      status: 'PRESENT',
      checkInAt: '2026-10-20T15:05:00Z',
    })
    expect(state(store).corrections.at(-1)).toMatchObject({
      status: 'APPROVED',
      reason: 'Phone was dead',
      attendanceRecordId: 'attendance_035',
    })
    expect(card('Late today')).toHaveTextContent('0')
  })

  it('asks for a correction to one’s own day, which then waits for someone else', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AttendancePage />)
    await openMenu(user, 'Emily Carter', 'Request a correction')
    const dialog = await screen.findByRole('dialog', { name: 'Request a correction' })
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    expect(await within(dialog).findByText('Change at least one thing')).toBeInTheDocument()
    expect(within(dialog).getByText('Say why you need the correction')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Check-in (UTC)' }), '15:00')
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), 'Mobile app failed')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Request a correction' })).not.toBeInTheDocument(),
    )
    expect(state(store).corrections.at(-1)).toMatchObject({
      status: 'PENDING',
      requestedByUserId: 'user_010',
      requestedValues: { checkInAt: '2026-10-20T15:00:00Z' },
    })
    expect(within(rowOf('Emily Carter')).getByText('Correction pending')).toBeInTheDocument()
    expect(card('Corrections waiting')).toHaveTextContent('2')
    await user.click(screen.getByRole('button', { name: 'Actions for Emily Carter' }))
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Request a correction' })).not.toBeInTheDocument()
  })

  it('does not offer a request for someone else’s day', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Jordan Ellis' }))
    expect(await screen.findByRole('menuitem', { name: 'Correct' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Request a correction' })).not.toBeInTheDocument()
  })
})

describe('Attendance: records', () => {
  it('lists the records of the last two weeks, newest first, with the totals of a finished day', () => {
    mortgage('view=records')
    renderWithStore(<AttendancePage />)
    const records = screen.getByRole('table', { name: 'Attendance records' })
    expect(screen.getByText(/Showing 1 to 10 of 42 records/)).toBeInTheDocument()
    expect(within(records).getAllByRole('row')[1]).toHaveTextContent('2026-10-20')
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('narrows the days, the person, the status and the way a day was captured', async () => {
    const user = userEvent.setup()
    mortgage('view=records')
    renderWithStore(<AttendancePage />)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-19' } })
    expect(screen.getByText(/of 12 records/)).toBeInTheDocument()
    await pick(user, screen.getByRole('combobox', { name: 'Person' }), 'Grace Kim')
    expect(
      within(screen.getByRole('table', { name: 'Attendance records' })).getAllByRole('row'),
    ).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Late')
    expect(
      within(screen.getByRole('table', { name: 'Attendance records' })).getAllByRole('row'),
    ).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Captured' }), 'Mobile app')
    expect(
      within(screen.getByRole('table', { name: 'Attendance records' })).getAllByRole('row').length,
    ).toBeGreaterThan(1)
    await user.type(screen.getByRole('searchbox', { name: 'Search records' }), 'zzzz')
    expect(screen.getByText('No records match')).toBeInTheDocument()
  })

  it('says when there are no records in the days chosen', () => {
    mortgage('view=records')
    renderWithStore(<AttendancePage />)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-02' } })
    expect(screen.getByText('No records in these days')).toBeInTheDocument()
  })

  it('has no export for someone without the right', () => {
    pathHolder.current = '/team-admin/mortgage/attendance'
    search.current = 'view=records'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<AttendancePage />)
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
  })
})

describe('Attendance: corrections', () => {
  it('lists the corrections with what they change and why', () => {
    mortgage('view=corrections')
    renderWithStore(<AttendancePage />)
    const table = screen.getByRole('table', { name: 'Attendance corrections' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(table).toHaveTextContent('Grace Kim')
    expect(table).toHaveTextContent('Check-out none → 23:50 UTC')
    expect(table).toHaveTextContent('Forgot to clock out')
    expect(table).toHaveTextContent('Waiting')
  })

  it('approves a correction, which updates the day', async () => {
    const user = userEvent.setup()
    mortgage('view=corrections')
    const { store } = renderWithStore(<AttendancePage />)
    await openMenu(user, 'correction of Grace Kim', 'Approve')
    expect(state(store).corrections[0].status).toBe('APPROVED')
    expect(state(store).records.find((r) => r.id === 'attendance_031')).toMatchObject({
      status: 'PRESENT',
      checkOutAt: '2026-10-14T23:50:00Z',
      totalWorkMinutes: 479,
    })
    expect(card('Corrections waiting')).toHaveTextContent('0')
    expect(
      screen.queryByRole('button', { name: 'Actions for correction of Grace Kim' }),
    ).not.toBeInTheDocument()
  })

  it('rejects a correction and leaves the times as they were', async () => {
    const user = userEvent.setup()
    mortgage('view=corrections')
    const { store } = renderWithStore(<AttendancePage />)
    await openMenu(user, 'correction of Grace Kim', 'Reject')
    expect(state(store).corrections[0].status).toBe('REJECTED')
    expect(state(store).records.find((r) => r.id === 'attendance_031')).toMatchObject({
      status: 'PRESENT',
      checkOutAt: null,
    })
  })

  it('filters by status, and finds one by searching', async () => {
    const user = userEvent.setup()
    mortgage('view=corrections')
    renderWithStore(<AttendancePage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Approved')
    expect(screen.getByText('No corrections match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /Reset/ })[0])
    await user.type(screen.getByRole('searchbox', { name: 'Search corrections' }), 'clock out')
    expect(
      within(screen.getByRole('table', { name: 'Attendance corrections' })).getAllByRole('row'),
    ).toHaveLength(2)
  })

  it('lets nobody approve their own correction', () => {
    pathHolder.current = '/team-admin/mortgage/attendance'
    search.current = 'view=corrections'
    // Signed in as the person who asked for it: no way to decide it.
    signIn('user_010', { id: 'user_014', roleId: 'role_team_admin' })
    renderWithStore(<AttendancePage />)
    expect(screen.getByText('Yours')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Actions for correction of Grace Kim' }),
    ).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own, already decided, correction', () => {
    realtor('view=corrections')
    renderWithStore(<AttendancePage />)
    const table = screen.getByRole('table', { name: 'Attendance corrections' })
    expect(table).toHaveTextContent('Clock-in failed on mobile app')
    expect(table).toHaveTextContent('Approved')
    expect(table).not.toHaveTextContent('Forgot to clock out')
  })
})

describe('Attendance: without permission', () => {
  it('shows the board but no way to enter or correct a day', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/attendance'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<AttendancePage />)
    expect(screen.queryByRole('button', { name: 'Mark attendance' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for Grace Kim' }))
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Correct' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/attendance'
    renderWithStore(<AttendancePage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Attendance' })).not.toBeInTheDocument()
  })
})

describe('the filters of the day board', () => {
  it('has no team filter: the people of the organization are the choice', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    expect(screen.queryByRole('combobox', { name: 'Team' })).not.toBeInTheDocument()
    expect(screen.queryByText('All teams')).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Person' }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options[0]).toBe('Everyone')
    expect(options).toEqual(
      expect.arrayContaining([
        'Emily Carter',
        'Jordan Ellis',
        'Sofia Martinez',
        'Liam Okafor',
        'Grace Kim',
        'Noah Patel',
      ]),
    )
    // Olivia Grant has only been invited, so she is not someone who clocks in
    expect(options).not.toContain('Olivia Grant')
    // nobody of another organization
    expect(options).not.toContain('Rachel Donovan')
  })

  it('shows one person, and everyone again when the filter is reset', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    const everyone = within(board()).getAllByRole('row').length
    await pick(user, screen.getByRole('combobox', { name: 'Person' }), 'Liam Okafor')
    expect(within(board()).getAllByRole('row')).toHaveLength(2)
    expect(within(board()).getByText('Liam Okafor')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    expect(within(board()).getAllByRole('row')).toHaveLength(everyone)
  })

  it('works together with the status filter, and says when nobody matches both', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AttendancePage />)
    await pick(user, screen.getByRole('combobox', { name: 'Person' }), 'Liam Okafor')
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Late')
    expect(screen.getByText('Nobody matches')).toBeInTheDocument()
  })

  it('lists the Realtor organization’s own people, and searches by name', async () => {
    const user = userEvent.setup()
    realtor()
    renderWithStore(<AttendancePage />)
    await user.click(screen.getByRole('combobox', { name: 'Person' }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual(expect.arrayContaining(['Rachel Donovan', 'Mia Thompson']))
    expect(options).not.toContain('Emily Carter')
    await user.keyboard('{Escape}')
    expect(screen.getByRole('searchbox', { name: 'Search people' })).toHaveAttribute(
      'placeholder',
      'Search by name',
    )
  })

  it('shows each person with an avatar, and who is working right now', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    const row = rowOf('Liam Okafor')
    expect(within(row).getByText('LO')).toBeInTheDocument()
    expect(within(row).getByText(/on a break/)).toBeInTheDocument()
    expect(within(rowOf('Emily Carter')).getByText(/working now/)).toBeInTheDocument()
  })
})

describe('the timers of your day', () => {
  const timer = (label: string) => within(clock()).getByRole('timer', { name: label }).textContent as string
  const seconds = (hms: string) => hms.split(':').reduce((n, part) => n * 60 + Number(part), 0)

  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts the time worked to the second while the day is open', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    const before = seconds(timer('Worked today'))
    expect(timer('Worked today')).toMatch(/^\d{2}:\d{2}:\d{2}$/)
    act(() => {
      vi.advanceTimersByTime(7000)
    })
    expect(seconds(timer('Worked today')) - before).toBe(7)
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(seconds(timer('Worked today')) - before).toBe(67)
  })

  it('shows a timer that is not running as a dash before you clock in', () => {
    newcomer()
    renderWithStore(<AttendancePage />)
    expect(timer('Worked today')).toBe('--:--:--')
    expect(timer('Breaks today')).toBe('00:00:00')
    expect(within(clock()).getByText('Starts when you clock in')).toBeInTheDocument()
    expect(within(clock()).getByText('No break yet')).toBeInTheDocument()
  })

  it('starts a break timer when you start a break, and stops the work timer', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    fireEvent.click(within(clock()).getByRole('button', { name: 'Start break' }))
    expect(within(clock()).getByRole('timer', { name: 'On break' })).toHaveTextContent('00:00:00')
    const worked = seconds(timer('Worked today'))
    act(() => {
      vi.advanceTimersByTime(90_000)
    })
    expect(timer('On break')).toBe('00:01:30')
    // the time worked stands still while you are on a break
    expect(seconds(timer('Worked today'))).toBe(worked)
    expect(within(clock()).getByRole('button', { name: 'End break' })).toBeInTheDocument()
    expect(within(clock()).getByRole('list', { name: 'Breaks today' })).toHaveTextContent('now')
  })

  it('adds the break to the total when it ends, and the work timer runs again', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    fireEvent.click(within(clock()).getByRole('button', { name: 'Start break' }))
    act(() => {
      vi.advanceTimersByTime(125_000)
    })
    fireEvent.click(within(clock()).getByRole('button', { name: 'End break' }))
    expect(within(clock()).getByRole('timer', { name: 'Breaks today' })).toHaveTextContent('00:02:05')
    expect(within(clock()).getByText('1 break, 00:02:05 in all')).toBeInTheDocument()
    const worked = seconds(timer('Worked today'))
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(seconds(timer('Worked today')) - worked).toBe(10)
    const list = within(clock()).getByRole('list', { name: 'Breaks today' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(list).toHaveTextContent('(2m)')
  })

  it('stops the timers when you clock out', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    fireEvent.click(within(clock()).getByRole('button', { name: 'Clock out' }))
    const finished = timer('Worked today')
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(timer('Worked today')).toBe(finished)
    expect(within(clock()).queryByRole('button', { name: 'Start break' })).not.toBeInTheDocument()
    expect(within(clock()).getByText(/Day finished\./)).toBeInTheDocument()
  })

  it('does not say the time out loud every second', () => {
    mortgage()
    renderWithStore(<AttendancePage />)
    expect(within(clock()).getByRole('timer', { name: 'Worked today' })).toHaveAttribute('aria-live', 'off')
    expect(within(clock()).getByRole('timer', { name: 'Breaks today' })).toHaveAttribute('aria-live', 'off')
  })

  it('does not keep a timer running after you leave the page', () => {
    mortgage()
    const { unmount } = renderWithStore(<AttendancePage />)
    const spy = vi.spyOn(globalThis, 'clearInterval')
    unmount()
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})
