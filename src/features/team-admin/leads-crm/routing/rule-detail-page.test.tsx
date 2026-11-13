import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RuleDetailPage } from '@/features/team-admin/leads-crm/routing/rule-detail-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const open = (id: string) => renderWithStore(<RuleDetailPage ruleId={id} />)
const section = (name: string) => screen.getByRole('region', { name })
const hero = () => document.querySelector('[data-slot="rule-hero"]') as HTMLElement
const kpis = () => within(hero()).getByLabelText('How the rule has done')

describe('the top of a routing rule', () => {
  beforeEach(() => signIn('user_010'))

  it('says what the rule is, whether it is on, and where it stands in the order', () => {
    open('routing_rule_002')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Speed-to-lead: API leads call within 5 min' }),
    ).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Speed to lead')
    expect(hero()).toHaveTextContent('On')
    expect(hero()).toHaveTextContent('Tried first of 4')
    expect(hero()).toHaveTextContent('Lending Team East')
    expect(hero()).toHaveTextContent('Created by')
  })

  it('says a rule further down was tried number so and so', () => {
    open('routing_rule_001')
    expect(hero()).toHaveTextContent('Tried number 3 of 4')
  })

  it('shows how the rule has done', () => {
    open('routing_rule_002')
    expect(kpis()).toHaveTextContent('Leads routed')
    expect(kpis()).toHaveTextContent('7')
    expect(kpis()).toHaveTextContent('Avg first response')
    expect(kpis()).toHaveTextContent('Last routed')
  })

  it('shows the numbers of a rule that routed a single lead', () => {
    open('routing_rule_003')
    expect(kpis()).toHaveTextContent('1')
  })

  it('has breadcrumbs and a way back to Lead Routing', () => {
    open('routing_rule_002')
    const crumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Lead Routing' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-routing',
    )
    expect(within(hero()).getByRole('link', { name: 'Back to Lead Routing' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-routing',
    )
  })
})

describe('what the rule does', () => {
  beforeEach(() => signIn('user_010'))

  it('explains the method and when the rule is used', () => {
    open('routing_rule_002')
    const s = section('How this rule works')
    expect(s).toHaveTextContent('Sends fast-moving leads to whoever can call within minutes.')
    expect(s).toHaveTextContent('API intake, Paid ads')
    expect(s).toHaveTextContent('5 minutes')
    expect(s).toHaveTextContent('On: it is tried for new leads')
  })

  it('shows the overflow limit, and says when a rule is off', async () => {
    const user = userEvent.setup()
    open('routing_rule_003')
    expect(section('How this rule works')).toHaveTextContent('40 open leads each')
    await user.click(
      screen.getByRole('switch', { name: 'Overflow to Branch Manager when LO at capacity is on' }),
    )
    expect(section('How this rule works')).toHaveTextContent('Off: it is skipped')
    expect(hero()).toHaveTextContent('Off')
  })

  it('says every lead for a rule with no condition', () => {
    open('routing_rule_001')
    expect(section('How this rule works')).toHaveTextContent('Every lead')
  })
})

describe('the leads a rule routed', () => {
  beforeEach(() => signIn('user_010'))

  it('lists them with who got them, the source and how they are going', () => {
    open('routing_rule_002')
    const table = within(section('Leads routed by this rule')).getByRole('table', { name: 'Routed leads' })
    expect(within(table).getAllByRole('row')).toHaveLength(8)
    expect(within(table).getByText('Carlos Mendez')).toBeInTheDocument()
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Lead', 'Given to', 'Source', 'Status', 'Routed', 'First response'])
  })

  it('links each lead to its own page', () => {
    open('routing_rule_001')
    const link = screen.getByRole('link', { name: 'Diane Holloway' })
    expect(link.getAttribute('href')).toMatch(/^\/team-admin\/mortgage\/leads\/lead_/)
  })

  it('lists the newest first', () => {
    open('routing_rule_004')
    const times = within(section('Leads routed by this rule'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[4].textContent ?? '')
      .map((t) => Date.parse(t))
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })
})

describe('who gets leads, and the order', () => {
  beforeEach(() => signIn('user_010'))

  it('lists the people with what the rule gave them and what they have open', () => {
    open('routing_rule_002')
    const people = within(section('Who gets leads')).getByRole('list', { name: 'People on this rule' })
    const items = within(people).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Sofia Martinez')
    expect(items[0]).toHaveTextContent('1 routed by this rule · 4 open now')
    expect(items[1]).toHaveTextContent('Liam Okafor')
    expect(items[1]).toHaveTextContent('6 routed by this rule')
  })

  it('says when no one is set to receive leads', () => {
    open('routing_rule_004')
    expect(section('Who gets leads')).toHaveTextContent('No one is set to receive leads.')
  })

  it('lists every rule in the order tried, the open one marked, the others links to their pages', () => {
    open('routing_rule_001')
    const order = within(section('Order of the rules')).getByRole('list', { name: 'Routing order' })
    const items = within(order).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[0]).toHaveTextContent('Speed-to-lead')
    expect(
      within(items[2]).getByText('Mortgage round robin - Lending Team East').closest('[aria-current="page"]'),
    ).not.toBeNull()
    expect(within(items[0]).getByRole('link')).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-routing/routing_rule_002',
    )
  })

  it('moves the rule up and down in the order, and disables the ends', async () => {
    const user = userEvent.setup()
    const { store } = open('routing_rule_002')
    const name = 'Speed-to-lead: API leads call within 5 min'
    expect(screen.getByRole('button', { name: 'Move ' + name + ' up' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Move ' + name + ' down' }))
    expect(hero()).toHaveTextContent('Tried number 2 of 4')
    const rule = store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_002')
    expect(rule?.priority).toBe(2)
    expect(screen.getByRole('button', { name: 'Move ' + name + ' up' })).toBeEnabled()
  })
})

describe('changing a rule', () => {
  beforeEach(() => signIn('user_010'))

  it('edits the rule from its page, and the page shows the change', async () => {
    const user = userEvent.setup()
    const { store } = open('routing_rule_001')
    await user.click(screen.getByRole('button', { name: 'Edit rule' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit routing rule' })
    const name = within(dialog).getByRole('textbox', { name: 'Rule name' })
    await user.clear(name)
    await user.type(name, 'Round robin, renamed')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { level: 1, name: 'Round robin, renamed' })).toBeInTheDocument()
    expect(store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_001')?.name).toBe(
      'Round robin, renamed',
    )
  })

  it('turns the rule off and on with the switch', async () => {
    const user = userEvent.setup()
    const { store } = open('routing_rule_001')
    const sw = screen.getByRole('switch', { name: /is on$/ })
    await user.click(sw)
    expect(store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_001')?.isActive).toBe(
      false,
    )
    await user.click(sw)
    expect(store.getState().teamAdminLeads.rules.find((r) => r.id === 'routing_rule_001')?.isActive).toBe(
      true,
    )
  })

  it('offers no edit, switch or move to a role without permission to update rules', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('routing_rule_001')
    expect(screen.queryByRole('button', { name: 'Edit rule' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Move / })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})

describe('the Realtor CRM', () => {
  it('shows a rule of the Realtor CRM on its page', () => {
    pathHolder.current = '/team-admin/realtor/lead-routing/routing_rule_007'
    signIn('user_020')
    open('routing_rule_007')
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(within(hero()).getByRole('link', { name: 'Back to Lead Routing' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/lead-routing',
    )
  })
})

describe('a rule that is not there', () => {
  beforeEach(() => signIn('user_010'))

  it('says not found for an id that does not exist, with a way back', () => {
    open('routing_rule_does_not_exist')
    expect(screen.getByText('Routing rule not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Lead Routing' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-routing',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('does not show a rule of another organization', () => {
    open('routing_rule_005')
    expect(screen.getByText('Routing rule not found')).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open('routing_rule_001')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('Routing rule not found')).not.toBeInTheDocument()
  })
})
