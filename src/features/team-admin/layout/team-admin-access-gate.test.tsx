import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TeamAdminAccessGate } from '@/features/team-admin/layout/team-admin-access-gate'
import { getSessionUser, type SessionUser } from '@/lib/auth/mock-users'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'

let pathname = '/team-admin/mortgage/leads'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

let session: { data?: { user: SessionUser }; isError?: boolean } = {}
vi.mock('@/redux/auth/auth-api', () => ({ useGetSessionQuery: () => session }))

const signIn = (userId: string, patch: Partial<SessionUser> = {}) => {
  const user = getSessionUser(userId)
  if (!user) throw new Error(`no session user ${userId}`)
  session = { data: { user: { ...user, ...patch } } }
}

const renderGate = () =>
  render(
    <Provider store={makeStore()}>
      <TeamAdminAccessGate>
        <p>page content</p>
      </TeamAdminAccessGate>
    </Provider>,
  )

beforeEach(() => {
  pathname = '/team-admin/mortgage/leads'
  session = {}
})

describe('TeamAdminAccessGate', () => {
  it('shows a loading state, not the page, while the session loads', () => {
    renderGate()
    expect(screen.getByRole('status', { name: 'Loading page' })).toBeInTheDocument()
    expect(screen.queryByText('page content')).not.toBeInTheDocument()
  })

  it('asks to sign in again when there is no session', () => {
    session = { isError: true }
    renderGate()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended')
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login')
    expect(screen.queryByText('page content')).not.toBeInTheDocument()
  })

  it('keeps another role out, and points it to its own dashboard', () => {
    signIn('user_001')
    renderGate()
    expect(screen.getByRole('alert')).toHaveTextContent('This area is for Team Admins')
    expect(screen.getByRole('link', { name: 'Go to your dashboard' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/dashboard',
    )
    expect(screen.queryByText('page content')).not.toBeInTheDocument()
  })

  it('shows the page to a Team Admin who has its permission', () => {
    signIn('user_010')
    renderGate()
    expect(screen.getByText('page content')).toBeInTheDocument()
  })

  it('says no CRM is on for an organization that has none', () => {
    signIn('user_070')
    renderGate()
    expect(screen.getByRole('alert')).toHaveTextContent('No CRM is switched on')
    expect(screen.queryByText('page content')).not.toBeInTheDocument()
  })

  it('does not open a CRM the organization has not switched on, and offers the one it has', () => {
    signIn('user_010')
    pathname = '/team-admin/realtor/leads'
    renderGate()
    expect(screen.getByRole('alert')).toHaveTextContent('Realtor CRM is not available')
    expect(screen.getByRole('link', { name: 'Open the Mortgage CRM' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/dashboard',
    )
    expect(screen.queryByText('page content')).not.toBeInTheDocument()
  })

  it('does not open a page the role has no permission for, even by its URL', () => {
    signIn('user_010', { roleId: 'role_assistant' })
    pathname = '/team-admin/mortgage/audit-logs'
    renderGate()
    expect(screen.getByRole('alert')).toHaveTextContent('You do not have access to this page')
    expect(screen.queryByText('page content')).not.toBeInTheDocument()
  })

  it('lets a page that is not in the navigation through to the page, which decides what to show', () => {
    signIn('user_010')
    pathname = '/team-admin/mortgage/leads/lead_001'
    renderGate()
    expect(screen.getByText('page content')).toBeInTheDocument()
  })
})
