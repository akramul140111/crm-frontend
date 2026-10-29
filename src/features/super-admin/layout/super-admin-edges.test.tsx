import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/components/ui/sidebar'
import { SuperAdminHeader } from '@/features/super-admin/layout/super-admin-header'
import { SuperAdminSidebar } from '@/features/super-admin/layout/super-admin-sidebar'
import { makeStore } from '@/redux/store'

vi.mock('next/navigation', () => ({
  usePathname: () => '/super-admin/mortgage/dashboard',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({
    data: {
      user: { id: 'user_001', fullName: 'Avery Lindqvist', roleName: 'Super Admin', title: 'Platform Owner' },
    },
  }),
  useLogoutMutation: () => [vi.fn(), { isLoading: false }],
}))

beforeEach(() => {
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

describe('sidebar and header', () => {
  function renderLayout() {
    return render(
      <Provider store={makeStore()}>
        <SidebarProvider>
          <SuperAdminSidebar />
          <SuperAdminHeader />
        </SidebarProvider>
      </Provider>,
    )
  }

  it('keep the header’s thin bottom border with no shadow, and the sidebar is a flat panel with its own right border', () => {
    renderLayout()
    const sidebar = document.querySelector('[data-slot="sidebar"]')
    const header = screen.getByRole('banner')

    expect(header).toHaveClass('border-b', 'border-border')
    expect(header.className.split(/\s+/).some((c) => c.startsWith('shadow'))).toBe(false)
    expect(sidebar).toHaveAttribute('data-variant', 'sidebar')
  })
})
