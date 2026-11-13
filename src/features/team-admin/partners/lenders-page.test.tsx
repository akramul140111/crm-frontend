import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LendersPage } from '@/features/team-admin/partners/lenders-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import type { makeStore } from '@/redux/store'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

const search = vi.hoisted(() => ({ current: '' }))
const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push }),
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
  pathHolder.current = '/team-admin/mortgage/lenders'
  search.current = query
  signIn('user_010')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const state = (store: ReturnType<typeof makeStore>) => selectPartnersState(store.getState())
const table = () => screen.getByRole('table', { name: 'Lenders' })
const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement
const lender = (store: ReturnType<typeof makeStore>, id: string) =>
  state(store).lenders.find((l) => l.id === id)!

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}

describe('Lenders', () => {
  it('lists the lenders by relationship score, with the numbers', () => {
    mortgage()
    renderWithStore(<LendersPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Lenders' })).toBeInTheDocument()
    expect(card('Lenders')).toHaveTextContent('6')
    expect(card('Lenders')).toHaveTextContent('5 active')
    expect(card('Relationship')).toHaveTextContent('77')
    expect(card('Submissions')).toHaveTextContent('5')
    expect(card('Submissions')).toHaveTextContent('1 waiting for an answer')
    expect(card('Approved')).toHaveTextContent('75%')
    const names = within(table())
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0].textContent)
    expect(names).toEqual([
      'Atlas Capital MortgageCO, TX, GA, AZ, IL',
      'Evergreen Wholesale LendingCO, TX, GA, AZ',
      'Meridian Home FundingCO, TX',
      'Bayside FHA PartnersGA, FL, CO, TX',
      'Northgate Commercial CapitalCO, TX, AZ',
      'Cobalt Non-QM LendingCO, TX, GA, AZ',
    ])
    expect(within(table()).queryByText('Lakefront Wholesale')).not.toBeInTheDocument()
    expect(rowOf('Cobalt Non-QM Lending')).toHaveTextContent('On hold')
    expect(rowOf('Meridian Home Funding')).toHaveTextContent('0%')
  })

  it('filters by status, type and state, finds a lender by its contact, and says when none match', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LendersPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'On hold')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Commercial')
    expect(within(table()).getByText('Northgate Commercial Capital')).toBeInTheDocument()
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Licensed in' }), 'FL')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search lenders' }), 'jamie')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'Search lenders' }), 'zzzz')
    expect(screen.getByText('No lenders match')).toBeInTheDocument()
  })

  it('opens a lender on its own page, from the name or from the Open action', async () => {
    const user = userEvent.setup()
    mortgage()
    push.mockClear()
    renderWithStore(<LendersPage />)
    expect(within(table()).getByRole('link', { name: /^Atlas Capital Mortgage/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lenders/lender_003',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await openMenu(user, 'Atlas Capital Mortgage', 'Open')
    expect(push).toHaveBeenCalledWith('/team-admin/mortgage/lenders/lender_003')
  })
})

describe('Making and changing a lender', () => {
  it('adds a lender, checking the name, the states and the numbers first', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LendersPage />)
    await user.click(screen.getByRole('button', { name: 'New lender' }))
    const dialog = await screen.findByRole('dialog', { name: 'New lender' })
    await user.click(within(dialog).getByRole('button', { name: 'Add lender' }))
    expect(await within(dialog).findByText('Enter the lender’s name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter at least one state, such as CO')).toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Lender name' }),
      'evergreen wholesale lending',
    )
    await user.type(within(dialog).getByRole('textbox', { name: 'Licensed states' }), 'Colorado')
    await user.click(within(dialog).getByRole('button', { name: 'Add lender' }))
    expect(await within(dialog).findByText('Use two-letter state codes, such as CO, TX')).toBeInTheDocument()
    const states = within(dialog).getByRole('textbox', { name: 'Licensed states' })
    await user.clear(states)
    await user.type(states, 'co, tx')
    await user.click(within(dialog).getByRole('button', { name: 'Add lender' }))
    expect(await within(dialog).findByText('You already have a lender with this name')).toBeInTheDocument()
    const name = within(dialog).getByRole('textbox', { name: 'Lender name' })
    await user.clear(name)
    await user.type(name, 'Acme Funding')
    await user.click(within(dialog).getByRole('button', { name: 'Add lender' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New lender' })).not.toBeInTheDocument())
    expect(state(store).lenders.at(-1)).toMatchObject({
      name: 'Acme Funding',
      licensedStates: ['CO', 'TX'],
      status: 'ACTIVE',
      relationScore: 70,
    })
    expect(card('Lenders')).toHaveTextContent('7')
  })

  it('edits a lender, keeping what it has', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LendersPage />)
    await openMenu(user, 'Bayside FHA Partners', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit Bayside FHA Partners' })
    expect(within(dialog).getByRole('textbox', { name: 'Licensed states' })).toHaveValue('GA, FL, CO, TX')
    const score = within(dialog).getByRole('textbox', { name: 'Relationship score' })
    await user.clear(score)
    await user.type(score, '101')
    await user.click(within(dialog).getByRole('button', { name: 'Save lender' }))
    expect(await within(dialog).findByText('Use a whole number from 0 to 100')).toBeInTheDocument()
    await user.clear(score)
    await user.type(score, '80')
    await user.click(within(dialog).getByRole('button', { name: 'Save lender' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit Bayside FHA Partners' })).not.toBeInTheDocument(),
    )
    expect(lender(store, 'lender_004')).toMatchObject({
      relationScore: 80,
      licensedStates: ['GA', 'FL', 'CO', 'TX'],
    })
  })

  it('puts a lender on hold and deactivates it after confirming, and activates it again', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LendersPage />)
    await openMenu(user, 'Meridian Home Funding', 'Put on hold')
    const hold = await screen.findByRole('alertdialog', { name: 'Put this lender on hold?' })
    await user.click(within(hold).getByRole('button', { name: 'Put on hold' }))
    await waitFor(() => expect(lender(store, 'lender_002').status).toBe('ON_HOLD'))
    expect(card('Lenders')).toHaveTextContent('4 active')
    await openMenu(user, 'Meridian Home Funding', 'Deactivate')
    const off = await screen.findByRole('alertdialog', { name: 'Deactivate this lender?' })
    await user.click(within(off).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(lender(store, 'lender_002').status).toBe('INACTIVE'))
    await openMenu(user, 'Meridian Home Funding', 'Activate')
    expect(lender(store, 'lender_002').status).toBe('ACTIVE')
  })

  it('offers no submission for a lender that is not active', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LendersPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Cobalt Non-QM Lending' }))
    expect(await screen.findByRole('menuitem', { name: 'Activate' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Record submission' })).not.toBeInTheDocument()
  })
})

describe('Submissions', () => {
  it('lists the loans sent to lenders with the answer and how long it took', () => {
    mortgage('view=submissions')
    renderWithStore(<LendersPage />)
    const subs = screen.getByRole('table', { name: 'Lender submissions' })
    const rows = within(subs).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(5)
    expect(rows[0]).toHaveTextContent('BP-2026-0001')
    expect(rows[0]).toHaveTextContent('Meridian Home Funding')
    expect(rows[0]).toHaveTextContent('Waiting')
    expect(within(subs).getByText('Withdrawn').closest('tr')).toHaveTextContent('Withdrawn by processor')
    expect(within(subs).getAllByText('Approved').length).toBeGreaterThan(0)
  })

  it('records a loan sent to a lender, offering only active lenders, and refuses a repeat', async () => {
    const user = userEvent.setup()
    mortgage('view=submissions')
    const { store } = renderWithStore(<LendersPage />)
    await user.click(screen.getAllByRole('button', { name: 'Record submission' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Record a submission' })
    await user.click(within(dialog).getByRole('button', { name: 'Record submission' }))
    expect(await within(dialog).findByText('Choose the loan file')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Lender' }))
    const lenders = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(lenders).toHaveLength(5)
    expect(lenders).not.toContain('Cobalt Non-QM Lending')
    await user.click(screen.getByRole('option', { name: 'Meridian Home Funding' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Loan file' }))
    await user.click(await screen.findByRole('option', { name: /BP-2026-0001/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Record submission' }))
    expect(
      await within(dialog).findByText('This loan is already waiting with this lender'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Lender' }))
    await user.click(await screen.findByRole('option', { name: 'Atlas Capital Mortgage' }))
    await user.click(within(dialog).getByRole('button', { name: 'Record submission' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record a submission' })).not.toBeInTheDocument(),
    )
    expect(state(store).submissions.at(-1)).toMatchObject({
      loanId: 'loan_001',
      lenderId: 'lender_003',
      outcome: 'PENDING',
      submittedByUserId: 'user_010',
    })
    expect(card('Submissions')).toHaveTextContent('6')
  })

  it('records the lender’s answer with the days it took, and changes it', async () => {
    const user = userEvent.setup()
    mortgage('view=submissions')
    const { store } = renderWithStore(<LendersPage />)
    await user.click(screen.getByRole('button', { name: /^Actions for submission of BP-2026-0001/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Record the answer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record the lender’s answer' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Answer' }), 'Declined')
    await user.type(within(dialog).getByRole('textbox', { name: /Note/ }), 'Credit too low')
    await user.click(within(dialog).getByRole('button', { name: 'Save answer' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record the lender’s answer' })).not.toBeInTheDocument(),
    )
    const done = state(store).submissions.find((x) => x.id === 'lender_submission_001')!
    expect(done).toMatchObject({ outcome: 'DECLINED', notes: 'Credit too low' })
    expect(done.respondedAt).not.toBeNull()
    expect(done.turnaroundDays).toBeGreaterThanOrEqual(18)
    expect(card('Submissions')).toHaveTextContent('0 waiting for an answer')

    await user.click(screen.getByRole('button', { name: /^Actions for submission of BP-2026-0001/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Change the answer' }))
    const again = await screen.findByRole('dialog', { name: 'Record the lender’s answer' })
    await pick(user, within(again).getByRole('combobox', { name: 'Answer' }), 'Waiting')
    await user.click(within(again).getByRole('button', { name: 'Save answer' }))
    await waitFor(() =>
      expect(state(store).submissions.find((x) => x.id === 'lender_submission_001')).toMatchObject({
        outcome: 'PENDING',
        respondedAt: null,
        turnaroundDays: null,
      }),
    )
  })

  it('filters by answer and lender, and finds one by searching', async () => {
    const user = userEvent.setup()
    mortgage('view=submissions')
    renderWithStore(<LendersPage />)
    const subs = () => screen.getByRole('table', { name: 'Lender submissions' })
    await pick(user, screen.getByRole('combobox', { name: 'Answer' }), 'Waiting')
    expect(within(subs()).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await pick(user, screen.getByRole('combobox', { name: 'Lender' }), 'Meridian Home Funding')
    expect(within(subs()).getAllByRole('row')).toHaveLength(3)
    await user.type(screen.getByRole('searchbox', { name: 'Search submissions' }), 'zzzz')
    expect(screen.getByText('No submissions match')).toBeInTheDocument()
  })
})

describe('Performance', () => {
  it('ranks the lenders by relationship score, with approvals, answer time and the ranks by deal type', () => {
    mortgage('view=performance')
    renderWithStore(<LendersPage />)
    const perf = screen.getByRole('table', { name: 'Lender performance' })
    const rows = within(perf).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(6)
    expect(rows[0]).toHaveTextContent('Atlas Capital Mortgage')
    expect(rows[0]).toHaveTextContent('100%')
    expect(rows[0]).toHaveTextContent('12 days')
    expect(rows[0]).toHaveTextContent('#3')
    expect(rows[0]).toHaveTextContent('#1')
    expect(within(perf).getByText('Northgate Commercial Capital').closest('tr')).toHaveTextContent(
      'None answered',
    )
  })

  it('links a lender in the ranking to its page', () => {
    mortgage('view=performance')
    renderWithStore(<LendersPage />)
    expect(screen.getByRole('link', { name: 'Atlas Capital Mortgage' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lenders/lender_003',
    )
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/lenders'
    renderWithStore(<LendersPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Lenders' })).not.toBeInTheDocument()
  })
})
