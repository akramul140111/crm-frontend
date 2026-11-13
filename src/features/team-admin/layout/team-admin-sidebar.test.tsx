import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/components/ui/sidebar'
import { TeamAdminSidebar } from '@/features/team-admin/layout/team-admin-sidebar'
import { TEAM_ADMIN_NAV } from '@/features/team-admin/navigation/nav-config'
import { getSessionUser, type SessionUser } from '@/lib/auth/mock-users'
import { makeStore } from '@/redux/store'

let pathname = '/team-admin/mortgage/dashboard'
const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push }),
}))

// The session endpoint is the only thing replaced: the users, roles, permissions and module activations are the real data.
let session: { data?: { user: SessionUser }; isError?: boolean } = {}
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => session,
  useLogoutMutation: () => [vi.fn(), { isLoading: false }],
}))

const signIn = (userId: string, patch: Partial<SessionUser> = {}) => {
  const user = getSessionUser(userId)
  if (!user) throw new Error(`no session user ${userId}`)
  session = { data: { user: { ...user, ...patch } } }
}

// user_010: Mortgage-only organization. user_020: Realtor-only. user_040: both CRMs. user_070: suspended organization.
const MORTGAGE_ADMIN = 'user_010'
const REALTOR_ADMIN = 'user_020'
const BOTH_ADMIN = 'user_040'
const SUSPENDED_ADMIN = 'user_070'

function renderSidebar(defaultOpen = true) {
  const store = makeStore()
  const tree = (
    <Provider store={store}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <TeamAdminSidebar />
      </SidebarProvider>
    </Provider>
  )
  return { store, ...render(tree) }
}

const openSection = async (label: string) => {
  const trigger = screen.getByRole('button', { name: label })
  if (trigger.getAttribute('aria-expanded') !== 'true') await userEvent.click(trigger)
}

beforeEach(() => {
  pathname = '/team-admin/mortgage/dashboard'
  session = {}
  push.mockClear()
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
})

describe('TeamAdminSidebar for a signed-in Team Admin', () => {
  it('shows the logo and the Dashboard link, with no organization box or CRM selector', () => {
    signIn(MORTGAGE_ADMIN)
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Leadgenerator CRM, Team Admin dashboard' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/dashboard',
    )
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/dashboard',
    )
    expect(screen.queryByText('BluePeak Mortgage Group')).not.toBeInTheDocument()
    expect(screen.queryByText('Current CRM')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Switch CRM/ })).not.toBeInTheDocument()
  })

  it('lists all 12 sections to a Team Admin who has the permissions and modules', () => {
    signIn(BOTH_ADMIN)
    renderSidebar()
    const labels = TEAM_ADMIN_NAV.map((g) => g.label)
    expect(labels).toHaveLength(12)
    // Help & Support, AI-module sections and the rest are all there for an organization with the modules on.
    for (const label of labels) expect(screen.getByRole('button', { name: label }), label).toBeInTheDocument()
  })

  it('shows no Super Admin or White Label Admin navigation', () => {
    signIn(MORTGAGE_ADMIN)
    renderSidebar()
    for (const label of [
      'Tenants',
      'White Label Partners',
      'Platform & Ecosystem Control',
      'Commercial Management',
    ]) {
      expect(screen.queryByText(label), label).not.toBeInTheDocument()
    }
  })

  it('opens the section of the current page and highlights the page', async () => {
    signIn(MORTGAGE_ADMIN)
    pathname = '/team-admin/mortgage/leads'
    renderSidebar()
    expect(screen.getByRole('button', { name: 'Leads & CRM' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Leads' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Lead Routing' })).not.toHaveAttribute('aria-current')
  })

  it('marks the Dashboard as the current page on the dashboard', () => {
    signIn(MORTGAGE_ADMIN)
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  it('puts Users & Teams right after the Dashboard, before every other section', () => {
    signIn(BOTH_ADMIN)
    renderSidebar()
    const dashboard = screen.getByRole('link', { name: 'Dashboard' })
    const users = screen.getByRole('button', { name: 'Users & Teams' })
    const leads = screen.getByRole('button', { name: 'Leads & CRM' })
    expect(dashboard.compareDocumentPosition(users) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(users.compareDocumentPosition(leads) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('works as an accordion: opening a section closes the one that was open', async () => {
    signIn(MORTGAGE_ADMIN)
    pathname = '/team-admin/mortgage/leads'
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: 'Communications' }))
    expect(screen.getByRole('button', { name: 'Communications' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Leads & CRM' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('collapses to an icon bar and expands again', async () => {
    signIn(MORTGAGE_ADMIN)
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(await screen.findByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    // In the icon bar each section is an icon button with its name.
    expect(screen.getByRole('button', { name: 'Leads & CRM' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(await screen.findByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
  })
})

describe('TeamAdminSidebar by CRM', () => {
  it('shows Mortgage-only pages in the Mortgage CRM and not Realtor-only ones', async () => {
    signIn(BOTH_ADMIN)
    pathname = '/team-admin/mortgage/dashboard'
    renderSidebar()
    await openSection('Leads & CRM')
    expect(screen.getByRole('link', { name: 'Loan Files' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/loan-files',
    )
    expect(screen.queryByRole('link', { name: 'Listings & Transactions' })).not.toBeInTheDocument()
    await openSection('Partners & Lenders')
    expect(screen.getByRole('link', { name: 'Lenders' })).toBeInTheDocument()
  })

  it('shows Realtor-only pages in the Realtor CRM and not Mortgage-only ones', async () => {
    signIn(BOTH_ADMIN)
    pathname = '/team-admin/realtor/dashboard'
    renderSidebar()
    await openSection('Leads & CRM')
    expect(screen.getByRole('link', { name: 'Listings & Transactions' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/listings-transactions',
    )
    expect(screen.queryByRole('link', { name: 'Loan Files' })).not.toBeInTheDocument()
    await openSection('Partners & Lenders')
    expect(screen.queryByRole('link', { name: 'Lenders' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Referral Partners' })).toBeInTheDocument()
  })

  it('keeps common pages in both CRMs', async () => {
    signIn(BOTH_ADMIN)
    for (const crm of ['mortgage', 'realtor']) {
      pathname = `/team-admin/${crm}/users`
      const { unmount } = renderSidebar()
      await openSection('Users & Teams')
      expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', `/team-admin/${crm}/users`)
      unmount()
    }
  })

  it('has no CRM switch: each Team Admin works in the one CRM of their URL', () => {
    signIn(BOTH_ADMIN)
    renderSidebar()
    expect(screen.queryByRole('button', { name: /Switch CRM/ })).not.toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })

  it('keeps a Mortgage-only organization in the Mortgage CRM, even from the Realtor URL', async () => {
    signIn(MORTGAGE_ADMIN)
    pathname = '/team-admin/realtor/dashboard'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/dashboard',
    )
    await openSection('Leads & CRM')
    expect(screen.getByRole('link', { name: 'Loan Files' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Listings & Transactions' })).not.toBeInTheDocument()
  })

  it('puts a Realtor-only organization in the Realtor CRM, even from the Mortgage URL', async () => {
    signIn(REALTOR_ADMIN)
    pathname = '/team-admin/dashboard'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/dashboard',
    )
    await openSection('Leads & CRM')
    expect(screen.getByRole('link', { name: 'Listings & Transactions' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Loan Files' })).not.toBeInTheDocument()
  })
})

describe('TeamAdminSidebar by permission and module', () => {
  it('leaves out the pages and sections a role has no permission for', async () => {
    // Same organization, but a role that has no user, role, audit or billing permission.
    signIn(MORTGAGE_ADMIN, { roleId: 'role_assistant' })
    pathname = '/team-admin/mortgage/leads'
    renderSidebar()
    expect(screen.queryByRole('button', { name: 'Users & Teams' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Wallet & Billing' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Organization Settings' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Leads' })).toBeInTheDocument()
    // Tasks and Announcements & Meetings need no permission beyond their own, so that section stays.
    expect(screen.getByRole('button', { name: 'Tasks & Collaboration' })).toBeInTheDocument()
  })

  it('hides the pages of modules the organization has not switched on', async () => {
    // Cedar Grove Realty is on a trial of the Realtor CRM, with no AI or email marketing module.
    signIn('user_050')
    pathname = '/team-admin/realtor/dashboard'
    renderSidebar()
    await openSection('Communications')
    expect(screen.queryByRole('link', { name: 'AI Draft Approvals' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Team Inbox' })).toBeInTheDocument()
    await openSection('Outreach & Compliance')
    expect(screen.queryByRole('link', { name: 'Campaigns' })).not.toBeInTheDocument()
    await openSection('Reports & Audit')
    expect(screen.queryByRole('link', { name: 'AI Agent Performance' })).not.toBeInTheDocument()
    // HR tracking is on (trial), so its section stays.
    expect(screen.getByRole('button', { name: 'HR & Attendance' })).toBeInTheDocument()
  })

  it('shows the pages of modules the organization has switched on', async () => {
    signIn(MORTGAGE_ADMIN)
    renderSidebar()
    await openSection('Communications')
    expect(screen.getByRole('link', { name: 'AI Draft Approvals' })).toBeInTheDocument()
    await openSection('Outreach & Compliance')
    expect(screen.getByRole('link', { name: 'Campaigns' })).toBeInTheDocument()
  })
})

describe('TeamAdminSidebar when there is no navigation to show', () => {
  it('shows loading rows while the session loads, and no sections', () => {
    session = {}
    renderSidebar()
    expect(screen.getByRole('status', { name: 'Loading navigation' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leads & CRM' })).not.toBeInTheDocument()
  })

  it('shows no sections when the session failed', () => {
    session = { isError: true }
    renderSidebar()
    expect(screen.queryByRole('button', { name: 'Leads & CRM' })).not.toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Loading navigation' })).not.toBeInTheDocument()
  })

  it('shows no Team Admin navigation to a user of another role', () => {
    signIn('user_001')
    renderSidebar()
    expect(screen.queryByRole('button', { name: 'Leads & CRM' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
  })

  it('says so when the organization has no CRM switched on', () => {
    signIn(SUSPENDED_ADMIN)
    renderSidebar()
    expect(screen.getByText('No CRM is switched on for this account.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leads & CRM' })).not.toBeInTheDocument()
  })

  it('highlights nothing, and does not crash, for a path outside the navigation', () => {
    signIn(MORTGAGE_ADMIN)
    pathname = '/team-admin/mortgage/not-a-page'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
    // With no current page the first section opens, and that is Users & Teams, right after the Dashboard.
    expect(screen.getByRole('button', { name: 'Users & Teams' })).toHaveAttribute('aria-expanded', 'true')
  })
})
