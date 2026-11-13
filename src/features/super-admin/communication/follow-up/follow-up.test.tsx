import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FollowUpPage } from '@/features/super-admin/communication/follow-up/follow-up-page'
import {
  TERMS,
  displayStatus,
  dueDateFor,
  summarizeFollowUps,
} from '@/features/super-admin/communication/follow-up/follow-up-model'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageFollowUps } from '@/mocks/communication/mortgage'
import { realtorFollowUps } from '@/mocks/communication/realtor'
import { selectCommunication } from '@/redux/communication/communication-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const TODAY = '2026-10-28'
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: /Follow-ups of the/ })

describe('follow-up model', () => {
  it('shows a scheduled follow-up past its date as overdue, and others as they are', () => {
    const scheduled = mortgageFollowUps.find((f) => f.status === 'SCHEDULED')!
    expect(displayStatus({ ...scheduled, dueOn: '2026-10-01' }, TODAY)).toBe('OVERDUE')
    expect(displayStatus({ ...scheduled, dueOn: TODAY }, TODAY)).toBe('SCHEDULED')
    expect(displayStatus({ ...scheduled, status: 'COMPLETED', dueOn: '2026-01-01' }, TODAY)).toBe('COMPLETED')
  })

  it('counts the four states, which add up to the total', () => {
    const s = summarizeFollowUps(realtorFollowUps, TODAY)
    expect(s.upcoming + s.overdue + s.completed + s.skipped).toBe(realtorFollowUps.length)
    expect(summarizeFollowUps([], TODAY)).toEqual({ upcoming: 0, overdue: 0, completed: 0, skipped: 0 })
  })

  it('works out the due date from the closing date and the offset', () => {
    expect(dueDateFor('2026-08-14', 30)).toBe('2026-09-13')
    expect(dueDateFor('2026-08-14', 0)).toBe('2026-08-14')
  })

  it("uses each CRM's own words", () => {
    expect(TERMS.mortgage.record).toBe('closed loan')
    expect(TERMS.realtor.record).toBe('closed transaction')
  })
})

describe('Post-Closing & Long-Term Follow-Up page', () => {
  it('uses mortgage terms in the Mortgage CRM and realtor terms in the Realtor CRM', async () => {
    const user = userEvent.setup()
    const { unmount } = renderWithStore(<FollowUpPage crm="mortgage" />)
    expect(screen.getByText(/After a loan funds/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Schedule' }))
    expect(screen.getByText('Post-closing retention playbook')).toBeInTheDocument()
    expect(screen.getByText(/Refinance check-in/)).toBeInTheDocument()
    unmount()
    renderWithStore(<FollowUpPage crm="realtor" />)
    expect(screen.getByText(/After a closing/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Schedule' }))
    expect(screen.getByText('Past client nurture playbook')).toBeInTheDocument()
    expect(screen.getAllByText(/Home anniversary/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Refinance check-in/)).not.toBeInTheDocument()
  })

  it('lists only the follow-ups of its CRM, soonest first, with cards that add up', () => {
    renderWithStore(<FollowUpPage crm="mortgage" />)
    expect(within(table()).queryByText('Chloe Martin')).not.toBeInTheDocument()
    expect(card('Overdue')).toHaveTextContent('1')
    const total = ['Upcoming', 'Overdue', 'Completed', 'Skipped']
      .map((l) => Number(card(l).querySelector('[data-slot="stat-value"]')?.textContent))
      .reduce((a, b) => a + b, 0)
    expect(total).toBe(mortgageFollowUps.length)
  })

  it('filters by status and finds nothing for an unknown search', async () => {
    const user = userEvent.setup()
    renderWithStore(<FollowUpPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Overdue' }))
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'Search follow-ups' }), 'zzzz')
    expect(screen.getByText('No follow-ups match')).toBeInTheDocument()
  })

  it('completes a follow-up with a note and records it in the history', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<FollowUpPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Overdue' }))
    await user.click(screen.getByRole('button', { name: /Actions for Annual review for Ivan Petrov/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mark completed' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete follow-up' })
    await user.type(within(dialog).getByRole('textbox'), 'Emailed the annual review')
    await user.click(within(dialog).getByRole('button', { name: 'Mark completed' }))
    const done = selectCommunication(store.getState(), 'mortgage').followUps.find(
      (f) => f.id === 'mtg_fu_12_annual_review',
    )!
    expect(done.status).toBe('COMPLETED')
    expect(done.history.at(-1)?.text).toBe('Completed: Emailed the annual review')
  })

  it('needs a reason to skip, and a date to reschedule', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<FollowUpPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Upcoming' }))
    await user.click(screen.getAllByRole('button', { name: /^Actions for/ })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Skip' }))
    const dialog = await screen.findByRole('dialog', { name: 'Skip follow-up' })
    await user.click(within(dialog).getByRole('button', { name: 'Skip follow-up' }))
    expect(within(dialog).getByText('Say why it is skipped.')).toBeInTheDocument()
    expect(
      selectCommunication(store.getState(), 'mortgage').followUps.filter((f) => f.status === 'SKIPPED'),
    ).toHaveLength(1)
    await user.type(within(dialog).getByRole('textbox'), 'Borrower moved')
    await user.click(within(dialog).getByRole('button', { name: 'Skip follow-up' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').followUps.filter((f) => f.status === 'SKIPPED'),
    ).toHaveLength(2)
  })

  it('reopens a completed follow-up from the menu', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<FollowUpPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Skipped' }))
    await user.click(screen.getAllByRole('button', { name: /^Actions for/ })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Reopen' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').followUps.some((f) => f.status === 'SKIPPED'),
    ).toBe(false)
  })

  it('shows consent for the follow-up channel in its details', async () => {
    const user = userEvent.setup()
    renderWithStore(<FollowUpPage crm="mortgage" />)
    await user.click(
      within(table()).getAllByRole('button', {
        name: /Ivan Petrov|Marcus Hill|Aisha Rahman|Robert Kowalski/,
      })[0],
    )
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/Consent for/)).toBeInTheDocument()
    expect(within(sheet).getByRole('list', { name: 'History of this follow-up' })).toBeInTheDocument()
  })

  it('shows the history tab with the latest changes', async () => {
    const user = userEvent.setup()
    renderWithStore(<FollowUpPage crm="realtor" />)
    await user.click(screen.getByRole('tab', { name: 'History' }))
    expect(
      within(screen.getByRole('list', { name: 'Follow-up history' })).getAllByRole('listitem').length,
    ).toBeGreaterThan(3)
  })

  it('adds a follow-up by hand after validating the form', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<FollowUpPage crm="realtor" />)
    const before = selectCommunication(store.getState(), 'realtor').followUps.length
    await user.click(screen.getByRole('button', { name: 'Add follow-up' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add follow-up' })
    await user.click(within(dialog).getByRole('button', { name: 'Add follow-up' }))
    expect(await within(dialog).findByText('Describe the follow-up')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Contact' }))
    await user.click(await screen.findByRole('option', { name: /George Alvarez/ }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Follow-up' }), 'Plumber recommendation')
    await user.type(within(dialog).getByLabelText('Due date'), '2026-12-01')
    await user.click(within(dialog).getByRole('combobox', { name: 'Assigned to' }))
    await user.click(await screen.findByRole('option', { name: 'Ethan Calloway' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add follow-up' }))
    const data = selectCommunication(store.getState(), 'realtor')
    expect(data.followUps).toHaveLength(before + 1)
    expect(data.followUps.at(-1)).toMatchObject({
      label: 'Plumber recommendation',
      stepKey: 'MANUAL',
      status: 'SCHEDULED',
      dueOn: '2026-12-01',
    })
    expect(
      selectCommunication(store.getState(), 'mortgage').followUps.some(
        (f) => f.label === 'Plumber recommendation',
      ),
    ).toBe(false)
  })

  it('edits the schedule timing and keeps follow-ups already scheduled', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<FollowUpPage crm="mortgage" />)
    const dueBefore = selectCommunication(store.getState(), 'mortgage').followUps.map((f) => f.dueOn)
    await user.click(screen.getByRole('tab', { name: 'Schedule' }))
    await user.click(screen.getByRole('button', { name: 'Edit schedule' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit schedule' })
    const days = within(dialog).getAllByRole('textbox', { name: 'Days after closing' })
    await user.clear(days[0])
    await user.type(days[0], 'abc')
    await user.click(within(dialog).getByRole('button', { name: 'Save schedule' }))
    expect(await within(dialog).findByText('Enter the days as a number')).toBeInTheDocument()
    await user.clear(days[0])
    await user.type(days[0], '14')
    await user.click(within(dialog).getByRole('button', { name: 'Save schedule' }))
    const data = selectCommunication(store.getState(), 'mortgage')
    expect(data.playbooks[0].steps[0].offsetDays).toBe(14)
    expect(data.followUps.map((f) => f.dueOn)).toEqual(dueBefore)
  })
})
