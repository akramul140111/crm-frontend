import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import LoginPage from '@/app/login/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useLoginMutation: () => [vi.fn(), { isLoading: false }],
}))

describe('LoginPage', () => {
  it('has one heading, a welcome message and the log-in form', () => {
    render(<LoginPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByText('Enter your email and password to access your account.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument()
  })

  it('shows the logo once, at the top left of the form side', () => {
    render(<LoginPage />)
    const logos = screen.getAllByRole('img', { name: 'CLIQ CRM' })
    expect(logos).toHaveLength(1)
    expect(screen.getByRole('main')).toContainElement(logos[0])
  })

  it('puts the form in a rounded card on a soft background, with the brand panel inside it', () => {
    const { container } = render(<LoginPage />)
    const page = container.firstElementChild
    expect(page).toHaveClass('bg-muted/50')
    const card = page?.firstElementChild
    expect(card).toHaveClass('bg-card', 'rounded-3xl')
    expect(card).toContainElement(screen.getByRole('main'))
    expect(card).toContainElement(screen.getByRole('complementary'))
  })

  it('has a headline and a dashboard preview in the brand panel', () => {
    const { container } = render(<LoginPage />)
    const panel = screen.getByRole('complementary')
    expect(within(panel).getByRole('heading', { level: 2 })).toHaveTextContent(/leads, loans and listings/i)
    expect(container.querySelector('[data-slot="login-showcase"]')).not.toBeNull()
  })

  it('talks about the CRM (loans, listings), not tasks', () => {
    const { container } = render(<LoginPage />)
    const panel = screen.getByRole('complementary')
    expect(panel).toHaveTextContent(/loans, listings/i)
    expect(container.textContent).not.toMatch(/task/i)
  })

  it('keeps the brand panel for large screens only', () => {
    render(<LoginPage />)
    expect(screen.getByRole('complementary')).toHaveClass('hidden', 'lg:flex')
  })

  it('has a copyright line without a year that would go stale', () => {
    render(<LoginPage />)
    expect(screen.getByText('© CLIQ CRM. All rights reserved.')).toBeInTheDocument()
  })

  it('uses the brand surface colour, so it is royal blue in light mode and dark (not bright blue) in dark mode', () => {
    render(<LoginPage />)
    const panel = screen.getByRole('complementary')
    expect(panel).toHaveClass('bg-brand-surface', 'text-brand-surface-foreground')
    expect(panel).not.toHaveClass('bg-primary')
    expect(panel).not.toHaveClass('bg-sidebar')
  })
})
