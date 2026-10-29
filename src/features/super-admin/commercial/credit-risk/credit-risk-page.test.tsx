import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { summarizeRisk } from '@/features/super-admin/commercial/credit-risk/credit-risk'
import { CreditRiskPage } from '@/features/super-admin/commercial/credit-risk/credit-risk-page'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { selectRiskRecords } from '@/redux/commercial/commercial-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const data = (crm: 'mortgage' | 'realtor') => initialCrmCommercialData(crm)
const CAPTION = (label: string) => `Credit-risk records of the ${label}`
const record = (store: ReturnType<typeof renderWithStore>['store'], id: string) =>
  selectRiskRecords(store.getState(), id.startsWith('risk_m') ? 'mortgage' : 'realtor').find(
    (r) => r.id === id,
  )!

async function open(user: ReturnType<typeof userEvent.setup>, id: string) {
  await user.click(screen.getByRole('button', { name: id }))
  return screen.findByRole('dialog')
}

describe('CreditRiskPage', () => {
  it('names the page and the CRM, and says the scores are simulated', () => {
    renderWithStore(<CreditRiskPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Advanced Credit Risk' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByText('Simulated risk, no real lock')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Risk (simulated)' })).toBeInTheDocument()
  })

  it('shows cards that match the records', () => {
    renderWithStore(<CreditRiskPage crm="mortgage" />)
    const s = summarizeRisk(data('mortgage').risks)
    expect(cardValue('Risk records')).toBe(String(s.total))
    expect(cardValue('High risk')).toBe(String(s.high))
    expect(cardValue('Medium risk')).toBe(String(s.medium))
    expect(cardValue('Low risk')).toBe(String(s.low))
    expect(cardValue('Pending reviews')).toBe(String(s.pendingReviews))
    expect(cardValue('Escalated')).toBe(String(s.escalated))
  })

  it('keeps each CRM’s records apart', () => {
    const { unmount } = renderWithStore(<CreditRiskPage crm="mortgage" />)
    expect(screen.getByText('Showing 1 to 8 of 9 records')).toBeInTheDocument()
    expect(screen.getAllByText('Granite State Lending').length).toBeGreaterThan(0)
    unmount()
    renderWithStore(<CreditRiskPage crm="realtor" />)
    expect(screen.getByText('Showing 1 to 7 of 7 records')).toBeInTheDocument()
    expect(screen.queryByText('Granite State Lending')).not.toBeInTheDocument()
    expect(screen.getAllByText('Cedar Grove Realty').length).toBeGreaterThan(0)
  })

  it('shows a risk trend chart', () => {
    renderWithStore(<CreditRiskPage crm="mortgage" />)
    expect(screen.getByText('Risk trend', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
  })

  it('lists the highest risk first', () => {
    renderWithStore(<CreditRiskPage crm="mortgage" />)
    expect(rows(CAPTION('Mortgage CRM'))[0]).toHaveTextContent('High')
  })

  it('filters by level, review status, category and reviewer, and searches', async () => {
    const user = userEvent.setup()
    renderWithStore(<CreditRiskPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Risk level' }))
    await user.click(await screen.findByRole('option', { name: 'Low' }))
    expect(screen.getByText(/of 4 records/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Review status' }))
    await user.click(await screen.findByRole('option', { name: 'Escalated' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Risk category' }))
    await user.click(await screen.findByRole('option', { name: 'Auto lock' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Reviewer' }))
    await user.click(await screen.findByRole('option', { name: 'Unassigned' }))
    expect(rows(CAPTION('Mortgage CRM'))).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search risk records' }), 'zzz-nothing')
    expect(screen.getByText('No risk records match')).toBeInTheDocument()
  })

  it('opens a record with its indicators, the automatic action and its history', async () => {
    const user = userEvent.setup()
    renderWithStore(<CreditRiskPage crm="mortgage" />)
    const sheet = await open(user, 'risk_m_001')
    expect(within(sheet).getByText('Simulated score')).toBeInTheDocument()
    expect(within(sheet).getByText('96 of 100')).toBeInTheDocument()
    expect(
      within(sheet).getByText('Outgoing SMS and calls were locked at 100% of the limit.'),
    ).toBeInTheDocument()
    expect(within(sheet).getByText(/Alerts sent at 80%, 95% and 100%/)).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'History' })).toBeInTheDocument()
    expect(within(sheet).getByText('Assigned to Dana Whitfield.')).toBeInTheDocument()
  })

  it('assigns a reviewer, and asks to choose one first', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CreditRiskPage crm="mortgage" />)
    const sheet = await open(user, 'risk_m_004')
    await user.click(within(sheet).getByRole('button', { name: 'Assign' }))
    expect(record(store, 'risk_m_004').reviewerUserId).toBeNull()
    await user.click(within(sheet).getByRole('combobox', { name: 'Reviewer for this record' }))
    await user.click(await screen.findByRole('option', { name: 'Marcus Osei' }))
    await user.click(within(sheet).getByRole('button', { name: 'Assign' }))
    await waitFor(() =>
      expect(record(store, 'risk_m_004')).toMatchObject({
        reviewerUserId: 'user_002',
        reviewStatus: 'IN_REVIEW',
      }),
    )
    expect(record(store, 'risk_m_004').history.at(-1)).toMatchObject({
      type: 'ASSIGNED',
      actorUserId: 'user_001',
    })
    expect(cardValue('Pending reviews')).toBe('5') // open and in review both count as pending
  })

  it('adds a note, and refuses an empty one', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CreditRiskPage crm="mortgage" />)
    const sheet = await open(user, 'risk_m_005')
    await user.click(within(sheet).getByRole('button', { name: 'Add note' }))
    expect(await within(sheet).findByText('Write a note first')).toBeInTheDocument()
    expect(record(store, 'risk_m_005').history).toHaveLength(1)
    await user.type(within(sheet).getByLabelText('Review note'), 'Tenant promised to top up')
    await user.click(within(sheet).getByRole('button', { name: 'Add note' }))
    await waitFor(() =>
      expect(record(store, 'risk_m_005').history.at(-1)).toMatchObject({
        type: 'NOTE',
        note: 'Tenant promised to top up',
      }),
    )
    expect(within(sheet).getByText('Tenant promised to top up')).toBeInTheDocument()
    expect(within(sheet).getByLabelText('Review note')).toHaveValue('')
  })

  it('escalates after a confirmation, and says nobody is notified', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CreditRiskPage crm="mortgage" />)
    await user.click(
      within(screen.getByRole('button', { name: 'risk_m_005' }).closest('tr') as HTMLElement).getByRole(
        'button',
        { name: /^Actions for/ },
      ),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Escalate' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText(/nobody is notified and no account is locked/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(record(store, 'risk_m_005').reviewStatus).toBe('OPEN')
    await user.click(
      within(screen.getByRole('button', { name: 'risk_m_005' }).closest('tr') as HTMLElement).getByRole(
        'button',
        { name: /^Actions for/ },
      ),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Escalate' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Escalate' }))
    await waitFor(() => expect(record(store, 'risk_m_005').reviewStatus).toBe('ESCALATED'))
    expect(cardValue('Escalated')).toBe('2')
  })

  it('marks a record as reviewed only when it has a reviewer, then reopens it', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CreditRiskPage crm="mortgage" />)
    const unassigned = await open(user, 'risk_m_005')
    expect(within(unassigned).queryByRole('button', { name: 'Mark as reviewed' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    const sheet = await open(user, 'risk_m_001')
    await user.click(within(sheet).getByRole('button', { name: 'Mark as reviewed' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark as reviewed' }),
    )
    await waitFor(() => expect(record(store, 'risk_m_001').reviewStatus).toBe('REVIEWED'))
    expect(await within(sheet).findByRole('button', { name: 'Reopen' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Reopen' }))
    await waitFor(() => expect(record(store, 'risk_m_001').reviewStatus).toBe('IN_REVIEW'))
  })

  it('never changes the other CRM’s records', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CreditRiskPage crm="mortgage" />)
    const sheet = await open(user, 'risk_m_005')
    await user.type(within(sheet).getByLabelText('Review note'), 'x')
    await user.click(within(sheet).getByRole('button', { name: 'Add note' }))
    await waitFor(() => expect(record(store, 'risk_m_005').history).toHaveLength(2))
    expect(selectRiskRecords(store.getState(), 'realtor')).toEqual(data('realtor').risks)
  })
})
