import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closingIn } from '@/features/team-admin/leads-crm/loan-files/loan-file-header'
import { LoanFileDetailPage } from '@/features/team-admin/leads-crm/loan-files/loan-file-detail-page'
import { renderWithStore, resetSession, sessionHolder, signIn } from '@/features/team-admin/people/test-utils'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { loanUpdated } from '@/redux/team-admin/records-slice'

/** The query string of the page, such as 'tab=documents'. */
const search = vi.hoisted(() => ({ current: '' }))

vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useRouter: () => ({ push: pushMock }),
    useSearchParams: () => new URLSearchParams(search.current),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
  signIn('user_010')
})

const open = (id: string) => renderWithStore(<LoanFileDetailPage loanId={id} />)
const section = (name: string) => screen.getByRole('region', { name })
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const hero = () => document.querySelector('[data-slot="loan-hero"]') as HTMLElement

describe('how far a closing date is', () => {
  it('says in days, today or days ago', () => {
    const day = 24 * 3600 * 1000
    expect(closingIn(new Date(MOCK_NOW + 12 * day).toISOString())).toBe('in 12 days')
    expect(closingIn(new Date(MOCK_NOW + day).toISOString())).toBe('in 1 day')
    expect(closingIn(new Date(MOCK_NOW).toISOString())).toBe('today')
    expect(closingIn(new Date(MOCK_NOW - 3 * day).toISOString())).toBe('3 days ago')
  })

  it('says nothing without a date or with one that is not a date', () => {
    expect(closingIn(null)).toBeNull()
    expect(closingIn('not a date')).toBeNull()
  })
})

describe('the top of a loan file', () => {
  it('says who the borrower is, the file, its status, and the figures', () => {
    open('loan_001')
    expect(screen.getByRole('heading', { level: 1, name: 'Michael Turner' })).toBeInTheDocument()
    expect(hero()).toHaveTextContent('BP-2026-0001')
    expect(hero()).toHaveTextContent('Processing')
    expect(hero()).toHaveTextContent('Purchase')
    const figures = within(hero()).getByLabelText('Loan figures')
    expect(figures).toHaveTextContent('$360,000')
    expect(figures).toHaveTextContent('6.625%')
    expect(figures).toHaveTextContent('80%')
    expect(figures).toHaveTextContent('29.79%')
    expect(figures).toHaveTextContent('728')
    expect(figures).toHaveTextContent('Expected closing')
    expect(figures).toHaveTextContent(/Nov 6, 2026|6 Nov 2026/)
  })

  it('has a way back to the loan files and to the lead, and breadcrumbs', () => {
    open('loan_001')
    expect(within(hero()).getByRole('link', { name: 'Back to loan files' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files',
    )
    expect(within(hero()).getByRole('link', { name: 'Open lead' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001',
    )
    const crumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Loan Files' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files',
    )
    expect(within(crumbs).getByText('BP-2026-0001')).toBeInTheDocument()
  })

  it('shows the closing date of a closed file as when it closed', () => {
    open('loan_005')
    expect(within(hero()).getByLabelText('Loan figures')).toHaveTextContent('Closed')
  })
})

describe('the steps of a loan file', () => {
  it('marks the steps done, the one the file is at, and the ones to come', () => {
    open('loan_001')
    const steps = within(screen.getByRole('list', { name: 'Loan progress' })).getAllByRole('listitem')
    expect(steps).toHaveLength(8)
    const current = steps.filter((s) => s.getAttribute('aria-current') === 'step')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveTextContent('Processing')
    expect(steps.filter((s) => s.textContent?.includes('(done)'))).toHaveLength(3)
  })

  it('has every step done but the last at the end of the line, and no current step on a closed file', () => {
    open('loan_005')
    const steps = within(screen.getByRole('list', { name: 'Loan progress' })).getAllByRole('listitem')
    expect(steps.filter((s) => s.textContent?.includes('(done)'))).toHaveLength(7)
    expect(steps.at(-1)).toHaveAttribute('aria-current', 'step')
  })

  it('says a file that stopped is not on the line, and marks no step', () => {
    open('loan_006')
    expect(screen.getByText(/This file is withdrawn since/)).toBeInTheDocument()
    const steps = within(screen.getByRole('list', { name: 'Loan progress' })).getAllByRole('listitem')
    expect(steps.filter((s) => s.getAttribute('aria-current') === 'step')).toHaveLength(0)
  })

  it('does not say a file is stopped when it is moving', () => {
    open('loan_001')
    expect(screen.queryByText(/not moving through the steps/)).not.toBeInTheDocument()
  })
})

describe('the tabs', () => {
  it('lists the tabs, starting with the overview', () => {
    open('loan_001')
    expect(screen.getByRole('tablist', { name: 'Loan file sections' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Overview',
      'Borrowers',
      'Scenarios & lenders',
      'Documents',
      'Underwriting',
      'Compliance',
      'Milestones',
    ])
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })

  it('opens the tab a link asks for, and the overview for one that does not exist', () => {
    search.current = 'tab=documents'
    const { unmount } = open('loan_001')
    expect(screen.getByRole('tab', { name: 'Documents' })).toHaveAttribute('aria-selected', 'true')
    expect(section('Documents vault')).toBeInTheDocument()
    unmount()
    search.current = 'tab=nope'
    open('loan_001')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows only the sections of the open tab', () => {
    open('loan_001')
    expect(screen.queryByRole('region', { name: 'Documents vault' })).not.toBeInTheDocument()
    tab('Documents')
    expect(section('Documents vault')).toBeInTheDocument()
    expect(section('Income, employment & asset verification')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Loan terms' })).not.toBeInTheDocument()
  })
})

describe('the overview', () => {
  it('shows the loan terms and the property', () => {
    open('loan_001')
    const terms = section('Loan terms')
    expect(terms).toHaveTextContent('$360,000')
    expect(terms).toHaveTextContent('Conv 30 fixed')
    expect(terms).toHaveTextContent('30 years')
    expect(terms).toHaveTextContent('$2,825')
    const property = section('Subject property')
    expect(property).toHaveTextContent('3920 Silverleaf Court, Lone Tree')
    expect(property).toHaveTextContent('Single family')
    expect(property).toHaveTextContent('$450,000')
    expect(property).toHaveTextContent('$90,000 (20%)')
  })

  it('shows the people on the loan, and says when nobody is assigned', () => {
    open('loan_001')
    const team = within(section('Loan team')).getByRole('list', { name: 'People on this loan' })
    expect(team).toHaveTextContent('Sofia Martinez')
    expect(team).toHaveTextContent('Grace Kim')
    expect(team).toHaveTextContent('Underwriter: not assigned')
    expect(section('Loan team')).toHaveTextContent('Lending Team East')
  })

  it('shows the workflow phase of the file with its exit criteria, to read only', () => {
    open('loan_001')
    const criteria = within(section('Workflow phase')).getByRole('list', {
      name: 'Exit criteria of Application & Processing',
    })
    expect(within(criteria).getAllByRole('listitem').length).toBeGreaterThan(2)
    expect(within(criteria).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('says a file that stopped has no phase to finish', () => {
    open('loan_006')
    expect(
      within(section('Workflow phase')).getByText(
        'This file is not moving forward, so it has no phase to finish.',
      ),
    ).toBeInTheDocument()
  })

  it('lists the key dates that the file has', () => {
    open('loan_006')
    const dates = within(section('Key dates')).getByRole('list', { name: 'Key dates' })
    expect(dates).toHaveTextContent('Application')
    expect(dates).toHaveTextContent('Withdrawn')
    expect(dates).not.toHaveTextContent('Funded')
  })

  it('names the referral partner and the fee of a loan they sent, and says when there is none', () => {
    const { unmount } = open('loan_005')
    expect(section('Referral partner')).toHaveTextContent('Owen Blake')
    expect(section('Referral partner')).toHaveTextContent('$770')
    expect(section('Referral partner')).toHaveTextContent('Paid')
    unmount()
    open('loan_001')
    expect(section('Referral partner')).toHaveTextContent('did not come from a referral partner')
  })
})

describe('the borrowers', () => {
  it('shows each borrower as a card with the score, work, income and what matters to a lender', () => {
    open('loan_001')
    tab('Borrowers')
    const cards = within(screen.getByRole('list', { name: 'Borrowers' })).getAllByRole('listitem', {
      name: /Turner/,
    })
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Michael Turner')
    expect(cards[0]).toHaveTextContent('Primary borrower')
    expect(cards[0]).toHaveTextContent('742')
    expect(cards[0]).toHaveTextContent('First-time buyer')
    expect(cards[1]).toHaveTextContent('Sarah Turner')
    expect(cards[1]).toHaveTextContent('Spouse')
    expect(cards[1]).toHaveTextContent('On title')
    expect(cards[1]).toHaveTextContent('Lives in the home')
  })

  it('adds up the household’s income and debts above the cards', () => {
    open('loan_001')
    tab('Borrowers')
    expect(screen.getByText('$12,000')).toBeInTheDocument()
    expect(screen.getByText('$750')).toBeInTheDocument()
  })

  it('shows a single borrower for a loan with no co-borrower', () => {
    open('loan_003')
    tab('Borrowers')
    expect(
      within(screen.getByRole('list', { name: 'Borrowers' })).getAllByRole('listitem', { name: /Tasha/ }),
    ).toHaveLength(1)
  })
})

describe('the other tabs hold what the file holds', () => {
  it('shows the scenarios and the lenders, with the lender assigned', () => {
    open('loan_001')
    tab('Scenarios & lenders')
    expect(section('Loan scenarios')).toBeInTheDocument()
    const lenders = within(section('AI recommended lenders')).getByRole('table', {
      name: 'Recommended lenders',
    })
    expect(within(lenders).getAllByRole('columnheader').at(-1)).toHaveTextContent('Action')
    expect(within(lenders).getByText('Assigned')).toBeInTheDocument()
  })

  it('shows the documents with the verifications', () => {
    open('loan_001')
    tab('Documents')
    expect(section('Documents vault')).toHaveTextContent('3 of 9 checklist items received')
  })

  it('shows the conditions with the underwriting result', () => {
    open('loan_002')
    tab('Underwriting')
    expect(section('Condition tracking')).toHaveTextContent('3 open of 4')
    expect(section('AUS result')).toBeInTheDocument()
  })

  it('shows the fraud and compliance checks', () => {
    open('loan_001')
    tab('Compliance')
    expect(section('Fraud & compliance')).toBeInTheDocument()
  })

  it('shows the milestones, and the post-close follow-ups of a closed loan', () => {
    open('loan_005')
    tab('Milestones')
    expect(
      within(section('Loan milestones & post-close retention')).getByRole('table', {
        name: 'Post-close retention',
      }),
    ).toBeInTheDocument()
  })
})

describe('a loan file that is not there', () => {
  it('says not found for an id that does not exist, with a way back', () => {
    open('loan_does_not_exist')
    expect(screen.getByText('Loan file not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to loan files' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('does not show a loan file of another organization', () => {
    open('loan_008')
    expect(screen.getByText('Loan file not found')).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open('loan_001')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('Loan file not found')).not.toBeInTheDocument()
  })
})

describe('editing a loan file', () => {
  const editButton = () => screen.queryByRole('button', { name: 'Edit loan file' })
  async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
    await user.click(screen.getByRole('combobox', { name: label }))
    await user.click(await screen.findByRole('option', { name: option }))
  }

  it('opens for a Team Admin with what the file holds', async () => {
    const user = userEvent.setup()
    open('loan_004')
    await user.click(screen.getByRole('button', { name: 'Edit loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit loan file' })
    expect(dialog).toHaveTextContent('BP-2026-0004, for Robert Chen')
    expect(within(dialog).getByRole('textbox', { name: 'Loan amount' })).toHaveValue('80000')
    expect(within(dialog).getByRole('textbox', { name: 'Interest rate %' })).toHaveValue('8.5')
    expect(within(dialog).getByRole('textbox', { name: 'Street' })).toHaveValue('2210 Elk Meadow Drive')
    expect(within(dialog).getByRole('textbox', { name: 'State' })).toHaveValue('CO')
    expect(within(dialog).getByRole('textbox', { name: 'Credit score' })).toHaveValue('780')
    expect(within(dialog).getByRole('combobox', { name: 'Status' })).toHaveTextContent('Pre-qualification')
    expect(within(dialog).getByRole('combobox', { name: 'Processor' })).toHaveTextContent('Not assigned')
    for (const group of ['Status and team', 'Loan', 'Property', 'Borrower figures', 'Dates'])
      expect(within(dialog).getByRole('group', { name: group })).toBeInTheDocument()
  })

  it('checks the form, then saves: the page, the audit log and the lead’s timeline all show it', async () => {
    const user = userEvent.setup()
    const { store } = open('loan_004')
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(screen.getByRole('button', { name: 'Edit loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit loan file' })

    const amount = within(dialog).getByRole('textbox', { name: 'Loan amount' })
    await user.clear(amount)
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByText('Enter the loan amount in dollars')).toBeInTheDocument()
    expect(store.getState().teamAdminRecords.loanEdits).toEqual({})

    await user.type(amount, '100000')
    const rate = within(dialog).getByRole('textbox', { name: 'Interest rate %' })
    await user.clear(rate)
    await user.type(rate, '7')
    await pick(user, 'Status', 'Processing')
    fireEvent.change(within(dialog).getByLabelText('Expected closing'), { target: { value: '2026-12-18' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit loan file' })).not.toBeInTheDocument(),
    )

    // the page
    expect(hero()).toHaveTextContent('Processing')
    expect(hero()).toHaveTextContent('Step 4 of 7')
    const figures = within(hero()).getByLabelText('Loan figures')
    expect(figures).toHaveTextContent('$100,000')
    expect(figures).toHaveTextContent('7%')
    expect(figures).toHaveTextContent('16.39%')
    expect(figures).toHaveTextContent(/Dec 18, 2026|18 Dec 2026/)
    expect(document.body.textContent).not.toMatch(/NaN|undefined|Invalid Date/)

    // the store: only this file, and never who it belongs to
    const edits = store.getState().teamAdminRecords.loanEdits
    expect(Object.keys(edits)).toEqual(['loan_004'])
    expect(edits.loan_004).toMatchObject({
      loanAmount: 100000,
      interestRatePercent: 7,
      status: 'PROCESSING',
      milestoneNumber: 4,
      expectedClosingDate: '2026-12-18',
    })
    expect(edits.loan_004).not.toHaveProperty('leadId')

    // the audit log and the timeline of the lead
    const logged = store.getState().teamAdminReports.audit
    expect(logged).toHaveLength(audit + 1)
    expect(logged.at(-1)).toMatchObject({ action: 'LOAN_FILE_UPDATED', entityId: 'loan_004' })
    expect(JSON.stringify(logged.at(-1))).toContain('"field":"loanAmount","oldValue":80000,"newValue":100000')
    expect(
      store
        .getState()
        .teamAdminLeads.events.some(
          (e) =>
            e.leadId === 'lead_004' &&
            e.summary.includes('Loan file BP-2026-0004 was updated: status is now Processing'),
        ),
    ).toBe(true)

    // opening the form again shows the new values
    await user.click(screen.getByRole('button', { name: 'Edit loan file' }))
    const again = await screen.findByRole('dialog', { name: 'Edit loan file' })
    expect(within(again).getByRole('textbox', { name: 'Loan amount' })).toHaveValue('100000')
    expect(within(again).getByRole('combobox', { name: 'Status' })).toHaveTextContent('Processing')
  })

  it('saving the form untouched changes nothing and writes nothing', async () => {
    const user = userEvent.setup()
    const { store } = open('loan_001')
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(screen.getByRole('button', { name: 'Edit loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit loan file' })
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit loan file' })).not.toBeInTheDocument(),
    )
    expect(store.getState().teamAdminRecords.loanEdits).toEqual({})
    expect(store.getState().teamAdminReports.audit).toHaveLength(audit)
  })

  it('cancelling keeps the file as it was', async () => {
    const user = userEvent.setup()
    const { store } = open('loan_004')
    await user.click(screen.getByRole('button', { name: 'Edit loan file' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit loan file' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Loan amount' }), '9')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(store.getState().teamAdminRecords.loanEdits).toEqual({})
    expect(within(hero()).getByLabelText('Loan figures')).toHaveTextContent('$80,000')
  })

  it('is offered to a loan officer and a processor, and not to a branch manager, who only reads', () => {
    for (const [role, shown] of [
      ['role_loan_officer', true],
      ['role_loan_processor', true],
      ['role_branch_manager', false],
    ] as const) {
      signIn('user_010', { roleId: role })
      const view = open('loan_004')
      expect(Boolean(editButton()), role).toBe(shown)
      view.unmount()
    }
  })

  it('is dropped by the store for a role that may not change loan files', async () => {
    signIn('user_010', { roleId: 'role_branch_manager' })
    const { store } = open('loan_004')
    await waitFor(() => expect(store.getState().teamAdminActor?.roleId).toBe('role_branch_manager'))
    store.dispatch(loanUpdated({ loanId: 'loan_004', changes: { loanAmount: 1 } }))
    expect(store.getState().teamAdminRecords.loanEdits).toEqual({})
  })

  it('is refused by the store for a file that does not exist, and never changes who a file belongs to', async () => {
    const { store } = open('loan_004')
    await waitFor(() => expect(store.getState().teamAdminActor?.roleId).toBe('role_team_admin'))
    store.dispatch(loanUpdated({ loanId: 'loan_999', changes: { loanAmount: 1 } }))
    expect(store.getState().teamAdminRecords.loanEdits).toEqual({})
    store.dispatch(
      loanUpdated({
        loanId: 'loan_004',
        changes: { leadId: 'lead_001', tenantId: 'tenant_002', loanNumber: 'X', loanAmount: 81000 },
      }),
    )
    expect(store.getState().teamAdminRecords.loanEdits.loan_004).toEqual({ loanAmount: 81000 })
  })
})
