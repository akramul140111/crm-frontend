import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/components/ui/sidebar'
import { notificationsFor } from '@/features/notifications/notifications'
import { SuperAdminHeader } from '@/features/super-admin/layout/super-admin-header'
import { makeStore } from '@/redux/store'

const push = vi.fn()
const replace = vi.fn()
let pathname = '/super-admin/mortgage/dashboard'
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
}))

const SUPER_ADMIN = {
  id: 'user_001',
  fullName: 'Avery Lindqvist',
  email: 'avery@example.com',
  roleName: 'Super Admin',
  title: 'Platform Owner',
}
let sessionUser: typeof SUPER_ADMIN | undefined = SUPER_ADMIN
const logout = vi.fn()
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: sessionUser ? { user: sessionUser } : undefined }),
  useLogoutMutation: () => [logout, { isLoading: false }],
}))

function renderHeader(store = makeStore()) {
  return {
    store,
    ...render(
      <Provider store={store}>
        <SidebarProvider>
          <SuperAdminHeader />
        </SidebarProvider>
      </Provider>,
    ),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  pathname = '/super-admin/mortgage/dashboard'
  sessionUser = SUPER_ADMIN
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
  // cmdk (the command palette) needs these, and jsdom has neither.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  logout.mockReturnValue({ unwrap: () => Promise.resolve() })
})

describe('SuperAdminHeader', () => {
  it('has the sidebar toggle, the search field, theme, notifications, help and the user', () => {
    renderHeader()
    expect(screen.getByRole('button', { name: 'Toggle Sidebar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search across platform' })).toHaveTextContent(
      'Search across platform…',
    )
    expect(screen.getByRole('button', { name: 'Toggle theme' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Notifications/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Help and support' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/support-tickets',
    )
  })

  it('keeps the search bar clear of the sidebar’s collapse button, which overhangs the header', () => {
    renderHeader()
    const search = screen.getByRole('button', { name: 'Search across platform' })
    expect(search.parentElement).toHaveClass('md:pl-6')
  })

  it('shows the user’s role and job title', () => {
    renderHeader()
    expect(screen.getByText('Super Admin')).toBeInTheDocument()
    expect(screen.getByText('Platform Owner')).toBeInTheDocument()
  })

  it('shows a loading label before the session arrives', () => {
    sessionUser = undefined
    renderHeader()
    expect(screen.getByText('Loading…')).toBeInTheDocument()
  })

  it('opens the account menu with the name and Sign out, and signs out', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: /Super Admin/ }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Avery Lindqvist')).toBeInTheDocument()
    await user.click(within(menu).getByRole('menuitem', { name: 'Sign out' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'))
    expect(logout).toHaveBeenCalled()
  })
})

describe('platform search', () => {
  it('opens a palette listing every page', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    expect(await screen.findByPlaceholderText('Search pages…')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Invoices' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Consent Vault' })).toBeInTheDocument()
  })

  it('filters as you type, and goes to the page you pick', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    await user.type(await screen.findByPlaceholderText('Search pages…'), 'invoices')
    expect(screen.queryByRole('option', { name: 'Consent Vault' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Invoices' }))
    expect(push).toHaveBeenCalledWith('/super-admin/mortgage/invoices')
    await waitFor(() => expect(screen.queryByPlaceholderText('Search pages…')).not.toBeInTheDocument())
  })

  it('also finds a page by its section name', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    await user.type(await screen.findByPlaceholderText('Search pages…'), 'compliance')
    expect(screen.getByRole('option', { name: 'Consent Vault' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Invoices' })).not.toBeInTheDocument()
  })

  it('shows only real matches, best first, not scattered-letter matches', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    await user.type(await screen.findByPlaceholderText('Search pages…'), 'consent')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Consent Vault'])
  })

  it('says so when nothing matches', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    await user.type(await screen.findByPlaceholderText('Search pages…'), 'zzzzqqq')
    expect(await screen.findByText('No pages found.')).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })

  it('opens and closes with Ctrl+K', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.keyboard('{Control>}k{/Control}')
    expect(await screen.findByPlaceholderText('Search pages…')).toBeInTheDocument()
    await user.keyboard('{Control>}k{/Control}')
    await waitFor(() => expect(screen.queryByPlaceholderText('Search pages…')).not.toBeInTheDocument())
  })

  it('only offers pages for the selected CRM', async () => {
    const user = userEvent.setup()
    const store = makeStore()
    const { rerender } = renderHeader(store)
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    expect(await screen.findByRole('option', { name: 'Mortgage Data' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    pathname = '/super-admin/realtor/dashboard'
    rerender(
      <Provider store={store}>
        <SidebarProvider>
          <SuperAdminHeader />
        </SidebarProvider>
      </Provider>,
    )
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    expect(await screen.findByRole('option', { name: 'Behavioral Data' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Mortgage Data' })).not.toBeInTheDocument()
  })
})

describe('notifications bell', () => {
  it('shows the unread count in its name and lists the latest notifications', async () => {
    const user = userEvent.setup()
    renderHeader()
    const { items, unread } = notificationsFor('user_001')
    expect(unread).toBeGreaterThan(0)
    const bell = screen.getByRole('button', { name: `Notifications, ${unread} unread` })
    await user.click(bell)
    const menu = await screen.findByRole('menu')
    for (const item of items) expect(within(menu).getByText(item.title)).toBeInTheDocument()
    expect(within(menu).getByText(`${unread} unread`)).toBeInTheDocument()
  })

  it('says you are caught up when there is nothing', async () => {
    sessionUser = { ...SUPER_ADMIN, id: 'user_999' }
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Notifications' }))
    expect(await screen.findByText("You're all caught up.")).toBeInTheDocument()
  })
})

describe('SuperAdminHeader edge', () => {
  it('has a thin border along its bottom, in the same line colour as the sidebar edge, and no shadow', () => {
    renderHeader()
    const header = screen.getByRole('banner')
    expect(header).toHaveClass('border-b', 'border-border')
    expect(header.className.split(/\s+/).some((c) => c.startsWith('shadow'))).toBe(false)
  })

  it('stays pinned to the top while the page scrolls', () => {
    renderHeader()
    expect(screen.getByRole('banner')).toHaveClass('sticky', 'top-0')
  })
})

describe('in the Realtor CRM', () => {
  it('sends the help link and the picked search page to the Realtor URLs', async () => {
    pathname = '/super-admin/realtor/dashboard'
    const user = userEvent.setup()
    renderHeader()
    expect(screen.getByRole('link', { name: 'Help and support' })).toHaveAttribute(
      'href',
      '/super-admin/realtor/support-tickets',
    )
    await user.click(screen.getByRole('button', { name: 'Search across platform' }))
    await user.type(await screen.findByPlaceholderText('Search pages…'), 'invoices')
    await user.click(screen.getByRole('option', { name: 'Invoices' }))
    expect(push).toHaveBeenCalledWith('/super-admin/realtor/invoices')
  })
})
