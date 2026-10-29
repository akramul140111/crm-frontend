import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/components/ui/sidebar'
import { SUPER_ADMIN_NAV } from '@/features/super-admin/navigation/nav-config'
import { SuperAdminSidebar } from '@/features/super-admin/layout/super-admin-sidebar'
import { makeStore } from '@/redux/store'
import { setCrm } from '@/redux/workspace/workspace-slice'

let pathname = '/super-admin/mortgage/dashboard'
const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push }),
}))

function renderSidebar(store = makeStore(), defaultOpen = true) {
  const tree = (node: ReactNode) => (
    <Provider store={store}>
      <SidebarProvider defaultOpen={defaultOpen}>{node}</SidebarProvider>
    </Provider>
  )
  const view = render(tree(<SuperAdminSidebar />))
  return { store, ...view, rerenderSidebar: () => view.rerender(tree(<SuperAdminSidebar />)) }
}

beforeEach(() => {
  pathname = '/super-admin/mortgage/dashboard'
  push.mockClear()
  // jsdom has no matchMedia, which the sidebar uses to detect mobile.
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

describe('SuperAdminSidebar header', () => {
  it('shows the name as a text logo, linking to the dashboard, and the current CRM', () => {
    renderSidebar()
    const home = screen.getByRole('link', { name: 'Leadgenerator CRM, Super Admin dashboard' })
    expect(home).toHaveAttribute('href', '/super-admin/mortgage/dashboard')
    expect(within(home).getByText('Leadgenerator')).toBeInTheDocument()
    expect(within(home).getByText('CRM')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Current CRM: Mortgage CRM/ })).toHaveTextContent('Mortgage')
  })

  it('has no logo image in the sidebar', () => {
    renderSidebar()
    const header = document.querySelector('[data-slot="sidebar-header"]') as HTMLElement
    expect(header.querySelector('img')).toBeNull()
    expect(screen.queryByRole('img', { name: 'CLIQ CRM' })).not.toBeInTheDocument()
  })

  it('centres the name, with a line under it across the full width of the sidebar', () => {
    renderSidebar()
    const home = screen.getByRole('link', { name: 'Leadgenerator CRM, Super Admin dashboard' })
    expect(home).toHaveClass('justify-center', 'border-b', 'border-sidebar-border', 'w-full')
    // As tall as the page header (h-16), so the two lines meet; square, with no rounded corners.
    expect(home).toHaveClass('h-16')
    expect(home.className).not.toMatch(/rounded/)
    const header = home.closest('[data-slot="sidebar-header"]')
    expect(header).toHaveClass('px-0', 'pt-0') // so the line runs edge to edge, from the top
  })

  it('has no line or width under the one-letter mark in the icon bar', () => {
    renderSidebar(makeStore(), false)
    const home = screen.getByRole('link', { name: 'Leadgenerator CRM, Super Admin dashboard' })
    expect(home).not.toHaveClass('border-b')
    expect(home).toHaveClass('mx-auto')
  })

  it('has no "Super Admin" text label at the top', () => {
    renderSidebar()
    expect(screen.queryByText('Super Admin')).not.toBeInTheDocument()
  })

  it('puts the CRM selector straight under the text logo', () => {
    renderSidebar()
    const logo = screen.getByText('Leadgenerator')
    const crm = screen.getByRole('button', { name: /Current CRM/ })
    // DOCUMENT_POSITION_FOLLOWING (4): the second node comes after the first.
    expect(logo.compareDocumentPosition(crm) & 4).toBeTruthy()
  })

  it('sets the name in a heavy heading font, with CRM on an accent chip', () => {
    renderSidebar()
    expect(screen.getByText('Leadgenerator')).toHaveClass('font-heading', 'font-bold')
    expect(screen.getByText('CRM', { selector: '[data-slot="sidebar-wordmark"] span' })).toHaveClass(
      'bg-sidebar-primary',
    )
  })

  it('swaps the wordmark for a one-letter mark in the icon bar, which is too narrow for it', () => {
    renderSidebar(makeStore(), false)
    expect(screen.queryByText('Leadgenerator')).not.toBeInTheDocument()
    expect(document.querySelector('[data-slot="sidebar-monogram"]')).toHaveTextContent('L')
    expect(screen.getByRole('link', { name: 'Leadgenerator CRM, Super Admin dashboard' })).toBeInTheDocument()
  })

  it('brings the wordmark back when the sidebar is expanded again', async () => {
    const user = userEvent.setup()
    renderSidebar(makeStore(), false)
    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    await waitFor(() => expect(screen.getByText('Leadgenerator')).toBeInTheDocument())
  })
})

describe('SuperAdminSidebar navigation', () => {
  it('lists every section as a bar', () => {
    renderSidebar()
    for (const group of SUPER_ADMIN_NAV) {
      expect(screen.getByRole('button', { name: group.label })).toBeInTheDocument()
    }
  })

  it('opens the first section and keeps the others folded', () => {
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Users and Team Management' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Revenue Overview' })).not.toBeInTheDocument()
  })

  it('opens and closes a section from its bar', async () => {
    const user = userEvent.setup()
    renderSidebar()
    const bar = screen.getByRole('button', { name: 'Commercial Management' })
    await user.click(bar)
    expect(await screen.findByRole('link', { name: 'Invoices' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/invoices',
    )
    await user.click(bar)
    expect(screen.queryByRole('link', { name: 'Invoices' })).not.toBeInTheDocument()
  })

  it('marks the current page and opens its section', () => {
    pathname = '/super-admin/mortgage/invoices'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Invoices' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Revenue Overview' })).not.toHaveAttribute('aria-current')
    // The section with the current page can't be closed by accident.
    expect(screen.getByRole('button', { name: 'Commercial Management' })).toHaveAttribute('data-active')
  })

  it('does not mark other sections as active', () => {
    pathname = '/super-admin/mortgage/invoices'
    renderSidebar()
    expect(screen.getByRole('button', { name: 'Tenants' })).not.toHaveAttribute('data-active')
  })

  it('marks a nested page under its parent item', () => {
    pathname = '/super-admin/mortgage/tenants/tenant_001'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'All Tenants' })).toHaveAttribute('aria-current', 'page')
  })

  it('highlights nothing for a path outside the navigation', () => {
    pathname = '/super-admin/mortgage/unknown'
    renderSidebar()
    expect(document.querySelector('[aria-current="page"]')).toBeNull()
  })

  it('draws an icon beside every section row, and none beside the page links but an arrow on the current one', () => {
    renderSidebar()
    const row = screen.getByRole('button', { name: 'Platform & Ecosystem Control' })
    expect(row.querySelectorAll('svg')).toHaveLength(2) // the section icon and the chevron
    expect(screen.getByRole('link', { name: 'Overview' }).querySelectorAll('svg')).toHaveLength(1) // the arrow of the current page
    expect(screen.getByRole('link', { name: 'Users and Team Management' }).querySelector('svg')).toBeNull()
  })

  it('puts one dot on the tree line, at the current page only', () => {
    renderSidebar()
    const dots = document.querySelectorAll('[data-slot="sidebar-active-dot"]')
    expect(dots).toHaveLength(1)
    expect(dots[0].closest('li')).toContainElement(screen.getByRole('link', { name: 'Overview' }))
    expect(dots[0]).toHaveAttribute('aria-hidden', 'true')
  })

  it('writes section names in normal case, not as small upper-case headings', () => {
    renderSidebar()
    expect(screen.getByRole('button', { name: 'Platform & Ecosystem Control' })).not.toHaveClass('uppercase')
  })
})

describe('SuperAdminSidebar collapse', () => {
  it('has a round button that collapses the sidebar to an icon bar and back', async () => {
    const user = userEvent.setup()
    renderSidebar()
    // Expanded: sections are accordion rows with their names.
    expect(screen.getByRole('button', { name: 'Commercial Management' })).toHaveAttribute('aria-expanded')
    const button = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(button).toHaveClass('rounded-full', 'size-9', 'top-3.5')

    await user.click(button)
    expect(await screen.findByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    // Icon bar: one icon button per section, and the pages are not listed until its flyout opens.
    expect(screen.getByRole('button', { name: 'Commercial Management' })).toHaveAttribute('aria-haspopup')
    expect(screen.queryByRole('link', { name: 'Invoices' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(await screen.findByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Commercial Management' })).toHaveAttribute('aria-expanded')
  })

  it('starts as an icon bar when closed, with one icon button per section', () => {
    renderSidebar(makeStore(), false)
    for (const group of SUPER_ADMIN_NAV) {
      expect(screen.getByRole('button', { name: group.label })).toBeInTheDocument()
    }
    // Only the logo links to the app.
    expect(
      screen.getAllByRole('link').filter((l) => l.getAttribute('href')?.startsWith('/super-admin/')),
    ).toHaveLength(1)
  })

  it('opens a flyout with the section’s pages from its icon', async () => {
    const user = userEvent.setup()
    renderSidebar(makeStore(), false)
    await user.click(screen.getByRole('button', { name: 'Commercial Management' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Commercial Management')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Invoices' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/invoices',
    )
    expect(within(menu).queryByRole('menuitem', { name: 'Consent Vault' })).not.toBeInTheDocument()
  })

  it('marks the current page in the flyout and the current section’s icon', async () => {
    pathname = '/super-admin/mortgage/invoices'
    const user = userEvent.setup()
    renderSidebar(makeStore(), false)
    const icon = screen.getByRole('button', { name: 'Commercial Management' })
    expect(icon).toHaveAttribute('data-active')
    expect(screen.getByRole('button', { name: 'Tenants' })).not.toHaveAttribute('data-active')
    await user.click(icon)
    expect(await screen.findByRole('menuitem', { name: 'Invoices' })).toHaveAttribute('aria-current', 'page')
  })

  it('only offers the pages of the selected CRM in the flyout', async () => {
    pathname = '/super-admin/realtor/dashboard'
    const user = userEvent.setup()
    renderSidebar(makeStore(), false)
    await user.click(screen.getByRole('button', { name: 'AI Models & Predictive Governance' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).queryByRole('menuitem', { name: 'Mortgage Data' })).not.toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Behavioral Data' })).toBeInTheDocument()
  })
})

describe('SuperAdminSidebar accordion', () => {
  /** The section bars that are currently open. */
  const openBars = () =>
    SUPER_ADMIN_NAV.map((g) => screen.getByRole('button', { name: g.label }))
      .filter((bar) => bar.getAttribute('aria-expanded') === 'true')
      .map((bar) => bar.textContent)

  it('opens one section at a time', async () => {
    const user = userEvent.setup()
    renderSidebar()
    expect(openBars()).toEqual(['Platform & Ecosystem Control'])

    await user.click(screen.getByRole('button', { name: 'Commercial Management' }))
    expect(await screen.findByRole('link', { name: 'Invoices' })).toBeInTheDocument()
    // The section that was open closes by itself.
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Users and Team Management' })).not.toBeInTheDocument(),
    )
    expect(openBars()).toEqual(['Commercial Management'])

    await user.click(screen.getByRole('button', { name: 'Tenants' }))
    expect(await screen.findByRole('link', { name: 'All Tenants' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Invoices' })).not.toBeInTheDocument())
    expect(openBars()).toEqual(['Tenants'])
  })

  it('lets you close the open section, leaving all of them closed', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.click(screen.getByRole('button', { name: 'Platform & Ecosystem Control' }))
    await waitFor(() => expect(openBars()).toEqual([]))
    expect(screen.queryByRole('link', { name: 'Overview' })).not.toBeInTheDocument()
  })

  it('opens the current page’s section by default and no other', () => {
    pathname = '/super-admin/mortgage/invoices'
    renderSidebar()
    expect(openBars()).toEqual(['Commercial Management'])
    expect(screen.queryByRole('link', { name: 'Users and Team Management' })).not.toBeInTheDocument()
  })

  it('opens the first section when the path is not in the navigation', () => {
    pathname = '/super-admin/mortgage/unknown'
    renderSidebar()
    expect(openBars()).toEqual(['Platform & Ecosystem Control'])
  })

  it('lets you open another section from the current page, keeping the current one marked', async () => {
    pathname = '/super-admin/mortgage/invoices'
    const user = userEvent.setup()
    renderSidebar()
    await user.click(screen.getByRole('button', { name: 'Tenants' }))
    expect(await screen.findByRole('link', { name: 'All Tenants' })).toBeInTheDocument()
    expect(openBars()).toEqual(['Tenants'])
    expect(screen.getByRole('button', { name: 'Commercial Management' })).toHaveAttribute('data-active')
  })

  it('follows you to another page: that page’s section opens and the one you opened closes', async () => {
    const user = userEvent.setup()
    const { rerenderSidebar } = renderSidebar()
    await user.click(screen.getByRole('button', { name: 'Tenants' }))
    expect(await screen.findByRole('link', { name: 'All Tenants' })).toBeInTheDocument()

    pathname = '/super-admin/mortgage/invoices' // for example, picked in the search
    rerenderSidebar()
    expect(await screen.findByRole('link', { name: 'Invoices' })).toHaveAttribute('aria-current', 'page')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'All Tenants' })).not.toBeInTheDocument())
    expect(openBars()).toEqual(['Commercial Management'])
  })

  it('rotates the chevron only on the open section', () => {
    renderSidebar()
    const chevron = (name: string) => screen.getByRole('button', { name }).querySelector('svg:last-child')
    expect(chevron('Platform & Ecosystem Control')).toHaveClass('rotate-180')
    expect(chevron('Commercial Management')).not.toHaveClass('rotate-180')
  })
})

describe('CRM switcher', () => {
  it('starts in the Mortgage CRM, with its full name', () => {
    renderSidebar()
    const trigger = screen.getByRole('button', { name: /Current CRM: Mortgage CRM/ })
    expect(trigger).toHaveTextContent('Mortgage CRM')
    expect(trigger).not.toHaveTextContent('Realtor')
  })

  it('opens a menu with both CRMs by their full names and a line about each', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.click(screen.getByRole('button', { name: /Current CRM/ }))
    const menu = await screen.findByRole('menu')
    const mortgage = within(menu).getByRole('menuitemradio', { name: /Mortgage CRM/ })
    const realtor = within(menu).getByRole('menuitemradio', { name: /Realtor CRM/ })
    expect(mortgage).toBeChecked()
    expect(realtor).not.toBeChecked()
    expect(mortgage).toHaveTextContent('Loans, processing and underwriting')
    expect(realtor).toHaveTextContent('Listings, buyers and sellers')
  })

  it('goes to the Realtor CRM’s own dashboard when it is chosen, and closes the menu', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.click(screen.getByRole('button', { name: /Current CRM/ }))
    await user.click(
      within(await screen.findByRole('menu')).getByRole('menuitemradio', { name: /Realtor CRM/ }),
    )
    expect(push).toHaveBeenCalledWith('/super-admin/realtor/dashboard')
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })

  it('goes back to the Mortgage CRM’s dashboard from the Realtor CRM', async () => {
    pathname = '/super-admin/realtor/invoices'
    const user = userEvent.setup()
    renderSidebar()
    await user.click(screen.getByRole('button', { name: /Current CRM: Realtor CRM/ }))
    await user.click(
      within(await screen.findByRole('menu')).getByRole('menuitemradio', { name: /Mortgage CRM/ }),
    )
    expect(push).toHaveBeenCalledWith('/super-admin/mortgage/dashboard')
  })

  it('does not navigate when the current CRM is chosen again', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.click(screen.getByRole('button', { name: /Current CRM/ }))
    await user.click(
      within(await screen.findByRole('menu')).getByRole('menuitemradio', { name: /Mortgage CRM/ }),
    )
    expect(push).not.toHaveBeenCalled()
  })

  it('follows the URL: a Realtor URL shows the Realtor CRM and links stay inside it', () => {
    pathname = '/super-admin/realtor/invoices'
    renderSidebar()
    expect(screen.getByRole('button', { name: /Current CRM: Realtor CRM/ })).toHaveTextContent('Realtor CRM')
    expect(screen.getByRole('link', { name: 'Leadgenerator CRM, Super Admin dashboard' })).toHaveAttribute(
      'href',
      '/super-admin/realtor/dashboard',
    )
    expect(screen.getByRole('link', { name: 'Invoices' })).toHaveAttribute(
      'href',
      '/super-admin/realtor/invoices',
    )
    expect(screen.getByRole('link', { name: 'Invoices' })).toHaveAttribute('aria-current', 'page')
  })

  it('keeps the stored choice in step with the URL', async () => {
    pathname = '/super-admin/realtor/dashboard'
    const { store } = renderSidebar()
    await waitFor(() => expect(store.getState().workspace.crm).toBe('realtor'))
  })

  it('uses the stored choice for a path without a CRM in it', () => {
    pathname = '/super-admin/unknown'
    const store = makeStore()
    store.dispatch(setCrm('realtor'))
    renderSidebar(store)
    expect(screen.getByRole('button', { name: /Current CRM: Realtor CRM/ })).toBeInTheDocument()
  })

  it('hides Mortgage Data under the Realtor CRM and shows it under the Mortgage CRM', () => {
    pathname = '/super-admin/mortgage/ai-governance'
    const { rerenderSidebar } = renderSidebar()
    expect(screen.getByRole('link', { name: 'Mortgage Data' })).toBeInTheDocument()

    pathname = '/super-admin/realtor/ai-governance'
    rerenderSidebar()
    expect(screen.queryByRole('link', { name: 'Mortgage Data' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Behavioral Data' })).toBeInTheDocument()
  })
})

describe('SuperAdminSidebar look', () => {
  it('is a flat panel with a soft shadow: no rounded corners and no margin on the left, top and bottom', () => {
    renderSidebar()
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute('data-variant', 'sidebar')
    const container = document.querySelector('[data-slot="sidebar-container"]')
    const classes = (container?.className ?? '').split(/\s+/)
    expect(classes).toContain('**:data-[slot=sidebar-inner]:shadow-sm')
    // The floating variant's outer padding is what made the margin.
    expect(classes).not.toContain('p-2')
    expect(classes.some((c) => c.includes('rounded'))).toBe(false)
    expect(container?.querySelector('[data-slot="sidebar-inner"]')?.className).not.toMatch(/(^|\s)rounded/)
  })

  it('draws a thin line on its right edge in the sidebar border colour', () => {
    renderSidebar()
    const container = document.querySelector('[data-slot="sidebar-container"]')
    expect(container).toHaveClass('group-data-[side=left]:border-r', 'border-sidebar-border')
  })

  it('stays flat in the icon bar', () => {
    renderSidebar(makeStore(), false)
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute('data-variant', 'sidebar')
  })

  it('lets the caller add classes without losing the panel styling', () => {
    render(
      <Provider store={makeStore()}>
        <SidebarProvider>
          <SuperAdminSidebar className="extra-class" />
        </SidebarProvider>
      </Provider>,
    )
    const container = document.querySelector('[data-slot="sidebar-container"]')
    expect(container).toHaveClass('extra-class', 'border-sidebar-border')
  })
})
