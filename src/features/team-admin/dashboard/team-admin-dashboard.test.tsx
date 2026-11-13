import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TeamAdminDashboard } from '@/features/team-admin/dashboard/team-admin-dashboard'
import { renderWithStore } from '@/features/team-admin/people/test-utils'
import { makeStore } from '@/redux/store'
import { taskCompleted } from '@/redux/team-admin/tasks-slice'
import { AttentionPanel } from '@/features/team-admin/dashboard/dashboard-widgets'
import { getSessionUser, type SessionUser } from '@/lib/auth/mock-users'

vi.mock('next/navigation', () => ({ usePathname: () => '/team-admin/mortgage/dashboard' }))

// Only the session endpoint is replaced: the users, roles, permissions and sample data are the real ones.
let session: { data?: { user: SessionUser }; isError?: boolean } = {}
vi.mock('@/redux/auth/auth-api', () => ({ useGetSessionQuery: () => session }))

const signIn = (userId: string, patch: Partial<SessionUser> = {}) => {
  const user = getSessionUser(userId)
  if (!user) throw new Error(`no session user ${userId}`)
  session = { data: { user: { ...user, ...patch } } }
}

beforeEach(() => {
  session = {}
  // The charts size themselves from the element; jsdom has no layout.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

describe('TeamAdminDashboard for a Mortgage Team Admin', () => {
  it('welcomes the user and names the organization and the CRM', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.getByRole('heading', { name: /Welcome back, Emily/ })).toBeInTheDocument()
    expect(screen.getByText(/BluePeak Mortgage Group at a glance/)).toBeInTheDocument()
    expect(screen.getByText('Mortgage CRM')).toBeInTheDocument()
  })

  it('shows thirteen headline numbers, Total leads first, each linking to its page in the Mortgage CRM', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    const keyNumbers = screen.getByRole('region', { name: 'Key numbers' })
    const links = within(keyNumbers).getAllByRole('link')
    expect(links).toHaveLength(13)
    expect(links[0]).toHaveTextContent('Total leads')
    expect(links[0]).toHaveAttribute('href', '/team-admin/mortgage/leads')
    expect(within(keyNumbers).getByRole('link', { name: /Active loan files/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files',
    )
    expect(within(keyNumbers).getByRole('link', { name: /Total users/ })).toHaveTextContent('7')
    expect(within(keyNumbers).getByRole('link', { name: /Total teams/ })).toHaveTextContent('3')
    expect(within(keyNumbers).getByRole('link', { name: /Total revenue/ })).toHaveTextContent('$4.2K')
  })

  it('shows loan files and no listings, and every panel', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.getByText('Loan files by status')).toBeInTheDocument()
    expect(screen.queryByText('Listings by status')).not.toBeInTheDocument()
    expect(screen.queryByText('Active listings')).not.toBeInTheDocument()
    for (const title of [
      'Lead flow',
      'Needs your attention',
      'Leads by pipeline stage',
      'Lead sources',
      'Team at work',
      'Coming up',
      'Recent activity',
      'Seats and team today',
    ]) {
      expect(screen.getByText(title), title).toBeInTheDocument()
    }
  })

  it('lists what needs attention, each opening its page', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.getByRole('link', { name: /Overdue tasks/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/tasks',
    )
    expect(screen.getByRole('link', { name: /Open escalations/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/sla-escalations',
    )
  })

  it('follows the Tasks page: finishing the late tasks takes "Overdue tasks" off the list', () => {
    signIn('user_010')
    const store = makeStore()
    for (const t of store.getState().teamAdminTasks.tasks)
      if (t.tenantId === 'tenant_001' && t.status === 'OVERDUE')
        store.dispatch(
          taskCompleted({ id: t.id, byUserId: 'user_010', at: '2026-10-20T16:00:00Z', note: '' }),
        )
    renderWithStore(<TeamAdminDashboard crm="mortgage" />, store)
    expect(screen.queryByRole('link', { name: /Overdue tasks/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open escalations/ })).toBeInTheDocument()
  })

  it('offers quick links to the pages the role can use', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.getByRole('link', { name: 'Leads' })).toHaveAttribute('href', '/team-admin/mortgage/leads')
    expect(screen.getByRole('link', { name: 'Invite a user' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/invitations',
    )
  })

  it('shows the AI, SMS and voice call credits with what is used, one of them over its limit', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    const credits = screen.getByRole('region', { name: 'Credits' })
    const cards = within(credits).getAllByText(/ credits$/)
    expect(cards.map((c) => c.textContent)).toEqual(['AI credits', 'SMS credits', 'Voice call credits'])
    expect(within(credits).getByText(/887,500/)).toBeInTheDocument()
    expect(within(credits).getByText('612,500 left')).toBeInTheDocument()
    expect(within(credits).getByText('160 over')).toBeInTheDocument()
    expect(within(credits).getByRole('progressbar', { name: 'Voice call credits used' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
  })

  it('lists the add-ons and the optional modules in use', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    const addOns = screen
      .getByText('Add-ons in use', { selector: '[data-slot="card-title"]' })
      .closest('[data-slot="modules-panel"]')
    expect(addOns).not.toBeNull()
    expect(within(addOns as HTMLElement).getByText('E-Signature')).toBeInTheDocument()
    expect(within(addOns as HTMLElement).getByText('AI Nurture Bot')).toBeInTheDocument()
    const optional = screen
      .getByText('Optional modules in use', { selector: '[data-slot="card-title"]' })
      .closest('[data-slot="modules-panel"]') as HTMLElement
    expect(within(optional).getByText('AI Voice')).toBeInTheDocument()
    expect(within(optional).getAllByText('Trial')).toHaveLength(1)
    expect(within(optional).getAllByText('Active')).toHaveLength(1)
    expect(within(optional).getAllByText(/Up to [0-9,]+/).length).toBeGreaterThan(0)
  })
})

describe('TeamAdminDashboard for a Realtor Team Admin', () => {
  it('shows listings and deals, not loan files', () => {
    signIn('user_020')
    renderWithStore(<TeamAdminDashboard crm="realtor" />)
    expect(screen.getByRole('heading', { name: /Welcome back, Rachel/ })).toBeInTheDocument()
    expect(screen.getByText('Listings by status')).toBeInTheDocument()
    expect(screen.getByText('Active listings')).toBeInTheDocument()
    expect(screen.getByText('Offers awaiting reply')).toBeInTheDocument()
    expect(screen.queryByText('Loan files by status')).not.toBeInTheDocument()
    expect(screen.queryByText('Active loan files')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Active listings/ })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions',
    )
  })

  it('puts Total leads first, linking to the Realtor CRM leads page', () => {
    signIn('user_020')
    renderWithStore(<TeamAdminDashboard crm="realtor" />)
    const links = within(screen.getByRole('region', { name: 'Key numbers' })).getAllByRole('link')
    expect(links[0]).toHaveTextContent('Total leads')
    expect(links[0]).toHaveAttribute('href', '/team-admin/realtor/leads')
  })

  it('lists the overdue tasks of the Realtor organization instead of saying all is clear', () => {
    signIn('user_020')
    renderWithStore(<TeamAdminDashboard crm="realtor" />)
    expect(screen.getByRole('link', { name: /Overdue tasks/ })).toHaveAttribute(
      'href',
      '/team-admin/realtor/tasks',
    )
    expect(screen.queryByText(/All clear/)).not.toBeInTheDocument()
  })

  it('says "1 thing" for one item and "2 things" for more', () => {
    const item = (id: string, count: number) => ({
      id,
      label: id,
      count,
      tone: 'danger' as const,
      href: '/team-admin/tasks',
      permission: 'task:read',
    })
    const one = renderWithStore(<AttentionPanel crm="realtor" items={[item('a', 3)]} />)
    expect(screen.getByText('1 thing to look at today.')).toBeInTheDocument()
    one.unmount()
    renderWithStore(<AttentionPanel crm="realtor" items={[item('a', 3), item('b', 1)]} />)
    expect(screen.getByText('2 things to look at today.')).toBeInTheDocument()
  })

  it('says all is clear when nothing needs attention', () => {
    const none = [
      {
        id: 'overdue-tasks',
        label: 'Overdue tasks',
        count: 0,
        tone: 'danger',
        href: '/team-admin/tasks',
        permission: 'task:read',
      },
    ] as const
    renderWithStore(<AttentionPanel crm="realtor" items={none} />)
    expect(screen.getByText(/All clear/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Overdue tasks/ })).not.toBeInTheDocument()
  })
})

describe('TeamAdminDashboard for an organization with no add-ons', () => {
  it('shows no add-on or optional module panel, and says none are switched on', () => {
    // Cedar Grove Realty is on a trial of the Realtor CRM with only the core modules.
    signIn('user_050')
    renderWithStore(<TeamAdminDashboard crm="realtor" />)
    expect(
      screen.queryByText('Add-ons in use', { selector: '[data-slot="card-title"]' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Optional modules in use', { selector: '[data-slot="card-title"]' }),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText('None switched on')).toHaveLength(2)
  })
})

describe('TeamAdminDashboard by permission', () => {
  it('leaves out the cards and panels a role has no permission for', () => {
    // Same organization, but a role without loan file, report, user, wallet or invoice permissions.
    signIn('user_010', { roleId: 'role_assistant' })
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.queryByText('Loan files by status')).not.toBeInTheDocument()
    expect(screen.queryByText('Team at work')).not.toBeInTheDocument()
    expect(screen.queryByText('Seats and team today')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Credits' })).not.toBeInTheDocument()
    expect(screen.queryByText('Total users')).not.toBeInTheDocument()
    expect(screen.queryByText('Total revenue')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Add-ons in use', { selector: '[data-slot="card-title"]' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Invite a user' })).not.toBeInTheDocument()
    // What the role may read is still there.
    expect(screen.getByText('Lead flow')).toBeInTheDocument()
    expect(screen.getByText('Open tasks')).toBeInTheDocument()
    expect(screen.queryByText(/Credit wallets at their limit/)).not.toBeInTheDocument()
  })

  it('shows no figures at all, and no crash, to a role with no permission', () => {
    signIn('user_010', { roleId: 'role_does_not_exist' })
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.getByRole('heading', { name: /Welcome back/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Key numbers' })).not.toBeInTheDocument()
    expect(screen.queryByText('Lead flow')).not.toBeInTheDocument()
    expect(screen.queryByText('Needs your attention')).not.toBeInTheDocument()
  })
})

describe('TeamAdminDashboard while there is no session', () => {
  it('shows a loading state while the session loads', () => {
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.getByRole('status', { name: 'Loading page' })).toBeInTheDocument()
    expect(screen.queryByText(/Welcome back/)).not.toBeInTheDocument()
  })

  it('shows nothing of the dashboard to another role', () => {
    signIn('user_001')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    expect(screen.queryByText(/Welcome back/)).not.toBeInTheDocument()
  })
})

describe('the charts in the corner of the cards', () => {
  it('draws a chart and the change on the cards that count things over time', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    const keyNumbers = screen.getByRole('region', { name: 'Key numbers' })
    const leads = within(keyNumbers).getByRole('link', { name: /Total leads/ })
    expect(leads.querySelector('[data-slot="stat-spark"]')).not.toBeNull()
    expect(leads).toHaveTextContent('vs the 4 weeks before')
  })
  it('draws none on a card that is not a count over time', () => {
    signIn('user_010')
    renderWithStore(<TeamAdminDashboard crm="mortgage" />)
    const keyNumbers = screen.getByRole('region', { name: 'Key numbers' })
    expect(
      within(keyNumbers)
        .getByRole('link', { name: /Total revenue/ })
        .querySelector('[data-slot="stat-spark"]'),
    ).toBeNull()
  })
})
