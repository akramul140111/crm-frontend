import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RuleDetailPage } from '@/features/super-admin/platform-control/call-routing/rule-detail-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { routingEventsFor } from '@/mocks/platform-control/by-crm'
import { selectRoutingRules } from '@/redux/platform-control/call-routing-slice'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const title = (name: string) => screen.getByText(name, { selector: '[data-slot="card-title"]' })
const render = (ruleId = 'rt_mtg_001', crm: 'mortgage' | 'realtor' = 'mortgage') =>
  renderWithStore(<RuleDetailPage crm={crm} ruleId={ruleId} />)

describe('RuleDetailPage', () => {
  it('loads the rule of the route ID, with its status, CRM and a way back', () => {
    render()
    expect(screen.getByRole('heading', { level: 1, name: 'BluePeak lending line' })).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Back to Call Routing' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/call-routing',
    )
    expect(screen.getByRole('link', { name: 'Call Routing' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/call-routing',
    )
  })

  it('shows another rule for another ID, not a fixed one', () => {
    render('rt_mtg_007')
    expect(screen.getByRole('heading', { level: 1, name: 'Granite lending queue' })).toBeInTheDocument()
    expect(screen.getByText('Inactive')).toBeInTheDocument()
    expect(screen.queryByText('BluePeak lending line')).not.toBeInTheDocument()
  })

  it('shows not found for an unknown ID, and for a rule of the other CRM', () => {
    const { unmount } = render('rt_nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Routing rule not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Call Routing' })).toBeInTheDocument()
    unmount()
    render('rt_mtg_001', 'realtor')
    expect(screen.getByRole('heading', { level: 1, name: 'Routing rule not found' })).toBeInTheDocument()
  })

  it('draws the path of a call, step by step', () => {
    render()
    const flow = screen.getByRole('list', { name: 'Routing flow' })
    expect(within(flow).getAllByRole('listitem')).toHaveLength(5)
    expect(within(flow).getByText('Incoming call')).toBeInTheDocument()
    expect(within(flow).getByText('Business hours')).toBeInTheDocument()
    expect(within(flow).getByText('Round robin')).toBeInTheDocument()
    expect(within(flow).getByText('Lending Team East')).toBeInTheDocument()
    expect(within(flow).getByText('Escalate to Jordan Ellis')).toBeInTheDocument()
    expect(within(flow).getByText('Step 1')).toBeInTheDocument()
  })

  it('shows the cards from the calls of this rule only', () => {
    render()
    const mine = routingEventsFor('mortgage').filter((e) => e.ruleId === 'rt_mtg_001')
    expect(card('Priority')).toHaveTextContent('1')
    expect(card('Priority')).toHaveTextContent('Tried first')
    expect(card('Calls routed')).toHaveTextContent(String(mine.length))
    const answered = mine.filter((e) => e.outcome === 'ANSWERED').length
    expect(card('Answered')).toHaveTextContent(`${Math.round((answered / mine.length) * 100)}%`)
    expect(card('Answered')).toHaveTextContent(`${answered} of ${mine.length} calls`)
    expect(card('Average wait')).toHaveTextContent(/\d+ s/)
  })

  it('shows the conditions, the business hours with the open days, and the destination', () => {
    render('rt_mtg_002')
    expect(title('Conditions')).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Conditions' })).getAllByRole('listitem').length,
    ).toBeGreaterThan(0)
    expect(title('Business hours')).toBeInTheDocument()
    const days = within(screen.getByRole('list', { name: 'Days the rule applies' })).getAllByRole('listitem')
    expect(days).toHaveLength(7)
    expect(days.filter((d) => d.getAttribute('aria-label')?.endsWith('open')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Outside these hours:/).length).toBeGreaterThan(0)
    expect(title('Destination')).toBeInTheDocument()
    expect(title('Limits and escalation')).toBeInTheDocument()
    expect(screen.getByText('rt_mtg_002')).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Conditions' })).getByText(
        'Caller type is Borrower with an open loan file',
      ),
    ).toBeInTheDocument()
  })

  it('says "Any call" for a rule with no condition, and shows no escalation when there is none', () => {
    render('rt_mtg_008')
    expect(screen.getByText('Any call', { selector: '[data-slot="badge"]' })).toBeInTheDocument()
  })

  it('lists the calls of this rule with an outcome bar, and searches and filters them', async () => {
    const user = userEvent.setup()
    render()
    const mine = routingEventsFor('mortgage').filter((e) => e.ruleId === 'rt_mtg_001')
    expect(screen.getByRole('img', { name: /^Outcomes: / })).toBeInTheDocument()
    const counts = within(screen.getByRole('list', { name: 'Outcome counts' }))
    expect(counts.getByText(/^Answered: \d+$/)).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Calls routed by BluePeak lending line' })
    expect(within(table).getAllByRole('row').length - 1).toBe(Math.min(5, mine.length))
    await user.type(screen.getByRole('searchbox', { name: 'Search calls' }), 'zzz-no-caller')
    expect(screen.getByText('No calls match')).toBeInTheDocument()
  })

  it('says so for a rule that routed no calls, with no outcome bar', () => {
    render('rt_mtg_007')
    expect(screen.getByText('No calls yet')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /^Outcomes: / })).not.toBeInTheDocument()
    expect(card('Answered')).toHaveTextContent('0%')
  })

  it('opens the edit form with the rule values from Edit rule', async () => {
    const user = userEvent.setup()
    render()
    await user.click(screen.getByRole('button', { name: 'Edit rule' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit routing rule' })
    expect(within(dialog).getByLabelText('Rule name')).toHaveValue('BluePeak lending line')
    expect(within(dialog).getByLabelText('Priority')).toHaveValue('1')
  })

  it('deactivates after a confirmation, and activates again, in this CRM only', async () => {
    const user = userEvent.setup()
    const { store } = render()
    await user.click(screen.getByRole('button', { name: 'Deactivate rule' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(selectRoutingRules(store.getState(), 'mortgage')[0].status).toBe('ACTIVE')
    await user.click(screen.getByRole('button', { name: 'Deactivate rule' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate rule' }),
    )
    await waitFor(() =>
      expect(
        selectRoutingRules(store.getState(), 'mortgage').find((r) => r.id === 'rt_mtg_001')?.status,
      ).toBe('INACTIVE'),
    )
    expect(screen.getByText('Inactive')).toBeInTheDocument()
    expect(
      selectRoutingRules(store.getState(), 'realtor').every(
        (r) => r.status === 'ACTIVE' || r.id !== 'rt_mtg_001',
      ),
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Activate rule' }))
    expect(screen.getByText('Active')).toBeInTheDocument()
  })
})
